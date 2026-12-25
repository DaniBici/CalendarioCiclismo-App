-- Trayectoria: el tramo del equipo actual llega hasta el año en que acaba el
-- contrato («’16-27»), y «2027» si empieza y acaba ese año. Sin año de contrato
-- queda abierto («’26-»). El resto de la lectura no cambia.
create or replace function public.season_rider_careers(p_season integer)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  with equipos as materialized (
    select t."teamId" from public.season_teams(p_season) t
  ),
  -- El equipo actual es el de la afiliación propia: la UCI puede tardar en dar de alta la temporada.
  propia as materialized (
    select a."riderId", a."riderGender",
           coalesce((select u."structureId" from public.uci_team_seasons u
                     where u."teamId" = a."teamId" order by u.year desc limit 1), a."teamId") as "structureId",
           a.year, false as "isTrainee", a."dateFrom" as "startDate", ts.name
    from public.rider_team_affiliations a
    join equipos e on e."teamId" = a."teamId"
    left join public.team_seasons ts on ts."teamId" = a."teamId" and ts.year = a.year
    where a.year = p_season and a."affiliationType" = 'regular'
  ),
  actual as (
    select distinct on (p."riderGender", p."riderId") p."riderGender", p."riderId", p."structureId"
    from propia p
    order by p."riderGender", p."riderId", (p."startDate" is null or p."startDate" <= current_date) desc, p."startDate" desc nulls last
  ),
  todas as (
    select s."riderId", s."riderGender", u."structureId", s.year, s."isTrainee", s."startDate", coalesce(ts.name, u.name) as name
    from actual c
    join public.rider_uci_seasons s on s."riderId" = c."riderId" and s."riderGender" = c."riderGender" and s.year <= p_season
    join public.uci_team_seasons u on u."uciTeamId" = s."uciTeamId" and u.year = s.year
    left join public.team_seasons ts on u.year >= 2026 and ts."teamId" = u."teamId" and ts.year = u.year
    union all
    select * from propia
  ),
  anios as (
    select t."riderId", t."riderGender", t."structureId", t."isTrainee", t.year, max(t."startDate") as "startDate",
           (array_agg(t.name order by t."startDate" desc nulls last) filter (where t.name is not null))[1] as name
    from todas t group by 1, 2, 3, 4, 5
  ),
  tramos as materialized (
    select n."riderId", n."riderGender", n."structureId", n."isTrainee", min(n.year) as desde, max(n.year) as hasta,
           max(n."startDate") as "startDate",
           (array_agg(n.name order by n.year desc) filter (where n.name is not null))[1] as name
    from (select a.*, a.year - row_number() over (
            partition by a."riderGender", a."riderId", a."structureId", a."isTrainee" order by a.year) as isla
          from anios a) n
    group by n."riderId", n."riderGender", n."structureId", n."isTrainee", n.isla
  ),
  paginas as materialized (
    select distinct on (x."structureId") x."structureId", x."teamId"
    from (select u."structureId", u."teamId", u.year from public.uci_team_seasons u join equipos e on e."teamId" = u."teamId"
          union all
          select e."teamId", e."teamId", 0 from equipos e) x
    order by x."structureId", x.year desc
  ),
  filas as (
    select t.*, pg."teamId",
           t.hasta = p_season and not t."isTrainee" and t."structureId" = c."structureId" as es_actual
    from tramos t
    join actual c on c."riderId" = t."riderId" and c."riderGender" = t."riderGender"
    left join paginas pg on pg."structureId" = t."structureId"
    where t.name is not null
      and not (t."isTrainee" and exists (
        select 1 from tramos r
        where r."riderId" = t."riderId" and r."riderGender" = t."riderGender" and not r."isTrainee"
          and r."structureId" = t."structureId" and t.hasta between r.desde - 1 and r.hasta))
  ),
  -- Año de fin de contrato; sin él (o vitalicio, 9999), el tramo del equipo actual queda abierto.
  contratos as (
    select 'male' as "riderGender", m.id as "riderId", m."contractUntil" from public.riders_men m where m."contractUntil" between p_season and 9998
    union all
    select 'female', w.id, w."contractUntil" from public.riders_women w where w."contractUntil" between p_season and 9998
  ),
  listas as (
    select f."riderId", jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'teamName', f.name, 'yearFrom', f.desde, 'yearTo', case when f.es_actual then k."contractUntil" else f.hasta end,
             'isTrainee', case when f."isTrainee" then true end, 'teamId', f."teamId"))
             order by f.es_actual desc, f.hasta desc, f.desde desc, f."startDate" desc nulls last, f.name) as equipos
    from filas f
    left join contratos k on k."riderId" = f."riderId" and k."riderGender" = f."riderGender"
    group by f."riderId"
  )
  select coalesce(jsonb_object_agg(l."riderId", l.equipos), '{}'::jsonb) from listas l
$function$;
