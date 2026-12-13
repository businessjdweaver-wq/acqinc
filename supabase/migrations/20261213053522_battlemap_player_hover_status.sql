-- Add an optional hover update to the revision-checked player conditions action.
do $migration$
declare
 definition text:=pg_get_functiondef('public.battlemap_scene_customize(uuid,text,text,text,jsonb,bigint)'::regprocedure);
 before text:=$before$ elsif action='conditions' and jsonb_typeof(value)='array' then
  if jsonb_array_length(value)>24 or exists(select from jsonb_array_elements_text(value) x where x is null or x not in ('prone','grappled','restrained','stunned','paralyzed','petrified','incapacitated','poisoned','blinded','deafened','invisible','obscured','exhaustion','unconscious','dead','concentrating','charmed','frightened','blue','green','yellow')) then
   return jsonb_build_object('error','Invalid status effects.');
  end if;
  obj:=jsonb_set(obj,'{conditions}',coalesce((
   select jsonb_agg(distinct x) from (
    select x from jsonb_array_elements_text(coalesce(obj->'conditions','[]')) x where x not in ('prone','grappled','restrained','stunned','paralyzed','petrified','incapacitated','poisoned','blinded','deafened','invisible','obscured','exhaustion','unconscious','dead','concentrating','charmed','frightened','blue','green','yellow')
    union all select x from jsonb_array_elements_text(value) x
   ) marks
  ),'[]'));$before$;
 after text:=$after$ elsif bucket='tokens' and action='conditions' then
  declare marks jsonb; hover jsonb; altitude numeric;
  begin
  marks:=case when jsonb_typeof(value)='object' then value->'conditions' else value end;
  hover:=case when jsonb_typeof(value)='object' then value->'hover' end;
  if jsonb_typeof(marks) is distinct from 'array' then return jsonb_build_object('error','Invalid status effects.'); end if;
  if jsonb_array_length(marks)>24 or exists(select from jsonb_array_elements_text(marks) x where x is null or x not in ('prone','grappled','restrained','stunned','paralyzed','petrified','incapacitated','poisoned','blinded','deafened','invisible','obscured','exhaustion','unconscious','dead','concentrating','charmed','frightened','blue','green','yellow')) then
   return jsonb_build_object('error','Invalid status effects.');
  end if;
  obj:=jsonb_set(obj,'{conditions}',coalesce((
   select jsonb_agg(distinct x) from (
    select x from jsonb_array_elements_text(coalesce(obj->'conditions','[]')) x where x not in ('prone','grappled','restrained','stunned','paralyzed','petrified','incapacitated','poisoned','blinded','deafened','invisible','obscured','exhaustion','unconscious','dead','concentrating','charmed','frightened','blue','green','yellow')
    union all select x from jsonb_array_elements_text(marks) x
   ) combined_marks
  ),'[]'));
  if hover is not null then
   if obj->>'type' is distinct from 'standee'
      or coalesce(obj->'conditions' ?| array['dead','obscured'],false)
      or jsonb_typeof(hover->'flying') is distinct from 'boolean'
      or jsonb_typeof(hover->'z') is distinct from 'number' then
    return jsonb_build_object('error','That hover adjustment is unavailable.');
   end if;
   altitude:=(hover->>'z')::numeric;
   if altitude not between 0 and 59
      or (hover->>'flying'='false' and (obj->>'flying' is distinct from 'true' or altitude>(obj->>'z')::numeric)) then
    return jsonb_build_object('error','Choose a valid hover altitude or landing.');
   end if;
   obj:=obj||jsonb_build_object('flying',hover->'flying','z',altitude);
  end if;
  end;$after$;
begin
 if strpos(definition,after)>0 then return; end if;
 if strpos(definition,before)=0 then raise exception 'Battlemap conditions action has changed'; end if;
 execute replace(definition,before,after);
end;
$migration$;
