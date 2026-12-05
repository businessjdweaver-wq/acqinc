-- Read only the fields the Scenes panel needs from the saved catalog.
-- Use the same GM ticket check as the workspace RPC.
create or replace function public.battlemap_room_scene_panel(
  ticket uuid, section text, folder text default null, scene_ids text[] default null
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  catalog_version bigint;
  folder_version bigint;
  folder_paths jsonb;
  result jsonb;
begin
  if battlemap_room.viewer(ticket) is distinct from 'gm' then
    raise insufficient_privilege;
  end if;
  select version into catalog_version from battlemap_room.gm_workspace where key = 'battlemap.scenes.v1';
  select version, value into folder_version, folder_paths
    from battlemap_room.gm_workspace where key = 'battlemap.sceneFolders.v1';

  with scenes as materialized (
    select scene, sort_order as position,
      coalesce(scene ->> 'folder', '') as path, scene_id as id,
      coalesce(scene -> 'archived' = 'true'::jsonb, false) as archived
    from battlemap_room.saved_scene_records
  ), run_sources as (
    select * from scenes where id = any(scene_ids)
  ), run_targets as (
    select route ->> 'sceneId' as id
    from run_sources
    cross join lateral jsonb_array_elements(case when jsonb_typeof(scene -> 'dungeonRoutes') = 'array'
      then scene -> 'dungeonRoutes' else '[]'::jsonb end) as r(route)
  )
  select case section
    when 'index' then jsonb_build_object(
      'folders', coalesce((select jsonb_agg(path order by path) from (
        select path from scenes where not archived and path <> ''
        union select jsonb_array_elements_text(coalesce(folder_paths, '[]'::jsonb))
      ) paths), '[]'::jsonb),
      'archived', (select count(*) from scenes where archived),
      'queue', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', scene -> 'name'))
        from scenes where not archived and id = any(scene_ids)), '[]'::jsonb),
      'dungeons', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', id, 'folder', scene -> 'folder', 'name', case when path = '' then scene -> 'name' end,
        'dungeonRunId', scene -> 'dungeonRunId',
        'dungeonRoutes', case when jsonb_typeof(scene -> 'dungeonRoutes') = 'array'
          and coalesce(scene ->> 'dungeonRunId', '') = '' then
          (select coalesce(jsonb_agg(jsonb_build_object('sceneId', route -> 'sceneId')), '[]'::jsonb)
          from jsonb_array_elements(scene -> 'dungeonRoutes') as r(route))
        end
      )) order by position) from scenes
        where coalesce(scene ->> 'dungeonRunId', '') <> '' or jsonb_typeof(scene -> 'dungeonRoutes') = 'array'), '[]'::jsonb)
    )
    else jsonb_build_object('rows', coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'name', scene -> 'name', 'folder', path, 'archived', archived,
      'published', coalesce(scene -> 'published' = 'true'::jsonb, false)
    ) || case when section = 'run' then jsonb_build_object('dungeonRoutes', scene -> 'dungeonRoutes')
      else '{}'::jsonb end order by position) from scenes
    where case section
      when 'folder' then not archived and path = folder
      when 'archive' then archived
      when 'run' then id = any(scene_ids) or id in (select run_targets.id from run_targets)
      else false
    end), '[]'::jsonb))
  end into result;

  return result || jsonb_build_object(
    'version', jsonb_build_array(coalesce(catalog_version, 0), coalesce(folder_version, 0))
  );
end;
$$;

revoke all on function public.battlemap_room_scene_panel(uuid, text, text, text[]) from public;
grant execute on function public.battlemap_room_scene_panel(uuid, text, text, text[]) to anon, authenticated;
