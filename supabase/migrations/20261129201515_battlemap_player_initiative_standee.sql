CREATE OR REPLACE FUNCTION public.battlemap_scene_publish(ticket uuid, requested_scene text, operation text, payload jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare role_name text:=battlemap_room.scene_viewer(ticket, requested_scene); st battlemap_room.encounters%rowtype; bucket text; c jsonb; next_scene jsonb; items jsonb; actor battlemap_room.players%rowtype; sender text; chat_event battlemap_room.events%rowtype; chat_id bigint; moderation text; delta jsonb; known jsonb; explicit_changes jsonb:='[]'::jsonb;
begin
 perform 1 from battlemap_room.scene_lifecycle where singleton for share;
 if requested_scene is null or battlemap_room.scene_viewer(ticket, requested_scene) is null then
  return jsonb_build_object('error','This scene is unavailable.');
 end if;
 if not exists(select 1 from battlemap_room.encounters e where e.scene_id=requested_scene) then
  return jsonb_build_object('error','This scene is unavailable.');
 end if;
 perform set_config('battlemap.encounter_scope', (select e.event_scope::text
  from battlemap_room.encounters e where e.scene_id=requested_scene), true);
 select * into st from battlemap_room.encounters where scene_id=requested_scene for update;
 role_name:=battlemap_room.scene_viewer(ticket, requested_scene);
 if role_name is null then return jsonb_build_object('error','This scene is unavailable.');end if;
 if operation='patch' and role_name='gm' then
  if st.scene is null or (payload->>'revision')::bigint is distinct from st.revision then return jsonb_build_object('error','The scene changed. Try again.');end if;
  if jsonb_typeof(payload->'changes') is distinct from 'array' or jsonb_array_length(payload->'changes')>5000 or pg_column_size(payload)>12000000 then return jsonb_build_object('error','Invalid scene changes.');end if;

  if exists(select 1 from jsonb_array_elements(payload->'changes') j where
   coalesce(j->>'bucket','') not in ('pieces','tokens','areas') or length(coalesce(j->>'id','')) not between 1 and 120
   or not (j ? 'item') or (j->'item' <> 'null'::jsonb and
     (jsonb_typeof(j->'item') is distinct from 'object' or j->'item'->>'roomId' is distinct from j->>'id')))
   or exists(select 1 from jsonb_array_elements(payload->'changes') j group by j->>'bucket',j->>'id' having count(*)>1)
  then return jsonb_build_object('error','Invalid scene changes.');end if;
  next_scene:=st.scene;
  foreach bucket in array array['pieces','tokens','areas'] loop
   select jsonb_object_agg(j->>'id',j->'item') into delta from jsonb_array_elements(payload->'changes') j where j->>'bucket'=bucket;
   if delta is null then continue;end if;
   select coalesce(jsonb_object_agg(t->>'roomId',t) filter(where t->>'roomId' is not null),'{}'::jsonb) into known
   from jsonb_array_elements(coalesce(st.scene->bucket,'[]')) t;
   select explicit_changes||coalesce(jsonb_agg(jsonb_build_object('bucket',bucket,'id',d.key,'item',d.value)),'[]'::jsonb)
    into explicit_changes from jsonb_each(delta) d where coalesce(known->d.key,'null'::jsonb) is distinct from d.value;
   select coalesce(jsonb_agg(v.item order by v.ord),'[]'::jsonb) into items from (
    select coalesce(delta->(t.item->>'roomId'),t.item) item,t.ord
     from jsonb_array_elements(coalesce(st.scene->bucket,'[]')) with ordinality t(item,ord)
    union all select d.value,100000+row_number() over() from jsonb_each(delta) d where not known ? d.key
   ) v where v.item<>'null'::jsonb;
   next_scene:=jsonb_set(next_scene,array[bucket],items,true);
  end loop;
  if jsonb_array_length(explicit_changes)>0 then
   perform set_config('battlemap.explicit_delta','yes',true);
   update battlemap_room.encounters set scene=next_scene,revision=revision+1 where scene_id=requested_scene;
   perform set_config('battlemap.explicit_delta','no',true);
   if pg_column_size(explicit_changes)>120000 then
    perform battlemap_room.emit('reset',jsonb_build_object('revision',st.revision+1));
   else
    perform battlemap_room.emit('delta',jsonb_build_object('revision',st.revision+1,'changes',explicit_changes));
   end if;
  end if;
 elsif operation='initiative' and role_name='gm' then
  if jsonb_typeof(payload->'entries') is distinct from 'array' or pg_column_size(payload)>60000 then return jsonb_build_object('error','Invalid initiative order.');end if;
  update battlemap_room.encounters set initiative=payload where scene_id=requested_scene;
  perform battlemap_room.emit('initiative','{}');
 elsif operation='chat_moderate' and role_name='gm' then
  moderation:=payload->>'action';
  if coalesce(payload->>'id','') !~ '^[0-9]{1,18}$' or moderation is null or moderation not in ('hide','show','delete') then
   return jsonb_build_object('error','Choose a valid chat item.');
  end if;
  chat_id:=(payload->>'id')::bigint;
  select * into chat_event from battlemap_room.events where id=chat_id and kind='chat' and encounter_scope=st.event_scope for update;
  if not found then return jsonb_build_object('error','That chat item is no longer available.');end if;
  if moderation='delete' then
   delete from battlemap_room.events where id=chat_id;
  else
   update battlemap_room.events set body=jsonb_set(body,'{hidden}',to_jsonb(moderation='hide')) where id=chat_id;
  end if;
  perform battlemap_room.emit('chat_moderation',jsonb_build_object('id',chat_id,'action',moderation)
   ||case when moderation='show' then jsonb_build_object('message',chat_event.body-'hidden') else '{}'::jsonb end,chat_event.gm_only);
 elsif operation='clear_chat' and role_name='gm' then
  delete from battlemap_room.events where kind='chat' and encounter_scope=st.event_scope;
  perform battlemap_room.emit('clear_chat','{}');
 elsif operation in ('chat','ping') then
  if payload is null or pg_column_size(payload)>25000 then return jsonb_build_object('error','That entry is too large.');end if;
  if role_name='gm' then sender:='GM';else
   select * into actor from battlemap_room.players where token=ticket;
   sender:=coalesce(nullif(actor.display_name,''),actor.profile);
  end if;
  if operation='chat' then
   perform battlemap_room.emit('chat',jsonb_build_object('card',payload->'card','sender',sender),coalesce(payload->>'audience','')='gm');
   if role_name='player' and (not st.paused or not battlemap_room.scene_pause_applies(ticket)) and jsonb_typeof(payload->'initiative')='object' and coalesce(payload->>'audience','')<>'gm' then
    declare chosen jsonb; score numeric; k text; updated_entries jsonb;
    begin
     score:=(payload->'initiative'->>'total')::numeric;
     select t into chosen from jsonb_array_elements(coalesce(st.scene->'tokens','[]')) t where t->>'roomId'=coalesce(nullif(payload->'initiative'->>'standeeId',''),actor.character_key) and coalesce(t->>'incognito','false')<>'true'
      and (exists(select 1 from battlemap_room.controllers c where c.profile=actor.profile and c.standee_id=t->>'roomId') or t->>'familiarOwner'=actor.profile);
     if chosen is null or score is null or score not between -99 and 999 then return jsonb_build_object('error','Initiative could not be registered for this character. Check scene placement and ownership.'); end if;
     if chosen is not null and score between -99 and 999 then
      k:=coalesce(chosen->>'initiativeKey',chosen->>'roomId');
      updated_entries:=coalesce((select jsonb_agg(e) from jsonb_array_elements(st.initiative->'entries') e where e->>0<>k and (e->1->>'roomId') is distinct from (chosen->>'roomId')),'[]')||jsonb_build_array(jsonb_build_array(k,jsonb_build_object('name',coalesce(nullif(chosen->>'displayName',''),nullif(chosen->>'name',''),sender),'total',score,'roomId',chosen->>'roomId')));
      update battlemap_room.encounters set initiative=jsonb_set(st.initiative,'{entries}',updated_entries) where scene_id=requested_scene;
      perform battlemap_room.emit('initiative','{}');
     end if;
    end;
   end if;
  else
   if jsonb_typeof(payload->'x') is distinct from 'number' or jsonb_typeof(payload->'y') is distinct from 'number' or jsonb_typeof(payload->'z') is distinct from 'number' or (payload->>'x')::numeric not between 0 and 40 or (payload->>'y')::numeric not between 0 and 40 or (payload->>'z')::numeric not between 0 and 12 then return jsonb_build_object('error','Invalid ping.');end if;
   perform battlemap_room.emit('ping',jsonb_build_object(
    'x',payload->'x','y',payload->'y','z',payload->'z','name',sender,
    'recenter',role_name='gm' and payload->'recenter'='true'::jsonb,
    'normal',case when jsonb_typeof(payload->'normal')='array' then
     case when jsonb_array_length(payload->'normal')=3 then payload->'normal' end
    end
   ));
  end if;
 else return jsonb_build_object('error','That action is unavailable.');end if;
 return jsonb_build_object('ok',true);
end $function$
;
