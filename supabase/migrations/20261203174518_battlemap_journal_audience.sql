-- Persist per-character journal discoveries independently from encounter snapshots.
-- IDs come from the canonical linked/root character key, never a name or placement ID.
CREATE TABLE battlemap_room.journal_grants (
  scene_id text NOT NULL,
  flag_id text NOT NULL,
  character_id text NOT NULL,
  character_name text NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (scene_id, flag_id, character_id)
);

ALTER TABLE battlemap_room.journal_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON battlemap_room.journal_grants FROM PUBLIC, anon, authenticated;

CREATE FUNCTION battlemap_room.journal_character_id(standee jsonb)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
  SELECT CASE WHEN nullif(battlemap_room.dungeon_character_id(standee),'') IS NULL THEN NULL
    ELSE 'character:'||battlemap_room.dungeon_character_id(standee) END
$$;

-- Eligible current-scene PC placements grouped by their persisted linked character ID.
-- aliases lets a session selected on an earlier/root placement be reconciled only by
-- explicit characterRoomId links, never by display names or access-inheritance links.
CREATE FUNCTION battlemap_room.journal_scene_characters(scene_key text)
RETURNS TABLE(character_id text, character_name text, standee_ids text[],
  controller_names text[], aliases text[])
LANGUAGE sql STABLE SET search_path TO '' AS $$
  WITH live AS (
    SELECT battlemap_room.journal_character_id(token) AS character_id,
      controller.standee_id,
      controller.profile AS controller_name,
      coalesce(nullif(token->>'displayName',''),nullif(token->>'name',''),
        nullif(controller.character_name,''),'Character') AS character_name,
      alias.alias_id
    FROM battlemap_room.encounters encounter
    CROSS JOIN LATERAL jsonb_array_elements(coalesce(encounter.scene->'tokens','[]'::jsonb)) token
    JOIN battlemap_room.controllers controller ON controller.standee_id=token->>'roomId'
    JOIN battlemap_room.profiles profile ON profile.name=controller.profile AND profile.approved
    CROSS JOIN LATERAL (VALUES
      (nullif(token->>'roomId','')),
      (nullif(token->>'characterRoomId',''))
    ) alias(alias_id)
    WHERE encounter.scene_id=scene_key AND token->>'type'='standee'
      AND coalesce(token->>'baseRole',token->>'role',
        CASE WHEN token->>'name'='Adventurer' AND token->>'icon'='⚔'
          AND coalesce(token->>'src','')='' THEN 'pc' END)='pc'
      AND token->>'incognito' IS DISTINCT FROM 'true'
      AND token->'dungeonInactive' IS DISTINCT FROM 'true'::jsonb
      AND battlemap_room.journal_character_id(token) IS NOT NULL
  )
  SELECT live.character_id,min(live.character_name),
    array_agg(DISTINCT live.standee_id ORDER BY live.standee_id),
    array_agg(DISTINCT live.controller_name ORDER BY live.controller_name),
    array_agg(DISTINCT live.alias_id ORDER BY live.alias_id) FILTER (WHERE live.alias_id IS NOT NULL)
  FROM live GROUP BY live.character_id
