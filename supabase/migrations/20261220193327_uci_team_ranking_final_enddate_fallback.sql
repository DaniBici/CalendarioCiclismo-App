-- Las clasificaciones finales (isFinalClassification = true) tienen stageDate = NULL
-- en race_uci_stages; la fecha de cierre está en races."endDate".
-- Sin este respaldo, el filtro por stageDate descartaba silenciosamente los puntos
-- UCI provisionales de las generales finales posteriores a la foto oficial.

create or replace function private.uci_team_ranking_compute(p_season smallint)
returns table(
  gender text,
  rank smallint,
  "previousRank" smallint,
  "uciTeamId" bigint,
  "teamId" text,
  "teamCategory" text,
  "sourceName" text,
  "displayName" text,
  "teamCode" text,
  "countryCode" text,
  points numeric,
  "rankingDate" date,
  "rankingId" integer,
  "momentId" integer,
  "disciplineSeasonId" integer,
  "sourceUrl" text,
  "seasonYear" smallint,
  "officialPoints" numeric,
  "provisionalPoints" numeric,
  "penaltyPoints" numeric,
  "officialRankingDate" date
)
language sql
stable
security definer
set search_path to ''
as $function$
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
      s."dataRideSeasonId"
    from (values ('male', 238, 20), ('female', 35, 8)) as g(gender, "rankingId", top_n)
    cross join season s
    left join lateral (
      select max(o."rankingDate") as official_date, max(o."momentId") as moment_id
      from official o
      where o.gender = g.gender
    ) od on true
  ),
  results as (
    select
      coalesce(rr."globalRiderId", 'bib:' || s."raceId" || ':' || coalesce(rr.bib, rr.id::text)) as rider_key,
      rr."globalRiderId" as rider,
      rr.bib,
      rr."uciPoints" as pts,
      s.stage_date,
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
        eff.stage_date_text::date as stage_date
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
      and exists (select 1 from windows w where not w.closed)
  ),
  -- Aportación de cada corredor a cada equipo: puntos de clasificaciones y,
  -- en negativo, penalizaciones, con el equipo con el que corría ese día.
  contributions as (
    select a.gender, a.team, a.rider_key, a.stage_date, a.pts, 0::numeric as penalty
    from (
      select
        r.gender, r.rider_key, r.stage_date, r.pts,
        private.uci_ranking_rider_team(r.rider, r.gender, r.stage_date, r.race, r.bib) as team
      from results r
      join windows w on w.gender = r.gender and not w.closed
    ) a
    where a.team is not null
      and private.uci_ranking_team_eligible(a.team, a.stage_date)
    union all
    select x.gender, x.team, x."globalRiderId", x."penaltyDate", -x.points, x.points
    from (
      select
        p.gender, p."globalRiderId", p."penaltyDate", p.points,
        private.uci_ranking_rider_team(p."globalRiderId", p.gender, p."penaltyDate", p."raceId", p.bib) as team
      from public.uci_ranking_penalties p
      join windows w
        on w.gender = p.gender
       and not w.closed
       and p."penaltyDate" between w.from_date and w.to_date
    ) x
    where x.team is not null
      and private.uci_ranking_team_eligible(x.team, x."penaltyDate")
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
      coalesce(sum(c.pts) filter (where c.stage_date < coalesce(k.cutoff, w.official_date)), 0) as before_cutoff,
      coalesce(sum(c.penalty) filter (
        where coalesce(k.cutoff, w.official_date) is null or c.stage_date >= coalesce(k.cutoff, w.official_date)
      ), 0) as penalty_after,
      max(c.stage_date) filter (
        where coalesce(k.cutoff, w.official_date) is null or c.stage_date >= coalesce(k.cutoff, w.official_date)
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
    w.official_date
  from ranked r
  join windows w on w.gender = r.gender
  order by r.gender, r.new_rank;
$function$;

revoke all on function private.uci_team_ranking_compute(smallint) from public, anon, authenticated;

create or replace function public.uci_team_ranking_unattributed(p_season smallint)
returns table(
  "stageRef" text,
  "raceName" text,
  "stageDate" date,
  gender text,
  "globalRiderId" text,
  "riderDisplay" text,
  bib text,
  "uciPoints" numeric,
  "teamId" text,
  issue text
)
language plpgsql
stable
security definer
set search_path to ''
as $function$
#variable_conflict use_column
begin
  perform private.assert_startlist_import_admin();
  return query
  with season as (
    select s.* from public.uci_ranking_seasons s where s."seasonYear" = p_season
  ),
  windows as (
    select
      g.gender,
      coalesce(
        (select max(o."rankingDate") from public.uci_team_ranking_official o
          where o."seasonYear" = p_season and o.gender = g.gender),
        s."startDate"
      ) as from_date,
      s."endDate" as to_date
    from (values ('male'), ('female')) g(gender)
    cross join season s
  ),
  scored as (
    select
      st.id as stage_ref,
      ra.name as race_name,
      eff.stage_date_text::date as stage_date,
      coalesce(
        ra.gender,
        case
          when exists (select 1 from public.riders_men m where m.id = rr."globalRiderId") then 'male'
          when exists (select 1 from public.riders_women w where w.id = rr."globalRiderId") then 'female'
        end
      ) as rider_gender,
      rr."globalRiderId" as rider,
      rr."riderDisplay" as rider_display,
      rr.bib as rider_bib,
      rr."uciPoints" as points,
      st."raceId" as race
    from public.race_uci_stages st
    join public.races ra on ra.id = st."raceId"
    cross join lateral (
      select case
        when st."stageDate" ~ '^\d{4}-\d{2}-\d{2}$' then st."stageDate"
        when st."isFinalClassification" and ra."endDate" ~ '^\d{4}-\d{2}-\d{2}$' then ra."endDate"
      end as stage_date_text
    ) eff
    join public.race_uci_results rr on rr."stageRef" = st.id
    where st."publicationStatus" = 'official'
      and eff.stage_date_text is not null
      and eff.stage_date_text >= (select min(w.from_date)::text from windows w)
      and eff.stage_date_text <= (select max(w.to_date)::text from windows w)
      and rr."uciPoints" > 0
  ),
  checked as (
    select r.*, private.uci_ranking_rider_team(r.rider, r.rider_gender, r.stage_date, r.race, r.rider_bib) as team
    from scored r
    join windows w on w.gender = r.rider_gender
     and r.stage_date between w.from_date and w.to_date
     and w.from_date < w.to_date
  )
  select
    c.stage_ref, c.race_name, c.stage_date, c.rider_gender, c.rider, c.rider_display,
    c.rider_bib, c.points, c.team,
    case when c.team is null then 'sin equipo de club' else 'equipo sin categoría UCI' end
  from checked c
  where c.team is null or not private.uci_ranking_team_eligible(c.team, c.stage_date)
  order by c.stage_date, c.race_name, c.points desc;
end;
$function$;

revoke all on function public.uci_team_ranking_unattributed(smallint) from public, anon;
grant execute on function public.uci_team_ranking_unattributed(smallint) to authenticated, service_role, cc_agent;
