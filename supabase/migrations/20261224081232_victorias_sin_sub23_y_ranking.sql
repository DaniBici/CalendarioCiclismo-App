-- Victorias: pruebas de un día, etapas y generales de una temporada.
--
-- season_wins deja fuera los campeonatos sub23, también en las fichas de
-- equipo y corredor, que leen de la misma función. season_win_ranking suma
-- esas victorias por corredor y por equipo para la pestaña Victorias de
-- Resultados: "wins" las reparte por categoría UCI de la carrera, en el orden
-- [generales, etapas, pruebas de un día], para que el filtro de nivel de cada
-- plataforma sume solo las suyas sin volver a consultar.

create or replace function public.season_wins(p_season integer, p_team_id text default null, p_rider_id text default null)
returns table (kind text, "winDate" text, "raceId" text, slug text, "slugEn" text, name text, "nameEn" text,
  "startDate" text, "endDate" text, "raceFormat" text, gender text, "uciCategory" text, "countryCode" text, "hideFlag" boolean,
  "logoUrl" text, "colorHex" text, "stageNumber" integer, "stageSuffix" text, "timeTrial" text,
  "riderId" text, "riderGender" text, "riderFirstName" text, "riderLastName" text, "teamId" text)
language sql
stable
set search_path to ''
as $function$
  with clas as (
    select s.id, s."raceId", s."raceDayId", s."stageNumber", s."stageDate", s."raceType",
           case when r."raceFormat" = 'one_day' then 'one_day' when s."classKind" = 'gc' then 'gc' else 'stage' end as kind
    from public.races r
    join public.race_uci_stages s on s."raceId" = r.id and s."keepForWeb"
    where r.year = p_season
      -- Los campeonatos sub23 no cuentan: solo se distinguen por el nombre (decisión de Dani, 2026-12-24).
      and not (r."uciCategory" in ('CN', 'CC', 'WC') and r.name ~* 'sub ?-?23')
      and case
        when r."raceFormat" = 'one_day' then s."stageNumber" is null and (s."classKind" = 'gc' or (s."classKind" = 'stage' and not exists (
          select 1 from public.race_uci_stages g
          where g."raceId" = r.id and g."keepForWeb" and g."classKind" = 'gc' and g."stageNumber" is null)))
        when s."classKind" = 'gc' then s."stageNumber" is null and nullif(r."endDate", '')::date <= current_date
        else s."classKind" = 'stage' end
  ),
  gana as (
    select c.*, x."globalRiderId", x."sortOrder", d.id as "dayId",
           case
             when c.kind = 'gc' then null
             when d."primaryType" = 'itt' and d."secondaryType" in ('chrono_climb', 'summit_finish') then 'chrono_climb'
             when d."primaryType" in ('itt', 'ttt') then d."primaryType"
             when c."raceType" = 'ITT' then 'itt'
             when c."raceType" in ('TTT', 'TTM') then 'ttt'
           end as "timeTrial"
    from clas c
    join public.race_uci_results x on x."stageRef" = c.id and x.rank = 1 and x.irm is null and x."globalRiderId" is not null
      and (p_rider_id is null or x."globalRiderId" = p_rider_id)
    left join lateral (
      select d.* from public.race_days d
      where d."raceId" = c."raceId" and d."isRestDay" is not true
        and (d.id = c."raceDayId" or (c.kind = 'stage' and d."stageNumber" = c."stageNumber") or c.kind = 'one_day')
      order by (d.id = c."raceDayId") desc nulls last, (d."dateKey" = c."stageDate") desc nulls last, d."dateKey"
      limit 1) d on c.kind <> 'gc'
  ),
  equipo as (
    select g.*, r.gender,
           case when r."uciCategory" in ('WC', 'CC') or ins."teamKind" = 'selection' then null
                else coalesce(ins."teamId", af."teamId") end as "teamId"
    from gana g
    join public.races r on r.id = g."raceId"
    -- El equipo de la lista de inscritos; en un campeonato nacional se corre a título propio.
    left join lateral (
      select t."teamKind", case when t."specialEdition" then coalesce(t."parentTeamId", t.id) else t.id end as "teamId"
      from public.startlist_riders sr
      join public.startlist_teams st on st.id = sr."teamId"
      join public.teams t on t.id = st."teamId"
      where sr."raceId" = g."raceId" and sr."globalRiderId" = g."globalRiderId" and r."uciCategory" is distinct from 'CN'
      limit 1) ins on true
    left join lateral (
      select a."teamId" from public.rider_team_affiliations a
      where a."riderId" = g."globalRiderId" and a.year = p_season and a."affiliationType" = 'regular'
        and (r.gender is null or r.gender not in ('male', 'female') or a."riderGender" = r.gender)
        and (a."dateFrom" is null or a."dateFrom" <= coalesce(nullif(g."stageDate", ''), nullif(r."startDate", ''))::date)
        and (a."dateTo" is null or a."dateTo" >= coalesce(nullif(g."stageDate", ''), nullif(r."startDate", ''))::date)
      order by a."dateFrom" desc nulls last limit 1) af on true
  ),
  filas as (
    select e.kind, e.id, e."raceId", e."stageNumber", e."stageDate", e."dayId", e."timeTrial", e."teamId", e."globalRiderId" as "riderId"
    from equipo e where e."timeTrial" is distinct from 'ttt'
    union all
    select distinct on (e.id) e.kind, e.id, e."raceId", e."stageNumber", e."stageDate", e."dayId", e."timeTrial", e."teamId", null
    from equipo e where e."timeTrial" = 'ttt' and e."teamId" is not null
    order by 2, 9
  )
  select f.kind,
         case f.kind when 'gc' then r."endDate" when 'stage' then coalesce(nullif(f."stageDate", ''), d."dateKey") else r."startDate" end,
         r.id, r.slug, r."slugEn", r.name, r."nameEn", r."startDate", r."endDate", r."raceFormat", r.gender, r."uciCategory",
         r."countryCode", r."hideFlag", r."logoUrl", r."colorHex", case when f.kind = 'stage' then f."stageNumber" end,
         case when f.kind = 'stage' then sector.letra end, f."timeTrial",
         f."riderId", case when m.id is not null then 'male' when w.id is not null then 'female' end,
         coalesce(m."firstName", w."firstName"), coalesce(m."lastName", w."lastName"), f."teamId"
  from filas f
  join public.races r on r.id = f."raceId"
  left join public.race_days d on d.id = f."dayId"
  -- Dobles sectores, como annotateDoubleSectors (js/services/races.js).
  left join lateral (
    select chr(65 + (count(*) filter (where o.id <> d.id and (coalesce(o."neutralStartTimeUtc", 'infinity'), o.id) < (coalesce(d."neutralStartTimeUtc", 'infinity'), d.id)))::integer) as letra
    from public.race_days o
    where o."raceId" = d."raceId" and o."dateKey" = d."dateKey" and o."stageNumber" = d."stageNumber"
      and o."isRestDay" is not true and o."isCancelledDay" is not true
    having count(*) > 1) sector on true
  left join public.riders_men m on m.id = f."riderId" and r.gender is distinct from 'female'
  left join public.riders_women w on w.id = f."riderId" and r.gender = 'female'
  where (p_team_id is null or f."teamId" = p_team_id) and (p_rider_id is null or f."riderId" = p_rider_id)
  order by 2 desc, array_position(array['gc', 'stage', 'one_day'], f.kind), r.name, f."stageNumber" desc
