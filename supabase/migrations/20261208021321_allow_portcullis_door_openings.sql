CREATE OR REPLACE FUNCTION public.battlemap_scene_opening(ticket uuid, requested_scene text, opening_id text, desired_open boolean, expected_revision bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare st battlemap_room.encounters%rowtype; opening jsonb; idx integer;
 wall jsonb; open_path text[]; door_index integer; door_center point; door_base float8;
begin
 perform 1 from battlemap_room.scene_lifecycle where singleton for share;
 if requested_scene is null or battlemap_room.scene_viewer(ticket, requested_scene) is null then
  return jsonb_build_object('error','This scene is unavailable.');
 end if;
 if not exists(select 1 from battlemap_room.encounters e where e.scene_id=requested_scene) then
  return jsonb_build_object('error','This scene is unavailable.');
 end if;
 perform set_config('battlemap.encounter_scope', (select e.event_scope::text
  from battlemap_room.encounters e where e.scene_id=requested_scene), true);
 if battlemap_room.scene_viewer(ticket, requested_scene) is distinct from 'player' then return jsonb_build_object('error','Choose a player profile.'); end if;
 select * into st from battlemap_room.encounters where scene_id=requested_scene for update;
 if st.scene is null or (st.paused and battlemap_room.scene_pause_applies(ticket)) then return jsonb_build_object('error','The scene is paused.'); end if;
 if st.revision is distinct from expected_revision then return jsonb_build_object('error','The scene changed. Try again.'); end if;
 if left(opening_id,10)='path-wall:' then
  -- Resolve the raw opening index against the locked scene revision.
  if split_part(opening_id,':',2) !~ '^[0-9]{1,2}$' or split_part(opening_id,':',3)='' then
   return jsonb_build_object('error','Choose a visible wall door.');
  end if;
  door_index:=split_part(opening_id,':',2)::int;
  select w.wall,array['areas',(a.ord-1)::text,'wallPaths',(w.ord-1)::text,'openings',door_index::text,'open']
  into wall,open_path
  from jsonb_array_elements(st.scene->'areas') with ordinality a(area,ord)
  cross join lateral jsonb_array_elements(a.area->'wallPaths') with ordinality w(wall,ord)
  where a.area->>'shape'='appearance' and w.wall->>'id'=substr(opening_id,length(split_part(opening_id,':',2))+12);
  opening:=wall->'openings'->door_index;
  if coalesce(opening->>'kind','') not in ('Door','Portcullis') or opening->>'secret'='true' or desired_open is null then
   return jsonb_build_object('error','Choose a visible wall door.');
  end if;
  if opening->>'locked'='true' then return jsonb_build_object('error','That door is locked.'); end if;
  door_center:=battlemap_room.path_door_center(wall,(opening->>'at')::float8);
  door_base:=(wall->>'z')::float8+(opening->>'sill')::float8;
  if door_center is null or not exists (
   select 1 from jsonb_array_elements(st.scene->'tokens') t
   join battlemap_room.controllers c on c.standee_id=t->>'roomId'
   join battlemap_room.players p on p.profile=c.profile and p.token=ticket
   where t->>'type'='standee' and t->>'incognito' is distinct from 'true'
    and not coalesce(t->'conditions' ? 'dead',false)
  ) then return jsonb_build_object('error','Choose an active controlled standee.'); end if;

 else
 select a,ord-1 into opening,idx from jsonb_array_elements(st.scene->'areas') with ordinality q(a,ord) where a->>'roomId'=opening_id and a->>'shape'='opening' and a->>'kind' in ('Door','Window') and a->>'secret' is distinct from 'true';
 if opening is null or desired_open is null then return jsonb_build_object('error','Choose a visible door or window.'); end if;
 if opening->>'locked'='true' then return jsonb_build_object('error','That door or window is locked.'); end if;
 open_path:=array['areas',idx::text,'open'];
 end if;
 if opening->'open' is distinct from to_jsonb(desired_open) then
 update battlemap_room.encounters set scene=jsonb_set(st.scene,open_path,to_jsonb(desired_open)),revision=revision+1 where scene_id=requested_scene;
 end if;
 return jsonb_build_object('ok',true);
end $function$
;
