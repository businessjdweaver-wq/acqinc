-- A preview topic is a bearer capability bound to the current GM ticket and
-- encounter scope. Only the trusted Edge Function can look up the capability.
CREATE FUNCTION battlemap_room.preview_topic(scope uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
 SELECT 'battlemap-preview:' || scope::text || ':' ||
   encode(sha256(convert_to('battlemap-preview:' || scope::text || ':' || s.gm_token::text,'UTF8')),'hex')
 FROM battlemap_room.state s
 WHERE s.gm_token IS NOT NULL AND battlemap_room.scene_viewer(s.gm_token,NULL)='gm'
$$;
REVOKE ALL ON FUNCTION battlemap_room.preview_topic(uuid) FROM PUBLIC;

CREATE FUNCTION battlemap_room.can_receive_preview(topic text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE scope uuid;
BEGIN
 IF topic IS NULL OR topic !~ '^battlemap-preview:[0-9a-f-]{36}:[0-9a-f]{64}$' THEN RETURN false; END IF;
 BEGIN
  scope := split_part(topic,':',2)::uuid;
 EXCEPTION WHEN invalid_text_representation THEN
  RETURN false;
 END;
 RETURN coalesce(topic=battlemap_room.preview_topic(scope),false) AND
  EXISTS(SELECT 1 FROM battlemap_room.encounters e WHERE e.event_scope=scope AND e.scene IS NOT NULL);
END;
$$;
REVOKE ALL ON FUNCTION battlemap_room.can_receive_preview(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION battlemap_room.can_receive_preview(text) TO anon,authenticated;

CREATE POLICY battlemap_preview_read ON realtime.messages FOR SELECT TO anon,authenticated
 USING (extension='broadcast' AND battlemap_room.can_receive_preview(realtime.topic()));
CREATE POLICY battlemap_preview_protect_read ON realtime.messages AS RESTRICTIVE FOR SELECT TO anon,authenticated
 USING (NOT starts_with(coalesce(realtime.topic(),''),'battlemap-preview:')
        OR (extension='broadcast' AND battlemap_room.can_receive_preview(realtime.topic())));
CREATE POLICY battlemap_preview_protect_publish ON realtime.messages AS RESTRICTIVE FOR INSERT TO anon,authenticated
 WITH CHECK (NOT starts_with(coalesce(realtime.topic(),''),'battlemap-preview:'));

CREATE FUNCTION public.battlemap_preview_route(ticket uuid, requested_scene text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
 SELECT grant_data || jsonb_build_object('topic',battlemap_room.preview_topic((grant_data->>'scope')::uuid))
 FROM (SELECT public.battlemap_preview_authorize(ticket,requested_scene) AS grant_data) authorized
$$;
REVOKE ALL ON FUNCTION public.battlemap_preview_route(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.battlemap_preview_route(uuid,text) TO service_role;