$function$;

-- Victorias por corredor y por equipo. En una contrarreloj por equipos gana el
-- equipo; con selección nacional, solo el corredor. El equipo de un corredor es
-- el último de esa temporada.
create function public.season_win_ranking(p_season integer, p_gender text)
returns table (entity text, id text, "firstName" text, "lastName" text, "teamId" text, "teamName" text, "countryCode" text, wins jsonb)
language sql
stable
set search_path to ''
as $function$
  with victorias as (
    select w.kind, w."riderId", w."teamId", w."winDate", coalesce(w."uciCategory", '') as categoria,
           w."riderFirstName", w."riderLastName"
    from public.season_wins(p_season) w
    where coalesce(case when w.gender in ('male', 'female') then w.gender end, w."riderGender") = p_gender
  ),
  sumas as (
    select v.entity, v.id, v.categoria,
           jsonb_build_array(count(*) filter (where v.kind = 'gc'), count(*) filter (where v.kind = 'stage'),
             count(*) filter (where v.kind = 'one_day')) as n
    from (
      select 'rider' as entity, v."riderId" as id, v.categoria, v.kind from victorias v where v."riderId" is not null
      union all
      select 'team', v."teamId", v.categoria, v.kind from victorias v where v."teamId" is not null
    ) v
    group by 1, 2, 3
  ),
  filas as (
    select s.entity, s.id, jsonb_object_agg(s.categoria, s.n) as wins from sumas s group by 1, 2
  ),
  corredores as (
    select distinct on (v."riderId") v."riderId", v."riderFirstName", v."riderLastName", v."teamId"
    from victorias v where v."riderId" is not null
    order by v."riderId", (v."teamId" is null), v."winDate" desc
  ),
  con_equipo as (
    select f.entity, f.id, c."riderFirstName", c."riderLastName", f.wins,
           case when f.entity = 'team' then f.id else coalesce(af."teamId", c."teamId") end as "teamId"
    from filas f
    left join corredores c on f.entity = 'rider' and c."riderId" = f.id
    left join lateral (
      select a."teamId" from public.rider_team_affiliations a
      where f.entity = 'rider' and a."riderId" = f.id and a."riderGender" = p_gender
        and a.year = p_season and a."affiliationType" = 'regular'
      order by a."dateFrom" desc nulls last limit 1) af on true
  )
  select e.entity, e.id, e."riderFirstName", e."riderLastName", e."teamId", coalesce(ts.name, t.name),
         case when e.entity = 'team' then t."countryCode" else coalesce(m.nationality, w.nationality) end, e.wins
  from con_equipo e
  left join public.teams t on t.id = e."teamId"
  left join public.team_seasons ts on ts."teamId" = e."teamId" and ts.year = p_season
  left join public.riders_men m on e.entity = 'rider' and p_gender = 'male' and m.id = e.id
  left join public.riders_women w on e.entity = 'rider' and p_gender = 'female' and w.id = e.id
  order by e.entity, e.id
$function$;
revoke all on function public.season_win_ranking(integer, text) from public;
grant execute on function public.season_win_ranking(integer, text) to anon, authenticated, cc_agent, cc_publicador;
