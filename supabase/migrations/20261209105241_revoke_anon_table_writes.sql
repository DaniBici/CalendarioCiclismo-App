-- Retira de anon los privilegios de escritura que no usa ningún cliente
-- publicado, y de authenticated los de TRUNCATE, REFERENCES, TRIGGER y
-- MAINTAIN, que la API no ejerce y que RLS no limita (TRUNCATE ignora las
-- políticas). SELECT de anon se conserva, incluido el SELECT por columna de
-- riders_men y riders_women.
--
-- pg_cron_config guarda secretos y URLs. Su política admin_only ya es
-- USING (false): nadie entra por RLS. send-push y pg_cron la leen como
-- service_role o como propietario (postgres), que no se tocan. A anon y a
-- authenticated se les revoca todo, SELECT incluido.
--
-- No se revoca EXECUTE de set_push_subscription_* ni de
-- delete_push_subscription: las apps instaladas las siguen llamando como anon.
-- service_role, postgres, cc_agent y los workers conservan su ACL.
--
-- Idempotente. La marcha atrás está en revoke_anon_table_writes.down.sql.
-- No aplicar ese archivo como migración.

revoke insert, update, delete, truncate, references, trigger, maintain
  on table
    public.assets,
    public.broadcasts,
    public.challenge_groups,
    public.cx_race_featured,
    public.daily_featured_races,
    public.pg_cron_config,
    public.push_auto_dispatch,
    public.push_notifications,
    public.push_race_filters,
    public.push_race_subscriptions,
    public.push_stage_subscriptions,
    public.push_subscription_categories,
    public.race_classifications,
    public.race_day_videos,
    public.race_days,
    public.race_uci_links,
    public.race_uci_results,
    public.race_uci_stages,
    public.races,
    public.rider_team_affiliations,
    public.rider_transfers,
    public.riders_men,
    public.riders_women,
    public.saneo_0819_rider_merges,
    public.saneo_0819_startlist_bak,
    public.start_order_entries,
    public.start_order_entries_resolved,
    public.startlist_riders,
    public.startlist_teams,
    public.team_seasons,
    public.teams,
    public.today_highlights,
    public.uci_ranking_penalties,
    public.uci_ranking_seasons,
    public.uci_rider_ranking,
    public.uci_team_ranking_official,
    public.uci_team_rankings
  from anon;

revoke all on table public.pg_cron_config from anon, authenticated;

revoke truncate, references, trigger, maintain
  on table
    public.assets,
    public.broadcasts,
    public.challenge_groups,
    public.cx_race_featured,
    public.daily_featured_races,
    public.push_auto_dispatch,
    public.push_notifications,
    public.push_race_filters,
    public.push_race_subscriptions,
    public.push_stage_subscriptions,
    public.push_subscription_categories,
    public.race_classifications,
    public.race_day_videos,
    public.race_days,
    public.race_uci_links,
    public.race_uci_results,
    public.race_uci_stages,
    public.races,
    public.rider_team_affiliations,
    public.rider_transfers,
    public.riders_men,
    public.riders_women,
    public.saneo_0819_rider_merges,
    public.saneo_0819_startlist_bak,
    public.start_order_entries,
    public.start_order_entries_resolved,
    public.startlist_riders,
    public.startlist_teams,
    public.team_seasons,
    public.teams,
    public.today_highlights,
    public.uci_ranking_penalties,
    public.uci_ranking_seasons,
    public.uci_rider_ranking,
    public.uci_team_ranking_official,
    public.uci_team_rankings
  from authenticated;

notify pgrst, 'reload schema';

do $$
begin
  if has_table_privilege('anon', 'public.races', 'INSERT')
     or has_table_privilege('anon', 'public.races', 'UPDATE')
     or has_table_privilege('anon', 'public.races', 'DELETE')
     or has_table_privilege('anon', 'public.races', 'TRUNCATE')
     or has_table_privilege('anon', 'public.riders_men', 'INSERT')
     or has_table_privilege('anon', 'public.start_order_entries_resolved', 'INSERT')
     or has_table_privilege('anon', 'public.uci_ranking_penalties', 'TRUNCATE')
     or has_table_privilege('anon', 'public.pg_cron_config', 'SELECT')
     or has_table_privilege('anon', 'public.pg_cron_config', 'INSERT')
     or has_table_privilege('authenticated', 'public.races', 'TRUNCATE')
     or has_table_privilege('authenticated', 'public.pg_cron_config', 'SELECT')
  then
    raise exception 'anon o authenticated conservan un privilegio que esta migración retira';
  end if;

  if not has_table_privilege('anon', 'public.races', 'SELECT')
     or not has_column_privilege('anon', 'public.riders_men', 'id', 'SELECT')
     or not has_column_privilege('anon', 'public.riders_women', 'lastName', 'SELECT')
     or not has_table_privilege('authenticated', 'public.races', 'INSERT')
     or not has_table_privilege('authenticated', 'public.races', 'UPDATE')
     or not has_table_privilege('authenticated', 'public.races', 'DELETE')
     or not has_table_privilege('authenticated', 'public.race_day_videos', 'SELECT')
     or not has_table_privilege('service_role', 'public.pg_cron_config', 'INSERT')
     or not has_table_privilege('service_role', 'public.pg_cron_config', 'SELECT')
  then
    raise exception 'esta migración ha retirado un privilegio que los clientes siguen necesitando';
  end if;
end $$;
