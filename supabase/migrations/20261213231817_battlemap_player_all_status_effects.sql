do $migration$
declare
 definition text:=pg_get_functiondef('public.battlemap_scene_customize(uuid,text,text,text,jsonb,bigint)'::regprocedure);
 old_conditions text:=$old$('prone','grappled','restrained','stunned','paralyzed','petrified','incapacitated','poisoned','blinded','deafened','invisible','obscured','exhaustion','unconscious','dead','concentrating','charmed','frightened','blue','green','yellow')$old$;
 all_conditions text:=$all$('red','prone','grappled','restrained','stunned','paralyzed','petrified','incapacitated','poisoned','blinded','deafened','invisible','obscured','exhaustion','unconscious','dead','concentrating','charmed','frightened','violet','blue','green','yellow','baned','slowed','burning','blessed','protected','inspired')$all$;
begin
 if strpos(definition,all_conditions)>0 and strpos(definition,'jsonb_array_length(marks)>32')>0 then return; end if;
 if strpos(definition,old_conditions)=0 then raise exception 'Battlemap player condition allowlist has changed'; end if;
 if strpos(definition,'jsonb_array_length(marks)>24')=0 then raise exception 'Battlemap player condition limit has changed'; end if;
 definition:=replace(definition,old_conditions,all_conditions);
 definition:=replace(definition,'jsonb_array_length(marks)>24','jsonb_array_length(marks)>32');
 execute definition;
end;
$migration$;
