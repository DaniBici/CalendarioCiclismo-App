-- 6.0, Equipos y Corredores: lecturas públicas de las fichas
-- (docs/plans/equipos-corredores-6-0.md). Todas con permisos del que llama
-- (las tablas ya son legibles por anon) y EXECUTE explícito para la web, las
-- apps, el publicador y los agentes.

-- Fecha de nacimiento en la ficha (el resto de columnas públicas ya están en
-- 20261220125619_fichas_corredor_datos.sql; profileSource sigue sin publicar).
GRANT SELECT ("birthDate") ON public.riders_men TO anon;
GRANT SELECT ("birthDate") ON public.riders_women TO anon;

-- Resultados de un corredor en una temporada, una fila por prueba, en orden
-- cronológico inverso. Resultado de la prueba: general final (stageNumber
-- nulo, lleve o no la marca de final: Bretagne Classic y GP Montréal 2026) o,
-- en clásicas sin general, la clasificación de la etapa única. En CRE sin
-- puesto propio, el del equipo (último puesto anterior en la clasificación).
-- stages (vueltas, de la última a la primera): puntos de la etapa más los del
-- liderato del día (general intermedia), puesto en la general tras la etapa
-- (nulo en la última) y maillot que vistió. Días: uno por clásica y uno por
-- etapa, sin DNS.
CREATE FUNCTION public.rider_season_results(p_rider_id text, p_year integer)
RETURNS TABLE(
  "raceId" text, slug text, "slugEn" text, name text, "nameEn" text, "startDate" text, "endDate" text,
  "raceFormat" text, gender text, "uciCategory" text, "countryCode" text, "hideFlag" boolean, "logoUrl" text, "colorHex" text,
  "resultClassKind" text, rank integer, irm text, "irmStageNumber" integer, "uciPoints" numeric,
  "timeTrial" text, route text, "routeEn" text, jersey jsonb, classifications jsonb, stages jsonb,
  "raceDays" integer, "totalUciPoints" numeric)
