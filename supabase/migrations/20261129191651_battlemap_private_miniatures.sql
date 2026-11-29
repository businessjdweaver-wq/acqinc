insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('battlemap-miniatures','battlemap-miniatures',false,25165824,
 array['model/gltf-binary','model/stl','application/zip','application/vnd.unity'])
on conflict (id) do nothing;

create policy battlemap_miniatures_gateway_only on storage.objects
 as restrictive for all to anon, authenticated
 using (bucket_id <> 'battlemap-miniatures')
 with check (bucket_id <> 'battlemap-miniatures');

create table battlemap_room.miniature_uploads (
 scene_id text not null references battlemap_room.encounters(scene_id) on delete cascade,
 object_id text not null,
 profile text not null,
 asset_ref text not null check (asset_ref ~ '^[a-f0-9]{64}$'),
 primary key (scene_id, object_id, profile, asset_ref)
);
alter table battlemap_room.miniature_uploads enable row level security;

create function battlemap_room.miniature_access(
 ticket uuid, requested_scene text, object_id text, asset_ref text, operation text
) returns boolean language plpgsql stable set search_path = '' as $$
declare
 viewer_role text;
 actor text;
 tokens jsonb;
 token jsonb;
begin
 if ticket is null or requested_scene is null or length(requested_scene) not between 1 and 120
    or asset_ref is null or asset_ref !~ '^[a-f0-9]{64}$' then return false; end if;
 viewer_role:=battlemap_room.scene_viewer(ticket, requested_scene);
 if viewer_role is null then return false; end if;
 select e.scene->'tokens' into tokens from battlemap_room.encounters e where e.scene_id=requested_scene;
 if jsonb_typeof(tokens) is distinct from 'array' then return false; end if;
 if viewer_role='player' then
  select p.profile into actor from battlemap_room.players p
  where p.token=ticket and p.updated > now()-interval '35 minutes';
  if actor is null then return false; end if;
 end if;
 if operation='upload' then
  if object_id is null or length(object_id) not between 1 and 120 then return false; end if;
  if viewer_role='gm' then return true; end if;
  return exists(select 1 from jsonb_array_elements(tokens) t
    join battlemap_room.controllers c on c.standee_id=t->>'roomId' and c.profile=actor
    where t->>'roomId'=object_id and battlemap_room.player_token(t) is not null
      and not coalesce(t->'conditions' ?| array['invisible','obscured'], false));
 elsif operation='download' then
  for token in select t from jsonb_array_elements(tokens) t
   where t->'miniature'->>'assetRef'=asset_ref and (object_id is null or t->>'roomId'=object_id)
  loop
   if viewer_role='gm' or (battlemap_room.player_token(token) is not null
       and not coalesce(token->'conditions' ?| array['invisible','obscured'], false)) then return true; end if;
  end loop;
 end if;
 return false;
end;
$$;
revoke all on function battlemap_room.miniature_access(uuid,text,text,text,text) from public, anon, authenticated;

-- The gateway's service role may authorize an individual file or record a
-- completed upload. Browser roles cannot call this function or read the bucket.
create function public.battlemap_miniature_storage(
 ticket uuid, requested_scene text, object_id text, asset_ref text, operation text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare actor text;
begin
 if operation in ('download','upload') then
  return battlemap_room.miniature_access(ticket,requested_scene,object_id,asset_ref,operation);
 end if;
 if operation is distinct from 'receipt'
    or not battlemap_room.miniature_access(ticket,requested_scene,object_id,asset_ref,'upload')
    or not exists(select 1 from storage.objects s where s.bucket_id='battlemap-miniatures' and s.name=asset_ref)
 then return false; end if;
 select p.profile into actor from battlemap_room.players p where p.token=ticket;
 if actor is not null then
  insert into battlemap_room.miniature_uploads values(requested_scene,object_id,actor,asset_ref)
  on conflict do nothing;
 end if;
 return true;
end;
$$;
revoke all on function public.battlemap_miniature_storage(uuid,text,text,text,text) from public, anon, authenticated;
grant execute on function public.battlemap_miniature_storage(uuid,text,text,text,text) to service_role;
