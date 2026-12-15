-- ═══════════════════════════════════════════════════════════════════
--  NIVEL DE LAS LISTAS DE SALIDA SEGÚN EL RÁNKING UCI INDIVIDUAL
--  Plan: docs/plans/nivel-listas-ranking-uci.md
--
--  1. public.uci_rider_ranking: las dos últimas fechas del ránking
--     mundial individual de DataRide por género (la vigente y la
--     anterior). La escribe el worker del VPS; no guarda histórico.
--  2. Columnas de public.races: puntuación, nivel S–F, fecha del
--     ránking usado, nota fija desde la salida y clave del orden de Hoy.
--  3. Funciones: tabla de puntos, cortes, índice de nivel, referencias
--     por categoría y private.refresh_startlist_scores().
-- ═══════════════════════════════════════════════════════════════════

-- ─── 1. Ránking individual vigente ───────────────────────────────

create table public.uci_rider_ranking (
  gender text not null,
  "rankingDate" date not null,
  "momentId" integer not null,
  "disciplineSeasonId" integer not null,
  rank integer not null,
  "uciProfileId" text not null,
  "uciId" bigint,
  points numeric(10,2) not null,
  "sanctionPoints" numeric(10,2),
  "syncedAt" timestamptz not null default now(),

  constraint uci_rider_ranking_pkey primary key (gender, "rankingDate", "uciProfileId"),
  constraint uci_rider_ranking_gender_check check (gender in ('male', 'female')),
  constraint uci_rider_ranking_rank_check check (rank > 0)
);

comment on table public.uci_rider_ranking is
  'Ránking mundial individual UCI de carretera (DataRide): solo las dos últimas fechas de cada género. uciProfileId = riders_*."uciProfileId". Las notas ya calculadas viven en public.races.';

alter table public.uci_rider_ranking enable row level security;

create policy cc_results_worker_access on public.uci_rider_ranking
  for all to cc_results_worker using (true) with check (true);

grant select, insert, delete on table public.uci_rider_ranking to cc_agent, cc_results_worker;
grant select, insert, update, delete on table public.uci_rider_ranking to service_role;

-- ─── 2. Columnas de races ────────────────────────────────────────

alter table public.races
  add column "startlistScore" integer,
  add column "startlistGrade" text,
  add column "startlistScoreRankingDate" date,
  add column "startlistScoreFrozen" boolean not null default false,
  add column "levelSortIndex" numeric(5,3),
  add constraint races_startlist_grade_check
    check ("startlistGrade" is null or "startlistGrade" in ('S', 'A', 'B', 'C', 'D', 'E', 'F'));

comment on column public.races."startlistScore" is
  'Suma de puntos de los inscritos según su puesto en el ránking UCI individual vigente antes de la salida. NULL fuera del alcance (WT a .1) o sin lista.';
comment on column public.races."startlistGrade" is
  'Nivel de la lista (S–F) según los cortes del género.';
comment on column public.races."startlistScoreRankingDate" is
  'Fecha del ránking UCI individual usado para la nota.';
comment on column public.races."startlistScoreFrozen" is
  'Nota fija desde el día de salida (hora de Madrid): ya no cambia.';
comment on column public.races."levelSortIndex" is
  'Clave del orden Nivel de Hoy: índice de nivel común a ambos géneros (F 0–1 … S desde 6) o, sin nota, la referencia de su categoría.';

-- ─── 3. Escala ───────────────────────────────────────────────────

