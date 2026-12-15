-- Juegos continentales (JC) y regionales (JR) en carretera
-- (docs/plans/juegos-regionales-continentales.md).
--
-- races."eventClass" guarda la clase del evento según la UCI cuando difiere de
-- la clase con que se inscribe cada prueba: JC o JR, vacía en el resto.
-- "uciCategory" no cambia (1.2 en las pruebas élite), porque es el valor que
-- leen las apps 5.6 y anteriores, que no piden la columna nueva.
--
-- levelSortIndex (orden Nivel de Hoy, en todas las versiones de las apps):
-- JC −0,5 y JR −1, por debajo de las .2 y las clases sueltas (0).
-- Los privilegios de races son de tabla: la columna los hereda.

alter table public.races
  add column "eventClass" text
  constraint races_event_class_check check ("eventClass" in ('JC', 'JR'));

comment on column public.races."eventClass" is
  'Clase UCI del evento cuando difiere de la de la prueba: JC (juegos continentales) o JR (juegos regionales). uciCategory conserva la clase de la prueba (1.2) para las apps anteriores.';

create or replace function private.race_level_reference(
  p_category text, p_name text, p_is_grand_tour boolean, p_event_class text
) returns numeric
language sql
immutable
set search_path to ''
as $$
  select case
    when p_event_class = 'JC' then -0.5
    when p_event_class = 'JR' then -1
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

revoke all on function private.race_level_reference(text, text, boolean, text) from public, anon, authenticated;

create or replace function private.refresh_startlist_scores(p_today date DEFAULT NULL::date, p_only_started boolean DEFAULT false, p_recompute_frozen boolean DEFAULT false, p_started_after date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
                 private.race_level_reference(r2."uciCategory", r2.name, r2."isGrandTour", r2."eventClass")) as idx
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
$function$
;

drop function private.race_level_reference(text, text, boolean);
