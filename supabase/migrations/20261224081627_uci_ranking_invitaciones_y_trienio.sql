-- ═══════════════════════════════════════════════════════════════════
--  INVITACIONES SEGÚN LOS WORLDTEAMS Y RÁNKING DEL TRIENIO
--
--  1. public.uci_team_rankings."mandatoryInvitations": cuántos ProTeams
--     tienen invitación obligatoria al WorldTour (art. 2.1.007 bis). Depende
--     de los WorldTeams con licencia: en 2027 son 17 y las invitaciones, 4.
--  2. Ránking del trienio (arts. 2.10.044 y 2.10.045), el criterio deportivo
--     de las licencias WorldTour (arts. 2.13.073 y 2.15.011a):
--       · public.uci_team_triennial_official guarda la última publicación de
--         la UCI (https://www.uci.org/api/rankings/technical), que carga
--         scripts/results-fetchers/uci-team-ranking-sync.mjs;
--       · private.uci_team_triennial_compute suma encima lo que la UCI aún no
--         ha contado, y cada publicación nueva lo sustituye;
--       · public.uci_team_triennial_rankings es la tabla que leen la web y
--         las apps. La reescribe private.refresh_uci_team_rankings(), después
--         del ránking anual.
--     Cuentan los 20 mejores corredores de cada equipo y temporada en
--     hombres y las 10 mejores en mujeres (en el anual femenino, 8). El ciclo
--     es de tres temporadas: 2026-2028, 2029-2031…
--  3. Las aportaciones de cada corredor salen de una sola función,
--     private.uci_ranking_contributions, que usan el anual y el trienio. La
--     UCI suma las etapas cuando termina la carrera (el Tour de 2026 entró de
--     una vez el 28 de julio): lo que cuenta para saber si una publicación ya
--     las lleva es el final de la carrera, no el día de la etapa.
-- ═══════════════════════════════════════════════════════════════════

-- ─── 1. Invitaciones obligatorias ────────────────────────────────

alter table public.uci_team_rankings add column "mandatoryInvitations" smallint;
comment on column public.uci_team_rankings."mandatoryInvitations" is
  'ProTeams con invitación obligatoria al WorldTour según los WorldTeams con licencia (art. 2.1.007 bis). Igual en todas las filas del género.';

-- Hombres: 3 con 18 WorldTeams; 4 con 17 o 16. Mujeres: 2, y con menos de 13
-- WorldTeams las que falten hasta 15 equipos invitados. Sin licencias cargadas
-- de la temporada, valen las de la anterior.
create function private.uci_mandatory_invitations(p_season smallint, p_gender text)
returns smallint
language sql
stable security definer
set search_path to ''
as $function$
  select case
    when p_gender = 'male' then case when n.equipos >= 18 then 3 else 4 end
    else 2 + greatest(0, 13 - n.equipos)
  end::smallint
  from (
    select count(*)::integer as equipos
    from public.team_seasons ts
    where ts.category = case p_gender when 'male' then 'WT' else 'WWT' end
      and ts.year in (p_season, p_season - 1)
    group by ts.year
    order by ts.year desc
    limit 1
  ) n
$function$;
revoke all on function private.uci_mandatory_invitations(smallint, text) from public;

-- ─── 2. Aportaciones por corredor y equipo ───────────────────────

-- Puntos de las clasificaciones oficiales de una temporada y, en negativo,
-- penalizaciones, con el equipo con el que corría cada uno ese día.
-- counted_on: día en que los suma la UCI, el del final de la carrera.
create function private.uci_ranking_contributions(p_season smallint)
returns table (gender text, team text, rider_key text, stage_date date, counted_on date, pts numeric, penalty numeric)
language sql
stable security definer
set search_path to ''
as $function$
  with season as (
    select s.* from public.uci_ranking_seasons s where s."seasonYear" = p_season
  ),
  results as (
    select
      coalesce(rr."globalRiderId", 'bib:' || s."raceId" || ':' || coalesce(rr.bib, rr.id::text)) as rider_key,
      rr."globalRiderId" as rider,
      rr.bib,
      rr."uciPoints" as pts,
      s.stage_date,
      s.counted_on,
      s."raceId" as race,
      coalesce(
        s.race_gender,
        (
          select sr."riderGender"
          from public.startlist_riders sr
          where sr."raceId" = s."raceId"
            and rr."globalRiderId" is not null
            and sr."globalRiderId" = rr."globalRiderId"
            and sr."riderGender" in ('male', 'female')
          limit 1
        ),
        case
          when exists (select 1 from public.riders_men m where m.id = rr."globalRiderId") then 'male'
          when exists (select 1 from public.riders_women w where w.id = rr."globalRiderId") then 'female'
        end
      ) as gender
    from (
      select
        st.id,
        st."raceId",
        ra.gender as race_gender,
        eff.stage_date_text::date as stage_date,
        greatest(eff.stage_date_text::date, case when ra."endDate" ~ '^\d{4}-\d{2}-\d{2}$' then ra."endDate"::date end) as counted_on
      from public.race_uci_stages st
      join public.races ra on ra.id = st."raceId"
      cross join lateral (
        select case
          when st."stageDate" ~ '^\d{4}-\d{2}-\d{2}$' then st."stageDate"
          when st."isFinalClassification" and ra."endDate" ~ '^\d{4}-\d{2}-\d{2}$' then ra."endDate"
        end as stage_date_text
      ) eff
      where st."publicationStatus" = 'official'
        and eff.stage_date_text >= (select se."startDate"::text from season se)
        and eff.stage_date_text <= (select se."endDate"::text from season se)
    ) s
    join public.race_uci_results rr on rr."stageRef" = s.id
    where rr."uciPoints" > 0
  )
  select a.gender, a.team, a.rider_key, a.stage_date, a.counted_on, a.pts, 0::numeric as penalty
  from (
    select
      r.gender, r.rider_key, r.stage_date, r.counted_on, r.pts,
      private.uci_ranking_rider_team(r.rider, r.gender, r.stage_date, r.race, r.bib) as team
    from results r
  ) a
  where a.team is not null
    and private.uci_ranking_team_eligible(a.team, a.stage_date)
  union all
  select x.gender, x.team, x."globalRiderId", x."penaltyDate", x.counted_on, -x.points, x.points
  from (
    select
      p.gender, p."globalRiderId", p."penaltyDate", p.points,
      greatest(p."penaltyDate", case when ra."endDate" ~ '^\d{4}-\d{2}-\d{2}$' then ra."endDate"::date end) as counted_on,
      private.uci_ranking_rider_team(p."globalRiderId", p.gender, p."penaltyDate", p."raceId", p.bib) as team
    from public.uci_ranking_penalties p
    left join public.races ra on ra.id = p."raceId"
    join season w on p."penaltyDate" between w."startDate" and w."endDate"
  ) x
  where x.team is not null
    and private.uci_ranking_team_eligible(x.team, x."penaltyDate")
$function$;
revoke all on function private.uci_ranking_contributions(smallint) from public;

drop function private.uci_team_ranking_compute(smallint);
CREATE OR REPLACE FUNCTION private.uci_team_ranking_compute(p_season smallint)
 RETURNS TABLE(gender text, rank smallint, "previousRank" smallint, "uciTeamId" bigint, "teamId" text, "teamCategory" text, "sourceName" text, "displayName" text, "teamCode" text, "countryCode" text, points numeric, "rankingDate" date, "rankingId" integer, "momentId" integer, "disciplineSeasonId" integer, "sourceUrl" text, "seasonYear" smallint, "officialPoints" numeric, "provisionalPoints" numeric, "penaltyPoints" numeric, "officialRankingDate" date, "mandatoryInvitations" smallint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with season as (
    select s.* from public.uci_ranking_seasons s where s."seasonYear" = p_season
  ),
  -- Año cuya licencia exige el ránking: el de hoy, sin pasar del de la
  -- temporada (de octubre a diciembre, el anterior).
  ref as (
    select least(extract(year from (now() at time zone 'Europe/Madrid'))::integer, p_season::integer) as ref_year
  ),
  official as (
    select o.* from public.uci_team_ranking_official o where o."seasonYear" = p_season
  ),
  windows as (
    select
      g.gender,
      g."rankingId",
      g.top_n,
      od.official_date,
      s."startDate" as from_date,
      s."endDate" as to_date,
      coalesce(od.official_date >= s."endDate", false) as closed,
      od.moment_id,
      (
        select o."sourceUrl" from official o
        where o.gender = g.gender
        order by o."rankingDate" desc, o.rank
        limit 1
      ) as source_url,
      s."dataRideSeasonId",
      private.uci_mandatory_invitations(p_season, g.gender) as invitations
    from (values ('male', 238, 20), ('female', 35, 8)) as g(gender, "rankingId", top_n)
    cross join season s
    left join lateral (
      select max(o."rankingDate") as official_date, max(o."momentId") as moment_id
      from official o
      where o.gender = g.gender
    ) od on true
  ),
  -- Aportación de cada corredor a cada equipo (private.uci_ranking_contributions).
  contributions as (
    select c.*
    from private.uci_ranking_contributions(p_season) c
    join windows w on w.gender = c.gender and not w.closed
  ),
  -- Fecha de la base oficial de cada equipo: su última fila oficial; sin
  -- ninguna, la última publicación del género (lo anterior no lo cuenta la UCI).
  cutoffs as (
    select o.gender, o."teamId" as team, max(o."rankingDate") as cutoff
    from official o
    where o."teamId" is not null
    group by o.gender, o."teamId"
  ),
  riders as (
    select
      c.gender, c.team, c.rider_key,
      sum(c.pts) as total,
      coalesce(sum(c.pts) filter (where c.counted_on < coalesce(k.cutoff, w.official_date)), 0) as before_cutoff,
      coalesce(sum(c.penalty) filter (
        where coalesce(k.cutoff, w.official_date) is null or c.counted_on >= coalesce(k.cutoff, w.official_date)
      ), 0) as penalty_after,
      max(c.stage_date) filter (
        where coalesce(k.cutoff, w.official_date) is null or c.counted_on >= coalesce(k.cutoff, w.official_date)
      ) as last_after
    from contributions c
    join windows w on w.gender = c.gender
    left join cutoffs k on k.gender = c.gender and k.team = c.team
    group by c.gender, c.team, c.rider_key
  ),
  riders_ranked as (
    select
      r.*,
      row_number() over (partition by r.gender, r.team order by r.total desc, r.rider_key) as n_now,
      row_number() over (partition by r.gender, r.team order by r.before_cutoff desc, r.rider_key) as n_before
    from riders r
  ),
  team_delta as (
    select
      r.gender, r.team,
      coalesce(sum(r.total) filter (where r.n_now <= w.top_n), 0)
        - coalesce(sum(r.before_cutoff) filter (where r.n_before <= w.top_n), 0) as delta,
      sum(r.penalty_after) as penalty,
      max(r.last_after) as last_date
    from riders_ranked r
    join windows w on w.gender = r.gender
    group by r.gender, r.team
  ),
  merged as (
    select
      o.gender, o."teamId" as team, o."uciTeamId", o.rank as official_rank,
      o."previousRank" as official_previous, o.points as official_points,
      o."teamCategory", o."sourceName", o."displayName", o."teamCode",
      o."countryCode", o."rankingId", o."momentId", o."disciplineSeasonId",
      o."sourceUrl"
    from official o
    union all
    select
      d.gender, d.team, null::bigint, null::smallint, null::smallint, null::numeric,
      null, null, null, null, null, null::integer, null::integer, null::integer, null
    from team_delta d
    join windows w on w.gender = d.gender and not w.closed
    where not exists (
      select 1 from official o where o.gender = d.gender and o."teamId" = d.team
    )
  ),
  decorated as (
    select
      m.*,
      case when w.closed then 0 else coalesce(d.delta, 0) + coalesce(d.penalty, 0) end as provisional,
      case when w.closed then 0 else coalesce(d.penalty, 0) end as penalty,
      coalesce(m.official_points, 0)
        + case when w.closed then 0 else coalesce(d.delta, 0) end as total,
      case when w.closed then null else d.last_date end as last_date,
      ts.name as season_name,
      ts.category as season_category,
      ts."uciCode" as season_code,
      tm.name as team_name,
      upper(nullif(tm."countryCode", '')) as team_country
    from merged m
    join windows w on w.gender = m.gender
    left join team_delta d on d.gender = m.gender and d.team = m.team
    left join public.teams tm on tm.id = m.team
    left join lateral (
      select ts.name, ts.category, ts."uciCode"
      from public.team_seasons ts
      where m.team is not null
        and ts."teamId" = m.team
        and ts.year in (p_season, p_season - 1)
      order by ts.year desc
      limit 1
    ) ts on true
    where m.team is null
      or exists (
        select 1
        from public.team_seasons lic, ref
        where lic."teamId" = m.team
          and lic.year between ref.ref_year and p_season
          and lic.category in ('WT', 'PT', 'CT', 'WWT', 'PRW', 'CTW')
      )
  ),
  ranked as (
    select
      d.*,
      row_number() over (
        partition by d.gender
        order by d.total desc, d.official_rank nulls last,
          coalesce(d.season_name, d."displayName", d.team_name, d."sourceName")
      ) as new_rank,
      bool_or(d.provisional <> 0 or d.penalty <> 0) over (partition by d.gender) as gender_adjusted,
      max(d.last_date) over (partition by d.gender) as gender_last_date
    from decorated d
    where d.total > 0
  )
  select
    r.gender,
    r.new_rank::smallint,
    case when r.gender_adjusted then r.official_rank else r.official_previous end,
    coalesce(r."uciTeamId", -((abs(hashtextextended(r.team, 0)) % 1000000000000000) + 1)),
    r.team,
    coalesce(r.season_category, r."teamCategory"),
    coalesce(r."sourceName", r.season_name, r.team_name),
    coalesce(r.season_name, r."displayName", r.team_name, r."sourceName"),
    coalesce(r."teamCode", r.season_code),
    coalesce(r."countryCode", r.team_country),
    round(r.total, 2)::numeric(12,2),
    greatest(coalesce(w.official_date, w.from_date), r.gender_last_date),
    coalesce(r."rankingId", w."rankingId"),
    coalesce(w.moment_id, r."momentId", 0),
    coalesce(r."disciplineSeasonId", w."dataRideSeasonId", 0),
    coalesce(
      w.source_url,
      r."sourceUrl",
      'https://dataride.uci.ch/iframe/RankingDetails/' || w."rankingId" || '?disciplineId=10'
    ),
    p_season,
    r.official_points::numeric(12,2),
    round(r.provisional, 2)::numeric(12,2),
    round(r.penalty, 2)::numeric(12,2),
    w.official_date,
    w.invitations
  from ranked r
  join windows w on w.gender = r.gender
  order by r.gender, r.new_rank;
$function$;
revoke all on function private.uci_team_ranking_compute(smallint) from public;

-- ─── 3. Trienio ──────────────────────────────────────────────────

create table public.uci_team_triennial_official (
  "cycleStart" smallint not null,
  gender text not null check (gender in ('male', 'female')),
  "sourceTeamId" integer not null,
  rank smallint not null check (rank > 0),
  "teamId" text references public.teams(id) on delete set null,
  "sourceName" text not null,
  "teamCode" text,
  season1 numeric(12,2),
  season2 numeric(12,2),
  season3 numeric(12,2),
  "sanctionPoints" numeric(12,2),
  points numeric(12,2) not null check (points >= 0),
  "rankingDate" date not null,
  "momentId" integer not null,
  "syncedAt" timestamptz not null default now(),
  primary key ("cycleStart", gender, "sourceTeamId")
);
create index uci_team_triennial_official_team_idx
  on public.uci_team_triennial_official ("teamId") where "teamId" is not null;
comment on table public.uci_team_triennial_official is
  'Última fila publicada por la UCI de cada equipo en el ránking del trienio. "sourceTeamId" es el identificador de uci.org, distinto del de DataRide. season1..3: puntos de cada temporada del ciclo.';

create table public.uci_team_triennial_rankings (
  gender text not null check (gender in ('male', 'female')),
  rank smallint not null check (rank > 0),
  "teamId" text references public.teams(id) on delete set null,
  "teamCategory" text,
  "displayName" text not null,
  "teamCode" text,
  "countryCode" text,
  points numeric(12,2) not null check (points >= 0),
  "officialPoints" numeric(12,2),
  "officialRankingDate" date,
  "rankingDate" date not null,
  "cycleStart" smallint not null,
  "licencePlaces" smallint not null,
  "syncedAt" timestamptz not null default now(),
  primary key (gender, rank)
);
create index uci_team_triennial_rankings_team_idx
  on public.uci_team_triennial_rankings ("teamId") where "teamId" is not null;
comment on table public.uci_team_triennial_rankings is
  'Ránking UCI de equipos del trienio: última publicación de la UCI más lo posterior con nuestros puntos. "licencePlaces": puestos que cumplen el criterio deportivo de las licencias WorldTour. Lo reescribe private.refresh_uci_team_rankings().';

alter table public.uci_team_triennial_official enable row level security;
alter table public.uci_team_triennial_rankings enable row level security;
create policy cc_results_worker_access on public.uci_team_triennial_official
  for all to cc_results_worker using (true) with check (true);
create policy "El ránking del trienio es de lectura pública" on public.uci_team_triennial_rankings
  for select to anon, authenticated using (true);

grant select, insert, update, delete on table public.uci_team_triennial_official to cc_results_worker, cc_agent, service_role;
grant select on table public.uci_team_triennial_rankings to anon, authenticated, cc_agent, cc_publicador, service_role;

create function private.uci_team_triennial_compute(p_season smallint)
returns table (gender text, rank smallint, "teamId" text, "teamCategory" text, "displayName" text, "teamCode" text,
  "countryCode" text, points numeric, "officialPoints" numeric, "officialRankingDate" date, "rankingDate" date,
  "cycleStart" smallint, "licencePlaces" smallint)
language sql
stable security definer
set search_path to ''
as $function$
  with ciclo as (
    select (2026 + 3 * ((p_season - 2026) / 3))::smallint as inicio
  ),
  -- Corredores que cuentan en el trienio y en el anual, y licencias WorldTour.
  generos (gender, top_n, top_anual, licencias) as (
    values ('male', 20, 20, 18), ('female', 10, 8, 15)
  ),
  -- Año cuya licencia se exige: el mismo que en el ránking anual.
  ref as (
    select least(extract(year from (now() at time zone 'Europe/Madrid'))::integer, p_season::integer) as anio
  ),
  oficial as (
    select o.* from public.uci_team_triennial_official o join ciclo c on o."cycleStart" = c.inicio
  ),
  fechas as (
    select o.gender, max(o."rankingDate") as fecha,
           array[bool_or(o.season1 > 0), bool_or(o.season2 > 0), bool_or(o.season3 > 0)] as sumadas
    from oficial o group by o.gender
  ),
  -- Temporadas del ciclo ya empezadas. en_uci: la UCI ya la suma en su
  -- trienio. abierta: aún puede faltarle algo posterior a esa publicación.
  temporadas as (
    select g.gender, g.top_n, g.top_anual, s."seasonYear" as anio, f.fecha,
           coalesce(f.sumadas[s."seasonYear" - c.inicio + 1], false) as en_uci,
           coalesce(f.fecha < s."endDate", true) as abierta
    from generos g
    cross join ciclo c
    join public.uci_ranking_seasons s on s."seasonYear" between c.inicio and p_season
    left join fechas f on f.gender = g.gender
  ),
  -- Hacen falta las aportaciones propias cuando la UCI lleva la temporada a
  -- medias y cuando se parte del anual y este cuenta menos corredores.
  con_detalle as (
    select t.* from temporadas t
    where case when t.en_uci then t.abierta else t.top_n > t.top_anual end
  ),
  cortes as (
    select o.gender, o."teamId" as team, max(o."rankingDate") as corte
    from oficial o where o."teamId" is not null group by 1, 2
  ),
  corredores as (
    select t.gender, t.anio, t.en_uci, t.top_n, t.top_anual, c.team, c.rider_key,
           sum(c.pts) as total,
           coalesce(sum(c.pts) filter (where c.counted_on < coalesce(k.corte, t.fecha)), 0) as antes
    from (select distinct d.anio from con_detalle d) a
    cross join lateral private.uci_ranking_contributions(a.anio) c
    join con_detalle t on t.anio = a.anio and t.gender = c.gender
    left join cortes k on k.gender = c.gender and k.team = c.team
    group by t.gender, t.anio, t.en_uci, t.top_n, t.top_anual, c.team, c.rider_key
  ),
  ajustes as (
    select o.gender, o.team,
           sum(o.total) filter (where o.n_total <= o.top_n)
             - sum(case when o.en_uci then case when o.n_antes <= o.top_n then o.antes else 0 end
                        when o.n_total <= o.top_anual then o.total else 0 end) as puntos
    from (
      select r.*,
             row_number() over (partition by r.gender, r.anio, r.team order by r.total desc, r.rider_key) as n_total,
             row_number() over (partition by r.gender, r.anio, r.team order by r.antes desc, r.rider_key) as n_antes
      from corredores r
    ) o
    group by o.gender, o.anio, o.team
  ),
  -- Temporadas que la UCI aún no suma: el ránking anual, el publicado (ya
  -- lleva nuestros puntos) o, de una anterior, el oficial.
  anuales as (
    select t.gender, r."teamId" as team, r.points as puntos
    from temporadas t
    join public.uci_team_rankings r on r.gender = t.gender and r."seasonYear" = t.anio
    where not t.en_uci and r."teamId" is not null
    union all
    select t.gender, o."teamId", o.points
    from temporadas t
    join public.uci_team_ranking_official o on o.gender = t.gender and o."seasonYear" = t.anio
    where not t.en_uci and t.anio < p_season and o."teamId" is not null
  ),
  sumas as (
    select x.gender, x.team, min(x.nombre) as nombre, min(x.codigo) as codigo, min(x.puesto) as puesto,
           sum(x.uci) as uci, sum(x.puntos) as puntos
    from (
      select o.gender, coalesce(o."teamId", 'uci:' || o."sourceTeamId") as team, o."sourceName" as nombre,
             o."teamCode" as codigo, o.rank as puesto, o.points as uci, o.points as puntos
      from oficial o
      union all
      select a.gender, a.team, null, null, null, null, a.puntos from ajustes a
      union all
      select a.gender, a.team, null, null, null, null, a.puntos from anuales a
    ) x
    group by x.gender, x.team
  ),
  -- Equipos con licencia, cualquiera que fuera su división antes. La UCI
  -- incluye en mujeres a los continentales.
  con_licencia as (
    select s.*, ts.name, ts.category, ts."uciCode"
    from sumas s
    left join lateral (
      select ts.name, ts.category, ts."uciCode", ts.year
      from public.team_seasons ts, ref
      where ts."teamId" = s.team and ts.year between ref.anio and p_season
      order by ts.year desc
      limit 1
    ) ts on true
    where s.puntos > 0
      and (s.team like 'uci:%' or ts.category = any (
        case s.gender when 'male' then array['WT', 'PT'] else array['WWT', 'PRW', 'CTW'] end))
  )
  select l.gender,
         (row_number() over (partition by l.gender order by l.puntos desc, l.puesto nulls last, coalesce(l.name, l.nombre)))::smallint,
         tm.id, l.category, coalesce(l.name, tm.name, l.nombre), coalesce(l."uciCode", l.codigo),
         upper(nullif(tm."countryCode", '')),
         round(l.puntos, 2)::numeric(12,2), l.uci::numeric(12,2), f.fecha,
         greatest(f.fecha, (select max(r."rankingDate") from public.uci_team_rankings r where r.gender = l.gender and r."seasonYear" = p_season)),
         c.inicio, g.licencias::smallint
  from con_licencia l
  join generos g on g.gender = l.gender
  cross join ciclo c
  left join fechas f on f.gender = l.gender
  left join public.teams tm on tm.id = l.team
  order by l.gender, 2
$function$;
revoke all on function private.uci_team_triennial_compute(smallint) from public;

-- Reescribe solo el género que cambia. Sin publicación de la UCI del ciclo no
-- hay de dónde partir y la tabla se queda como está.
create function private.refresh_uci_team_triennial(p_season smallint)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_fresh jsonb;
  v_gender text;
  v_fresh_gender jsonb;
  v_current_gender jsonb;
  v_changed_genders text[] := '{}';
begin
  select coalesce(jsonb_agg(to_jsonb(c) order by c.gender, c.rank), '[]'::jsonb)
  into v_fresh
  from private.uci_team_triennial_compute(p_season) c
  where c."officialRankingDate" is not null;

  foreach v_gender in array array['male', 'female'] loop
    select coalesce(jsonb_agg(e order by (e->>'rank')::integer), '[]'::jsonb)
    into v_fresh_gender
    from jsonb_array_elements(v_fresh) e
    where e->>'gender' = v_gender;

    select coalesce(jsonb_agg(to_jsonb(t) - 'syncedAt' order by t.rank), '[]'::jsonb)
    into v_current_gender
    from public.uci_team_triennial_rankings t
    where t.gender = v_gender;

    if jsonb_array_length(v_fresh_gender) > 0 and v_fresh_gender is distinct from v_current_gender then
      v_changed_genders := v_changed_genders || v_gender;
      delete from public.uci_team_triennial_rankings where gender = v_gender;
      insert into public.uci_team_triennial_rankings
      select x.* from jsonb_populate_recordset(null::public.uci_team_triennial_rankings,
        (select jsonb_agg(e || jsonb_build_object('syncedAt', now())) from jsonb_array_elements(v_fresh_gender) e)) x;
    end if;
  end loop;

  return jsonb_build_object('teams', jsonb_array_length(v_fresh), 'changedGenders', to_jsonb(v_changed_genders));
end;
$function$;
revoke all on function private.refresh_uci_team_triennial(smallint) from public;

CREATE OR REPLACE FUNCTION private.refresh_uci_team_rankings()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_season smallint;
  v_next smallint;
  v_fresh jsonb;
  v_gender text;
  v_fresh_gender jsonb;
  v_current_gender jsonb;
  v_changed_genders text[] := '{}';
begin
  perform pg_advisory_xact_lock(hashtext('uci_team_rankings_sync'));

  -- Paso automático: terminada la temporada publicada, se publica la
  -- siguiente en cuanto empieza (decisión de Dani del 2026-11-24, que revoca
  -- la del 2026-11-02 de conservar el ránking final hasta enero).
  select n."seasonYear" into v_next
  from public.uci_ranking_seasons p
  join public.uci_ranking_seasons n
    on n."seasonYear" > p."seasonYear"
   and n."startDate" <= (now() at time zone 'Europe/Madrid')::date
  where p."isPublished"
    and p."endDate" < (now() at time zone 'Europe/Madrid')::date
  order by n."seasonYear" desc
  limit 1;
  if v_next is not null then
    update public.uci_ranking_seasons
    set "isPublished" = false, "updatedAt" = now()
    where "isPublished";
    update public.uci_ranking_seasons
    set "isPublished" = true, "updatedAt" = now()
    where "seasonYear" = v_next;
  end if;

  select s."seasonYear" into v_season
  from public.uci_ranking_seasons s
  where s."isPublished";
  if v_season is null then
    return jsonb_build_object('season', null, 'changed', false);
  end if;

  select coalesce(jsonb_agg(to_jsonb(c) order by c.gender, c.rank), '[]'::jsonb)
  into v_fresh
  from private.uci_team_ranking_compute(v_season) c;

  -- Sin filas calculadas (temporada recién empezada, sin instantánea ni
  -- resultados), se conserva la tabla: nunca se publica un ránking vacío.
  if jsonb_array_length(v_fresh) = 0 then
    return jsonb_build_object('season', v_season, 'changed', false, 'empty', true);
  end if;

  foreach v_gender in array array['male', 'female'] loop
    select coalesce(jsonb_agg(e order by (e->>'rank')::integer), '[]'::jsonb)
    into v_fresh_gender
    from jsonb_array_elements(v_fresh) e
    where e->>'gender' = v_gender;

    select coalesce(jsonb_agg(to_jsonb(c) order by c.rank), '[]'::jsonb)
    into v_current_gender
    from (
      select
        t.gender, t.rank, t."previousRank", t."uciTeamId", t."teamId", t."teamCategory",
        t."sourceName", t."displayName", t."teamCode", t."countryCode", t.points,
        t."rankingDate", t."rankingId", t."momentId", t."disciplineSeasonId",
        t."sourceUrl", t."seasonYear", t."officialPoints", t."provisionalPoints",
        t."penaltyPoints", t."officialRankingDate", t."mandatoryInvitations"
      from public.uci_team_rankings t
      where t.gender = v_gender
    ) c;

    if v_fresh_gender is distinct from v_current_gender then
      v_changed_genders := v_changed_genders || v_gender;
      delete from public.uci_team_rankings where gender = v_gender;
      insert into public.uci_team_rankings (
        gender, rank, "previousRank", "uciTeamId", "teamId", "teamCategory",
        "sourceName", "displayName", "teamCode", "countryCode", points,
        "rankingDate", "rankingId", "momentId", "disciplineSeasonId", "sourceUrl",
        "seasonYear", "officialPoints", "provisionalPoints", "penaltyPoints",
        "officialRankingDate", "mandatoryInvitations", "syncedAt"
      )
      select
        x.gender, x.rank, x."previousRank", x."uciTeamId", x."teamId", x."teamCategory",
        x."sourceName", x."displayName", x."teamCode", x."countryCode", x.points,
        x."rankingDate", x."rankingId", x."momentId", x."disciplineSeasonId", x."sourceUrl",
        x."seasonYear", x."officialPoints", x."provisionalPoints", x."penaltyPoints",
        x."officialRankingDate", x."mandatoryInvitations", now()
      from jsonb_populate_recordset(null::public.uci_team_rankings, v_fresh_gender) x;
    end if;
  end loop;

  return jsonb_build_object(
    'season', v_season,
    'changed', cardinality(v_changed_genders) > 0,
    'changedGenders', to_jsonb(v_changed_genders),
    'male', (select count(*) from jsonb_array_elements(v_fresh) e where e->>'gender' = 'male'),
    'female', (select count(*) from jsonb_array_elements(v_fresh) e where e->>'gender' = 'female'),
    -- Después del anual, del que toma la temporada en curso.
    'triennial', private.refresh_uci_team_triennial(v_season)
  );
end;
$function$;
revoke all on function private.refresh_uci_team_rankings() from public;
