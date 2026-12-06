create table battlemap_room.player_preferences (
 profile text primary key references battlemap_room.profiles(name) on delete cascade,
 value jsonb not null default '{}'::jsonb check (jsonb_typeof(value) = 'object'),
 updated_at timestamptz not null default clock_timestamp()
);

alter table battlemap_room.player_preferences enable row level security;
revoke all on table battlemap_room.player_preferences from public, anon, authenticated;

create or replace function public.battlemap_room_player_preferences(
 ticket uuid,
 settings jsonb default null
) returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
 viewer_role text;
 profile_key text;
 saved jsonb;
begin
 viewer_role := battlemap_room.viewer(ticket);
 if viewer_role is distinct from 'player' then
  return jsonb_build_object('error', 'Player preferences are unavailable.');
 end if;

 select player.profile into profile_key
 from battlemap_room.players player
 join battlemap_room.profiles account on account.name = player.profile and account.approved
 where player.token = ticket;
 if profile_key is null then
  return jsonb_build_object('error', 'Choose your profile again.');
 end if;

 if settings is null then
  select preference.value into saved
  from battlemap_room.player_preferences preference
  where preference.profile = profile_key;
  return coalesce(saved, '{}'::jsonb);
 end if;

 if jsonb_typeof(settings) is distinct from 'object'
    or octet_length(settings::text) > 32000 then
  return jsonb_build_object('error', 'Invalid player preferences.');
 end if;

 insert into battlemap_room.player_preferences(profile, value)
 values(profile_key, settings)
 on conflict (profile) do update
  set value = excluded.value, updated_at = clock_timestamp()
 returning value into saved;

 return saved;
end;
$$;

revoke all on function public.battlemap_room_player_preferences(uuid, jsonb) from public;
grant execute on function public.battlemap_room_player_preferences(uuid, jsonb) to anon, authenticated;
