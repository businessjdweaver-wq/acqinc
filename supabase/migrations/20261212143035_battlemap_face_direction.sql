-- Use the existing player, controller, pause, and revision checks before
-- changing facing. Clear tracking in the same update so it cannot override the turn.
DO $migration$
DECLARE
  definition text;
  anchor constant text := $anchor$ elsif bucket='tokens' and action='clear_target' then$anchor$;
BEGIN
  SELECT pg_get_functiondef('public.battlemap_scene_customize(uuid,text,text,text,jsonb,bigint)'::regprocedure)
    INTO definition;

  IF length(definition) - length(replace(definition, anchor, '')) <> length(anchor) THEN
    RAISE EXCEPTION 'Unexpected Battlemap target handler';
  END IF;

  EXECUTE replace(definition, anchor, $branch$ elsif bucket='tokens' and action='face_direction' then
  if jsonb_typeof(value) is distinct from 'number' then
   return jsonb_build_object('error','Choose a valid facing direction.');
  end if;
  if (value #>> '{}')::numeric not between 0 and 359
     or trunc((value #>> '{}')::numeric) <> (value #>> '{}')::numeric then
   return jsonb_build_object('error','Choose a valid facing direction.');
  end if;
  obj:=(obj-array['targetRoomId','targetId'])||jsonb_build_object('facing',value);
 elsif bucket='tokens' and action='clear_target' then$branch$);
END
$migration$;
