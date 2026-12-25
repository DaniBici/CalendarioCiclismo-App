-- Equipos y Corredores: «Equipos anteriores», victorias de la temporada y
-- altura, peso y lugar en las plantillas.
--
-- `teams` y `team_seasons` no crecen hacia atrás: los equipos de años
-- anteriores viven en un registro aparte, `uci_team_seasons`, con una fila por
-- equipo y año y un solo nombre revisado. Desde 2026 manda el de
-- `team_seasons`. Se cargan con scripts/uci-catalog/rider-history.mjs.

create table if not exists public.uci_team_seasons (
  "uciTeamId" text not null,
  year integer not null,
  "structureId" text not null,
  name text not null check (btrim(name) <> ''),
  category text,
  "teamId" text references public.teams (id) on update cascade on delete set null,
  "updatedAt" timestamptz not null default now(),
  primary key ("uciTeamId", year)
);
create index if not exists uci_team_seasons_team on public.uci_team_seasons ("teamId") where "teamId" is not null;

comment on table public.uci_team_seasons is
  'Registro de equipos UCI por año para el historial de los corredores. No son equipos de la app: solo dan nombre.';
comment on column public.uci_team_seasons."structureId" is
  'Une las altas UCI distintas de un mismo equipo; suele ser el propio uciTeamId.';
comment on column public.uci_team_seasons."teamId" is
  'Equipo de `teams` al que corresponde, desde 2026.';

create table if not exists public.rider_uci_seasons (
  "riderGender" text not null check ("riderGender" in ('male', 'female')),
  "riderId" text not null,
  year integer not null,
  "uciTeamId" text not null,
  "startDate" date,
  "isTrainee" boolean not null default false,
  "updatedAt" timestamptz not null default now(),
  primary key ("riderGender", "riderId", year, "uciTeamId"),
  foreign key ("uciTeamId", year) references public.uci_team_seasons ("uciTeamId", year)
);
create index if not exists rider_uci_seasons_rider on public.rider_uci_seasons ("riderId");
create index if not exists rider_uci_seasons_team on public.rider_uci_seasons ("uciTeamId", year);

comment on table public.rider_uci_seasons is
  'Temporadas de carretera de cada corredor según la UCI. Se leen con rider_previous_teams.';

alter table public.uci_team_seasons enable row level security;
alter table public.rider_uci_seasons enable row level security;
revoke all on public.uci_team_seasons, public.rider_uci_seasons from public, anon, authenticated;
grant select, insert, update, delete on public.uci_team_seasons, public.rider_uci_seasons to cc_agent;
grant select on public.uci_team_seasons, public.rider_uci_seasons to cc_publicador;

-- Equipos anteriores al de la temporada `p_season`, del más reciente al más
-- antiguo. Una fila por etapa seguida en el mismo equipo, con el último nombre
-- que tuvo en ella. Un periodo a prueba seguido de contrato en el mismo equipo
-- no lleva fila propia.
create or replace function public.rider_previous_teams(p_rider_id text, p_season integer)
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
  -- La UCI puede tardar en dar de alta la temporada: cuenta también la afiliación propia.
  propia as (
    select e."structureId", a.year, false as "isTrainee", a."dateFrom" as "startDate", null::text as name
    from public.rider_team_affiliations a
    cross join lateral (
      select u."structureId" from public.uci_team_seasons u
      where u."teamId" = a."teamId" order by u.year desc limit 1) e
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
  )
  select t.name, t.desde, t.hasta, t."isTrainee",
         (select u."teamId" from public.uci_team_seasons u
          where u."structureId" = t."structureId" and u."teamId" is not null and public.has_team_page(u."teamId", p_season)
          order by u.year desc limit 1)
  from tramos t
  where t.name is not null
    and not (t.hasta >= p_season - 1 and not t."isTrainee" and t."structureId" in (select c."structureId" from actual c))
    and not (t."isTrainee" and exists (
      select 1 from tramos r
      where not r."isTrainee" and r."structureId" = t."structureId" and t.hasta between r.desde - 1 and r.hasta))
  order by t.hasta desc, t.desde desc, t."startDate" desc nulls last, t.name
$function$;
revoke all on function public.rider_previous_teams(text, integer) from public;
grant execute on function public.rider_previous_teams(text, integer) to anon, authenticated, cc_agent, cc_publicador;

-- Victorias de una temporada: generales finales, etapas y pruebas de un día;
-- nunca puntos, montaña ni jóvenes. Una contrarreloj por equipos es del equipo
-- (`riderId` nulo). `teamId`: el equipo con el que corría; nulo si ganó con una
-- selección. Con `p_team_id` o `p_rider_id`, solo las suyas.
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
revoke all on function public.season_wins(integer, text, text) from public;
grant execute on function public.season_wins(integer, text, text) to anon, authenticated, cc_agent, cc_publicador;

-- Con altura, peso y lugar, la ficha del corredor abre completa desde la plantilla.
drop function public.season_team_riders(integer, text);
create function public.season_team_riders(p_season integer, p_team_id text default null)
returns table ("teamId" text, "riderId" text, "riderGender" text, "firstName" text, "lastName" text, nationality text, "birthDate" date,
  "photoThumbUrl" text, "dateFrom" date, "dateTo" date, "uciRank" integer,
  "heightCm" integer, "weightKg" integer, "birthPlace" text, "birthPlaceCountry" text)
language sql
stable
security definer
set search_path to ''
as $function$
  with ultimo as (
    select k.gender, max(k."rankingDate") as d
    from public.uci_rider_ranking k
    group by k.gender
  )
  select a."teamId", a."riderId", a."riderGender",
         coalesce(m."firstName", w."firstName"), coalesce(m."lastName", w."lastName"),
         coalesce(m.nationality, w.nationality), coalesce(m."birthDate", w."birthDate"),
         coalesce(m."photoThumbUrl", w."photoThumbUrl"), a."dateFrom", a."dateTo",
         k.rank::integer,
         coalesce(m."heightCm", w."heightCm")::integer, coalesce(m."weightKg", w."weightKg")::integer,
         coalesce(m."birthPlace", w."birthPlace"), coalesce(m."birthPlaceCountry", w."birthPlaceCountry")
  from public.rider_team_affiliations a
  join public.team_seasons ts on ts."teamId" = a."teamId" and ts.year = a.year
    and ts.category in ('WT', 'PT', 'WWT', 'PRW')
  left join public.riders_men m on a."riderGender" = 'male' and m.id = a."riderId"
  left join public.riders_women w on a."riderGender" = 'female' and w.id = a."riderId"
  left join ultimo u on u.gender = a."riderGender"
  left join public.uci_rider_ranking k on k.gender = a."riderGender" and k."rankingDate" = u.d
    and k."uciProfileId" = coalesce(m."uciProfileId", w."uciProfileId")
  where a.year = p_season and a."affiliationType" = 'regular'
    and (p_team_id is null or a."teamId" = p_team_id)
    and coalesce(m.id, w.id) is not null
  order by a."teamId", coalesce(m."lastName", w."lastName"), coalesce(m."firstName", w."firstName")
$function$;
revoke all on function public.season_team_riders(integer, text) from public;
grant execute on function public.season_team_riders(integer, text) to anon, authenticated, cc_agent, cc_publicador;
