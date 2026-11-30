-- Select using the live encounter, then validate the selection again under lock.
CREATE FUNCTION public.battlemap_room_dungeon_activate(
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
  arrival jsonb;
  legacy_members text[];
  selected jsonb;
  remaining jsonb;
  arrivals jsonb;
  result jsonb;
  standee jsonb;
  footprint numeric;
  px numeric;
  py numeric;
  pz numeric;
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

  SELECT route->'entry' INTO arrival FROM jsonb_array_elements(coalesce(source_record->'dungeonRoutes','[]')) route
    WHERE route->>'sceneId'=destination_id LIMIT 1;
  IF arrival IS NULL AND ((source_record->>'dungeonRunId' IS NOT NULL AND
    source_record->>'dungeonRunId'=destination_record->>'dungeonRunId') OR destination_id=ANY(legacy_members)) THEN
    arrival:=destination_record->'dungeonArrival';
    IF arrival IS NULL THEN
      SELECT route->'entry' INTO arrival FROM jsonb_array_elements(catalog) item
        CROSS JOIN LATERAL jsonb_array_elements(coalesce(item->'dungeonRoutes','[]')) route
        WHERE (item->>'dungeonRunId'=destination_record->>'dungeonRunId' OR item->>'id'=ANY(legacy_members))
          AND route->>'sceneId'=destination_id LIMIT 1;
    END IF;
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object('id',t->>'roomId','name',coalesce(t->>'displayName',t->>'name','Character')) ORDER BY ord),'[]')
  INTO eligible FROM jsonb_array_elements(coalesce(source.scene->'tokens','[]')) WITH ORDINALITY AS entry(t,ord)
  WHERE arrival IS NOT NULL AND t->>'type'='standee' AND EXISTS (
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
  arrivals:=destination.scene->'tokens';
  IF cardinality(selected_ids)>0 THEN
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(arrivals) t WHERE t->>'roomId'=ANY(selected_ids))
      OR EXISTS (SELECT 1 FROM battlemap_room.standee_combat WHERE scene_id=destination_id AND standee_id=ANY(selected_ids)) THEN
      RAISE EXCEPTION 'A selected character already has a standee or combat record at the destination.';
    END IF;
    SELECT jsonb_agg(t ORDER BY ord) INTO selected FROM jsonb_array_elements(source.scene->'tokens') WITH ORDINALITY AS entry(t,ord)
      WHERE t->>'roomId'=ANY(selected_ids);
    pz:=(arrival->>'z')::numeric;
    IF pz IS NULL OR pz<0 OR pz::text IN ('NaN','Infinity','-Infinity') THEN
      RAISE EXCEPTION 'The destination entry elevation is invalid.';
    END IF;
    FOR standee IN SELECT value FROM jsonb_array_elements(selected) LOOP
      footprint:=(standee->>'size')::numeric;
      SELECT point.x,point.y INTO px,py
      FROM generate_series(-12,12) dx CROSS JOIN generate_series(-12,12) dy
      CROSS JOIN LATERAL (SELECT (arrival->>'x')::numeric+dx/2.0 AS x,(arrival->>'y')::numeric+dy/2.0 AS y) point
      WHERE battlemap_room.move_floor_contains(destination.scene,point.x,point.y,footprint)
        AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(arrivals) t
          WHERE abs((t->>'z')::numeric-pz)<1
            AND point.x<(t->>'x')::numeric+(t->>'size')::numeric AND point.x+footprint>(t->>'x')::numeric
            AND point.y<(t->>'y')::numeric+(t->>'size')::numeric AND point.y+footprint>(t->>'y')::numeric)
      ORDER BY dx*dx+dy*dy,dx,dy LIMIT 1;
      IF NOT FOUND THEN RAISE EXCEPTION 'There is not enough room near the destination entry.'; END IF;
      arrivals:=arrivals||jsonb_build_array(standee||jsonb_build_object('x',px,'y',py,'z',pz));
    END LOOP;
    SELECT coalesce(jsonb_agg(t ORDER BY ord),'[]') INTO remaining FROM jsonb_array_elements(source.scene->'tokens')
      WITH ORDINALITY AS entry(t,ord) WHERE NOT (t->>'roomId'=ANY(selected_ids));
    UPDATE battlemap_room.standee_combat SET scene_id=destination_id WHERE scene_id=source_id AND standee_id=ANY(selected_ids);
    UPDATE battlemap_room.encounters SET scene=jsonb_set(scene,'{tokens}',remaining),revision=revision+1 WHERE scene_id=source_id;
    UPDATE battlemap_room.encounters SET scene=jsonb_set(scene,'{tokens}',arrivals),revision=revision+1 WHERE scene_id=destination_id;
  END IF;

  IF cardinality(selected_ids)>0 OR destination_record->'published' IS DISTINCT FROM 'true'::jsonb THEN
    SELECT jsonb_agg(CASE
      WHEN item->>'id'=destination_id THEN jsonb_set(
        CASE WHEN cardinality(selected_ids)>0 THEN jsonb_set(item,'{map,tokens}',arrivals) ELSE item END,'{published}','true')
      WHEN item->>'id'=source_id AND cardinality(selected_ids)>0 THEN jsonb_set(item,'{map,tokens}',remaining)
      ELSE item END ORDER BY ord) INTO catalog FROM jsonb_array_elements(catalog) WITH ORDINALITY AS items(item,ord);
    UPDATE battlemap_room.gm_workspace SET value=catalog,version=version+1 WHERE key='battlemap.scenes.v1';
  END IF;
  result:=public.battlemap_scene_manage(ticket,destination_id,'activate',NULL);
  IF result ? 'error' THEN RAISE EXCEPTION '%',result->>'error'; END IF;
  RETURN jsonb_build_object('sceneId',destination_id,'moved',cardinality(selected_ids));
END;
$$;
REVOKE ALL ON FUNCTION public.battlemap_room_dungeon_activate(uuid,text,text[],text,bigint,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.battlemap_room_dungeon_activate(uuid,text,text[],text,bigint,boolean) TO anon,authenticated;
