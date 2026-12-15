-- Change shared lighting without republishing the entire appearance area.
create or replace function public.battlemap_scene_lighting(
  ticket uuid,
  requested_scene text,
  expected_revision bigint,
  area_id text,
  settings jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
set statement_timeout = '8s'
as $$
declare
  encounter battlemap_room.encounters%rowtype;
  target_index text;
  appearance jsonb;
  setting record;
  next_value jsonb;
  changed_settings jsonb := '{}';
  previous_delta text;
  invalid constant jsonb := '{"error":"Invalid scene lighting settings."}';
begin
  if requested_scene is null or battlemap_room.scene_viewer(ticket, requested_scene) is distinct from 'gm' then
    return jsonb_build_object('error', 'This scene is unavailable.');
  end if;
  if expected_revision is null or coalesce(length(area_id), 0) not between 1 and 120
    or jsonb_typeof(settings) is distinct from 'object' or settings = '{}'::jsonb
    or octet_length(settings::text) > 4096 then
    return invalid;
  end if;
  for setting in select key, value from jsonb_each(settings) loop
    if setting.key not in ('ambient', 'ambientVariants', 'floorImageVariant') then
      return invalid;
    end if;
    if setting.value = 'null'::jsonb then
      continue;
    end if;
    if setting.key = 'floorImageVariant' then
      if setting.value not in ('"light"'::jsonb, '"dark"'::jsonb) then
        return invalid;
      end if;
    elsif jsonb_typeof(setting.value) <> 'object' then
      return invalid;
    elsif setting.key = 'ambientVariants' and exists (
      select 1 from jsonb_each(setting.value) v
      where v.key not in ('light','dark') or jsonb_typeof(v.value) not in ('object','null')
    ) then
      return invalid;
    end if;
  end loop;

  -- Follow the lock order used by room publishing and scene transitions.
  perform 1 from battlemap_room.scene_lifecycle where singleton for share;
  select * into encounter from battlemap_room.encounters
    where scene_id = requested_scene for update;
  if not found or encounter.scene is null
    or battlemap_room.scene_viewer(ticket, requested_scene) is distinct from 'gm' then
    return jsonb_build_object('error', 'This scene is unavailable.');
  end if;
  if encounter.revision is distinct from expected_revision then
    return jsonb_build_object('error', 'The scene changed. Try again.');
  end if;
  select (a.position - 1)::text,
    case when jsonb_typeof(a.item->'appearance') = 'object' then a.item->'appearance' else '{}'::jsonb end
    into target_index, appearance
    from jsonb_array_elements(coalesce(encounter.scene->'areas', '[]')) with ordinality a(item, position)
    where a.item->>'roomId' = area_id and a.item->>'shape' = 'appearance';
  if not found then
    return jsonb_build_object('error', 'Scene lighting is unavailable.');
  end if;

  for setting in select key, value from jsonb_each(settings) loop
    -- JSON null is the on-wire marker for removing a setting.
    next_value := nullif(setting.value, 'null'::jsonb);
    if appearance->setting.key is not distinct from next_value then
      continue;
    end if;
    appearance := case when next_value is null then appearance - setting.key
      else jsonb_set(appearance, array[setting.key], next_value) end;
    changed_settings := changed_settings || jsonb_build_object(setting.key, setting.value);
  end loop;
  if changed_settings = '{}'::jsonb then
    return jsonb_build_object('ok', true, 'revision', encounter.revision);
  end if;

  perform set_config('battlemap.encounter_scope', encounter.event_scope::text, true);
  previous_delta := current_setting('battlemap.explicit_delta', true);
  perform set_config('battlemap.explicit_delta', 'yes', true);
  update battlemap_room.encounters
    set scene = jsonb_set(encounter.scene, array['areas', target_index, 'appearance'], appearance),
        revision = revision + 1
    where scene_id = requested_scene
    returning revision into encounter.revision;
  perform set_config('battlemap.explicit_delta', coalesce(previous_delta, ''), true);
  -- Older clients recognize the revision gap and use existing snapshot recovery.
  perform battlemap_room.emit('lighting', jsonb_build_object(
    'revision', encounter.revision, 'areaId', area_id, 'settings', changed_settings));
  return jsonb_build_object('ok', true, 'revision', encounter.revision);
end;
$$;

revoke all on function public.battlemap_scene_lighting(uuid, text, bigint, text, jsonb) from public;
grant execute on function public.battlemap_scene_lighting(uuid, text, bigint, text, jsonb) to anon, authenticated;
