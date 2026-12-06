-- Character resources stay in the private combat record. Dungeon transfers already
-- carry this record in dungeon_character_state, so counters follow the character.
CREATE OR REPLACE FUNCTION public.battlemap_room_resources(
  ticket uuid, requested_scene text, object_id text, operation text,
  value jsonb DEFAULT NULL, expected_revision bigint DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE
  viewer_role text := battlemap_room.scene_viewer(ticket, requested_scene);
  actor text;
  encounter battlemap_room.encounters%ROWTYPE;
  token jsonb;
  current_resources jsonb;
  next_resources jsonb;
  reset_kind text;
  may_manage boolean;
BEGIN
  IF requested_scene IS NULL OR viewer_role IS NULL THEN
    RETURN jsonb_build_object('error','This scene is unavailable.');
  END IF;
  IF operation NOT IN ('get','save','rest') THEN
    RETURN jsonb_build_object('error','Choose a valid resource action.');
  END IF;
  IF viewer_role='player' THEN
    SELECT player.profile INTO actor FROM battlemap_room.players AS player WHERE player.token=ticket;
    IF actor IS NULL THEN RETURN jsonb_build_object('error','Choose your profile again.'); END IF;
  END IF;

  SELECT * INTO encounter FROM battlemap_room.encounters
    WHERE scene_id=requested_scene FOR UPDATE;
  IF encounter.scene IS NULL THEN RETURN jsonb_build_object('error','This scene is unavailable.'); END IF;
  IF viewer_role='player' AND encounter.paused AND battlemap_room.scene_pause_applies(ticket) THEN
    RETURN jsonb_build_object('error','The scene is paused.');
  END IF;
  IF expected_revision IS NOT NULL AND encounter.revision IS DISTINCT FROM expected_revision THEN
    RETURN jsonb_build_object('error','The scene changed. Try again.');
  END IF;
  SELECT t INTO token FROM jsonb_array_elements(coalesce(encounter.scene->'tokens','[]'::jsonb)) t
    WHERE t->>'roomId'=object_id AND t->>'type'='standee'
      AND t->'dungeonInactive' IS DISTINCT FROM 'true'::jsonb
      AND (viewer_role='gm' OR (
        t->>'incognito' IS DISTINCT FROM 'true'
        AND (EXISTS (SELECT 1 FROM battlemap_room.controllers c
          WHERE c.profile=actor AND c.standee_id=object_id)
          OR operation='get' AND EXISTS (
            SELECT 1 FROM battlemap_room.standee_combat sc
            CROSS JOIN LATERAL jsonb_array_elements(coalesce(sc.details->'resources','[]'::jsonb)) r
            WHERE sc.scene_id=requested_scene AND sc.standee_id=object_id AND r->'visible'='true'::jsonb
          ))
      ));
  IF token IS NULL THEN RETURN jsonb_build_object('error','Choose a character standee you control.'); END IF;
  may_manage:=viewer_role='gm' OR EXISTS (SELECT 1 FROM battlemap_room.controllers c
    WHERE c.profile=actor AND c.standee_id=object_id);

  SELECT coalesce(details->'resources','[]'::jsonb) INTO current_resources
    FROM battlemap_room.standee_combat
    WHERE scene_id=requested_scene AND standee_id=object_id;
  current_resources:=coalesce(current_resources,'[]'::jsonb);
  IF operation='get' THEN
    IF may_manage THEN RETURN jsonb_build_object('resources',current_resources); END IF;
    RETURN jsonb_build_object('resources',coalesce((SELECT jsonb_agg(r ORDER BY ord)
      FROM jsonb_array_elements(current_resources) WITH ORDINALITY q(r,ord)
      WHERE r->'visible'='true'::jsonb),'[]'::jsonb));
  END IF;
  IF NOT may_manage THEN RETURN jsonb_build_object('error','Only the character owner or GM can change these resources.'); END IF;

  IF operation='save' THEN
    IF jsonb_typeof(value) IS DISTINCT FROM 'array' THEN
      RETURN jsonb_build_object('error','Resource counters must be a list.');
    END IF;
    IF pg_column_size(value)>32768 THEN
      RETURN jsonb_build_object('error','Resource counters are too large.');
    END IF;
    IF jsonb_array_length(value)>40 THEN
      RETURN jsonb_build_object('error','Use up to 40 resource counters.');
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(value) r WHERE
        coalesce(r->>'id','') !~ '^[A-Za-z0-9_-]{1,64}$' OR
        length(trim(coalesce(r->>'name',''))) NOT BETWEEN 1 AND 40 OR
        jsonb_typeof(r->'current') IS DISTINCT FROM 'number' OR
        jsonb_typeof(r->'max') IS DISTINCT FROM 'number' OR
        (r->>'current')::numeric NOT BETWEEN 0 AND 99999 OR
        (r->>'max')::numeric NOT BETWEEN 0 AND 99999 OR
        (r->>'current')::numeric<>trunc((r->>'current')::numeric) OR
        (r->>'max')::numeric<>trunc((r->>'max')::numeric) OR
        (r->>'current')::numeric>(r->>'max')::numeric OR
        coalesce(r->>'reset','') NOT IN ('manual','short','long') OR
        jsonb_typeof(r->'visible') IS DISTINCT FROM 'boolean' OR
        coalesce(r->>'kind','') NOT IN ('custom','spell','pact','hitDice')
      ) OR (SELECT count(DISTINCT r->>'id') FROM jsonb_array_elements(value) r)<>jsonb_array_length(value) THEN
      RETURN jsonb_build_object('error','Resource counters must have unique IDs, valid names and bounded values.');
    END IF;
    next_resources:=value;
  ELSE
    reset_kind:=value->>'kind';
    IF reset_kind NOT IN ('short','long') THEN RETURN jsonb_build_object('error','Choose a short or long rest.'); END IF;
    SELECT coalesce(jsonb_agg(CASE WHEN r->>'reset'=reset_kind
      THEN jsonb_set(r,'{current}',r->'max') ELSE r END ORDER BY ord),'[]'::jsonb)
      INTO next_resources FROM jsonb_array_elements(current_resources) WITH ORDINALITY q(r,ord);
  END IF;
  INSERT INTO battlemap_room.standee_combat(scene_id,standee_id,details)
    VALUES(requested_scene,object_id,jsonb_build_object('resources',next_resources))
    ON CONFLICT(scene_id,standee_id) DO UPDATE SET
      details=battlemap_room.standee_combat.details||jsonb_build_object('resources',EXCLUDED.details->'resources');
  UPDATE battlemap_room.encounters SET revision=revision+1 WHERE scene_id=requested_scene
    RETURNING revision INTO encounter.revision;
  RETURN jsonb_build_object('resources',next_resources,'revision',encounter.revision);
END;
$function$;
REVOKE ALL ON FUNCTION public.battlemap_room_resources(uuid,text,text,text,jsonb,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.battlemap_room_resources(uuid,text,text,text,jsonb,bigint) TO anon,authenticated;