LANGUAGE sql STABLE
SET search_path TO ''
AS $$
with
rr as (
  select x."stageRef", s."raceId", x."sortOrder", x.irm, x."uciPoints",
         coalesce(x.rank, case when x.irm is null and s."raceType" = 'TTT' then (
           select x2.rank from public.race_uci_results x2
           where x2."stageRef" = x."stageRef" and x2."sortOrder" < x."sortOrder" and x2.rank is not null
           order by x2."sortOrder" desc limit 1) end) as rank,
         s."classKind", s."stageNumber", s."stageDate", s."raceType", s."raceDayId",
         r."raceFormat"
  from public.race_uci_results x
  join public.race_uci_stages s on s.id = x."stageRef" and s."keepForWeb"
  join public.races r on r.id = s."raceId" and r.year = p_year
  where x."globalRiderId" = p_rider_id
    and s."classKind" in ('gc', 'stage', 'points', 'kom', 'youth')
),
jr as (
  select j.* from public.race_jerseys_for_races(array(select distinct rr."raceId" from rr)) j
  where j."globalRiderId" = p_rider_id
),
-- Día de carrera de cada etapa (o de la clásica): por raceDayId, fecha o número.
dd as (
  select rr."stageRef", d."startLocation", d."finishLocation", d."startLocationEn", d."finishLocationEn",
         case
           when d."primaryType" = 'itt' and d."secondaryType" in ('chrono_climb', 'summit_finish') then 'chrono_climb'
           when d."primaryType" in ('itt', 'ttt') then d."primaryType"
           when rr."raceType" = 'ITT' then 'itt'
           when rr."raceType" = 'TTT' then 'ttt'
         end as "timeTrial"
  from rr
  left join lateral (
    select d.* from public.race_days d
    where d."raceId" = rr."raceId" and d."isRestDay" is not true
      and (d.id = rr."raceDayId" or d."dateKey" = rr."stageDate"
           or (rr."stageNumber" is not null and d."stageNumber" = rr."stageNumber")
           or rr."raceFormat" = 'one_day')
    order by (d.id = rr."raceDayId") desc nulls last, (d."dateKey" = rr."stageDate") desc nulls last,
             (d."stageNumber" = rr."stageNumber") desc nulls last, d."dateKey"
    limit 1) d on true
  where rr."classKind" = 'stage' or (rr."raceFormat" = 'one_day' and rr."stageNumber" is null)
),
-- Maillot de una clasificación: líder (de la clase pedida si se indica) antes que campeón.
jj as (
  select jr."stageRef", jr."classKind", jr."jerseyKind",
         jsonb_build_object('jerseyKind', jr."jerseyKind", 'classKind', jr."classKind", 'designKey', jr."designKey",
                            'colorHex', jr."colorHex", 'isFinal', jr."isFinal", 'isReassigned', jr."isReassigned",
                            'extraLeaders', jr."extraLeaders") as j
  from jr
),
st as (
  select rr.*, gi."stageRef" as "gcRef", gi.rank as "gcRank", gi."uciPoints" as "leaderUciPoints",
         (rr."stageNumber" = max(rr."stageNumber") over (partition by rr."raceId")
          and rr."stageNumber" = (select max(s2."stageNumber") from public.race_uci_stages s2
                                  where s2."raceId" = rr."raceId" and s2."keepForWeb" and s2."classKind" = 'stage')) as "isLastStage"
  from rr
  left join lateral (
    select g.* from rr g
    where g."raceId" = rr."raceId" and g."classKind" = 'gc' and g."stageNumber" = rr."stageNumber"
    order by (g."stageDate" = rr."stageDate") desc nulls last limit 1) gi on true
  where rr."classKind" = 'stage' and rr."raceFormat" = 'stage_race'
),
stj as (
  select st."raceId", count(*) filter (where st.irm is distinct from 'DNS') as days,
         sum(coalesce(st."uciPoints", 0) + coalesce(st."leaderUciPoints", 0)) as pts,
         (array_agg(st.irm order by st."stageNumber", st."stageDate") filter (where st.irm is not null))[1] as irm,
         (array_agg(st."stageNumber" order by st."stageNumber", st."stageDate") filter (where st.irm is not null))[1] as "irmStageNumber",
         jsonb_agg(jsonb_build_object(
           'stageNumber', st."stageNumber", 'stageDate', st."stageDate",
           'route', case when nullif(dd."startLocation", '') is null then null
                         when nullif(dd."finishLocation", '') is null or dd."finishLocation" = dd."startLocation" then dd."startLocation"
                         else dd."startLocation" || ' > ' || dd."finishLocation" end,
           'routeEn', case when nullif(coalesce(nullif(dd."startLocationEn", ''), dd."startLocation"), '') is null then null
                           when nullif(coalesce(nullif(dd."finishLocationEn", ''), dd."finishLocation"), '') is null
                             or coalesce(nullif(dd."finishLocationEn", ''), dd."finishLocation") = coalesce(nullif(dd."startLocationEn", ''), dd."startLocation")
                             then coalesce(nullif(dd."startLocationEn", ''), dd."startLocation")
                           else coalesce(nullif(dd."startLocationEn", ''), dd."startLocation") || ' > ' || coalesce(nullif(dd."finishLocationEn", ''), dd."finishLocation") end,
           'timeTrial', dd."timeTrial", 'rank', st.rank, 'irm', st.irm,
           'stageUciPoints', st."uciPoints", 'leaderUciPoints', st."leaderUciPoints",
           'uciPoints', case when st."uciPoints" is null and st."leaderUciPoints" is null then null
                             else coalesce(st."uciPoints", 0) + coalesce(st."leaderUciPoints", 0) end,
           'gcRank', case when st."isLastStage" then null else st."gcRank" end,
           'jersey', coalesce(
             (select jj.j from jj where jj."stageRef" = st."stageRef" order by (jj."jerseyKind" = 'leader') desc limit 1),
             (select jj.j from jj where jj."stageRef" = st."gcRef" order by (jj."jerseyKind" = 'leader') desc limit 1)))
           order by st."stageNumber" desc, st."stageDate" desc) as stages
  from st left join dd on dd."stageRef" = st."stageRef"
  group by st."raceId"
),
cl as (
  select distinct on (rr."raceId", rr."classKind") rr.*
  from rr
  where rr."classKind" in ('points', 'kom', 'youth') and rr."stageNumber" is null and rr."raceFormat" = 'stage_race'
    and (rr.rank is not null or rr.irm is not null)
  order by rr."raceId", rr."classKind", rr.rank nulls last
),
clj as (
  select cl."raceId", sum(coalesce(cl."uciPoints", 0)) as pts,
         jsonb_agg(jsonb_build_object('classKind', cl."classKind", 'rank', cl.rank, 'irm', cl.irm, 'uciPoints', cl."uciPoints",
           'jersey', (select jj.j from jj where jj."stageRef" = cl."stageRef" and jj."jerseyKind" = 'leader' and jj."classKind" = cl."classKind" limit 1))
           order by array_position(array['points', 'kom', 'youth'], cl."classKind")) as classifications
  from cl group by cl."raceId"
),
-- Resultado de la prueba: general final (sin stageNumber, lleve o no la marca de
-- final) o, en clásicas sin general, la clasificación de la etapa única.
res as (
  select distinct on (rr."raceId") rr.*
  from rr
  where rr."stageNumber" is null and (rr."classKind" = 'gc' or (rr."raceFormat" = 'one_day' and rr."classKind" = 'stage'))
  order by rr."raceId", (rr."classKind" = 'gc') desc, rr.rank nulls last
),
races_in as (
  select rr."raceId" from rr
  where (rr."raceFormat" = 'stage_race' and rr."classKind" = 'stage')
     or (rr."raceFormat" = 'one_day' and rr."stageNumber" is null and rr."classKind" in ('gc', 'stage') and (rr.rank is not null or rr.irm is not null))
  group by rr."raceId"
)
select r.id as "raceId", r.slug, r."slugEn", r.name, r."nameEn", r."startDate", r."endDate", r."raceFormat",
       r.gender, r."uciCategory", r."countryCode", r."hideFlag", r."logoUrl", r."colorHex",
       res."classKind" as "resultClassKind",
       case when r."raceFormat" = 'one_day' or res.rank is not null then res.rank end as rank,
       case when r."raceFormat" = 'one_day' then res.irm
            when res.rank is null then coalesce(res.irm, stj.irm) end as irm,
       case when r."raceFormat" = 'stage_race' and res.rank is null then stj."irmStageNumber" end as "irmStageNumber",
       res."uciPoints",
       case when r."raceFormat" = 'one_day' then dd."timeTrial" end as "timeTrial",
       case when r."raceFormat" = 'one_day' then
         case when nullif(dd."startLocation", '') is null then null
              when nullif(dd."finishLocation", '') is null or dd."finishLocation" = dd."startLocation" then dd."startLocation"
              else dd."startLocation" || ' > ' || dd."finishLocation" end end as route,
       case when r."raceFormat" = 'one_day' then
         case when nullif(coalesce(nullif(dd."startLocationEn", ''), dd."startLocation"), '') is null then null
              when nullif(coalesce(nullif(dd."finishLocationEn", ''), dd."finishLocation"), '') is null
                or coalesce(nullif(dd."finishLocationEn", ''), dd."finishLocation") = coalesce(nullif(dd."startLocationEn", ''), dd."startLocation")
                then coalesce(nullif(dd."startLocationEn", ''), dd."startLocation")
              else coalesce(nullif(dd."startLocationEn", ''), dd."startLocation") || ' > ' || coalesce(nullif(dd."finishLocationEn", ''), dd."finishLocation") end end as "routeEn",
       coalesce(
         (select jj.j from jj where jj."stageRef" = res."stageRef" and jj."jerseyKind" = 'leader' and jj."classKind" in ('gc', 'stage') limit 1),
         (select jj.j from jj where jj."stageRef" = res."stageRef" and jj."jerseyKind" = 'champion' limit 1)) as jersey,
       coalesce(clj.classifications, '[]'::jsonb) as classifications,
       coalesce(stj.stages, '[]'::jsonb) as stages,
       (case when r."raceFormat" = 'one_day' then case when res.irm is distinct from 'DNS' then 1 else 0 end
             else coalesce(stj.days, 0) end)::int as "raceDays",
       coalesce(res."uciPoints", 0) + coalesce(clj.pts, 0) + coalesce(stj.pts, 0) as "totalUciPoints"
