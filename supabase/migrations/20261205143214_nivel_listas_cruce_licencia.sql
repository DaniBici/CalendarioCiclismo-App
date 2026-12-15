-- ═══════════════════════════════════════════════════════════════════
--  NIVEL DE LAS LISTAS: CRUCE POR EL ID DE UCI.ORG Y CORTES NUEVOS
--  Plan: docs/plans/nivel-listas-ranking-uci.md
--
--  riders_*."uciProfileId" es el ID de uci.org: int(licencia[2:9]). La
--  migración 20261205141351 cruzaba con el ObjectId de DataRide, que solo
--  coincide en los corredores antiguos (37 % del ránking del 1-12-2026).
--  Desde aquí uci_rider_ranking."uciProfileId" es el ID de uci.org y el
--  ObjectId pasa a "dataRideId". El script vuelve a llenar la tabla.
--
--  Con el cruce bueno suben las puntuaciones: cortes y referencias se
--  recalculan con el mismo reparto (decisión de Dani del 2026-12-05,
--  corte S masculino en 2.050).
--
--  refresh_startlist_scores admite p_recompute_frozen para que el cálculo
--  retroactivo reescriba las notas congeladas sin descongelarlas.
-- ═══════════════════════════════════════════════════════════════════

delete from public.uci_rider_ranking;

alter table public.uci_rider_ranking
  add column "dataRideId" integer;

comment on column public.uci_rider_ranking."uciProfileId" is
  'ID de uci.org = riders_*."uciProfileId": cifras 3 a 9 del UCI ID (licencia) sin ceros a la izquierda.';
comment on column public.uci_rider_ranking."dataRideId" is
  'ObjectId de DataRide (no es el ID de las fichas).';

create or replace function private.startlist_grade_cuts(p_gender text)
returns integer[]
language sql
immutable
set search_path = ''
as $$
  select case p_gender
    when 'female' then array[350, 700, 1100, 1400, 2300, 2950]
    else array[275, 400, 600, 1050, 1550, 2050]
  end
$$;

create or replace function private.race_level_reference(
  p_category text, p_name text, p_is_grand_tour boolean)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case
    when coalesce(p_is_grand_tour, false) or p_category = 'WC' then 7
    when p_category in ('1.UWT', '2.UWT', '1.WWT', '2.WWT') then 5.7
    when p_category = 'CC' and coalesce(p_name, '') ~* '(europa|europe)' then 4.5
    when p_category in ('1.Pro', '2.Pro') then 3.4
    when p_category in ('1.1', '2.1') then 1.7
    when p_category = 'CC' then 1
    when p_category = 'CN' then 0.5
    else 0
  end
$$;

drop function public.refresh_startlist_scores(date, boolean);
drop function private.refresh_startlist_scores(date, boolean);

-- p_today: día de referencia (por defecto, hoy en Madrid). p_only_started:
-- solo las carreras ya empezadas en p_today. p_recompute_frozen: también las
-- congeladas con nota (cálculo retroactivo). Solo escribe las filas que cambian.
create function private.refresh_startlist_scores(
  p_today date default null,
  p_only_started boolean default false,
  p_recompute_frozen boolean default false)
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

  with candidates as (
    select r.id, r.gender, r."startDate"::date as start_date
    from public.races r
    where private.startlist_score_in_scope(r."uciCategory", r.gender)
      and not coalesce(r."isCancelled", false)
      and r."startDate" ~ '^\d{4}-\d{2}-\d{2}$'
      and (not r."startlistScoreFrozen" or r."startlistScore" is null or p_recompute_frozen)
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

revoke all on function private.refresh_startlist_scores(date, boolean, boolean) from public, anon, authenticated;

create function public.refresh_startlist_scores(
  p_today date default null,
  p_only_started boolean default false,
  p_recompute_frozen boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.assert_startlist_import_admin();
  return private.refresh_startlist_scores(p_today, p_only_started, p_recompute_frozen);
end;
$$;

comment on function public.refresh_startlist_scores(date, boolean, boolean) is
  'Recalcula la nota de las listas (WT a .1) con el ránking UCI individual guardado y la clave levelSortIndex; solo escribe si cambia. p_recompute_frozen: también las notas congeladas.';

revoke all on function public.refresh_startlist_scores(date, boolean, boolean) from public, anon;
grant execute on function public.refresh_startlist_scores(date, boolean, boolean)
  to authenticated, cc_agent, cc_results_worker, service_role;
