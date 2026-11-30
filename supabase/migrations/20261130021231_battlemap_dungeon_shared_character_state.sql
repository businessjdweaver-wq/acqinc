CREATE TABLE battlemap_room.dungeon_character_state (
  run_id text NOT NULL,
  character_id text NOT NULL,
  scene_id text NOT NULL,
  placement_id text NOT NULL,
  stats jsonb NOT NULL,
  combat jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (run_id, character_id),
  UNIQUE (scene_id, placement_id)
);
ALTER TABLE battlemap_room.dungeon_character_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON battlemap_room.dungeon_character_state FROM PUBLIC, anon, authenticated;

CREATE FUNCTION battlemap_room.dungeon_character_id(standee jsonb)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
  SELECT coalesce(nullif(standee->>'characterRoomId',''),standee->>'roomId')
$$;

CREATE FUNCTION battlemap_room.dungeon_stat_keys()
RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
  SELECT ARRAY['hp','maxHp','tempHp','woundSeverity','conditions','resources','ac','saveDc']
$$;

CREATE FUNCTION battlemap_room.dungeon_stats(standee jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
  SELECT coalesce(jsonb_object_agg(key,value),'{}')
  FROM jsonb_each(standee) WHERE key=ANY(battlemap_room.dungeon_stat_keys())
$$;

-- Only the current placement can write back to the shared character.
CREATE FUNCTION battlemap_room.capture_dungeon_character_stats()
RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
  UPDATE battlemap_room.dungeon_character_state AS actor
  SET stats=battlemap_room.dungeon_stats(standee)
  FROM jsonb_array_elements(coalesce(NEW.scene->'tokens','[]')) standee
  WHERE actor.scene_id=NEW.scene_id AND actor.placement_id=standee->>'roomId'
    AND standee->'dungeonInactive' IS DISTINCT FROM 'true'::jsonb
    AND actor.stats IS DISTINCT FROM battlemap_room.dungeon_stats(standee);
  RETURN NEW;
END;
$$;
CREATE TRIGGER capture_dungeon_character_stats AFTER UPDATE OF scene ON battlemap_room.encounters
FOR EACH ROW WHEN (OLD.scene IS DISTINCT FROM NEW.scene)
EXECUTE FUNCTION battlemap_room.capture_dungeon_character_stats();

CREATE FUNCTION battlemap_room.capture_dungeon_character_combat()
RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
  UPDATE battlemap_room.dungeon_character_state
  SET combat=NEW.details
  WHERE scene_id=NEW.scene_id AND placement_id=NEW.standee_id AND combat IS DISTINCT FROM NEW.details;
  RETURN NEW;
END;
$$;
CREATE TRIGGER capture_dungeon_character_combat AFTER INSERT OR UPDATE OF details ON battlemap_room.standee_combat
FOR EACH ROW EXECUTE FUNCTION battlemap_room.capture_dungeon_character_combat();

CREATE FUNCTION battlemap_room.dungeon_set_placement_active(standee jsonb, enabled boolean)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
  SELECT CASE
    WHEN enabled AND standee->'dungeonInactive'='true'::jsonb THEN
      (standee-ARRAY['dungeonInactive','dungeonPresetIncognito','incognito']) ||
        CASE WHEN standee ? 'dungeonPresetIncognito' THEN jsonb_build_object('incognito',standee->'dungeonPresetIncognito') ELSE '{}' END
    WHEN NOT enabled AND standee->'dungeonInactive' IS DISTINCT FROM 'true'::jsonb THEN
      standee || jsonb_build_object('dungeonInactive',true,'incognito',true) ||
        CASE WHEN standee ? 'incognito' THEN jsonb_build_object('dungeonPresetIncognito',standee->'incognito') ELSE '{}' END
    ELSE standee
  END
$$;

-- Select using the live encounter, then validate the selection again under lock.
CREATE OR REPLACE FUNCTION public.battlemap_room_dungeon_activate(
  ticket uuid, destination_id text, selected_ids text[] DEFAULT NULL,
  expected_source text DEFAULT NULL, expected_revision bigint DEFAULT NULL,
  publish_destination boolean DEFAULT false
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  source_id text;
  source battlemap_room.encounters%ROWTYPE;
  destination battlemap_room.encounters%ROWTYPE;
  catalog jsonb;
  source_record jsonb;
  destination_record jsonb;
  eligible jsonb;
  legacy_members text[];
  run_key text;
  destination_tokens jsonb;
  source_tokens jsonb;
  result jsonb;
  standee jsonb;
  preset jsonb;
  match_count integer;
  actor_key text;
  actor battlemap_room.dungeon_character_state%ROWTYPE;
  private_details jsonb;
BEGIN
  IF battlemap_room.scene_viewer(ticket,NULL) IS DISTINCT FROM 'gm' THEN
    RAISE EXCEPTION 'Sign in as GM to activate a dungeon map.' USING ERRCODE='42501';
  END IF;
  SELECT active_scene_id INTO source_id FROM battlemap_room.scene_lifecycle WHERE singleton FOR UPDATE;
  SELECT value INTO catalog FROM battlemap_room.gm_workspace WHERE key='battlemap.scenes.v1' FOR UPDATE;
  SELECT item INTO source_record FROM jsonb_array_elements(catalog) item WHERE item->>'id'=source_id;
  SELECT item INTO destination_record FROM jsonb_array_elements(catalog) item WHERE item->>'id'=destination_id;
  IF destination_record IS NULL OR destination_record->'archived'='true'::jsonb OR destination_id=source_id THEN
    RAISE EXCEPTION 'Choose a different available dungeon map.';
  END IF;
  SELECT * INTO source FROM battlemap_room.encounters WHERE scene_id=source_id FOR UPDATE;

  -- Older imports lack a run ID, so use their connected saved map IDs.
  IF source_record->>'dungeonRunId' IS NULL AND destination_record->>'dungeonRunId' IS NULL
    AND source_record->>'folder'=destination_record->>'folder' THEN
    WITH RECURSIVE maps AS (
      SELECT item->>'id' AS id, item->'dungeonRoutes' AS routes
      FROM jsonb_array_elements(catalog) item
      WHERE item->>'dungeonRunId' IS NULL AND item->>'folder'=source_record->>'folder'
        AND jsonb_typeof(item->'dungeonRoutes')='array'
    ), edges AS (
      SELECT maps.id AS a, target.id AS b FROM maps
      CROSS JOIN LATERAL jsonb_array_elements(maps.routes) route
      JOIN maps target ON target.id=route->>'sceneId'
    ), reachable(id) AS (
      SELECT source_id
      UNION
      SELECT CASE WHEN edges.a=r.id THEN edges.b ELSE edges.a END
      FROM reachable r JOIN edges ON r.id IN (edges.a,edges.b)
    )
    SELECT array_agg(id) INTO legacy_members FROM reachable;
  END IF;

  IF source_record->>'dungeonRunId' IS NOT NULL AND source_record->>'dungeonRunId'=destination_record->>'dungeonRunId' THEN
    run_key:=source_record->>'dungeonRunId';
  ELSIF destination_id=ANY(legacy_members) THEN
    SELECT 'legacy:'||min(id) INTO run_key FROM unnest(legacy_members) AS ids(id);
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object('id',t->>'roomId','name',coalesce(t->>'displayName',t->>'name','Character')) ORDER BY ord),'[]')
  INTO eligible FROM jsonb_array_elements(coalesce(source.scene->'tokens','[]')) WITH ORDINALITY AS entry(t,ord)
  WHERE run_key IS NOT NULL AND t->>'type'='standee' AND t->'dungeonInactive' IS DISTINCT FROM 'true'::jsonb AND EXISTS (
    SELECT 1 FROM battlemap_room.controllers c JOIN battlemap_room.profiles p ON p.name=c.profile AND p.approved
    WHERE c.standee_id=t->>'roomId'
  );
  IF selected_ids IS NULL THEN
    RETURN jsonb_build_object('sourceId',source_id,'sourceTitle',source.title,'revision',source.revision,'characters',eligible);
  END IF;
  IF source_id IS DISTINCT FROM expected_source OR source.revision IS DISTINCT FROM expected_revision THEN
    RAISE EXCEPTION 'The live scene changed. Review the character list again.' USING ERRCODE='40001';
  END IF;
  IF cardinality(selected_ids)>100 OR cardinality(selected_ids)<>(SELECT count(DISTINCT id) FROM unnest(selected_ids) AS chosen(id))
    OR cardinality(selected_ids)<>(SELECT count(*) FROM jsonb_array_elements(eligible) c WHERE c->>'id'=ANY(selected_ids)) THEN
    RAISE EXCEPTION 'Choose valid, distinct player characters from the live scene.';
  END IF;
  IF destination_record->'published' IS DISTINCT FROM 'true'::jsonb AND publish_destination IS NOT TRUE THEN
    RAISE EXCEPTION 'Confirm publication before activating this map.';
  END IF;

  result:=public.battlemap_scene_test_open(ticket,destination_id);
  IF result ? 'error' THEN RAISE EXCEPTION '%',result->>'error'; END IF;
  SELECT * INTO STRICT destination FROM battlemap_room.encounters e
    WHERE e.scene_id=destination_id AND NOT e.test_preview FOR UPDATE;
  destination_tokens:=destination.scene->'tokens';
  source_tokens:=coalesce(source.scene->'tokens','[]');
  IF cardinality(selected_ids)>0 THEN
    FOR standee IN SELECT t FROM jsonb_array_elements(source_tokens) t WHERE t->>'roomId'=ANY(selected_ids) LOOP
      actor_key:=battlemap_room.dungeon_character_id(standee);
      SELECT count(*) INTO match_count FROM jsonb_array_elements(destination_tokens) t
        WHERE t->>'type'='standee' AND battlemap_room.dungeon_character_id(t)=actor_key;
      IF match_count<>1 THEN
        RAISE EXCEPTION 'Place exactly one linked standee for % on the destination before activating.',
          coalesce(standee->>'displayName',standee->>'name',actor_key);
      END IF;
      SELECT t INTO preset FROM jsonb_array_elements(destination_tokens) t
        WHERE t->>'type'='standee' AND battlemap_room.dungeon_character_id(t)=actor_key;
      IF NOT EXISTS(SELECT 1 FROM battlemap_room.controllers c JOIN battlemap_room.profiles p ON p.name=c.profile AND p.approved
        WHERE c.standee_id=preset->>'roomId') THEN
        RAISE EXCEPTION 'Assign the linked destination standee for % to a player before activating.',
          coalesce(standee->>'displayName',standee->>'name',actor_key);
      END IF;
      SELECT * INTO actor FROM battlemap_room.dungeon_character_state
        WHERE run_id=run_key AND character_id=actor_key FOR UPDATE;
      IF FOUND AND (actor.scene_id<>source_id OR actor.placement_id<>standee->>'roomId') THEN
        RAISE EXCEPTION 'The character already has a different active placement.';
      END IF;
      SELECT details INTO private_details FROM battlemap_room.standee_combat
        WHERE scene_id=source_id AND standee_id=standee->>'roomId';
      INSERT INTO battlemap_room.dungeon_character_state(run_id,character_id,scene_id,placement_id,stats,combat)
      VALUES(run_key,actor_key,destination_id,preset->>'roomId',battlemap_room.dungeon_stats(standee),coalesce(private_details,'{}'))
      ON CONFLICT (run_id,character_id) DO UPDATE SET
        scene_id=EXCLUDED.scene_id, placement_id=EXCLUDED.placement_id
      RETURNING * INTO actor;
      INSERT INTO battlemap_room.standee_combat(scene_id,standee_id,details)
      VALUES(destination_id,preset->>'roomId',actor.combat)
      ON CONFLICT(scene_id,standee_id) DO UPDATE SET details=EXCLUDED.details;
      SELECT jsonb_agg(CASE WHEN t->>'roomId'=preset->>'roomId' THEN
        battlemap_room.dungeon_set_placement_active(t,true)-battlemap_room.dungeon_stat_keys() || actor.stats
        ELSE t END ORDER BY ord) INTO destination_tokens
      FROM jsonb_array_elements(destination_tokens) WITH ORDINALITY AS items(t,ord);
    END LOOP;
    SELECT jsonb_agg(CASE WHEN t->>'roomId'=ANY(selected_ids)
      THEN battlemap_room.dungeon_set_placement_active(t,false) ELSE t END ORDER BY ord)
    INTO source_tokens FROM jsonb_array_elements(source_tokens) WITH ORDINALITY AS items(t,ord);
  END IF;

  -- Characters left behind still have their preset on the destination, but are inactive there.
  IF run_key IS NOT NULL THEN
    SELECT coalesce(jsonb_agg(CASE WHEN t->>'type'='standee' AND EXISTS (
      SELECT 1 FROM jsonb_array_elements(source_tokens) s
      JOIN jsonb_array_elements(eligible) c ON c->>'id'=s->>'roomId'
      WHERE NOT (s->>'roomId'=ANY(selected_ids))
        AND battlemap_room.dungeon_character_id(s)=battlemap_room.dungeon_character_id(t)
    ) THEN battlemap_room.dungeon_set_placement_active(t,false) ELSE t END ORDER BY ord),'[]')
    INTO destination_tokens FROM jsonb_array_elements(destination_tokens) WITH ORDINALITY AS items(t,ord);
  END IF;
  IF cardinality(selected_ids)>0 THEN
    UPDATE battlemap_room.encounters SET scene=jsonb_set(scene,'{tokens}',source_tokens),revision=revision+1 WHERE scene_id=source_id;
  END IF;
  IF destination_tokens IS DISTINCT FROM destination.scene->'tokens' THEN
    UPDATE battlemap_room.encounters SET scene=jsonb_set(scene,'{tokens}',destination_tokens),revision=revision+1 WHERE scene_id=destination_id;
  END IF;

  SELECT jsonb_agg(CASE
    WHEN item->>'id'=destination_id THEN jsonb_set(
      jsonb_set(item,'{map,tokens}',destination_tokens),'{published}','true')
    WHEN item->>'id'=source_id AND cardinality(selected_ids)>0 THEN jsonb_set(item,'{map,tokens}',source_tokens)
    ELSE item END ORDER BY ord) INTO catalog FROM jsonb_array_elements(catalog) WITH ORDINALITY AS items(item,ord);
  IF legacy_members IS NOT NULL AND run_key IS NOT NULL THEN
    SELECT jsonb_agg(CASE WHEN item->>'id'=ANY(legacy_members) THEN
      item||jsonb_build_object('dungeonRunId',run_key) ELSE item END ORDER BY ord)
    INTO catalog FROM jsonb_array_elements(catalog) WITH ORDINALITY AS items(item,ord);
  END IF;
  UPDATE battlemap_room.gm_workspace SET value=catalog,version=version+1 WHERE key='battlemap.scenes.v1';
  result:=public.battlemap_scene_manage(ticket,destination_id,'activate',NULL);
  IF result ? 'error' THEN RAISE EXCEPTION '%',result->>'error'; END IF;
  RETURN jsonb_build_object('sceneId',destination_id,'moved',cardinality(selected_ids));
END;
$$;
REVOKE ALL ON FUNCTION public.battlemap_room_dungeon_activate(uuid,text,text[],text,bigint,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.battlemap_room_dungeon_activate(uuid,text,text[],text,bigint,boolean) TO anon,authenticated;