from races_in
join public.races r on r.id = races_in."raceId"
left join res on res."raceId" = r.id
left join stj on stj."raceId" = r.id
left join clj on clj."raceId" = r.id
left join dd on dd."stageRef" = res."stageRef"
order by r."startDate" desc, r.name
$$;

-- Pruebas disputadas por un equipo en una temporada: por prueba, el mejor
-- puesto de sus corredores (afiliación regular vigente en la fecha de salida)
-- en la general final o la clasificación de la clásica. Sin campeonatos
-- (WC, CC, CN). Solo pruebas con algún corredor clasificado.
CREATE FUNCTION public.team_season_results(p_team_id text, p_year integer)
RETURNS TABLE(
  "raceId" text, slug text, "slugEn" text, name text, "nameEn" text, "startDate" text, "endDate" text,
  "raceFormat" text, gender text, "uciCategory" text, "countryCode" text, "hideFlag" boolean, "logoUrl" text, "colorHex" text,
  "resultClassKind" text, rank integer, "riderId" text, "riderGender" text,
  "riderFirstName" text, "riderLastName" text)
LANGUAGE sql STABLE
SET search_path TO ''
AS $$
with
crew as (
  select a."riderId", a."riderGender", a."dateFrom", a."dateTo"
  from public.rider_team_affiliations a
  where a."teamId" = p_team_id and a.year = p_year and a."affiliationType" = 'regular'
),
res as (
  select s."raceId", s."classKind", x.rank, x."sortOrder", x."globalRiderId", c."riderGender"
  from crew c
  join public.race_uci_results x on x."globalRiderId" = c."riderId" and x.rank is not null
  join public.race_uci_stages s on s.id = x."stageRef" and s."keepForWeb" and s."stageNumber" is null
  join public.races r on r.id = s."raceId" and r.year = p_year
  where (s."classKind" = 'gc' or (s."classKind" = 'stage' and r."raceFormat" = 'one_day'))
    and r."uciCategory" not in ('WC', 'CC', 'CN')
    and (c."dateFrom" is null or c."dateFrom" <= nullif(r."startDate", '')::date)
    and (c."dateTo" is null or c."dateTo" >= nullif(r."startDate", '')::date)
),
best as (
  select distinct on (res."raceId") res.*
  from res
  where res."classKind" = 'gc'
     or not exists (select 1 from res g where g."raceId" = res."raceId" and g."classKind" = 'gc')
  order by res."raceId", res.rank, res."sortOrder"
)
select r.id as "raceId", r.slug, r."slugEn", r.name, r."nameEn", r."startDate", r."endDate", r."raceFormat",
       r.gender, r."uciCategory", r."countryCode", r."hideFlag", r."logoUrl", r."colorHex",
       best."classKind" as "resultClassKind", best.rank, best."globalRiderId" as "riderId", best."riderGender",
       coalesce(m."firstName", w."firstName") as "riderFirstName", coalesce(m."lastName", w."lastName") as "riderLastName"
