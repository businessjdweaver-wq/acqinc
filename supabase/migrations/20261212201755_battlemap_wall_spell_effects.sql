-- Extend the existing owned-area create and update flow with wall spell metadata.
DO $migration$
DECLARE
  definition text;
  area_record constant text := $old$   obj:=jsonb_strip_nulls(jsonb_build_object('roomId',object_id,'areaOwner',actor,'shape',value->'shape',$old$;
  fields constant text := $old$    'height',case when value->>'shape' in ('wall','wallRing','cylinder') then value->'height' end));$old$;
  anchor text;
BEGIN
  SELECT pg_get_functiondef('public.battlemap_scene_customize(uuid,text,text,text,jsonb,bigint)'::regprocedure)
    INTO definition;

  FOREACH anchor IN ARRAY ARRAY[area_record,fields] LOOP
    IF length(definition) - length(replace(definition,anchor,'')) <> length(anchor) THEN
      RAISE EXCEPTION 'Unexpected Battlemap area handler';
    END IF;
  END LOOP;

  definition := replace(definition,area_record,$new$   if value ? 'wallEffect' or value ? 'fireSide' then
    if jsonb_typeof(value->'wallEffect') is distinct from 'string' then
     return jsonb_build_object('error','Invalid wall spell effect.');
    end if;
    case value->>'wallEffect'
     when 'fire' then
      if value->>'shape' not in ('wall','wallRing')
         or jsonb_typeof(value->'fireSide') is distinct from 'number'
         or coalesce(value->>'fireSide','') not in ('-1','1') then
       return jsonb_build_object('error','Choose a valid Wall of Fire side.');
      end if;
     when 'stone' then
      if value->>'shape' <> 'wall' or value ? 'fireSide' then
       return jsonb_build_object('error','Invalid Wall of Stone template.');
      end if;
     else
      return jsonb_build_object('error','Invalid wall spell effect.');
    end case;
   end if;
   obj:=jsonb_strip_nulls(jsonb_build_object('roomId',object_id,'areaOwner',actor,'shape',value->'shape',$new$);
  definition := replace(definition,fields,$new$    'height',case when value->>'shape' in ('wall','wallRing','cylinder') then value->'height' end,
    'wallEffect',value->'wallEffect','fireSide',value->'fireSide'));$new$);
  EXECUTE definition;
END
$migration$;
