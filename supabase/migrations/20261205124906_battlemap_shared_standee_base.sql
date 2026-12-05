-- Shared 2D standee base styling is keyed by stable character/library identity
-- and active look slot, independently of scene placement JSON.
CREATE TABLE battlemap_room.standee_base_appearance (
  identity text NOT NULL CHECK (length(identity) BETWEEN 1 AND 240),
  look_index integer NOT NULL CHECK (look_index BETWEEN 0 AND 39),
  base jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (identity,look_index)
);
ALTER TABLE battlemap_room.standee_base_appearance ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON battlemap_room.standee_base_appearance FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.battlemap_room_standee_base_get(
  ticket uuid, requested_scene text, object_id text DEFAULT NULL, look_index integer DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE
  viewer_role text;
  scene_row battlemap_room.encounters%rowtype;
  rows jsonb;
  identity_key text;
  target_look integer := look_index;
BEGIN
  viewer_role := battlemap_room.scene_viewer(ticket, requested_scene);
  IF requested_scene IS NULL OR viewer_role IS NULL THEN
    RETURN jsonb_build_object('error','This scene is unavailable.');
  END IF;
  IF viewer_role NOT IN ('gm','player') THEN
    RETURN jsonb_build_object('error','This scene is unavailable.');
  END IF;
  SELECT * INTO scene_row FROM battlemap_room.encounters WHERE scene_id=requested_scene;
  IF scene_row.scene IS NULL THEN RETURN jsonb_build_object('error','This scene is unavailable.'); END IF;

  IF object_id IS NOT NULL THEN
    SELECT coalesce(nullif(t->>'characterRoomId',''),nullif(t->>'roomId',''))
      INTO identity_key
      FROM jsonb_array_elements(coalesce(scene_row.scene->'tokens','[]'::jsonb)) t
      WHERE t->>'type'='standee' AND t->>'roomId'=object_id
        AND (viewer_role='gm' OR (battlemap_room.player_token(t) IS NOT NULL
          AND NOT coalesce(t->'conditions' ?| array['invisible','obscured'],false)));
    -- The GM may inspect a saved library identity before its first placement.
    -- Players can only resolve IDs from a current scene token.
    IF identity_key IS NULL AND viewer_role='gm' AND length(object_id) BETWEEN 1 AND 240 THEN
      identity_key:=object_id;
    END IF;
    IF identity_key IS NULL THEN RETURN jsonb_build_object('error','Choose a linked standee.'); END IF;
    IF target_look IS NOT NULL AND target_look NOT BETWEEN 0 AND 39 THEN
      RETURN jsonb_build_object('error','Choose a valid standee look.');
    END IF;
    SELECT coalesce(jsonb_agg(jsonb_build_object('lookIndex',a.look_index,'base',a.base)
      ORDER BY a.look_index),'[]'::jsonb) INTO rows
      FROM battlemap_room.standee_base_appearance a
      WHERE a.identity=identity_key AND (target_look IS NULL OR a.look_index=target_look);
    IF target_look IS NOT NULL THEN
      RETURN jsonb_build_object('identity',identity_key,'lookIndex',target_look,
        'base',(SELECT a.base FROM battlemap_room.standee_base_appearance a
          WHERE a.identity=identity_key AND a.look_index=target_look));
    END IF;
    RETURN jsonb_build_object('identity',identity_key,'appearances',rows);
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object('identity',ids.identity_key,
      'lookIndex',a.look_index,'base',a.base)
      ORDER BY ids.identity_key,a.look_index),'[]'::jsonb)
    INTO rows
    FROM (
      SELECT DISTINCT coalesce(nullif(t->>'characterRoomId',''),nullif(t->>'roomId','')) AS identity_key
      FROM jsonb_array_elements(coalesce(scene_row.scene->'tokens','[]'::jsonb)) t
      WHERE t->>'type'='standee'
        AND (viewer_role='gm' OR (battlemap_room.player_token(t) IS NOT NULL
          AND NOT coalesce(t->'conditions' ?| array['invisible','obscured'],false)))
    ) ids
    JOIN battlemap_room.standee_base_appearance a ON a.identity=ids.identity_key;
  RETURN jsonb_build_object('appearances',rows);