from best
join public.races r on r.id = best."raceId"
left join public.riders_men m on best."riderGender" = 'male' and m.id = best."globalRiderId"
left join public.riders_women w on best."riderGender" = 'female' and w.id = best."globalRiderId"
order by r."startDate" desc, r.name
$$;

-- Próximas pruebas (sin terminar a p_from, por defecto hoy en Madrid) de un
-- corredor, por startlist_riders; isProvisional mientras la lista sea un
-- programa anunciado (races.startlistProvisional).
CREATE FUNCTION public.rider_upcoming_races(p_rider_id text, p_from date DEFAULT NULL)
RETURNS TABLE(
  "raceId" text, slug text, "slugEn" text, name text, "nameEn" text, "startDate" text, "endDate" text,
  "raceFormat" text, gender text, "uciCategory" text, "countryCode" text, "hideFlag" boolean, "logoUrl" text, "colorHex" text,
  "isProvisional" boolean)
LANGUAGE sql STABLE
SET search_path TO ''
AS $$
  select r.id, r.slug, r."slugEn", r.name, r."nameEn", r."startDate", r."endDate", r."raceFormat",
         r.gender, r."uciCategory", r."countryCode", r."hideFlag", r."logoUrl", r."colorHex",
         coalesce(r."startlistProvisional", false)
  from public.races r
  where r.id in (select sr."raceId" from public.startlist_riders sr where sr."globalRiderId" = p_rider_id)
    and r."endDate" >= to_char(coalesce(p_from, (now() at time zone 'Europe/Madrid')::date), 'YYYY-MM-DD')
    and r."isCancelled" is not true
  order by r."startDate", r.name
