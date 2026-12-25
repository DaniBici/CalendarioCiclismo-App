-- Lista de resultados de la ficha de corredor (Equipos y Corredores 6.0):
-- 1. No repetir maillots de campeón (nacional, mundial, europeo) en cada fila.
-- 2. En cada etapa de una vuelta, mostrar solo el maillot de líder que el
--    corredor posee AL FINAL de la etapa (gcRef), no el que vistió y perdió
--    (al revés que en Clasificaciones). Prioridad: gc > points > kom > youth.
-- 3. Nunca emitir maillot en filas con IRM (abandono, DNS, OTL, DSQ).
CREATE OR REPLACE FUNCTION public.rider_season_results(p_rider_id text, p_year integer)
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
    and j."jerseyKind" = 'leader'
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
           'jersey', case when st.irm is not null then null else
             (select jj.j from jj
              where jj."stageRef" = st."gcRef"
                and jj."jerseyKind" = 'leader'
              order by array_position(array['gc', 'points', 'kom', 'youth'], jj."classKind") nulls last
              limit 1) end)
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
           'jersey', case when cl.irm is not null then null else
             (select jj.j from jj where jj."stageRef" = cl."stageRef" and jj."jerseyKind" = 'leader' and jj."classKind" = cl."classKind" limit 1) end)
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
       case when res.irm is not null then null else
         (select jj.j from jj where jj."stageRef" = res."stageRef" and jj."jerseyKind" = 'leader' and jj."classKind" in ('gc', 'stage') limit 1) end as jersey,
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
