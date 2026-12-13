-- IDs 26–45 are the three-star roster in catalog order. Existing IDs and item keys stay stable.
begin;

alter table public.rq_v2_purchase_receipts drop constraint rq_v2_purchase_receipts_item_check;
alter table public.rq_v2_purchase_receipts add constraint rq_v2_purchase_receipts_item_check
  check (item in ('card_pull','hero_card_pull','rare_card_pull','roster_slot'));

CREATE OR REPLACE FUNCTION public.rq_v2_purchase(p_item text, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare u uuid:=auth.uid(); s public.rq_v2_collection; old_result jsonb; price integer; result jsonb; card jsonb; cards jsonb:='[]'::jsonb; gold_after bigint; unlocked boolean; hero_success boolean; v_idx integer; v_slot integer; v_count integer; rare_success boolean; v_character integer;
begin
 if u is null then raise exception 'Authentication required';end if;
 if p_request_id is null then raise exception 'Request ID required';end if;
 if p_item not in ('card_pull','hero_card_pull','rare_card_pull','roster_slot') or p_item is null then raise exception 'Unknown store item';end if;
 perform public.rq_v2_initialize();
 select * into s from public.rq_v2_collection where user_id=u for update;
 select r.result into old_result from public.rq_v2_purchase_receipts r where r.user_id=u and r.request_id=p_request_id;
 if old_result is not null then
  if (select item from public.rq_v2_purchase_receipts where user_id=u and request_id=p_request_id)<>p_item then raise exception 'Request ID reused for different item';end if;
  return old_result;
 end if;
 price:=case p_item when 'card_pull' then 250 when 'hero_card_pull' then 500 when 'rare_card_pull' then 1000 else 1500 end;
 update rq_v2.economy_accounts set balance=balance-price where user_id=u and currency='gold' and balance>=price returning balance into gold_after;
 if not found then raise exception 'Insufficient V2 gold';end if;
 if p_item='rare_card_pull' then
  rare_success:=random()<0.75;
  v_count:=case when rare_success then 1 else 2 end;
  -- Roll the archetype once, including when a pack contains two power cards.
  v_character:=(case when rare_success then 26 else 6 end)+floor(random()*20)::integer;
  for v_idx in 1..v_count loop
   card:=jsonb_build_object(
    'id',gen_random_uuid(),'character',v_character,'slot',floor(random()*3)::integer,
    'level',1,'receivedAt',extract(epoch from now())*1000,'expiresAt',null,
    'goldValue',25,'source','rare-store','rarity',case when rare_success then 'rare' else 'uncommon' end
   );
   cards:=cards||jsonb_build_array(card);
  end loop;
  update public.rq_v2_collection set inbox=inbox||cards,updated_at=now() where user_id=u;
 elsif p_item in ('card_pull','hero_card_pull') then
  unlocked:=(select count(*)>=3 from jsonb_array_elements(s.roster_members) x where (x.value->>'archetype')::integer<6);
  hero_success:=(p_item='hero_card_pull' and unlocked and random()<0.75);
  v_count:=case when p_item='hero_card_pull' and not hero_success then 3 else 1 end;
  for v_idx in 1..v_count loop
   v_slot:=floor(random()*3)::integer;
   card:=jsonb_build_object('id',gen_random_uuid(),'character',
     (case when hero_success then 6+floor(random()*20)::integer
           when unlocked and random()<0.20 then 6+floor(random()*20)::integer
           else floor(random()*6)::integer end),
     'slot',v_slot,'level',1,'receivedAt',extract(epoch from now())*1000,
     'expiresAt',null,'goldValue',25,'source',case when p_item='hero_card_pull' then 'hero-store' else 'store' end);
   cards:=cards||jsonb_build_array(card);
  end loop;
  update public.rq_v2_collection set inbox=inbox||cards,updated_at=now() where user_id=u;
 else
  update public.rq_v2_collection set roster_slots=roster_slots+1,updated_at=now() where user_id=u;
 end if;
 insert into rq_v2.economy_events(user_id,event_key,currency,amount) values(u,'v2:store:'||p_request_id::text,'gold',-price);
 result:=jsonb_build_object('item',p_item,'price',price,'gold',gold_after,'rosterSlots',s.roster_slots+case when p_item='roster_slot' then 1 else 0 end,'card',case when jsonb_array_length(cards)=1 then cards->0 else null end,'cards',cards,'heroSuccess',coalesce(hero_success,false));
 insert into public.rq_v2_purchase_receipts(user_id,request_id,item,price,result) values(u,p_request_id,p_item,price,result);
 return result;
end $function$;

CREATE OR REPLACE FUNCTION public.rq_v2_recruit_card(p_card_id uuid, p_character_name text, p_target_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare u uuid:=auth.uid(); s public.rq_v2_collection; c jsonb; members jsonb; member jsonb; newer jsonb; ident uuid; archetype integer; power_index integer; old_level integer; nm text;
begin
 if u is null then raise exception 'Sign in required';end if;
 select * into s from public.rq_v2_collection where user_id=u for update;
 if not found then raise exception 'Collection not initialized';end if;
 select x.value into c from jsonb_array_elements(s.inbox) x where x.value->>'id'=p_card_id::text limit 1;
 if c is null then raise exception 'Card not found';end if;
 archetype:=(c->>'character')::integer; power_index:=(c->>'slot')::integer;
 if archetype not between 0 and 127 or power_index not between 0 and 2 then raise exception 'Invalid card';end if;
 members:=s.roster_members;
 if p_target_id is null then
  nm:=trim(coalesce(p_character_name,''));
  if length(nm)<1 or length(nm)>60 then raise exception 'Character name must be 1 to 60 characters';end if;
  if jsonb_array_length(members)>=s.roster_slots then raise exception 'No free roster slot';end if;
  ident:=gen_random_uuid();
  newer:=jsonb_build_object('id',ident,'archetype',archetype,'name',nm,'level',case when archetype between 26 and 45 then 200 when archetype>=6 then 100 else 1 end,'powerLevels',jsonb_build_object(power_index::text,1),'powers',jsonb_build_array(power_index),'recruitedAt',now());
  members:=members||jsonb_build_array(newer);
 else
  select x.value into member from jsonb_array_elements(members) x where x.value->>'id'=p_target_id::text limit 1;
  if member is null then raise exception 'Target character not found';end if;
  if (member->>'archetype')::integer<>archetype then raise exception 'Card archetype does not match character';end if;
  old_level:=coalesce((member->'powerLevels'->>power_index::text)::integer,0);
  if old_level>=4 then raise exception 'Power already at maximum level';end if;
  newer:=jsonb_set(member,'{powerLevels}',coalesce(member->'powerLevels','{}'::jsonb)||jsonb_build_object(power_index::text,old_level+1),true);
  newer:=jsonb_set(newer,'{powers}',(select coalesce(jsonb_agg(distinct v),'[]'::jsonb) from jsonb_array_elements(coalesce(member->'powers','[]'::jsonb)||jsonb_build_array(power_index)) v),true);
  select coalesce(jsonb_agg(case when x.value->>'id'=p_target_id::text then newer else x.value end),'[]'::jsonb) into members from jsonb_array_elements(members) x;
  ident:=p_target_id;
 end if;
 update public.rq_v2_collection set roster_members=members,inbox=(select coalesce(jsonb_agg(x.value),'[]'::jsonb) from jsonb_array_elements(s.inbox) x where x.value->>'id'<>p_card_id::text),updated_at=now() where user_id=u;
 return jsonb_build_object('id',ident,'name',newer->>'name','archetype',archetype,'power',power_index,'powerLevel',(newer->'powerLevels'->>power_index::text)::integer);
end $function$;

CREATE OR REPLACE FUNCTION public.rq_v2_level_character(p_card_id uuid, p_target_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare u uuid:=auth.uid(); s public.rq_v2_collection; c jsonb; m jsonb; updated jsonb; members jsonb; archetype integer; slot integer; current_level integer; cap integer; baseline integer;
begin
 if u is null then raise exception 'Sign in required'; end if;
 select * into s from public.rq_v2_collection where user_id=u for update;
 if not found then raise exception 'Collection not initialized'; end if;
 select x.value into c from jsonb_array_elements(s.inbox) x where x.value->>'id'=p_card_id::text limit 1;
 if c is null then raise exception 'Card unavailable'; end if;
 select x.value into m from jsonb_array_elements(s.roster_members) x where x.value->>'id'=p_target_id::text limit 1;
 if m is null then raise exception 'Character unavailable'; end if;
 archetype:=(m->>'archetype')::integer;slot:=(c->>'slot')::integer;
 if (c->>'character')::integer<>archetype then raise exception 'Card belongs to a different character archetype'; end if;
 if coalesce((m->'powerLevels'->>slot::text)::integer,0)<4 then raise exception 'Maximize the corresponding power before using excess cards for character levels'; end if;
 baseline:=case when archetype between 26 and 45 then 200 when archetype>=6 then 100 else 1 end;
 cap:=case when archetype between 26 and 45 then 300 when archetype>=6 then 200 else 100 end;
 current_level:=greatest(baseline,coalesce((m->>'level')::integer,baseline));
 if current_level>=cap then raise exception 'Character already at level cap'; end if;
 updated:=jsonb_set(m,'{level}',to_jsonb(current_level+1),true);
 select coalesce(jsonb_agg(case when x.value->>'id'=p_target_id::text then updated else x.value end),'[]'::jsonb) into members from jsonb_array_elements(s.roster_members) x;
 update public.rq_v2_collection set roster_members=members,inbox=(select coalesce(jsonb_agg(x.value),'[]'::jsonb) from jsonb_array_elements(s.inbox) x where x.value->>'id'<>p_card_id::text),updated_at=now() where user_id=u;
 return jsonb_build_object('id',p_target_id,'level',current_level+1,'cap',cap);
end $function$;

commit;
