-- Panel privado ADescenso: agregados de solo lectura para generar sus gráficos.
-- Reutiliza las contribuciones que ya alimentan el ránking UCI masculino.
-- No crea tablas ni modifica datos.

create function public.adescenso_team_points(p_season integer, p_from date, p_to date)
returns table ("teamId" text, "displayName" text, "teamCategory" text, "countryCode" text, "jerseyUrl" text, points numeric)
language sql
stable
security definer
set search_path to ''
as $function$
  with aportes as (
    select c.team, sum(c.pts) as pts
    from private.uci_ranking_contributions(p_season::smallint) c
    where c.gender = 'male'
      and c.counted_on between p_from and p_to
    group by c.team
  )
  select
    a.team as "teamId",
    coalesce(ts.name, t.name, a.team) as "displayName",
    coalesce(ts.category, t.category) as "teamCategory",
    upper(coalesce(t."countryCode", '')) as "countryCode",
    coalesce(ts."jerseyUrl", t."jerseyUrl") as "jerseyUrl",
    round(a.pts, 2)::numeric(12,2) as points
  from aportes a
  left join public.teams t on t.id = a.team
  left join lateral (
    select ts.name, ts.category, ts."jerseyUrl"
    from public.team_seasons ts
    where ts."teamId" = a.team and ts.year = p_season
    order by ts.year desc
    limit 1
  ) ts on true
  where a.pts <> 0
  order by a.pts desc, coalesce(ts.name, t.name, a.team);
$function$;

revoke all on function public.adescenso_team_points(integer, date, date) from public;
grant execute on function public.adescenso_team_points(integer, date, date) to anon, authenticated, cc_agent, cc_publicador, service_role;

create function public.adescenso_points_dates(p_season integer)
returns table ("firstDate" date, "lastDate" date)
language sql
stable
security definer
set search_path to ''
as $function$
  select
    min(c.counted_on) as "firstDate",
    max(c.counted_on) as "lastDate"
  from private.uci_ranking_contributions(p_season::smallint) c
  where c.gender = 'male';
$function$;

revoke all on function public.adescenso_points_dates(integer) from public;
grant execute on function public.adescenso_points_dates(integer) to anon, authenticated, cc_agent, cc_publicador, service_role;

create function public.adescenso_rider_season_ranking(p_season integer)
returns table ("riderId" text, "displayName" text, "teamId" text, "teamName" text, "countryCode" text, "jerseyUrl" text, points numeric)
language sql
stable
security definer
set search_path to ''
as $function$
  with aportes as (
    select c.rider_key, c.team, sum(c.pts) as pts
    from private.uci_ranking_contributions(p_season::smallint) c
    where c.gender = 'male'
      and c.rider_key not like 'bib:%'
    group by c.rider_key, c.team
  ),
  total as (
    select a.rider_key, sum(a.pts) as pts
    from aportes a
    group by a.rider_key
  ),
  mejor_equipo as (
    select distinct on (a.rider_key) a.rider_key, a.team
    from aportes a
    order by a.rider_key, a.pts desc, a.team
  )
  select
    t.rider_key as "riderId",
    coalesce(nullif(btrim(coalesce(m."firstName", '') || ' ' || coalesce(m."lastName", '')), ''), t.rider_key) as "displayName",
    e.team as "teamId",
    coalesce(ts.name, tm.name, e.team) as "teamName",
    upper(coalesce(m.nationality, '')) as "countryCode",
    coalesce(ts."jerseyUrl", tm."jerseyUrl") as "jerseyUrl",
    round(t.pts, 2)::numeric(12,2) as points
  from total t
  join mejor_equipo e on e.rider_key = t.rider_key
  left join public.riders_men m on m.id = t.rider_key
  left join public.teams tm on tm.id = e.team
  left join lateral (
    select ts.name, ts."jerseyUrl"
    from public.team_seasons ts
    where ts."teamId" = e.team and ts.year = p_season
    order by ts.year desc
    limit 1
  ) ts on true
  where t.pts <> 0
  order by t.pts desc, 2;
$function$;

revoke all on function public.adescenso_rider_season_ranking(integer) from public;
grant execute on function public.adescenso_rider_season_ranking(integer) to anon, authenticated, cc_agent, cc_publicador, service_role;
