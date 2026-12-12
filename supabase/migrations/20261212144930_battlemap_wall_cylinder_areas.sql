-- Extend the existing owned-area create/update checks and serialization.
DO $migration$
DECLARE
  definition text;
  shapes constant text := $old$('line','circle','square','cone','sphere','cube','cone3d','difficult')$old$;
  dimensions constant text := $old$    or (value ? 'width' and coalesce(value->>'width','') !~ '^([1-9]|[1-3][0-9]|40)$') then$old$;
  fields constant text := $old$'angle',value->'angle','pitch',value->'pitch','width',value->'width'));$old$;
  area_record constant text := $old$   obj:=jsonb_strip_nulls(jsonb_build_object('roomId',object_id,'areaOwner',actor,'shape',value->'shape',$old$;
  anchor text;
BEGIN
  SELECT pg_get_functiondef('public.battlemap_scene_customize(uuid,text,text,text,jsonb,bigint)'::regprocedure)
    INTO definition;

  FOREACH anchor IN ARRAY ARRAY[shapes, dimensions, fields, area_record] LOOP
    IF length(definition) - length(replace(definition, anchor, '')) <> length(anchor) THEN
      RAISE EXCEPTION 'Unexpected Battlemap area handler';
    END IF;
  END LOOP;

  definition := replace(definition, shapes, $new$('line','circle','square','cone','sphere','cube','cone3d','difficult','wall','wallRing','cylinder')$new$);
  definition := replace(definition, dimensions, $new$    or (value->>'shape' not in ('wall','wallRing') and value ? 'width' and coalesce(value->>'width','') !~ '^([1-9]|[1-3][0-9]|40)$')
    or (value->>'shape' in ('wall','wallRing','cylinder') and
        (jsonb_typeof(value->'height') is distinct from 'number' or coalesce(value->>'height','') !~ '^([1-9]|[1-3][0-9]|40)$')) then$new$);
  definition := replace(definition, fields, $new$'angle',value->'angle','pitch',value->'pitch','width',value->'width',
    'height',case when value->>'shape' in ('wall','wallRing','cylinder') then value->'height' end));$new$);
  definition := replace(definition, area_record,
    $new$   if value->>'shape' in ('wall','wallRing') then
    if jsonb_typeof(value->'width') is distinct from 'number' then
     return jsonb_build_object('error','Invalid wall thickness.');
    end if;
    if (value->>'width')::numeric not between 1::numeric/240 and 1 then
     return jsonb_build_object('error','Invalid wall thickness.');
    end if;
   end if;
   obj:=jsonb_strip_nulls(jsonb_build_object('roomId',object_id,'areaOwner',actor,'shape',value->'shape',$new$);
  EXECUTE definition;
END
$migration$;
