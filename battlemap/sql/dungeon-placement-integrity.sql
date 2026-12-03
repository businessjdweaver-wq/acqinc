-- GM-only read-only diagnostic for explicit dungeon run IDs.
CREATE OR REPLACE FUNCTION public.battlemap_room_dungeon_integrity(ticket uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE active_id text; run_key text; live_scene jsonb; live_revision bigint; result jsonb;
BEGIN
 IF battlemap_room.scene_viewer(ticket,NULL) IS DISTINCT FROM 'gm' THEN
   RAISE EXCEPTION 'Sign in as GM.' USING ERRCODE='42501';
 END IF;
 SELECT active_scene_id INTO active_id FROM battlemap_room.scene_lifecycle WHERE singleton;
 SELECT scene->>'dungeonRunId' INTO run_key FROM battlemap_room.saved_scene_records WHERE scene_id=active_id;
 IF nullif(run_key,'') IS NULL THEN RETURN jsonb_build_object('supported',false,'message','Active scene has no explicit dungeon run ID.'); END IF;
 SELECT scene,revision INTO live_scene,live_revision FROM battlemap_room.encounters WHERE scene_id=active_id AND NOT test_preview;
 WITH placements AS (
 SELECT t, battlemap_room.dungeon_character_id(t) identity
 FROM jsonb_array_elements(coalesce(live_scene->'tokens','[]')) t
 WHERE t->>'type'='standee' AND EXISTS (SELECT 1 FROM battlemap_room.controllers c JOIN battlemap_room.profiles p ON p.name=c.profile AND p.approved WHERE c.standee_id=t->>'roomId')
 ), report AS (
 SELECT coalesce(p.identity,a.character_id) identity,
 coalesce(p.t->>'displayName',p.t->>'name',a.character_id) name,
 a.scene_id registered_scene, a.placement_id registered_placement,
 p.t->>'roomId' placement,
 p.t->>'hp' hp,
 CASE WHEN p.t IS NULL THEN CASE WHEN a.scene_id=active_id THEN 'missing' ELSE 'elsewhere' END
 WHEN a.character_id IS NULL THEN CASE WHEN p.t->'dungeonInactive'='true'::jsonb THEN 'unregistered_inactive' ELSE 'unregistered_active' END
 WHEN a.scene_id=active_id AND a.placement_id=p.t->>'roomId' THEN CASE WHEN p.t->'dungeonInactive'='true'::jsonb THEN 'inactive_conflict' ELSE 'ok' END
 WHEN p.t->'dungeonInactive'='true'::jsonb THEN 'elsewhere' ELSE 'active_conflict' END status
 FROM placements p FULL JOIN (SELECT * FROM battlemap_room.dungeon_character_state WHERE run_id=run_key) a ON a.character_id=p.identity
 )
 SELECT coalesce(jsonb_agg(to_jsonb(report) ORDER BY name),'[]') INTO result FROM report;
 RETURN jsonb_build_object('supported',true,'activeSceneId',active_id,'revision',live_revision,'characters',result);
END $$;
REVOKE ALL ON FUNCTION public.battlemap_room_dungeon_integrity(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.battlemap_room_dungeon_integrity(uuid) TO anon,authenticated;