create or replace function private.startlist_score_points(p_rank integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when p_rank is null or p_rank < 1 then 0
    when p_rank <= 3 then 150
    when p_rank <= 10 then 110
    when p_rank <= 25 then 70
    when p_rank <= 50 then 45
    when p_rank <= 100 then 30
    when p_rank <= 200 then 18
    when p_rank <= 350 then 10
    when p_rank <= 600 then 5
    when p_rank <= 1000 then 2
    else 0
  end
$$;

-- Cortes mínimos de E, D, C, B, A y S por género.
create or replace function private.startlist_grade_cuts(p_gender text)
returns integer[]
language sql
immutable
set search_path = ''
as $$
  select case p_gender
    when 'female' then array[180, 450, 650, 900, 1450, 2150]
    else array[180, 300, 500, 800, 1150, 1550]
  end
$$;

create or replace function private.startlist_grade(p_gender text, p_score integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_score is null then null
    when p_score >= c[6] then 'S'
    when p_score >= c[5] then 'A'
    when p_score >= c[4] then 'B'
    when p_score >= c[3] then 'C'
    when p_score >= c[2] then 'D'
    when p_score >= c[1] then 'E'
    else 'F'
  end
  from (select private.startlist_grade_cuts(p_gender) as c) cuts
$$;

-- Índice de nivel: F de 0 a 1, E de 1 a 2 … S desde 6, interpolando entre
-- los cortes del género para que ambos géneros compartan escala.
create or replace function private.startlist_level_index(p_gender text, p_score integer)
returns numeric
language plpgsql
immutable
set search_path = ''
as $$
declare
  c integer[] := private.startlist_grade_cuts(p_gender);
  i integer;
begin
  if p_score is null then
    return null;
  end if;
  if p_score < c[1] then
    return round(p_score::numeric / c[1], 3);
  end if;
  for i in 1..5 loop
    if p_score < c[i + 1] then
      return round(i + (p_score - c[i])::numeric / (c[i + 1] - c[i]), 3);
    end if;
  end loop;
  return least(round(6 + (p_score - c[6])::numeric / c[6], 3), 99.999);
end;
$$;

-- Referencia de las carreras sin nota, en el orden de categoryRank
-- (js/services/race-order.js). WT, ProSeries y .1: mediana de 2026.
create or replace function private.race_level_reference(
  p_category text, p_name text, p_is_grand_tour boolean)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case
    when coalesce(p_is_grand_tour, false) or p_category = 'WC' then 7
    when p_category in ('1.UWT', '2.UWT', '1.WWT', '2.WWT') then 5.5
    when p_category = 'CC' and coalesce(p_name, '') ~* '(europa|europe)' then 4.4
    when p_category in ('1.Pro', '2.Pro') then 3.25
    when p_category in ('1.1', '2.1') then 1.6
    when p_category = 'CC' then 1
    when p_category = 'CN' then 0.5
    else 0
  end
$$;

create or replace function private.startlist_score_in_scope(p_category text, p_gender text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_gender in ('male', 'female')
     and p_category in ('1.UWT', '2.UWT', '1.WWT', '2.WWT', '1.Pro', '2.Pro', '1.1', '2.1')
$$;

-- Puntuación de una lista con el ránking de una fecha.
create or replace function private.startlist_score_for(
  p_race_id text, p_gender text, p_ranking_date date)
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(private.startlist_score_points(rr.rank)), 0)::integer
  from (
    select distinct coalesce(m."uciProfileId", w."uciProfileId") as profile
    from public.startlist_riders s
    left join public.riders_men m
      on p_gender = 'male' and m.id = s."globalRiderId"
    left join public.riders_women w
      on p_gender = 'female' and w.id = s."globalRiderId"
    where s."raceId" = p_race_id
  ) p
  join public.uci_rider_ranking rr
    on rr.gender = p_gender
   and rr."rankingDate" = p_ranking_date
   and rr."uciProfileId" = p.profile
$$;

-- ─── 4. Recalcular notas y clave de Hoy ──────────────────────────

-- p_today: día de referencia (por defecto, hoy en Madrid). p_only_started:
-- solo las carreras ya empezadas en p_today (cálculo retroactivo, una
-- escritura por carrera). Solo escribe las filas que cambian.
create or replace function private.refresh_startlist_scores(
  p_today date default null,
  p_only_started boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := coalesce(p_today, (now() at time zone 'Europe/Madrid')::date);
  v_scored integer := 0;
  v_cleared integer := 0;
  v_indexed integer := 0;
begin
  perform pg_advisory_xact_lock(hashtext('startlist_scores_refresh'));

  -- Notas de las carreras del alcance con lista: las no congeladas y las
  -- congeladas sin nota (lista importada con la carrera ya empezada).
  with candidates as (
    select r.id, r.gender, r."startDate"::date as start_date
    from public.races r
    where private.startlist_score_in_scope(r."uciCategory", r.gender)
      and not coalesce(r."isCancelled", false)
      and r."startDate" ~ '^\d{4}-\d{2}-\d{2}$'
      and (not r."startlistScoreFrozen" or r."startlistScore" is null)
      and (not p_only_started or r."startDate"::date <= v_today)
      and exists (select 1 from public.startlist_riders s where s."raceId" = r.id)
  ), dated as (
    select c.*,
      coalesce(
        (select max(rr."rankingDate") from public.uci_rider_ranking rr
          where rr.gender = c.gender and rr."rankingDate" < c.start_date),
        (select min(rr."rankingDate") from public.uci_rider_ranking rr
          where rr.gender = c.gender)
      ) as ranking_date
    from candidates c
  ), computed as (
    select d.id,
      private.startlist_score_for(d.id, d.gender, d.ranking_date) as score,
      d.gender, d.ranking_date,
      v_today >= d.start_date as frozen
    from dated d
    where d.ranking_date is not null
  ), updated as (
    update public.races r
    set "startlistScore" = c.score,
        "startlistGrade" = private.startlist_grade(c.gender, c.score),
        "startlistScoreRankingDate" = c.ranking_date,
        "startlistScoreFrozen" = c.frozen
    from computed c
    where r.id = c.id
      and (r."startlistScore", r."startlistGrade", r."startlistScoreRankingDate", r."startlistScoreFrozen")
        is distinct from
          (c.score, private.startlist_grade(c.gender, c.score), c.ranking_date, c.frozen)
    returning 1
  )
  select count(*) into v_scored from updated;

  -- Sin lista o fuera del alcance, y sin congelar: sin nota.
  if not p_only_started then
    with cleared as (
      update public.races r
      set "startlistScore" = null,
          "startlistGrade" = null,
          "startlistScoreRankingDate" = null
      where r."startlistScore" is not null
        and not r."startlistScoreFrozen"
        and (not private.startlist_score_in_scope(r."uciCategory", r.gender)
             or coalesce(r."isCancelled", false)
             or not exists (select 1 from public.startlist_riders s where s."raceId" = r.id))
      returning 1
    )
    select count(*) into v_cleared from cleared;
  end if;

  -- Clave del orden de Hoy en la temporada en curso y la anterior.
  with keyed as (
    update public.races r
    set "levelSortIndex" = k.idx
    from (
      select r2.id,
        coalesce(private.startlist_level_index(r2.gender, r2."startlistScore"),
                 private.race_level_reference(r2."uciCategory", r2.name, r2."isGrandTour")) as idx
      from public.races r2
      where r2.year >= extract(year from v_today)::integer - 1
    ) k
    where r.id = k.id
      and r."levelSortIndex" is distinct from k.idx
    returning 1
  )
  select count(*) into v_indexed from keyed;

  return jsonb_build_object(
    'today', v_today, 'scored', v_scored, 'cleared', v_cleared, 'indexed', v_indexed);
end;
$$;

revoke all on function private.startlist_score_points(integer) from public, anon, authenticated;
revoke all on function private.startlist_grade_cuts(text) from public, anon, authenticated;
revoke all on function private.startlist_grade(text, integer) from public, anon, authenticated;
revoke all on function private.startlist_level_index(text, integer) from public, anon, authenticated;
revoke all on function private.race_level_reference(text, text, boolean) from public, anon, authenticated;
revoke all on function private.startlist_score_in_scope(text, text) from public, anon, authenticated;
revoke all on function private.startlist_score_for(text, text, date) from public, anon, authenticated;
revoke all on function private.refresh_startlist_scores(date, boolean) from public, anon, authenticated;

-- ─── 5. RPC de operación (worker del VPS y agentes) ──────────────

create or replace function public.refresh_startlist_scores(
  p_today date default null,
  p_only_started boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.assert_startlist_import_admin();
  return private.refresh_startlist_scores(p_today, p_only_started);
end;
$$;

comment on function public.refresh_startlist_scores(date, boolean) is
  'Recalcula la nota de las listas (WT a .1) con el ránking UCI individual guardado y la clave levelSortIndex; solo escribe si cambia.';

revoke all on function public.refresh_startlist_scores(date, boolean) from public, anon;
grant execute on function public.refresh_startlist_scores(date, boolean)
  to authenticated, cc_agent, cc_results_worker, service_role;