END;
$function$;

CREATE OR REPLACE FUNCTION public.battlemap_room_standee_base_set(
  ticket uuid, requested_scene text, object_id text, look_index integer, value jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE
  actor text;
  viewer_role text;
  scene_row battlemap_room.encounters%rowtype;
  token jsonb;
  identity_key text;
  clean_base jsonb;
  look_count integer;
  target_look integer := look_index;
BEGIN
  viewer_role := battlemap_room.scene_viewer(ticket, requested_scene);
  IF requested_scene IS NULL OR viewer_role IS NULL THEN
    RETURN jsonb_build_object('error','This scene is unavailable.');
  END IF;
  IF viewer_role NOT IN ('gm','player') THEN
    RETURN jsonb_build_object('error','This scene is unavailable.');
  END IF;
  IF target_look IS NULL OR target_look NOT BETWEEN 0 AND 39 THEN
    RETURN jsonb_build_object('error','Choose a valid standee look.');
  END IF;
  IF viewer_role='player' THEN
    SELECT player.profile INTO actor FROM battlemap_room.players player
    JOIN battlemap_room.profiles profile ON profile.name=player.profile AND profile.approved
    WHERE player.token=ticket AND player.updated>now()-interval '35 minutes';
    IF actor IS NULL THEN RETURN jsonb_build_object('error','Choose your profile again.'); END IF;
  END IF;

  SELECT * INTO scene_row FROM battlemap_room.encounters WHERE scene_id=requested_scene FOR SHARE;
  IF scene_row.scene IS NULL OR (viewer_role='player' AND scene_row.paused
    AND battlemap_room.scene_pause_applies(ticket)) THEN
    RETURN jsonb_build_object('error','The scene is paused.');
  END IF;
  SELECT t INTO token FROM jsonb_array_elements(coalesce(scene_row.scene->'tokens','[]'::jsonb)) t
    WHERE t->>'roomId'=object_id AND t->>'type'='standee'
      AND (viewer_role='gm' OR (
        battlemap_room.player_token(t) IS NOT NULL
        AND NOT coalesce(t->'conditions' ?| array['invisible','obscured'],false)
        AND EXISTS (SELECT 1 FROM battlemap_room.controllers c
          WHERE c.standee_id=t->>'roomId' AND c.profile=actor)
      ));
  IF token IS NULL THEN RETURN jsonb_build_object('error','Choose your standee.'); END IF;
  look_count:=CASE WHEN jsonb_typeof(token->'looks')='array' THEN
    CASE WHEN jsonb_array_length(token->'looks')>0 THEN jsonb_array_length(token->'looks') ELSE 1 END
    ELSE 1 END;
  IF target_look>=look_count THEN RETURN jsonb_build_object('error','Choose a valid standee look.'); END IF;
  IF viewer_role='player' THEN
    IF token->>'activeLook' IS NOT NULL AND token->>'activeLook' !~ '^(0|[1-9][0-9]?)$' THEN
      RETURN jsonb_build_object('error','Choose your active standee look.');
    END IF;
    IF coalesce((token->>'activeLook')::integer,0)<>target_look THEN
      RETURN jsonb_build_object('error','Choose your active standee look.');
    END IF;
  END IF;
  identity_key:=coalesce(nullif(token->>'characterRoomId',''),nullif(token->>'roomId',''));
  IF identity_key IS NULL OR length(identity_key)>240 THEN
    RETURN jsonb_build_object('error','This standee has no stable identity.');
  END IF;

  IF value IS NULL OR value='null'::jsonb OR value->>'shape'='off' THEN
    -- Keep an explicit disabled value so old per-look bases cannot reappear.
    clean_base:='{"shape":"off"}'::jsonb;
  ELSE
    IF jsonb_typeof(value) IS DISTINCT FROM 'object' THEN
      RETURN jsonb_build_object('error','The standee base appearance is invalid.');
    END IF;
    IF (SELECT count(*) FROM jsonb_object_keys(value))<>8
      OR EXISTS (SELECT 1 FROM jsonb_object_keys(value) AS k(key) WHERE k.key NOT IN
        ('shape','pattern','size','color','rimColor','ringWidth','ringCount','ringColors')) THEN
      RETURN jsonb_build_object('error','The standee base appearance is invalid.');
    END IF;
    IF coalesce(value->>'shape' NOT IN ('round','square'),true)
      OR coalesce(value->>'pattern' NOT IN ('solid','stone','sand','snow','grass'),true)
      OR jsonb_typeof(value->'size') IS DISTINCT FROM 'number'
      OR jsonb_typeof(value->'ringWidth') IS DISTINCT FROM 'number'
      OR jsonb_typeof(value->'ringCount') IS DISTINCT FROM 'number'
      OR jsonb_typeof(value->'color') IS DISTINCT FROM 'string'
      OR jsonb_typeof(value->'rimColor') IS DISTINCT FROM 'string'
      OR jsonb_typeof(value->'ringColors') IS DISTINCT FROM 'array' THEN
      RETURN jsonb_build_object('error','The standee base appearance is invalid.');
    END IF;
    IF (value->>'size')::numeric NOT BETWEEN 0.65 AND 1.6
      OR (value->>'ringWidth')::numeric NOT BETWEEN 0.05 AND 0.5
      OR (value->>'ringCount')::numeric NOT BETWEEN 0 AND 3
      OR trunc((value->>'ringCount')::numeric)<>(value->>'ringCount')::numeric
      OR value->>'color' !~* '^#[0-9a-f]{6}$'
      OR value->>'rimColor' !~* '^#[0-9a-f]{6}$'
      OR jsonb_array_length(value->'ringColors')<>3
      OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(value->'ringColors') AS c(color)
        WHERE c.color IS NULL OR c.color !~* '^#[0-9a-f]{6}$') THEN
      RETURN jsonb_build_object('error','The standee base appearance is invalid.');
    END IF;
    clean_base:=jsonb_build_object(
      'shape',value->>'shape','pattern',value->>'pattern','size',value->'size',
      'color',lower(value->>'color'),'rimColor',lower(value->>'rimColor'),
      'ringWidth',value->'ringWidth','ringCount',value->'ringCount',
      'ringColors',(SELECT jsonb_agg(lower(c) ORDER BY ord)
        FROM jsonb_array_elements_text(value->'ringColors') WITH ORDINALITY q(c,ord))
    );
  END IF;
  INSERT INTO battlemap_room.standee_base_appearance(identity,look_index,base,updated_at)
  VALUES(identity_key,look_index,clean_base,clock_timestamp())
  ON CONFLICT ON CONSTRAINT standee_base_appearance_pkey
  DO UPDATE SET base=excluded.base,updated_at=excluded.updated_at;

  -- This is deliberately an independent lightweight event. It never rewrites
  -- encounter JSONB or advances the scene revision.
  BEGIN
    PERFORM realtime.send('{}'::jsonb,'standee_base','battlemap-standee-base',false);
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  RETURN jsonb_build_object('ok',true,'identity',identity_key,'lookIndex',look_index,'base',clean_base);
END;
$function$;

REVOKE ALL ON FUNCTION public.battlemap_room_standee_base_get(uuid,text,text,integer),
  public.battlemap_room_standee_base_set(uuid,text,text,integer,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.battlemap_room_standee_base_get(uuid,text,text,integer),
  public.battlemap_room_standee_base_set(uuid,text,text,integer,jsonb) TO anon,authenticated;
