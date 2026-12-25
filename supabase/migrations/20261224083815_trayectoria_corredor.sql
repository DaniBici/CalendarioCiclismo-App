-- Trayectoria de un corredor hasta la temporada `p_season`: el equipo actual
-- ("yearTo" nulo) y los anteriores, del más reciente al más antiguo. Una fila
-- por estancia seguida en el mismo equipo, con el último nombre que tuvo en
-- ella. Un periodo a prueba seguido de contrato en el mismo equipo no lleva
-- fila propia.
create function public.rider_team_history(p_rider_id text, p_season integer)
returns table ("teamName" text, "yearFrom" integer, "yearTo" integer, "isTrainee" boolean, "teamId" text)
language sql
stable
security definer
set search_path to ''
as $function$
  with uci as (
    select u."structureId", s.year, s."isTrainee", s."startDate", coalesce(ts.name, u.name) as name
    from public.rider_uci_seasons s
    join public.uci_team_seasons u on u."uciTeamId" = s."uciTeamId" and u.year = s.year
    left join public.team_seasons ts on u.year >= 2026 and ts."teamId" = u."teamId" and ts.year = u.year
    where s."riderId" = p_rider_id and s.year <= p_season
  ),
  -- La UCI puede tardar en dar de alta la temporada: el equipo actual es el de la afiliación propia.
  propia as (
    select coalesce(e."structureId", a."teamId") as "structureId", a.year, false as "isTrainee", a."dateFrom" as "startDate", ts.name
    from public.rider_team_affiliations a
    left join public.team_seasons ts on ts."teamId" = a."teamId" and ts.year = a.year
    left join lateral (
      select u."structureId" from public.uci_team_seasons u
      where u."teamId" = a."teamId" order by u.year desc limit 1) e on true
    where a."riderId" = p_rider_id and a.year = p_season and a."affiliationType" = 'regular'
  ),
  todas as (select * from uci union all select * from propia),
  actual as (
    select t."structureId" from (
      select p.*, 0 as orden from propia p
      union all
      select u.*, 1 from uci u where u.year = p_season and not u."isTrainee") t
    order by t.orden, t."startDate" desc nulls last limit 1
  ),
  anios as (
    select t."structureId", t."isTrainee", t.year, max(t."startDate") as "startDate",
           (array_agg(t.name order by t."startDate" desc nulls last) filter (where t.name is not null))[1] as name
    from todas t group by t."structureId", t."isTrainee", t.year
  ),
  tramos as (
    select n."structureId", n."isTrainee", min(n.year) as desde, max(n.year) as hasta, max(n."startDate") as "startDate",
           (array_agg(n.name order by n.year desc) filter (where n.name is not null))[1] as name
    from (select a.*, a.year - row_number() over (partition by a."structureId", a."isTrainee" order by a.year) as isla from anios a) n
    group by n."structureId", n."isTrainee", n.isla
  ),
  filas as (
    select t.*, t.hasta = p_season and not t."isTrainee" and t."structureId" in (select c."structureId" from actual c) as es_actual
    from tramos t
  )
  select f.name, f.desde, case when not f.es_actual then f.hasta end, f."isTrainee",
         coalesce(
           (select u."teamId" from public.uci_team_seasons u
            where u."structureId" = f."structureId" and u."teamId" is not null and public.has_team_page(u."teamId", p_season)
            order by u.year desc limit 1),
           case when public.has_team_page(f."structureId", p_season) then f."structureId" end)
  from filas f
  where f.name is not null
    and not (f."isTrainee" and exists (
      select 1 from tramos r
      where not r."isTrainee" and r."structureId" = f."structureId" and f.hasta between r.desde - 1 and r.hasta))
  order by f.es_actual desc, f.hasta desc, f.desde desc, f."startDate" desc nulls last, f.name
$function$;
revoke all on function public.rider_team_history(text, integer) from public;
grant execute on function public.rider_team_history(text, integer) to anon, authenticated, cc_agent, cc_publicador;

comment on table public.rider_uci_seasons is
  'Temporadas de carretera de cada corredor según la UCI. Se leen con rider_team_history.';
