-- Nivel de las listas: sin nota con una lista provisional incompleta ni en las
-- contrarrelojes individuales. Decisiones de Dani del 2026-12-07
-- (docs/plans/cerrados/nivel-listas-umbral.md):
-- 1. Una lista definitiva ("startlistProvisional" = false) siempre tiene nota.
-- 2. Una lista provisional solo la tiene si reúne al menos el 90 % del pelotón
--    esperado (private.startlist_expected_riders). Sin excepciones por nivel.
-- 3. Sin nota no se muestra nada: "startlistScore", "startlistGrade" y
--    "startlistScoreRankingDate" quedan en NULL y "levelSortIndex" toma la
--    referencia de la categoría. Web y apps ya ocultan el cuadrado sin nota.
-- 4. Las carreras cuyas jornadas son todas contrarreloj individual (Chrono des
--    Nations, Chrono Féminin de Gatineau) no tienen nota, tampoco las ya
--    congeladas.

-- Pelotón esperado: inscritos de la edición anterior con lista (misma serie y
-- género). Sin edición anterior, el percentil 10 de 2026 de su categoría y
-- género.
create function private.startlist_expected_riders(p_race_id text)
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select (select count(*) from public.startlist_riders s where s."raceId" = p.id)::integer
       from public.races r
       join public.races p
         on p."raceSeriesId" = r."raceSeriesId"
        and p.gender = r.gender
        and p.id <> r.id
        and p."startDate" ~ '^\d{4}-\d{2}-\d{2}$'
        and p."startDate" < r."startDate"
        and not coalesce(p."isCancelled", false)
        and exists (select 1 from public.startlist_riders s where s."raceId" = p.id)
      where r.id = p_race_id
        and r."raceSeriesId" is not null
      order by p."startDate" desc
      limit 1),
    (select case r.gender
       when 'male' then case r."uciCategory"
         when '1.UWT' then 153 when '2.UWT' then 140
         when '1.Pro' then 124 when '2.Pro' then 107
         when '1.1' then 101 when '2.1' then 101 end
       when 'female' then case r."uciCategory"
         when '1.WWT' then 98 when '2.WWT' then 69
         when '1.Pro' then 69 when '2.Pro' then 110
         when '1.1' then 90 when '2.1' then 83 end
     end
     from public.races r where r.id = p_race_id));
$$;

-- Una lista provisional basta con el 90 % del pelotón esperado.
create function private.startlist_score_visible(p_race_id text, p_provisional boolean)
returns boolean
language sql
stable
set search_path = ''
as $$
  select not coalesce(p_provisional, false)
      or (select count(*) from public.startlist_riders s where s."raceId" = p_race_id)
         >= ceil(0.9 * coalesce(private.startlist_expected_riders(p_race_id), 0));
$$;

-- Todas las jornadas de la carrera son contrarreloj individual.
create function private.race_is_individual_tt(p_race_id text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.race_days d where d."raceId" = p_race_id)
     and not exists (select 1 from public.race_days d
                      where d."raceId" = p_race_id
                        and d."primaryType" is distinct from 'itt');
$$;

revoke all on function private.startlist_expected_riders(text) from public, anon, authenticated;
revoke all on function private.startlist_score_visible(text, boolean) from public, anon, authenticated;
revoke all on function private.race_is_individual_tt(text) from public, anon, authenticated;

-- Mismo cuerpo que 20261205143538_nivel_listas_refresh_desde con tres cambios:
-- las contrarrelojes individuales no son candidatas, una lista provisional por
-- debajo del umbral se guarda sin nota y el paso de limpieza retira la nota de
-- las contrarrelojes individuales aunque esté congelada.
create or replace function private.refresh_startlist_scores(
  p_today date default null,
  p_only_started boolean default false,
  p_recompute_frozen boolean default false,
  p_started_after date default null)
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
    select r.id, r.gender, r."startDate"::date as start_date, r."startlistProvisional" as provisional
    from public.races r
    where private.startlist_score_in_scope(r."uciCategory", r.gender)
      and not coalesce(r."isCancelled", false)
      and r."startDate" ~ '^\d{4}-\d{2}-\d{2}$'
      and (not r."startlistScoreFrozen" or r."startlistScore" is null or p_recompute_frozen)
      and (not p_only_started or r."startDate"::date <= v_today)
      and (p_started_after is null or r."startDate"::date > p_started_after)
      and exists (select 1 from public.startlist_riders s where s."raceId" = r.id)
      and not private.race_is_individual_tt(r.id)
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
    select d.id, d.gender, v.visible,
      case when v.visible then private.startlist_score_for(d.id, d.gender, d.ranking_date) end as score,
      case when v.visible then d.ranking_date end as ranking_date,
      v_today >= d.start_date as frozen
    from dated d
    cross join lateral (select private.startlist_score_visible(d.id, d.provisional) as visible) v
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
        and (private.race_is_individual_tt(r.id)
             or (not r."startlistScoreFrozen"
                 and (not private.startlist_score_in_scope(r."uciCategory", r.gender)
                      or coalesce(r."isCancelled", false)
                      or not exists (select 1 from public.startlist_riders s where s."raceId" = r.id))))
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

comment on function private.refresh_startlist_scores(date, boolean, boolean, date) is
  'Recalcula la nota de las listas (WT a .1) y levelSortIndex. Lista provisional: nota solo con el 90 % del pelotón esperado; contrarrelojes individuales: sin nota. Solo escribe si cambia.';

-- Retira la nota de las contrarrelojes individuales ya congeladas y deja la
-- regla aplicada sin esperar al temporizador del VPS.
select private.refresh_startlist_scores();
