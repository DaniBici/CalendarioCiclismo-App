-- Marcha atrás de revoke_anon_table_writes.sql.
-- Restaura solo los privilegios que esa migración quita, con la ACL leída
-- en producción el 2026-12-09. No concede SELECT de tabla a riders_men ni
-- riders_women: anon solo lo tiene por columna, y esa migración no lo toca.
-- No registrar este archivo como migración.

grant insert, update, delete, truncate, references, trigger, maintain
  on table
    public.assets,
    public.broadcasts,
    public.challenge_groups,
    public.pg_cron_config,
    public.push_auto_dispatch,
    public.push_notifications,
    public.push_race_filters,
    public.push_race_subscriptions,
    public.push_stage_subscriptions,
    public.push_subscription_categories,
    public.race_days,
    public.race_uci_links,
    public.race_uci_results,
    public.race_uci_stages,
    public.races,
    public.rider_team_affiliations,
    public.rider_transfers,
    public.start_order_entries,
    public.start_order_entries_resolved,
    public.startlist_riders,
    public.startlist_teams,
    public.team_seasons,
    public.teams,
    public.today_highlights
  to anon;

grant insert, update, delete, truncate, references, trigger, maintain
  on table public.riders_men, public.riders_women
  to anon;

grant truncate, references, trigger, maintain
  on table
    public.cx_race_featured,
    public.daily_featured_races,
    public.race_classifications,
    public.race_day_videos,
    public.saneo_0819_rider_merges,
    public.saneo_0819_startlist_bak,
    public.uci_ranking_penalties,
    public.uci_ranking_seasons,
    public.uci_rider_ranking,
    public.uci_team_ranking_official,
    public.uci_team_rankings
  to anon;

grant select, insert, update, delete, truncate, references, trigger, maintain
  on table public.pg_cron_config
  to anon, authenticated;

grant truncate, references, trigger, maintain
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
  to authenticated;

notify pgrst, 'reload schema';