$$;

-- Próximas pruebas de un equipo, por startlist_teams (incluye sus ediciones
-- especiales, teams.parentTeamId).
CREATE FUNCTION public.team_upcoming_races(p_team_id text, p_from date DEFAULT NULL)
RETURNS TABLE(
  "raceId" text, slug text, "slugEn" text, name text, "nameEn" text, "startDate" text, "endDate" text,
  "raceFormat" text, gender text, "uciCategory" text, "countryCode" text, "hideFlag" boolean, "logoUrl" text, "colorHex" text,
  "isProvisional" boolean, "isConfirmed" boolean)
LANGUAGE sql STABLE
SET search_path TO ''
AS $$
  select r.id, r.slug, r."slugEn", r.name, r."nameEn", r."startDate", r."endDate", r."raceFormat",
         r.gender, r."uciCategory", r."countryCode", r."hideFlag", r."logoUrl", r."colorHex",
         coalesce(r."startlistProvisional", false), coalesce(bool_or(st."isConfirmed"), false)
  from public.startlist_teams st
  join public.races r on r.id = st."raceId"
  left join public.teams t on t.id = st."teamId"
  where (st."teamId" = p_team_id or (t."specialEdition" and t."parentTeamId" = p_team_id))
    and r."endDate" >= to_char(coalesce(p_from, (now() at time zone 'Europe/Madrid')::date), 'YYYY-MM-DD')
    and r."isCancelled" is not true
  group by r.id
  order by r."startDate", r.name
$$;

-- Equipos con ficha de una temporada (WT, PT, WWT, PRW) con los colores del
-- mercado: los de la temporada si badgeVisible; si no, los de la anterior,
-- salvo prevColorsHidden (sin colores). colorsYear dice de qué año son.
CREATE FUNCTION public.season_teams(p_season integer)
RETURNS TABLE(
  "teamId" text, name text, category text, gender text, "countryCode" text, "uciCode" text,
  "colorsYear" integer, "headerBg" text, "headerText" text, "badgeTorsoSides" text,
  "badgeTorsoCenter" text, "badgeShorts" text, "badgeInnerCircle" text, "riderCount" integer)
LANGUAGE sql STABLE
SET search_path TO ''
AS $$
  select ts."teamId", ts.name, ts.category, ts.gender, t."countryCode", ts."uciCode",
         c.year, c."headerBg", c."headerText", c."badgeTorsoSides", c."badgeTorsoCenter", c."badgeShorts", c."badgeInnerCircle",
         (select count(distinct a."riderId") from public.rider_team_affiliations a
          where a."teamId" = ts."teamId" and a.year = ts.year and a."affiliationType" = 'regular')::int
  from public.team_seasons ts
  left join public.teams t on t.id = ts."teamId"
  left join lateral (
    select s.* from public.team_seasons s
    where s."teamId" = ts."teamId"
      and ((ts."badgeVisible" and s.year = ts.year)
           or (ts."badgeVisible" is not true and ts."prevColorsHidden" is not true and s.year = ts.year - 1))) c on true
  where ts.year = p_season and ts.category in ('WT', 'PT', 'WWT', 'PRW')
  order by array_position(array['WT', 'PT', 'WWT', 'PRW'], ts.category), ts.name