$$;
REVOKE ALL ON FUNCTION battlemap_room.journal_character_id(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION battlemap_room.journal_scene_characters(text) FROM PUBLIC, anon, authenticated;

-- Resolve the character selected for this player session to one canonical, currently
-- present PC. Cross-scene reconciliation uses only explicit roomId/characterRoomId
-- records in saved or live scenes and fails closed when those links are ambiguous.
CREATE FUNCTION battlemap_room.journal_session_character(ticket uuid, scene_key text)
RETURNS text LANGUAGE plpgsql STABLE SET search_path TO '' AS $function$
DECLARE
  selected_key text;
  selected_profile text;
  matches text[];
BEGIN
  SELECT player.character_key,player.profile INTO selected_key,selected_profile
  FROM battlemap_room.players player
  JOIN battlemap_room.profiles profile ON profile.name=player.profile AND profile.approved
  WHERE player.token=ticket;
  IF selected_key IS NULL THEN RETURN NULL; END IF;

  -- Fast path: the selected key directly names this scene's placement or explicit root link.
  SELECT array_agg(DISTINCT eligible.character_id) INTO matches
  FROM battlemap_room.journal_scene_characters(scene_key) eligible
  WHERE selected_profile=ANY(eligible.controller_names)
    AND selected_key=ANY(eligible.aliases);
  IF cardinality(matches)=1 THEN RETURN matches[1]; END IF;
  IF cardinality(matches)>1 THEN RETURN NULL; END IF;

  -- Fallback for a login selected on a placement in another scene. Reconcile only through
  -- the selected roomId/characterRoomId in saved or encounter records, then require a
  -- matching current-scene linked identity controlled by the selected profile.
  SELECT array_agg(DISTINCT eligible.character_id) INTO matches
  FROM battlemap_room.journal_scene_characters(scene_key) eligible
  WHERE selected_profile=ANY(eligible.controller_names)
    AND eligible.character_id IN (
      SELECT battlemap_room.journal_character_id(token)
      FROM battlemap_room.encounters encounter
      CROSS JOIN LATERAL jsonb_array_elements(coalesce(encounter.scene->'tokens','[]'::jsonb)) token
      WHERE encounter.scene_id IS DISTINCT FROM scene_key
        AND (token->>'roomId'=selected_key OR token->>'characterRoomId'=selected_key)
      UNION
      SELECT battlemap_room.journal_character_id(token)
      FROM battlemap_room.gm_workspace workspace
      CROSS JOIN LATERAL jsonb_array_elements(workspace.value) saved
      CROSS JOIN LATERAL jsonb_array_elements(coalesce(saved->'map'->'tokens','[]'::jsonb)) token
      WHERE workspace.key='battlemap.scenes.v1' AND saved->>'id' IS DISTINCT FROM scene_key
        AND (token->>'roomId'=selected_key OR token->>'characterRoomId'=selected_key)
    );
  IF cardinality(matches)=1 THEN RETURN matches[1]; END IF;
  RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION battlemap_room.journal_session_character(uuid,text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.battlemap_journal_grant(
  ticket uuid,
  scene_key text,
  flag_id text,
  character_ids text[] DEFAULT NULL,
  grant_access boolean DEFAULT true,
  clear_grants boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE
  selected_scene text;
  saved_map jsonb;
  flag jsonb;
  recipient record;
  ids text[];
BEGIN
  IF battlemap_room.scene_viewer(ticket, NULL) IS DISTINCT FROM 'gm' THEN
    RAISE EXCEPTION 'Sign in as GM to change journal discoveries.' USING ERRCODE='42501';
  END IF;

  PERFORM 1 FROM battlemap_room.scene_lifecycle WHERE singleton FOR SHARE;
  SELECT active_scene_id INTO selected_scene
  FROM battlemap_room.scene_lifecycle WHERE singleton;
  IF scene_key IS NULL OR scene_key IS DISTINCT FROM selected_scene THEN
    RAISE EXCEPTION 'Switch to the active scene before changing journal discoveries.' USING ERRCODE='42501';
  END IF;
  IF flag_id IS NULL OR length(flag_id) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Choose a valid journal flag.';
  END IF;

  SELECT item->'map' INTO saved_map
  FROM battlemap_room.gm_workspace w
  CROSS JOIN LATERAL jsonb_array_elements(w.value) item
  WHERE w.key='battlemap.scenes.v1' AND item->>'id'=scene_key
  LIMIT 1;
  SELECT area INTO flag
  FROM jsonb_array_elements(coalesce(saved_map->'areas','[]'::jsonb)) area
  WHERE area->>'shape'='journal' AND area->>'roomId'=flag_id
  LIMIT 1;
  IF flag IS NULL THEN
    RAISE EXCEPTION 'That journal flag is no longer available in the active scene.';
  END IF;

  IF clear_grants THEN
    IF grant_access IS DISTINCT FROM false THEN
      RAISE EXCEPTION 'Clearing discoveries requires an explicit revoke.';
    END IF;
    DELETE FROM battlemap_room.journal_grants
    WHERE scene_id=scene_key AND journal_grants.flag_id=battlemap_journal_grant.flag_id;
    RETURN jsonb_build_object('ok',true);
  END IF;
  IF character_ids IS NULL OR cardinality(character_ids)=0 OR cardinality(character_ids)>100
     OR cardinality(character_ids)<>(SELECT count(DISTINCT chosen.id) FROM unnest(character_ids) AS chosen(id)) THEN
    RAISE EXCEPTION 'Choose one or more distinct characters.';
  END IF;

  IF grant_access THEN
    -- Resolve recipients using explicit persistent characterRoomId/root links.
    FOR recipient IN
      SELECT eligible.character_id,eligible.character_name
      FROM battlemap_room.journal_scene_characters(scene_key) eligible
      WHERE eligible.character_id=ANY(character_ids)
    LOOP
      INSERT INTO battlemap_room.journal_grants(scene_id,flag_id,character_id,character_name)
      VALUES(scene_key,battlemap_journal_grant.flag_id,recipient.character_id,recipient.character_name)
      ON CONFLICT ON CONSTRAINT journal_grants_pkey DO UPDATE
      SET character_name=excluded.character_name
      WHERE battlemap_room.journal_grants.character_name IS DISTINCT FROM excluded.character_name;
    END LOOP;
    SELECT coalesce(array_agg(DISTINCT requested.id), ARRAY[]::text[]) INTO ids
    FROM unnest(character_ids) requested(id);
    IF cardinality(ids)<>(SELECT count(*) FROM battlemap_room.journal_scene_characters(scene_key)
      eligible WHERE eligible.character_id=ANY(character_ids)) THEN
      RAISE EXCEPTION 'One or more selected characters are not in the active scene.';
    END IF;
  ELSE
    -- Revocation is allowed after a character has left the scene; the grant row records
    -- the stable identity and label needed to manage that discovery later.
    DELETE FROM battlemap_room.journal_grants g
    WHERE g.scene_id=scene_key AND g.flag_id=battlemap_journal_grant.flag_id
      AND g.character_id=ANY(character_ids);
    IF NOT FOUND THEN
      RAISE EXCEPTION 'No matching character discovery was found.';
    END IF;
  END IF;
  RETURN jsonb_build_object('ok',true);
END;
$function$;
REVOKE ALL ON FUNCTION public.battlemap_journal_grant(uuid,text,text,text[],boolean,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.battlemap_journal_grant(uuid,text,text,text[],boolean,boolean) TO anon,authenticated;

-- Add a tightly scoped audience object to the existing sync response. Players receive
-- only their own granted pins, with display options applied before any flag content leaves
-- the database. The DM receives grant state and stable character identities.
CREATE OR REPLACE FUNCTION public.battlemap_scene_sync(
  ticket uuid, requested_scene text DEFAULT NULL,
  since_event bigint DEFAULT -1, snapshot boolean DEFAULT false
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE
  focused text;
  is_gm boolean := battlemap_room.scene_viewer(ticket,NULL) IS NOT DISTINCT FROM 'gm';
  follows_dm boolean;
  result jsonb;
  sync_scene text;
  view_role text;
  audience jsonb;
  selected_character_id text;
  private_pins jsonb;
  grants_json jsonb;
  characters_json jsonb;
  name_map jsonb;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM battlemap_room.players a JOIN battlemap_room.profiles p ON p.name=a.profile
    WHERE a.token=ticket AND p.approved AND p.can_test AND p.password_hash IS NOT NULL
  ) INTO follows_dm;
  IF is_gm OR follows_dm THEN
    SELECT coalesce(e.scene_id,l.active_scene_id) INTO focused
    FROM battlemap_room.scene_lifecycle l
    LEFT JOIN battlemap_room.encounters e ON e.scene_id=l.shared_scene_id AND NOT e.test_preview
    WHERE l.singleton;
    result:=battlemap_room.battlemap_scene_sync(ticket,focused,
      CASE WHEN requested_scene IS DISTINCT FROM focused THEN -1 ELSE since_event END,snapshot);
    result:=result||jsonb_build_object('followsDm',follows_dm,'canBrowseScenes',false);
  ELSE
    result:=battlemap_room.battlemap_scene_sync(ticket,requested_scene,since_event,snapshot);
  END IF;
  IF result ? 'error' THEN RETURN result; END IF;
  sync_scene:=coalesce(result->>'sceneId',requested_scene,focused);
  IF sync_scene IS NULL OR NOT EXISTS (
    SELECT 1 FROM battlemap_room.encounters e WHERE e.scene_id=sync_scene
  ) THEN RETURN result; END IF;
  view_role:=battlemap_room.scene_viewer(ticket,sync_scene);
  IF view_role IS NULL THEN RETURN result; END IF;

  IF view_role='gm' THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id',c.character_id,'name',c.character_name,'standeeIds',c.standee_ids,
      'controllerNames',c.controller_names
    ) ORDER BY lower(c.character_name),c.character_id),'[]'::jsonb)
    INTO characters_json
    FROM battlemap_room.journal_scene_characters(sync_scene) c;
    SELECT coalesce(jsonb_object_agg(f.flag_id,f.ids),'{}'::jsonb)
    INTO grants_json FROM (
      SELECT flag_id,jsonb_agg(character_id ORDER BY character_id) AS ids
      FROM battlemap_room.journal_grants WHERE scene_id=sync_scene GROUP BY flag_id
    ) f;
    SELECT coalesce(jsonb_object_agg(character_id,character_name),'{}'::jsonb)
    INTO name_map FROM (
      SELECT DISTINCT ON (character_id) character_id,character_name
      FROM battlemap_room.journal_grants WHERE scene_id=sync_scene
      ORDER BY character_id,granted_at DESC
    ) labels;
    audience:=jsonb_build_object('sceneId',sync_scene,'characters',characters_json,
      'grants',coalesce(grants_json,'{}'::jsonb),'names',coalesce(name_map,'{}'::jsonb));
  ELSE
    IF EXISTS (SELECT 1 FROM battlemap_room.journal_grants grant_row
      WHERE grant_row.scene_id=sync_scene) THEN
      selected_character_id:=battlemap_room.journal_session_character(ticket,sync_scene);
    END IF;

    IF selected_character_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM battlemap_room.journal_grants grant_row
      WHERE grant_row.scene_id=sync_scene AND grant_row.character_id=selected_character_id
    ) THEN
      SELECT coalesce(jsonb_agg(
        jsonb_build_object('roomId',area->>'roomId','shape','journal_public',
          'origin',area->'origin',
          'marker',CASE WHEN coalesce(area->'playerVisibility'->'icon','true'::jsonb)='true'::jsonb
                       THEN '🚩' END,
          'journalMarker',CASE WHEN coalesce(area->'playerVisibility'->'marker','false'::jsonb)='true'::jsonb
            AND coalesce(area->>'marker','') ~ '^(0|[1-9]|1[0-9]|20|★|⚔|☠|👑|🚪|🔒|🔑|💎|📜|🧩|❓|!|👁|🕯|🔥|💧|🌿|🕸|🪤|🌀)$'
            THEN area->'marker' END,
          'title',CASE WHEN coalesce(area->'playerVisibility'->'title','true'::jsonb)='true'::jsonb
                       THEN to_jsonb(left(coalesce(area->>'title',''),120)) END,
          'notes',CASE WHEN area->'playerVisibility'->'description'='true'::jsonb
                            AND jsonb_typeof(area->'notes')='string' THEN area->'notes' END
        ) ORDER BY area->>'roomId'
      ),'[]'::jsonb) INTO private_pins
      FROM battlemap_room.gm_workspace w
      CROSS JOIN LATERAL jsonb_array_elements(w.value) saved
      CROSS JOIN LATERAL jsonb_array_elements(coalesce(saved->'map'->'areas','[]'::jsonb)) area
      WHERE w.key='battlemap.scenes.v1' AND saved->>'id'=sync_scene
        AND area->>'shape'='journal'
        AND EXISTS (SELECT 1 FROM battlemap_room.journal_grants grant_row
          WHERE grant_row.scene_id=sync_scene AND grant_row.flag_id=area->>'roomId'
            AND grant_row.character_id=selected_character_id)
        AND CASE WHEN jsonb_typeof(area->'origin')='array' THEN
          jsonb_array_length(area->'origin')=3 AND NOT EXISTS (
            SELECT 1 FROM jsonb_array_elements(area->'origin') coordinate WHERE jsonb_typeof(coordinate)<>'number')
          ELSE false END
        AND (
          coalesce(area->'playerVisibility'->'icon','true'::jsonb)='true'::jsonb
          OR coalesce(area->'playerVisibility'->'marker','false'::jsonb)='true'::jsonb
          OR coalesce(area->'playerVisibility'->'title','true'::jsonb)='true'::jsonb
          OR coalesce(area->'playerVisibility'->'description','false'::jsonb)='true'::jsonb
        );
    ELSE
      private_pins:='[]'::jsonb;
    END IF;
    audience:=jsonb_build_object('sceneId',sync_scene,'pins',private_pins);
  END IF;

  result:=result||jsonb_build_object('journalAudience',audience);
  -- A granted pin is projected separately; the ordinary player scene must not contain
  -- the original private journal record (including its image, node, and full notes).
  IF view_role<>'gm' AND jsonb_typeof(result->'scene')='object'
     AND jsonb_typeof(result#>'{scene,areas}')='array' THEN
    result:=jsonb_set(result,'{scene,areas}',(
      SELECT coalesce(jsonb_agg(area),'[]'::jsonb)
      FROM jsonb_array_elements(result#>'{scene,areas}') area
      WHERE area->>'shape' IS DISTINCT FROM 'journal'
    ));
  END IF;
  IF view_role<>'gm' AND jsonb_typeof(result->'events')='array' THEN
    result:=jsonb_set(result,'{events}',(
      SELECT coalesce(jsonb_agg(
        CASE WHEN event->>'kind'='delta' AND jsonb_typeof(event->'body'->'changes')='array'
          THEN event||jsonb_build_object('body',event->'body'||jsonb_build_object('changes',(
            SELECT coalesce(jsonb_agg(change),'[]'::jsonb)
            FROM jsonb_array_elements(event->'body'->'changes') change
            WHERE change->>'bucket' IS DISTINCT FROM 'areas'
              OR change->'item'->>'shape' IS DISTINCT FROM 'journal'
          )))
          WHEN event->>'kind'='chat' AND event->'body' ? 'journalVerifiedCharacterId'
            THEN event||jsonb_build_object('body',(event->'body')-'journalVerifiedCharacterId'::text)
          WHEN event->>'kind'='chat_moderation'
            AND jsonb_typeof(event->'body'->'message')='object'
            AND event->'body'->'message' ? 'journalVerifiedCharacterId'
            THEN event||jsonb_build_object('body',event->'body'||jsonb_build_object(
              'message',(event->'body'->'message')-'journalVerifiedCharacterId'::text))
          ELSE event END
        ORDER BY (event->>'id')::bigint
      ),'[]'::jsonb)
      FROM jsonb_array_elements(result->'events') event
    ));
  END IF;
  RETURN result;
END;
$function$;
REVOKE ALL ON FUNCTION public.battlemap_scene_sync(uuid,text,bigint,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.battlemap_scene_sync(uuid,text,bigint,boolean) TO anon,authenticated;

-- Stamp chat metadata from the authenticated session. Keep the result outside
-- the client-supplied card so neither a forged display name nor a replay can
-- preselect a different character in the DM's discovery picker.
ALTER FUNCTION public.battlemap_scene_publish(uuid,text,text,jsonb) SET SCHEMA battlemap_room;
REVOKE ALL ON FUNCTION battlemap_room.battlemap_scene_publish(uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION battlemap_room.stamp_journal_chat() RETURNS trigger
LANGUAGE plpgsql SET search_path TO '' AS $function$
DECLARE
  verified_scene text := nullif(current_setting('battlemap.journal_chat_scene',true),'');
  verified_character text := nullif(current_setting('battlemap.journal_chat_character',true),'');
BEGIN
  NEW.body:=NEW.body-'journalSceneId'-'journalVerifiedCharacterId';
  IF jsonb_typeof(NEW.body->'card')='object' THEN
    NEW.body:=jsonb_set(NEW.body,'{card}',(NEW.body->'card')-
      ARRAY['journalSceneId','journalVerifiedCharacterId','journalCharacterId','journalStandeeId']);
  END IF;
  IF verified_scene IS NOT NULL THEN
    NEW.body:=NEW.body||jsonb_build_object('journalSceneId',verified_scene);
    IF verified_character IS NOT NULL THEN
      NEW.body:=NEW.body||jsonb_build_object('journalVerifiedCharacterId',verified_character);
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION battlemap_room.stamp_journal_chat() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER stamp_journal_chat BEFORE INSERT ON battlemap_room.events
FOR EACH ROW WHEN (NEW.kind='chat') EXECUTE FUNCTION battlemap_room.stamp_journal_chat();

CREATE FUNCTION public.battlemap_scene_publish(
  ticket uuid, requested_scene text, operation text, payload jsonb DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE
  viewer text;
  verified_character text;
  result jsonb;
BEGIN
  IF operation IS DISTINCT FROM 'chat' OR payload#>>'{card,journalSkillCheck}' IS DISTINCT FROM 'true' THEN
    RETURN battlemap_room.battlemap_scene_publish(ticket,requested_scene,operation,payload);
  END IF;
  viewer:=battlemap_room.scene_viewer(ticket,requested_scene);
  IF viewer='gm' THEN
    verified_character:=nullif(payload#>>'{card,journalCharacterId}','');
  ELSIF viewer='player' THEN
    SELECT eligible.character_id INTO verified_character
    FROM battlemap_room.journal_scene_characters(requested_scene) eligible
    WHERE eligible.character_id=battlemap_room.journal_session_character(ticket,requested_scene)
      AND (payload#>>'{card,journalStandeeId}')=ANY(eligible.standee_ids);
  END IF;
  PERFORM set_config('battlemap.journal_chat_scene',coalesce(requested_scene,''),true);
  PERFORM set_config('battlemap.journal_chat_character',coalesce(verified_character,''),true);
  result:=battlemap_room.battlemap_scene_publish(ticket,requested_scene,operation,payload);
  PERFORM set_config('battlemap.journal_chat_scene','',true);
  PERFORM set_config('battlemap.journal_chat_character','',true);
  RETURN result;
END;
$function$;
REVOKE ALL ON FUNCTION public.battlemap_scene_publish(uuid,text,text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.battlemap_scene_publish(uuid,text,text,jsonb) TO anon,authenticated;
