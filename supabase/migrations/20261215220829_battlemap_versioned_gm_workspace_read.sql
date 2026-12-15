CREATE FUNCTION public.battlemap_room_workspace_read(
  ticket uuid, catalog_only boolean DEFAULT false, known_catalog_version bigint DEFAULT NULL,
  known_scene_versions jsonb DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
SET statement_timeout TO '20s' AS $function$
DECLARE
  catalog_version bigint;
  catalog jsonb;
  items jsonb := '{}'::jsonb;
BEGIN
  IF battlemap_room.viewer(ticket) IS DISTINCT FROM 'gm' THEN
    RETURN jsonb_build_object('error','Sign in as GM to sync your workspace.');
  END IF;

  IF NOT catalog_only THEN
    SELECT coalesce(jsonb_object_agg(key,jsonb_build_object('value',value,'version',version)), '{}'::jsonb)
    INTO items FROM battlemap_room.gm_workspace
    WHERE key IN ('battlemap.sceneFolders.v1','battlemap.standeeLibrary.v1','battlemap.componentTemplates.v1',
      'battlemap.accountStandeeCatalog.v1','preferences');
  END IF;

  SELECT version INTO catalog_version FROM battlemap_room.gm_workspace WHERE key='battlemap.scenes.v1';
  IF catalog_version IS NOT NULL THEN
    catalog := jsonb_build_object('version',catalog_version);
    IF known_catalog_version IS DISTINCT FROM catalog_version THEN
      -- updated_at distinguishes a deleted and recreated ID with the same revision.
      SELECT catalog || jsonb_build_object(
        'records',coalesce(jsonb_agg(jsonb_build_object('id',r.scene_id,'version',v.version)
          ORDER BY r.sort_order,r.scene_id),'[]'::jsonb),
        'changed',coalesce(jsonb_agg(r.scene) FILTER (
          WHERE known_scene_versions->>r.scene_id IS DISTINCT FROM v.version),'[]'::jsonb))
      INTO catalog FROM battlemap_room.saved_scene_records r
      CROSS JOIN LATERAL (SELECT r.revision::text || ':' || extract(epoch FROM r.updated_at)::text AS version) v;
    END IF;
  END IF;

  RETURN jsonb_build_object('items',items,'catalog',catalog);
END;
$function$;

REVOKE ALL ON FUNCTION public.battlemap_room_workspace_read(uuid,boolean,bigint,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.battlemap_room_workspace_read(uuid,boolean,bigint,jsonb) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
