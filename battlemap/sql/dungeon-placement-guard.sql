-- Draft: validate in staging before production deployment.
-- Registered placements are authoritative; unregistered standees remain untouched.
CREATE OR REPLACE FUNCTION battlemap_room.guard_dungeon_placement_flags()
RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
DECLARE run_key text; tokens jsonb; corrected jsonb; path text[];
BEGIN
 IF TG_TABLE_NAME='encounters' THEN
   IF NEW.test_preview THEN RETURN NEW; END IF;
   SELECT scene->>'dungeonRunId' INTO run_key FROM battlemap_room.saved_scene_records WHERE scene_id=NEW.scene_id;
   path:=ARRAY['tokens'];
 ELSE
   run_key:=NEW.scene->>'dungeonRunId';
   path:=ARRAY['map','tokens'];
 END IF;
 IF nullif(run_key,'') IS NULL THEN RETURN NEW; END IF;
 -- Skip writes that do not change token data (terrain, areas, etc.).
 IF TG_OP='UPDATE' THEN
   IF NEW.scene #> path IS NOT DISTINCT FROM OLD.scene #> path THEN RETURN NEW; END IF;
 END IF;
 tokens:=NEW.scene #> path;
 IF jsonb_typeof(tokens) IS DISTINCT FROM 'array' THEN RETURN NEW; END IF;
 SELECT coalesce(jsonb_agg(CASE WHEN a.character_id IS NOT NULL THEN
   battlemap_room.dungeon_set_placement_active(t,a.scene_id=NEW.scene_id AND a.placement_id=t->>'roomId')
   ELSE t END ORDER BY ord),'[]'::jsonb)
 INTO corrected
 FROM jsonb_array_elements(tokens) WITH ORDINALITY x(t,ord)
 LEFT JOIN battlemap_room.dungeon_character_state a
 ON a.run_id=run_key AND t->>'type'='standee' AND a.character_id=battlemap_room.dungeon_character_id(t);
 IF corrected IS DISTINCT FROM tokens THEN
   -- Explicit patch RPC emits its original input, not the trigger-corrected row.
   -- Reject conflicting patches rather than broadcasting an inconsistent delta.
   IF TG_TABLE_NAME='encounters' AND current_setting('battlemap.explicit_delta',true)='yes' THEN
     RAISE EXCEPTION 'Dungeon placement changed. Refresh the scene before retrying.' USING ERRCODE='40001';
   END IF;
   RAISE LOG 'Battlemap corrected dungeon placement flags in scene %',NEW.scene_id;
   NEW.scene:=jsonb_set(NEW.scene,path,corrected);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION battlemap_room.guard_dungeon_placement_flags() FROM PUBLIC;
CREATE TRIGGER guard_dungeon_placement_flags BEFORE INSERT OR UPDATE OF scene ON battlemap_room.encounters
FOR EACH ROW EXECUTE FUNCTION battlemap_room.guard_dungeon_placement_flags();
CREATE TRIGGER guard_dungeon_placement_flags BEFORE INSERT OR UPDATE OF scene ON battlemap_room.saved_scene_records
FOR EACH ROW EXECUTE FUNCTION battlemap_room.guard_dungeon_placement_flags();
