-- Read-only authorization for the WebSocket relay. The room ticket is the
-- credential, exactly as for the scene RPCs. Preview packets never reach SQL.
CREATE FUNCTION public.battlemap_preview_authorize(ticket uuid, requested_scene text)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
  viewer_role text;
  scene_row battlemap_room.encounters%rowtype;
  actor text;
  owned_standees jsonb;
BEGIN
  IF ticket IS NULL OR requested_scene IS NULL OR length(requested_scene) NOT BETWEEN 1 AND 256 THEN
    RETURN NULL;
  END IF;
  viewer_role := battlemap_room.scene_viewer(ticket, requested_scene);
  IF viewer_role IS NULL OR viewer_role NOT IN ('gm','player') THEN
    RETURN NULL;
  END IF;

  SELECT * INTO scene_row FROM battlemap_room.encounters WHERE scene_id=requested_scene;
  IF scene_row.scene IS NULL OR scene_row.event_scope IS NULL THEN
    RETURN NULL;
  END IF;
  IF viewer_role='gm' THEN
    RETURN jsonb_build_object('scope',scene_row.event_scope,'role','gm','sender','GM','standees','[]'::jsonb);
  END IF;

  IF scene_row.paused AND battlemap_room.scene_pause_applies(ticket) THEN
    RETURN NULL;
  END IF;
  SELECT p.profile INTO actor
  FROM battlemap_room.players p
  JOIN battlemap_room.profiles f ON f.name=p.profile AND f.approved
  WHERE p.token=ticket AND p.updated>now()-interval '35 minutes';
  IF actor IS NULL THEN RETURN NULL; END IF;

  SELECT coalesce(jsonb_agg(owned.id ORDER BY owned.id),'[]'::jsonb) INTO owned_standees
  FROM (
    SELECT DISTINCT t->>'roomId' AS id
    FROM jsonb_array_elements(coalesce(scene_row.scene->'tokens','[]'::jsonb)) AS t
    WHERE t->>'type'='standee' AND coalesce(t->>'incognito','false')<>'true'
      AND length(t->>'roomId') BETWEEN 1 AND 256
      AND (t->>'familiarOwner'=actor OR EXISTS (
        SELECT 1 FROM battlemap_room.controllers c
        WHERE c.profile=actor AND c.standee_id=t->>'roomId'
      ))
    ORDER BY id
    LIMIT 128
  ) owned;

  RETURN jsonb_build_object('scope',scene_row.event_scope,'role','player',
    'sender',left(actor,256),'standees',owned_standees);
END;
$function$;

REVOKE ALL ON FUNCTION public.battlemap_preview_authorize(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.battlemap_preview_authorize(uuid,text) TO anon, authenticated;
