-- Append one saved scene without rewriting existing scene records.
-- Caller is either the existing GM-checked RPC or a database administrator.
create or replace function battlemap_room.create_saved_scene_record(requested_scene text, payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path to ''
as $function$
declare cv bigint; v bigint; existing jsonb; new_order integer;
begin
 if requested_scene is null or length(requested_scene)>120 or requested_scene='' or
    jsonb_typeof(payload) is distinct from 'object' or payload->>'id' is distinct from requested_scene or
    jsonb_typeof(payload->'map') is distinct from 'object' or
    jsonb_typeof(payload->'map'->'pieces') is distinct from 'array' or
    jsonb_typeof(payload->'map'->'tokens') is distinct from 'array' or
    jsonb_typeof(payload->'map'->'areas') is distinct from 'array' or
    jsonb_typeof(payload->'name') is distinct from 'string' or length(payload->>'name') not between 1 and 80 or
    payload->'published' is distinct from 'false'::jsonb then
   return jsonb_build_object('error','Invalid imported scene.');
 end if;
 -- Serialize against catalog replacements and autosaves using the same lock.
 select version into cv from battlemap_room.gm_workspace where key='battlemap.scenes.v1' for update;
 if cv is null then return jsonb_build_object('error','The shared workspace is unavailable.'); end if;
 select scene,revision into existing,v from battlemap_room.saved_scene_records where scene_id=requested_scene;
 if found then
   if existing is distinct from payload then return jsonb_build_object('error','Scene changed on another device.'); end if;
   return jsonb_build_object('revision',v,'catalogVersion',cv,'created',false);
 end if;
 select coalesce(max(sort_order),0)+1 into new_order from battlemap_room.saved_scene_records;
 insert into battlemap_room.saved_scene_records(scene_id,scene,sort_order) values(requested_scene,payload,new_order) returning revision into v;
 update battlemap_room.gm_workspace set version=version+1 where key='battlemap.scenes.v1' returning version into cv;
 return jsonb_build_object('revision',v,'catalogVersion',cv,'created',true);
end;
$function$;
revoke all on function battlemap_room.create_saved_scene_record(text,jsonb) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.battlemap_saved_scene(ticket uuid, operation text, requested_scene text DEFAULT NULL::text, payload jsonb DEFAULT NULL::jsonb, expected_revision bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v bigint; result jsonb; cv bigint;
begin
if battlemap_room.viewer(ticket) is distinct from 'gm' then return jsonb_build_object('error','Sign in as GM.'); end if;
if operation='list' then select coalesce(jsonb_agg(jsonb_build_object('metadata',scene-'map','revision',revision) order by sort_order),'[]'::jsonb) into result from battlemap_room.saved_scene_records; return result;
elsif operation='load' then select jsonb_build_object('scene',scene,'revision',revision) into result from battlemap_room.saved_scene_records where scene_id=requested_scene; return coalesce(result,jsonb_build_object('error','Scene not found.'));
elsif operation='create' then
return battlemap_room.create_saved_scene_record(requested_scene,payload);
elsif operation='save' then
if jsonb_typeof(payload) is distinct from 'object' or payload->>'id' is distinct from requested_scene or jsonb_typeof(payload->'map') is distinct from 'object' or expected_revision is null then return jsonb_build_object('error','Invalid scene.'); end if;
perform 1 from battlemap_room.gm_workspace where key='battlemap.scenes.v1' for update;
update battlemap_room.saved_scene_records set scene=payload,revision=revision+1,updated_at=now() where scene_id=requested_scene and revision=expected_revision returning revision into v;
if v is null then return jsonb_build_object('error','Scene changed on another device.'); end if;
update battlemap_room.gm_workspace set version=version+1 where key='battlemap.scenes.v1' returning version into cv;
return jsonb_build_object('revision',v,'catalogVersion',cv);
end if;
return jsonb_build_object('error','Invalid operation.');
end $function$;
