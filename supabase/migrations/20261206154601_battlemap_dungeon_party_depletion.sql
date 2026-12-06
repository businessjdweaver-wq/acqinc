-- Place a new PC into a live dungeon run with full or party-average depletion.
-- All reads and writes happen under the scene/workspace locks in one transaction.
CREATE OR REPLACE FUNCTION public.battlemap_room_dungeon_entry(
  ticket uuid, requested_scene text, target_standee_id text, template_standee_id text,
  mode text, expected_revision bigint
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  source_id text;
  run_key text;
  legacy_members text[];
  catalog jsonb;
  scene_record jsonb;
  live battlemap_room.encounters%ROWTYPE;
  next_tokens jsonb;
  target jsonb;
  party_token jsonb;
  party_combat jsonb;
  target_combat jsonb;
  target_resources jsonb;
  next_resources jsonb;
  resource jsonb;
  hp_max numeric;
  hp_current numeric;
  spent_sum numeric;
  rate_count integer;
  party_rate_sum numeric := 0;
  party_count integer := 0;
  depletion numeric := 0;
  eligible_count integer;
  current_value numeric;
  max_value numeric;
  character_key text;
  result_token jsonb;
BEGIN
  IF battlemap_room.scene_viewer(ticket,NULL) IS DISTINCT FROM 'gm' THEN
    RAISE EXCEPTION 'Sign in as GM to set a dungeon character’s entry state.' USING ERRCODE='42501';
  END IF;
  IF mode NOT IN ('full','average') THEN
    RAISE EXCEPTION 'Choose full resources or the party average.';
  END IF;

  SELECT active_scene_id INTO source_id
    FROM battlemap_room.scene_lifecycle WHERE singleton FOR UPDATE;
  IF source_id IS DISTINCT FROM requested_scene THEN
    RAISE EXCEPTION 'The active dungeon scene changed. Try again.' USING ERRCODE='40001';
  END IF;
  SELECT value INTO catalog FROM battlemap_room.gm_workspace
    WHERE key='battlemap.scenes.v1' FOR UPDATE;
  SELECT item INTO scene_record FROM jsonb_array_elements(coalesce(catalog,'[]'::jsonb)) item
    WHERE item->>'id'=requested_scene;
  IF scene_record IS NULL THEN RAISE EXCEPTION 'This dungeon scene is unavailable.'; END IF;

  IF scene_record->>'dungeonRunId' IS NOT NULL THEN
    run_key:=scene_record->>'dungeonRunId';
  ELSE
    WITH RECURSIVE maps AS (
      SELECT item->>'id' AS id,item->'dungeonRoutes' AS routes
      FROM jsonb_array_elements(coalesce(catalog,'[]'::jsonb)) item
      WHERE item->>'dungeonRunId' IS NULL AND item->>'folder'=scene_record->>'folder'
        AND jsonb_typeof(item->'dungeonRoutes')='array'
    ), edges AS (
      SELECT maps.id AS a,target.id AS b FROM maps
      CROSS JOIN LATERAL jsonb_array_elements(maps.routes) route
      JOIN maps target ON target.id=route->>'sceneId'
    ), reachable(id) AS (
      SELECT requested_scene
      UNION
      SELECT CASE WHEN edges.a=r.id THEN edges.b ELSE edges.a END
      FROM reachable r JOIN edges ON r.id IN (edges.a,edges.b)
    ) SELECT array_agg(id) INTO legacy_members FROM reachable;
    IF requested_scene=ANY(legacy_members) AND cardinality(legacy_members)>1 THEN
      SELECT 'legacy:'||min(member_id) INTO run_key FROM unnest(legacy_members) AS members(member_id);
    END IF;
  END IF;
  IF run_key IS NULL THEN RAISE EXCEPTION 'This scene is not part of a dungeon run.'; END IF;

  SELECT * INTO live FROM battlemap_room.encounters WHERE scene_id=requested_scene FOR UPDATE;
  IF live.scene IS NULL THEN RAISE EXCEPTION 'This dungeon scene is unavailable.'; END IF;
  IF live.revision IS DISTINCT FROM expected_revision THEN
    RAISE EXCEPTION 'The scene changed. Try again.' USING ERRCODE='40001';
  END IF;
  SELECT token INTO target FROM jsonb_array_elements(coalesce(live.scene->'tokens','[]'::jsonb)) token
    WHERE token->>'roomId'=target_standee_id AND token->>'type'='standee';
  IF target IS NULL THEN RAISE EXCEPTION 'Place the new character on the active map first.'; END IF;
  IF coalesce(target->>'baseRole',target->>'role','')<>'pc' AND NOT EXISTS (
    SELECT 1 FROM battlemap_room.controllers c WHERE c.standee_id=target_standee_id
  ) THEN RAISE EXCEPTION 'Choose a player-character standee.'; END IF;
  character_key:=battlemap_room.dungeon_character_id(target);
  IF EXISTS (SELECT 1 FROM battlemap_room.dungeon_character_state state
    WHERE state.run_id=run_key AND state.character_id=character_key) THEN
    RAISE EXCEPTION 'This character already has saved progress in the dungeon run. Use its existing placement.';
  END IF;

  IF mode='average' THEN
    FOR party_token IN
      SELECT token FROM jsonb_array_elements(coalesce(live.scene->'tokens','[]'::jsonb)) token
      WHERE token->>'type'='standee' AND token->>'roomId'<>target_standee_id
        AND token->'dungeonInactive' IS DISTINCT FROM 'true'::jsonb
        AND token->>'incognito' IS DISTINCT FROM 'true'
        AND (coalesce(token->>'baseRole',token->>'role','')='pc' OR EXISTS (
          SELECT 1 FROM battlemap_room.controllers owner WHERE owner.standee_id=token->>'roomId'))
        AND NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(coalesce(token->'conditions','[]'::jsonb)) condition
          WHERE condition#>>'{}' IN ('obscured','invisible','dead','unconscious')
        )
        AND EXISTS (SELECT 1 FROM battlemap_room.controllers c WHERE c.standee_id=token->>'roomId')
    LOOP
      spent_sum:=0;rate_count:=0;
      IF coalesce(party_token->>'maxHp','') ~ '^[0-9]+([.][0-9]+)?$'
        AND coalesce(party_token->>'hp','') ~ '^-?[0-9]+([.][0-9]+)?$' THEN
        hp_max:=(party_token->>'maxHp')::numeric;hp_current:=(party_token->>'hp')::numeric;
        IF hp_max>0 THEN
          spent_sum:=spent_sum+greatest(0,hp_max-least(hp_max,greatest(0,hp_current)))/hp_max;
          rate_count:=rate_count+1;
        END IF;
      END IF;
      SELECT coalesce(details->'resources','[]'::jsonb) INTO party_combat
        FROM battlemap_room.standee_combat
        WHERE scene_id=requested_scene AND standee_id=party_token->>'roomId';
      FOR resource IN SELECT value FROM jsonb_array_elements(coalesce(party_combat,'[]'::jsonb)) value LOOP
        IF coalesce(resource->>'max','') ~ '^[0-9]+([.][0-9]+)?$'
          AND coalesce(resource->>'current','') ~ '^-?[0-9]+([.][0-9]+)?$' THEN
          max_value:=(resource->>'max')::numeric;current_value:=(resource->>'current')::numeric;
          IF max_value>0 THEN
            spent_sum:=spent_sum+greatest(0,max_value-least(max_value,greatest(0,current_value)))/max_value;
            rate_count:=rate_count+1;
          END IF;
        END IF;
      END LOOP;
      IF rate_count>0 THEN
        party_rate_sum:=party_rate_sum+spent_sum/rate_count;
        party_count:=party_count+1;
      END IF;
    END LOOP;
    IF party_count>0 THEN depletion:=party_rate_sum/party_count; END IF;
  END IF;

  SELECT coalesce(sc.details,'{}'::jsonb) INTO target_combat
    FROM battlemap_room.standee_combat sc
    WHERE sc.scene_id=requested_scene AND sc.standee_id=target_standee_id;
  IF target_combat IS NULL OR target_combat->'resources' IS NULL THEN
    SELECT coalesce(details,'{}'::jsonb) INTO target_combat
      FROM battlemap_room.standee_combat
      WHERE standee_id=template_standee_id
      ORDER BY (scene_id=requested_scene) DESC LIMIT 1;
  END IF;
  IF (target_combat IS NULL OR target_combat->'resources' IS NULL) AND template_standee_id IS NOT NULL THEN
    SELECT combat INTO target_combat FROM battlemap_room.dungeon_character_state
      WHERE run_id=run_key AND character_id=template_standee_id;
  END IF;
  target_combat:=coalesce(target_combat,'{}'::jsonb);
  target_resources:=coalesce(target_combat->'resources',target->'resources','[]'::jsonb);
  SELECT count(*) INTO eligible_count FROM jsonb_array_elements(target_resources);
  SELECT coalesce(jsonb_agg(CASE
    WHEN jsonb_typeof(resource->'max')='number' AND (resource->>'max')::numeric>=0 THEN
      jsonb_set(resource,'{current}',to_jsonb(greatest(0,(resource->>'max')::numeric-round((resource->>'max')::numeric*depletion))))
    ELSE resource END ORDER BY ord),'[]'::jsonb)
    INTO next_resources FROM jsonb_array_elements(target_resources) WITH ORDINALITY AS items(resource,ord);
  IF mode='full' THEN
    SELECT coalesce(jsonb_agg(CASE
      WHEN jsonb_typeof(resource->'max')='number' THEN jsonb_set(resource,'{current}',resource->'max')
      ELSE resource END ORDER BY ord),'[]'::jsonb)
      INTO next_resources FROM jsonb_array_elements(target_resources) WITH ORDINALITY AS items(resource,ord);
  END IF;

  IF coalesce(target->>'maxHp','') ~ '^[0-9]+([.][0-9]+)?$' THEN
    hp_max:=(target->>'maxHp')::numeric;
    hp_current:=CASE WHEN mode='full' THEN hp_max ELSE greatest(0,hp_max-round(hp_max*depletion)) END;
    result_token:=jsonb_set(jsonb_set(target,'{hp}',to_jsonb(hp_current)),'{tempHp}','0'::jsonb);
  ELSE
    result_token:=jsonb_set(target,'{tempHp}','0'::jsonb);
  END IF;
  SELECT coalesce(jsonb_agg(CASE WHEN token->>'roomId'=target_standee_id THEN result_token ELSE token END ORDER BY ord),'[]'::jsonb)
    INTO next_tokens FROM jsonb_array_elements(coalesce(live.scene->'tokens','[]'::jsonb)) WITH ORDINALITY AS items(token,ord);

  UPDATE battlemap_room.encounters SET scene=jsonb_set(scene,'{tokens}',next_tokens),revision=revision+1
    WHERE scene_id=requested_scene RETURNING revision INTO live.revision;
  INSERT INTO battlemap_room.standee_combat(scene_id,standee_id,details)
    VALUES(requested_scene,target_standee_id,target_combat||jsonb_build_object('resources',next_resources))
    ON CONFLICT(scene_id,standee_id) DO UPDATE SET
      details=battlemap_room.standee_combat.details||jsonb_build_object('resources',EXCLUDED.details->'resources');
  INSERT INTO battlemap_room.dungeon_character_state(run_id,character_id,scene_id,placement_id,stats,combat)
    VALUES(run_key,character_key,requested_scene,target_standee_id,
      battlemap_room.dungeon_stats(result_token),target_combat||jsonb_build_object('resources',next_resources));

  SELECT jsonb_agg(CASE WHEN item->>'id'=requested_scene
    THEN jsonb_set(item,'{map,tokens}',next_tokens,true) ELSE item END ORDER BY ord)
    INTO catalog FROM jsonb_array_elements(coalesce(catalog,'[]'::jsonb)) WITH ORDINALITY AS entries(item,ord);
  UPDATE battlemap_room.gm_workspace SET value=catalog,version=version+1 WHERE key='battlemap.scenes.v1';
  RETURN jsonb_build_object('sceneId',requested_scene,'revision',live.revision,'depletion',depletion,
    'partySize',party_count,'hp',result_token->'hp','resources',next_resources,'resourceCount',eligible_count);
END;
$$;
REVOKE ALL ON FUNCTION public.battlemap_room_dungeon_entry(uuid,text,text,text,text,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.battlemap_room_dungeon_entry(uuid,text,text,text,text,bigint) TO anon,authenticated;
