-- Explicit GM recovery of registered but inactive placements in the live scene.
CREATE OR REPLACE FUNCTION public.battlemap_room_dungeon_recover(ticket uuid, expected_scene text, expected_revision bigint, selected_ids text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE active_id text; run_key text; live battlemap_room.encounters%ROWTYPE; saved jsonb; chosen_id text; actor battlemap_room.dungeon_character_state%ROWTYPE; next_tokens jsonb;
BEGIN
 IF battlemap_room.scene_viewer(ticket,NULL) IS DISTINCT FROM 'gm' THEN RAISE EXCEPTION 'Sign in as GM.' USING ERRCODE='42501'; END IF;
 IF coalesce(cardinality(selected_ids),0) NOT BETWEEN 1 AND 100 OR cardinality(selected_ids)<>(SELECT count(DISTINCT id) FROM unnest(selected_ids) id) THEN RAISE EXCEPTION 'Select distinct characters.'; END IF;
 SELECT active_scene_id INTO active_id FROM battlemap_room.scene_lifecycle WHERE singleton FOR UPDATE;
 IF active_id IS DISTINCT FROM expected_scene THEN RAISE EXCEPTION 'Live scene changed.'; END IF;
 PERFORM 1 FROM battlemap_room.gm_workspace WHERE key='battlemap.scenes.v1' FOR UPDATE;
 SELECT scene INTO STRICT saved FROM battlemap_room.saved_scene_records WHERE scene_id=active_id FOR UPDATE;
 run_key:=saved->>'dungeonRunId';
 IF nullif(run_key,'') IS NULL THEN RAISE EXCEPTION 'Explicit dungeon run required.'; END IF;
 SELECT * INTO STRICT live FROM battlemap_room.encounters WHERE scene_id=active_id AND NOT test_preview FOR UPDATE;
 -- The automatic guard would otherwise activate unselected conflicts on the same write.
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(live.scene->'tokens') t JOIN battlemap_room.dungeon_character_state a ON a.run_id=run_key AND a.scene_id=active_id AND a.placement_id=t->>'roomId' WHERE t->'dungeonInactive'='true'::jsonb AND NOT (a.character_id=ANY(selected_ids))) THEN RAISE EXCEPTION 'Select all inactive registered placements in this scene.'; END IF;
 IF live.revision IS DISTINCT FROM expected_revision THEN RAISE EXCEPTION 'Scene changed; check integrity again.'; END IF;
 FOREACH chosen_id IN ARRAY selected_ids LOOP
 SELECT * INTO STRICT actor FROM battlemap_room.dungeon_character_state WHERE run_id=run_key AND character_id=chosen_id AND scene_id=active_id FOR UPDATE;
 IF (SELECT count(*) FROM jsonb_array_elements(live.scene->'tokens') t WHERE t->>'type'='standee' AND battlemap_room.dungeon_character_id(t)=chosen_id)<>1 OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(live.scene->'tokens') t WHERE t->>'roomId'=actor.placement_id AND battlemap_room.dungeon_character_id(t)=chosen_id AND t->'dungeonInactive'='true'::jsonb AND EXISTS(SELECT 1 FROM battlemap_room.controllers c JOIN battlemap_room.profiles p ON p.name=c.profile AND p.approved WHERE c.standee_id=actor.placement_id)) THEN RAISE EXCEPTION 'Placement is not eligible for recovery.'; END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(saved->'map'->'tokens') t WHERE t->>'type'='standee' AND battlemap_room.dungeon_character_id(t)=chosen_id AND t->>'roomId'=actor.placement_id)<>1 THEN RAISE EXCEPTION 'Saved placement missing or duplicated.'; END IF;
 END LOOP;
 SELECT jsonb_agg(CASE WHEN a.character_id IS NOT NULL THEN battlemap_room.dungeon_set_placement_active(t,true) ELSE t END ORDER BY ord) INTO next_tokens FROM jsonb_array_elements(live.scene->'tokens') WITH ORDINALITY x(t,ord) LEFT JOIN battlemap_room.dungeon_character_state a ON a.run_id=run_key AND a.character_id=ANY(selected_ids) AND a.placement_id=t->>'roomId';
 UPDATE battlemap_room.encounters SET scene=jsonb_set(scene,'{tokens}',next_tokens),revision=revision+1 WHERE scene_id=active_id;
 SELECT jsonb_agg(CASE WHEN a.character_id IS NOT NULL THEN battlemap_room.dungeon_set_placement_active(t,true) ELSE t END ORDER BY ord) INTO next_tokens FROM jsonb_array_elements(saved->'map'->'tokens') WITH ORDINALITY x(t,ord) LEFT JOIN battlemap_room.dungeon_character_state a ON a.run_id=run_key AND a.character_id=ANY(selected_ids) AND a.placement_id=t->>'roomId';
 UPDATE battlemap_room.saved_scene_records SET scene=jsonb_set(scene,'{map,tokens}',next_tokens),revision=revision+1,updated_at=now() WHERE scene_id=active_id;
 UPDATE battlemap_room.gm_workspace SET version=version+1 WHERE key='battlemap.scenes.v1';
 RAISE LOG 'Battlemap GM recovered % placements in scene %',cardinality(selected_ids),active_id;
 RETURN jsonb_build_object('recovered',cardinality(selected_ids));
END $$;
REVOKE ALL ON FUNCTION public.battlemap_room_dungeon_recover(uuid,text,bigint,text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.battlemap_room_dungeon_recover(uuid,text,bigint,text[]) TO anon,authenticated;
