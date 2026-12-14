-- Patch the saved catalog without returning the entire map. Keep the legacy RPC
-- available for previews, loads, and browsers running the previous runtime.
create or replace function public.battlemap_saved_scene_autosave(
  ticket uuid, requested_scene text, changes jsonb, live_revision bigint default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
set statement_timeout = '8s'
as $$
declare
  encounter_revision bigint;
  stored_scene jsonb;
  next_map jsonb;
  saved_revision bigint;
  catalog_version bigint;
  change jsonb;
  path text[];
  depth integer;
  ancestor integer;
  object_index integer;
  object_id text;
  before_value jsonb;
  after_value jsonb;
  current_value jsonb;
  changed boolean := false;
  conflict constant jsonb := '{"error":"Saved scene changed on another device. Reload before saving."}';
  invalid_patch constant jsonb := '{"error":"Invalid saved scene patch."}';
begin
  if battlemap_room.viewer(ticket) is distinct from 'gm' then
    return jsonb_build_object('error', 'Sign in as GM.');
  end if;
  if requested_scene is null or jsonb_typeof(changes) is distinct from 'array' then
    return invalid_patch;
  end if;
  if jsonb_array_length(changes) not between 1 and 30000 or octet_length(changes::text) > 24000000 then
    return invalid_patch;
  end if;

  -- Scene management locks the lifecycle before touching encounters. Catalog
  -- edits and the legacy save lock the workspace before touching saved rows.
  perform 1 from battlemap_room.scene_lifecycle where singleton for share;
  select e.revision into encounter_revision from battlemap_room.encounters e
    where e.scene_id = requested_scene and not e.test_preview and e.scene is not null for share;
  if encounter_revision is distinct from live_revision then
    return jsonb_build_object('error', 'The live scene revision changed. Try autosave again.');
  end if;

  select w.version into catalog_version from battlemap_room.gm_workspace w
    where w.key = 'battlemap.scenes.v1' for update;
  if not found then
    return jsonb_build_object('error', 'Saved scene catalog unavailable.');
  end if;
  select r.scene, r.revision into stored_scene, saved_revision from battlemap_room.saved_scene_records r
    where r.scene_id = requested_scene for update;
  if not found or jsonb_typeof(stored_scene->'map') is distinct from 'object' then
    return jsonb_build_object('error', 'Saved scene unavailable.');
  end if;

  next_map := stored_scene->'map';
  for change in select value from jsonb_array_elements(changes)
  loop
    if jsonb_typeof(change) is distinct from 'object'
      or jsonb_typeof(change->'path') is distinct from 'array'
      or not (change ? 'before' or change ? 'after') then
      return invalid_patch;
    end if;
    if jsonb_array_length(change->'path') not between 1 and 32
      or exists (select 1 from jsonb_array_elements(change->'path') p where jsonb_typeof(p) <> 'string') then
      return invalid_patch;
    end if;
    path := array(select value from jsonb_array_elements_text(change->'path'));
    depth := cardinality(path);
    if path[1] not in ('pieces', 'tokens', 'areas', 'view') then
      return invalid_patch;
    end if;

    if path[1] <> 'view' and depth > 1 then
      object_id := change->>'roomId';
      if depth < 3 or path[3] = 'roomId'
        or path[2] !~ '^(0|[1-9][0-9]{0,8})$'
        or coalesce(object_id, '') = '' then
        return invalid_patch;
      end if;
      if jsonb_typeof(next_map->path[1]) is distinct from 'array' then
        return conflict;
      end if;
      if (next_map #> path[1:2])->>'roomId' is distinct from object_id then
        -- A concurrent edit can reorder or insert other objects. Resolve the
        -- same stable ID in the new order rather than editing an adjacent item.
        select min(ordinality - 1)::integer into object_index
          from jsonb_array_elements(next_map->path[1]) with ordinality t(item, ordinality)
          where item->>'roomId' = object_id having count(*) = 1;
        if object_index is null then
          return conflict;
        end if;
        path[2] := object_index::text;
      end if;
      ancestor := 2;
    else
      ancestor := 1;
    end if;

    -- Bucket items and view may contain arrays, but only bucket indices are
    -- traversed. Other arrays are compared and replaced as a single value.
    for i in ancestor..depth - 1 loop
      if jsonb_typeof(next_map #> path[1:i]) is distinct from 'object' then
        return conflict;
      end if;
    end loop;
    before_value := change->'before';
    after_value := change->'after';
    if depth = 1 and path[1] <> 'view' and jsonb_typeof(after_value) is distinct from 'array' then
      return invalid_patch;
    end if;
    current_value := next_map #> path;
    -- Old catalogs may still have inline miniature paint. The browser
    -- excludes it from the patch, as the legacy save did.
    if path = array['tokens'] and jsonb_typeof(current_value) = 'array' then
      select coalesce(jsonb_agg(case when jsonb_typeof(item->'miniature') = 'object'
        then item #- '{miniature,paint}' else item end order by ordinality), '[]'::jsonb)
        into current_value from jsonb_array_elements(current_value) with ordinality t(item, ordinality);
    end if;
    if current_value is not distinct from after_value then
      continue;
    end if;
    if current_value is distinct from before_value then
      return conflict;
    end if;

    next_map := case when after_value is null then next_map #- path
      else jsonb_set(next_map, path, after_value) end;
  end loop;

  changed := next_map is distinct from stored_scene->'map';
  if changed then
    update battlemap_room.saved_scene_records
      set scene = jsonb_set(stored_scene, '{map}', next_map),
        revision = revision + 1, updated_at = now()
      where scene_id = requested_scene
      returning revision into saved_revision;
    update battlemap_room.gm_workspace set version = version + 1
      where key = 'battlemap.scenes.v1' returning version into catalog_version;
  end if;
  return jsonb_build_object('revision', saved_revision, 'catalogVersion', catalog_version, 'changed', changed);
end;
$$;

revoke all on function public.battlemap_saved_scene_autosave(uuid, text, jsonb, bigint) from public;
grant execute on function public.battlemap_saved_scene_autosave(uuid, text, jsonb, bigint) to anon, authenticated;
