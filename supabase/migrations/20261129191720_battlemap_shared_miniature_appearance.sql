CREATE OR REPLACE FUNCTION public.battlemap_room_miniature_appearance(
 ticket uuid, requested_scene text, object_id text, value jsonb, expected_revision bigint
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE
 actor text;
 viewer_role text;
 st battlemap_room.encounters%rowtype;
 token jsonb;
 updated_token jsonb;
 clean_value jsonb;
BEGIN
 PERFORM 1 FROM battlemap_room.scene_lifecycle WHERE singleton FOR SHARE;
 IF requested_scene IS NULL THEN
  RETURN jsonb_build_object('error','This scene is unavailable.');
 END IF;
 viewer_role:=battlemap_room.scene_viewer(ticket,requested_scene);
 IF viewer_role IS NULL THEN RETURN jsonb_build_object('error','This scene is unavailable.'); END IF;
 IF viewer_role='player' THEN
  SELECT p.profile INTO actor FROM battlemap_room.players p
  WHERE p.token=ticket AND p.updated>now()-interval '35 minutes';
  IF actor IS NULL THEN RETURN jsonb_build_object('error','Choose your profile again.'); END IF;
  IF expected_revision IS NULL THEN RETURN jsonb_build_object('error','Refresh the scene and try again.'); END IF;
 ELSIF expected_revision IS NOT NULL OR value IS NULL OR value='null'::jsonb THEN
  RETURN jsonb_build_object('error','Refresh the scene and try again.');
 END IF;
 SELECT * INTO st FROM battlemap_room.encounters WHERE scene_id=requested_scene FOR UPDATE;
 IF st.scene IS NULL OR (viewer_role='player' AND st.paused AND battlemap_room.scene_pause_applies(ticket)) THEN
  RETURN jsonb_build_object('error','The scene is paused.');
 END IF;
 IF expected_revision IS NOT NULL AND st.revision IS DISTINCT FROM expected_revision THEN
  RETURN jsonb_build_object('error','The scene changed. Try again.');
 END IF;
 SELECT t INTO token FROM jsonb_array_elements(st.scene->'tokens') t
 WHERE t->>'roomId'=battlemap_room_miniature_appearance.object_id AND t->>'type'='standee'
   AND (viewer_role='gm' OR (battlemap_room.player_token(t) IS NOT NULL
    AND NOT coalesce(t->'conditions' ?| array['invisible','obscured'], false) AND EXISTS (
    SELECT 1 FROM battlemap_room.controllers c WHERE c.standee_id=t->>'roomId' AND c.profile=actor
   )));
 IF token IS NULL THEN RETURN jsonb_build_object('error','Choose your standee.'); END IF;
 -- Automatic GM migration only fills an absent field. The encounter row lock
 -- makes this no-overwrite guard atomic even if a newer edit arrived first.
 IF viewer_role='gm' AND value IS NOT NULL AND value<>'null'::jsonb
    AND expected_revision IS NULL AND token ? 'miniature' THEN
  RETURN jsonb_build_object('ok',true,'skipped',true,'revision',st.revision);
 END IF;
 IF value IS NULL OR value='null'::jsonb THEN
  clean_value:=NULL;
 ELSE
  IF jsonb_typeof(value) IS DISTINCT FROM 'object' OR pg_column_size(value)>4000000 THEN
   RETURN jsonb_build_object('error','The miniature appearance is too large or invalid.');
  END IF;
  IF (SELECT count(*) FROM jsonb_object_keys(value))>20
    OR EXISTS (SELECT 1 FROM jsonb_object_keys(value) AS keys(key) WHERE keys.key NOT IN (
      'version','assetRef','enabled','scale','scaleMode','facing','rotation','base','paint','stlTarget',
      'edgeStyle','edgeSmoothing','edgeSensitivity','edgeWidth','edgeColor','sculptShade','doubleSided','forceOpaque','finishes'
    ))
    OR value->>'version' IS DISTINCT FROM '1'
    OR jsonb_typeof(value->'enabled') IS DISTINCT FROM 'boolean'
    OR jsonb_typeof(value->'assetRef') IS DISTINCT FROM 'string'
    OR value->>'assetRef' !~ '^[a-f0-9]{64}$'
    OR NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id='battlemap-miniatures' AND o.name=value->>'assetRef')
    OR NOT (battlemap_room.miniature_access(ticket,requested_scene,NULL,value->>'assetRef','download')
      OR (viewer_role='gm' AND battlemap_room.miniature_access(ticket,requested_scene,
        battlemap_room_miniature_appearance.object_id,value->>'assetRef','upload'))
      OR EXISTS (SELECT 1 FROM battlemap_room.miniature_uploads u
        WHERE u.scene_id=requested_scene AND u.object_id=battlemap_room_miniature_appearance.object_id AND u.profile=actor
          AND u.asset_ref=value->>'assetRef')) THEN
   RETURN jsonb_build_object('error','The miniature appearance or model is unavailable.');
  END IF;
  clean_value:=value;
 END IF;

 updated_token:=jsonb_set(token,'{miniature}',coalesce(clean_value,'null'::jsonb),true);
 PERFORM set_config('battlemap.encounter_scope',st.event_scope::text,true);
 PERFORM set_config('battlemap.explicit_delta','yes',true);
 UPDATE battlemap_room.encounters
 SET scene=jsonb_set(st.scene,array['tokens',(
   SELECT (ord-1)::text FROM jsonb_array_elements(st.scene->'tokens') WITH ORDINALITY q(t,ord)
   WHERE t->>'roomId'=battlemap_room_miniature_appearance.object_id LIMIT 1
 )],updated_token,true),revision=revision+1
 WHERE scene_id=requested_scene;
 PERFORM set_config('battlemap.explicit_delta','no',true);
 IF pg_column_size(updated_token)>110000 THEN
  PERFORM battlemap_room.emit('reset',jsonb_build_object('revision',st.revision+1));
 ELSE
  PERFORM battlemap_room.emit('delta',jsonb_build_object('revision',st.revision+1,'changes',jsonb_build_array(
  jsonb_build_object('bucket','tokens','id',battlemap_room_miniature_appearance.object_id,'item',updated_token)
  )));
 END IF;
 RETURN jsonb_build_object('ok',true,'revision',st.revision+1);
END;
$function$;
REVOKE ALL ON FUNCTION public.battlemap_room_miniature_appearance(uuid,text,text,jsonb,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.battlemap_room_miniature_appearance(uuid,text,text,jsonb,bigint) TO anon,authenticated;