$$;

-- Plantillas de una temporada: corredores con afiliación regular en los
-- equipos con ficha (todos, o solo p_team_id). Un corredor que cambia de
-- equipo a mitad de año sale en los dos, con sus fechas.
CREATE FUNCTION public.season_team_riders(p_season integer, p_team_id text DEFAULT NULL)
RETURNS TABLE(
  "teamId" text, "riderId" text, "riderGender" text, "firstName" text, "lastName" text,
  nationality text, "birthDate" date, "photoThumbUrl" text, "dateFrom" date, "dateTo" date)
LANGUAGE sql STABLE
SET search_path TO ''
AS $$
  select a."teamId", a."riderId", a."riderGender",
         coalesce(m."firstName", w."firstName"), coalesce(m."lastName", w."lastName"),
         coalesce(m.nationality, w.nationality), coalesce(m."birthDate", w."birthDate"),
         coalesce(m."photoThumbUrl", w."photoThumbUrl"), a."dateFrom", a."dateTo"
  from public.rider_team_affiliations a
  join public.team_seasons ts on ts."teamId" = a."teamId" and ts.year = a.year
    and ts.category in ('WT', 'PT', 'WWT', 'PRW')
  left join public.riders_men m on a."riderGender" = 'male' and m.id = a."riderId"
  left join public.riders_women w on a."riderGender" = 'female' and w.id = a."riderId"
  where a.year = p_season and a."affiliationType" = 'regular'
    and (p_team_id is null or a."teamId" = p_team_id)
    and coalesce(m.id, w.id) is not null
  order by a."teamId", coalesce(m."lastName", w."lastName"), coalesce(m."firstName", w."firstName")
$$;

-- Regla de alcance única de los enlaces (web y apps): tiene ficha el corredor
-- con afiliación regular de la temporada en un equipo WT, PT, WWT o PRW, y el
-- equipo de esas divisiones (una edición especial cuenta como su equipo).
CREATE FUNCTION public.has_rider_page(p_rider_id text, p_season integer)
RETURNS boolean
LANGUAGE sql STABLE
SET search_path TO ''
AS $$
  select exists (
    select 1 from public.rider_team_affiliations a
    join public.team_seasons ts on ts."teamId" = a."teamId" and ts.year = a.year
    where a."riderId" = p_rider_id and a.year = p_season and a."affiliationType" = 'regular'
      and ts.category in ('WT', 'PT', 'WWT', 'PRW'))
$$;

CREATE FUNCTION public.has_team_page(p_team_id text, p_season integer)
RETURNS boolean
LANGUAGE sql STABLE
SET search_path TO ''
AS $$
  select exists (
    select 1 from public.team_seasons ts
    where ts.year = p_season and ts.category in ('WT', 'PT', 'WWT', 'PRW')
      and ts."teamId" = coalesce(
        (select t."parentTeamId" from public.teams t where t.id = p_team_id and t."specialEdition"), p_team_id))
$$;

REVOKE ALL ON FUNCTION
  public.rider_season_results(text, integer),
  public.team_season_results(text, integer),
  public.rider_upcoming_races(text, date),
  public.team_upcoming_races(text, date),
  public.season_teams(integer),
  public.season_team_riders(integer, text),
  public.has_rider_page(text, integer),
  public.has_team_page(text, integer)
FROM PUBLIC;
GRANT EXECUTE ON FUNCTION
  public.rider_season_results(text, integer),
  public.team_season_results(text, integer),
  public.rider_upcoming_races(text, date),
  public.team_upcoming_races(text, date),
  public.season_teams(integer),
  public.season_team_riders(integer, text),
  public.has_rider_page(text, integer),
  public.has_team_page(text, integer)
TO anon, authenticated, cc_agent, cc_publicador;
