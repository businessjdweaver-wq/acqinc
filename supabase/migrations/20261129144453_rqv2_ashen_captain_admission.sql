-- Register The Ashen Captain in the existing Adventure Path RPCs.
-- Keep the live function bodies and grants outside these specific changes.
do $migration$
declare
  admission_sql text := pg_get_functiondef('rq_v2.adventure_admit(text,text,jsonb)'::regprocedure);
  reward_sql text := pg_get_functiondef('rq_v2.settle_preview_victory_with_rewards(uuid)'::regprocedure);
  old_nodes constant text := $nodes$'lumbermill','sluice','scavengers','grove','tower'$nodes$;
  tower_rewards constant text := $nodes$'scavengers','tower'$nodes$;
  prerequisite_anchor constant text := $anchor$ if p_node_id in ('granary','lore') and not exists ($anchor$;
  captain_prerequisite constant text := $prerequisite$
 if p_path_id='ashes_01' and p_node_id='captain' and not exists (
  select 1 from rq_v2.adventure_preview_clears
  where user_id=u and path_id='ashes_01' and node_id in ('grove','tower')
 ) then raise exception 'Complete the Ashen Grove or the Signal Tower before the Ashen Captain';end if;
$prerequisite$;
  reward_check text;
begin
  if cardinality(string_to_array(admission_sql, old_nodes)) <> 2
      or cardinality(string_to_array(admission_sql, prerequisite_anchor)) <> 2
      or cardinality(string_to_array(reward_sql, tower_rewards)) <> 2 then
    raise exception 'Adventure Path RPC definitions differ from expected migration inputs';
  end if;

  execute replace(
    replace(admission_sql, old_nodes, old_nodes || ',''captain'''),
    prerequisite_anchor, captain_prerequisite || prerequisite_anchor
  );
  execute replace(reward_sql, tower_rewards, tower_rewards || ',''captain''');

  select pg_get_expr(conbin, conrelid) into strict reward_check
  from pg_constraint
  where conrelid='rq_v2.encounter_reward_rolls'::regclass
    and conname='encounter_reward_rolls_valid' and contype='c';

  execute format(
    $ddl$alter table rq_v2.encounter_reward_rolls
      add constraint encounter_reward_rolls_valid_with_captain
      check ((%s) or (path_id='ashes_01' and node_id='captain'
        and reward_kind in ('support','common_pull','uncommon_pull','roster_token')))$ddl$,
    reward_check
  );
  alter table rq_v2.encounter_reward_rolls drop constraint encounter_reward_rolls_valid;
  alter table rq_v2.encounter_reward_rolls
    rename constraint encounter_reward_rolls_valid_with_captain to encounter_reward_rolls_valid;
end
$migration$;
