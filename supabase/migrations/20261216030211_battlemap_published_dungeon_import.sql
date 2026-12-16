-- Extend bulk import to published, inactive scenes. Existing canonical and saved
-- standee statistics must agree; live and DM-focused maps remain excluded.
create or replace function public.battlemap_room_encounter_import(
 ticket uuid, run_id text, encounter_id text, expected_version bigint, updates jsonb
) returns jsonb language plpgsql security definer set search_path = '' set statement_timeout = '12s' as $$
declare
 current_version bigint;
 active_id text;
 focused_id text;
 saved jsonb;
 canonical jsonb;
 item jsonb;
 target jsonb;
 live_target jsonb;
 patch jsonb;
 block jsonb;
 old_details jsonb;
 private_details jsonb;
 next_target jsonb;
 next_live jsonb;
 links jsonb;
 sid text;
 tid text;
 cid text;
 idx integer;
 live_idx integer;
 has_encounter boolean;
 affected text[] := array[]::text[];
begin
 if battlemap_room.viewer(ticket) is distinct from 'gm' then
  raise exception 'Sign in as GM to import an encounter.';
 end if;
 if coalesce(length(run_id),0) not between 1 and 160 or
    coalesce(length(encounter_id),0) not between 1 and 160 or expected_version is null or
    jsonb_typeof(updates) is distinct from 'array' then
  raise exception 'Invalid encounter import.';
 end if;
 if jsonb_array_length(updates) not between 1 and 150 or octet_length(updates::text)>8000000 then
  raise exception 'Invalid encounter import size.';
 end if;
 if exists(select 1 from jsonb_array_elements(updates) u
      group by u->>'sceneId',u->>'roomId' having count(*)>1)
    or exists(select 1 from jsonb_array_elements(updates) u group by u->>'creatureId' having count(*)>1) then
  raise exception 'Duplicate creature or standee assignment.';
 end if;

 -- Match the lifecycle-before-catalog lock order in saved_scene_autosave.
 -- Exclusive lifecycle lock prevents a map from being opened or activated
 -- while the import is being applied. Published inactive maps are eligible.
 select active_scene_id,shared_scene_id into active_id,focused_id
  from battlemap_room.scene_lifecycle where singleton for update;
 if not found then raise exception 'Scene lifecycle unavailable.'; end if;
 -- The account/controller relation and GM-only combat records must not be
 -- changed concurrently while checking eligibility and replacing stat blocks.
 lock table battlemap_room.controllers in share mode;
 lock table battlemap_room.standee_combat in share row exclusive mode;
 select version into current_version from battlemap_room.gm_workspace
  where key='battlemap.scenes.v1' for update;
 if not found or current_version is distinct from expected_version then
  raise exception 'Scene catalog changed. Reopen the importer.';
 end if;
 -- All exceptions roll back the whole RPC, including earlier iterations.
 for item in select value from jsonb_array_elements(updates) loop
  sid:=item->>'sceneId'; tid:=item->>'roomId'; cid:=item->>'creatureId';
  patch:=item->'patch'; block:=item->'block';
  if coalesce(length(sid),0) not between 1 and 120 or coalesce(length(tid),0) not between 1 and 120
   or coalesce(length(cid),0) not between 1 and 160
   or jsonb_typeof(patch) is distinct from 'object' or jsonb_typeof(block) is distinct from 'object'
   or jsonb_typeof(item->'before') is distinct from 'object' then
   raise exception 'Invalid encounter update.';
  end if;
  if exists(select 1 from jsonb_object_keys(patch) k where k not in ('name','displayName','hp','maxHp','ac')) or
     (patch ? 'name') is distinct from (patch ? 'displayName') or
     (patch ? 'hp') is distinct from (patch ? 'maxHp') then
   raise exception 'Invalid import property.';
  end if;
  if patch ? 'name' and (jsonb_typeof(patch->'name') is distinct from 'string' or
     length(trim(patch->>'name')) not between 1 and 80 or patch->'name' is distinct from patch->'displayName') then
   raise exception 'Invalid creature name.';
  end if;
  if patch ? 'hp' then
   if jsonb_typeof(patch->'hp') is distinct from 'number' or jsonb_typeof(patch->'maxHp') is distinct from 'number'
      or (patch->>'hp') !~ '^[0-9]{1,5}$' or (patch->>'maxHp') !~ '^[0-9]{1,5}$' then
    raise exception 'Invalid HP.';
   end if;
   if (patch->>'maxHp')::integer<1 or (patch->>'hp')::integer>(patch->>'maxHp')::integer then
    raise exception 'Invalid HP.';
   end if;
  end if;
  if patch ? 'ac' then
   if jsonb_typeof(patch->'ac') is distinct from 'number' or (patch->>'ac') !~ '^[0-9]{1,2}$' then
    raise exception 'Invalid AC.';
   end if;
  end if;

  select r.scene into saved from battlemap_room.saved_scene_records r where r.scene_id=sid for update;
  if not found or saved->>'dungeonRunId' is distinct from run_id then
   raise exception 'Scene is no longer in this dungeon run.';
  end if;
  if sid=active_id or sid=focused_id or saved->'archived'='true'::jsonb then
   raise exception 'Open, live and archived scenes cannot be imported.';
  end if;
  if jsonb_typeof(saved#>'{map,tokens}') is distinct from 'array' then
   raise exception 'Saved standees unavailable.';
  end if;
  select min(ordinality-1)::integer into idx from jsonb_array_elements(saved#>'{map,tokens}') with ordinality t(token,ordinality)
    where token->>'roomId'=tid having count(*)=1;
  if idx is null then raise exception 'Standee ID is missing or ambiguous.'; end if;
  target:=saved#>array['map','tokens',idx::text];
  if battlemap_room.encounter_import_protected(target) then raise exception 'A selected standee is protected.'; end if;
  if battlemap_room.encounter_import_stats(target) is distinct from item->'before' then
   raise exception 'Saved standee statistics changed. Review the import again.';
  end if;
  if target->'conditions' @> '["dead"]'::jsonb and patch ? 'hp' and patch->'hp'<>'0'::jsonb then
   raise exception 'Cannot revive a dead standee with encounter import.';
  end if;

  select e.scene into canonical from battlemap_room.encounters e where e.scene_id=sid and not e.test_preview for update;
  has_encounter:=found;
  if has_encounter then
   if jsonb_typeof(canonical->'tokens') is distinct from 'array' then raise exception 'Encounter unavailable.'; end if;
   select min(ordinality-1)::integer into live_idx from jsonb_array_elements(canonical->'tokens') with ordinality t(token,ordinality)
    where token->>'roomId'=tid having count(*)=1;
   if live_idx is null then raise exception 'Standee is missing from the authoritative encounter.'; end if;
   live_target:=canonical#>array['tokens',live_idx::text];
   if battlemap_room.encounter_import_protected(live_target) then raise exception 'A selected standee is protected in the encounter.'; end if;
   if battlemap_room.encounter_import_stats(live_target) is distinct from item->'before' then
    raise exception 'Saved and authoritative encounter stats differ. Open and save the scene before retrying.';
   end if;
  end if;

  -- A prior independent stat-block import may be newer than the catalog.
  -- Do not silently replace a private record that the preview did not see.
  select details into old_details from battlemap_room.standee_combat where scene_id=sid and standee_id=tid;
  private_details:=jsonb_build_object('plannerCombat',block);
  if found and old_details is distinct from (
   select coalesce(jsonb_object_agg(k,v),'{}'::jsonb)
    from jsonb_each(target) as f(k,v) where k in ('plannerMonster','plannerCombat','ddbMonsterSource')
  ) then
   raise exception 'Private combat details changed. Open and save the scene before retrying.';
  end if;

  -- Store links in the scene record, not in the public encounter token.
  -- This keeps them intact through the existing four-field map autosave.
  links:=coalesce(saved->'encounterImportLinks','{}'::jsonb);
  if jsonb_typeof(links) is distinct from 'object' then raise exception 'Invalid existing import links.'; end if;
  if exists(select 1 from battlemap_room.saved_scene_records r
     cross join lateral jsonb_each(coalesce(r.scene->'encounterImportLinks','{}'::jsonb)) l
     where r.scene->>'dungeonRunId'=run_id and l.value->>'encounterId'=encounter_id
       and l.value->>'creatureId'=cid and (r.scene_id<>sid or l.key<>tid)) then
   raise exception 'Creature already linked to a different standee in this run.';
  end if;
  links:=jsonb_set(links,array[tid],jsonb_build_object('encounterId',encounter_id,'creatureId',cid));

  next_target:=(target-ARRAY['plannerMonster','ddbMonsterSource','plannerCombat'])||patch||private_details;
  if block->'maxHp' is distinct from coalesce(next_target->'maxHp','null'::jsonb)
    or block->'ac' is distinct from coalesce(next_target->'ac','null'::jsonb)
    or block->'saveDc' is distinct from coalesce(next_target->'saveDc','null'::jsonb)
    or jsonb_typeof(block->'actions') is distinct from 'array'
    or jsonb_typeof(block->'checks') is distinct from 'object'
    or jsonb_typeof(block->'saves') is distinct from 'object'
    or jsonb_typeof(block->'skills') is distinct from 'object' then
   raise exception 'Invalid combat stat block.';
  end if;
  saved:=jsonb_set(jsonb_set(saved,array['map','tokens',idx::text],next_target),'{encounterImportLinks}',links);
  update battlemap_room.saved_scene_records set scene=saved,revision=revision+1,updated_at=now() where scene_id=sid;
  if has_encounter then
   next_live:=(live_target-ARRAY['plannerMonster','ddbMonsterSource','plannerCombat'])||patch;
   canonical:=jsonb_set(canonical,array['tokens',live_idx::text],next_live);
   update battlemap_room.encounters set scene=canonical,revision=revision+1 where scene_id=sid;
  end if;
  insert into battlemap_room.standee_combat(scene_id,standee_id,details) values(sid,tid,private_details)
   on conflict(scene_id,standee_id) do update set details=excluded.details;
  if not sid=any(affected) then affected:=array_append(affected,sid); end if;
 end loop;
 update battlemap_room.gm_workspace set version=version+1 where key='battlemap.scenes.v1'
  returning version into current_version;
 return jsonb_build_object('updated',jsonb_array_length(updates),'catalogVersion',current_version,'sceneCount',cardinality(affected));
end;
$$;
revoke all on function public.battlemap_room_encounter_import(uuid,text,text,bigint,jsonb) from public;
grant execute on function public.battlemap_room_encounter_import(uuid,text,text,bigint,jsonb) to anon, authenticated;


-- Change only publication metadata. The lifecycle lock serializes with
-- activation and dungeon travel. No map, roster, encounter or combat data is removed.
create function public.battlemap_room_scene_unpublish(
 ticket uuid, requested_scene text, expected_version bigint
) returns jsonb language plpgsql security definer set search_path = '' set statement_timeout = '8s' as $$
declare
 active_id text;
 catalog_version bigint;
 saved jsonb;
begin
 if battlemap_room.viewer(ticket) is distinct from 'gm' then
  raise exception 'Sign in as GM to unpublish a scene.';
 end if;
 if coalesce(length(requested_scene),0) not between 1 and 120 or expected_version is null then
  raise exception 'Invalid scene publication request.';
 end if;
 select active_scene_id into active_id from battlemap_room.scene_lifecycle where singleton for update;
 if not found then raise exception 'Scene lifecycle unavailable.'; end if;
 if active_id=requested_scene then
  raise exception 'Deactivate the live scene or activate a different scene before unpublishing.';
 end if;
 select version into catalog_version from battlemap_room.gm_workspace
  where key='battlemap.scenes.v1' for update;
 if not found or catalog_version is distinct from expected_version then
  raise exception 'Scene catalog changed. Reopen the flowchart.';
 end if;
 select scene into saved from battlemap_room.saved_scene_records where scene_id=requested_scene for update;
 if not found or saved->'archived'='true'::jsonb then raise exception 'Scene unavailable.'; end if;
 if saved->'published' is distinct from 'true'::jsonb then
  return jsonb_build_object('published',false,'catalogVersion',catalog_version,'changed',false);
 end if;
 update battlemap_room.saved_scene_records set scene=jsonb_set(saved,'{published}','false'::jsonb),
  revision=revision+1,updated_at=now() where scene_id=requested_scene;
 update battlemap_room.gm_workspace set version=version+1 where key='battlemap.scenes.v1'
  returning version into catalog_version;
 return jsonb_build_object('published',false,'catalogVersion',catalog_version,'changed',true);
end;
$$;
revoke all on function public.battlemap_room_scene_unpublish(uuid,text,bigint) from public;
grant execute on function public.battlemap_room_scene_unpublish(uuid,text,bigint) to anon, authenticated;
notify pgrst, 'reload schema';
