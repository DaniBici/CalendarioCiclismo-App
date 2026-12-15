-- Juegos Olímpicos (JO) en races."eventClass", escala de levelSortIndex sin
-- negativos y puntos UCI según la clase del evento
-- (docs/plans/juegos-regionales-continentales.md).
--
-- 1. eventClass admite JO. Las pruebas olímpicas guardan uciCategory = 'WC'
--    (mismo nivel y mismo baremo élite que los Mundiales) para las apps
--    anteriores a la 5.6.1.
-- 2. levelSortIndex sube 2 en toda la escala para que JR (0) y JC (1) queden
--    por debajo de las .2 (2) sin valores negativos. Solo se usa para ordenar
--    de mayor a menor, así que el orden no cambia para el resto de carreras.
--    Con nota: F de 2 a 3 … S desde 8. Sin nota: Grandes Vueltas, WC y JO 9;
--    WorldTour 7,7; Europeo 6,5; ProSeries 5,4; .1 3,7; otros continentales 3;
--    CN 2,5; .2 y clases sueltas 2; JC 1; JR 0.
-- 3. Puntos UCI: JC con el baremo de los campeonatos continentales y JO con
--    el de los Mundiales; JR con el de la prueba (clase 2, igual que el de JR),
--    salvo sus pruebas sub23, que no puntúan.
-- 4. El trigger de puntos de races también recalcula al cambiar eventClass.

alter table public.races drop constraint races_event_class_check;
alter table public.races add constraint races_event_class_check
  check ("eventClass" in ('JO', 'JC', 'JR'));

comment on column public.races."eventClass" is
  'Clase UCI del evento cuando difiere de la de la prueba: JO (Juegos Olímpicos, con uciCategory WC), JC (juegos continentales) o JR (juegos regionales), ambos con uciCategory 1.2. uciCategory es la que leen las apps anteriores a la 5.6.1.';

create or replace function private.startlist_level_index(p_gender text, p_score integer)
 RETURNS numeric
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  c integer[] := private.startlist_grade_cuts(p_gender);
  i integer;
begin
  if p_score is null then
    return null;
  end if;
  if p_score < c[1] then
    return round(2 + p_score::numeric / c[1], 3);
  end if;
  for i in 1..5 loop
    if p_score < c[i + 1] then
      return round(2 + i + (p_score - c[i])::numeric / (c[i + 1] - c[i]), 3);
    end if;
  end loop;
  return least(round(8 + (p_score - c[6])::numeric / c[6], 3), 99.999);
end;
$function$;

create or replace function private.race_level_reference(
  p_category text, p_name text, p_is_grand_tour boolean, p_event_class text
) returns numeric
language sql
immutable
set search_path to ''
as $$
  select case
    when p_event_class = 'JO' then 9
    when p_event_class = 'JC' then 1
    when p_event_class = 'JR' then 0
    when coalesce(p_is_grand_tour, false) or p_category = 'WC' then 9
    when p_category in ('1.UWT', '2.UWT', '1.WWT', '2.WWT') then 7.7
    when p_category = 'CC' and coalesce(p_name, '') ~* '(europa|europe)' then 6.5
    when p_category in ('1.Pro', '2.Pro') then 5.4
    when p_category in ('1.1', '2.1') then 3.7
    when p_category = 'CC' then 3
    when p_category = 'CN' then 2.5
    else 2
  end
$$;

create or replace function private.refresh_uci_points_for_stage(p_stage_ref text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_race_name text;
  v_gender text;
  v_category text;
  v_country_code text;
  v_year integer;
  v_race_format text;
  v_is_grand_tour boolean;
  v_class_kind text;
  v_stage_number integer;
  v_is_final_classification boolean;
  v_event_name text;
  v_race_type text;
  v_primary_type text;
  v_active_days integer;
  v_is_one_day boolean;
  v_is_final boolean;
  v_allow_overall boolean;
  v_is_ttt boolean;
  v_is_itt boolean;
  v_is_u23 boolean;
  v_split_team boolean := false;
  v_name_context text;
  v_scale_key text;
  v_cn_a boolean;
  v_event_class text;
BEGIN
  -- Limpiar primero: un cambio de categoría/tipo nunca deja puntos obsoletos.
  UPDATE public.race_uci_results
  SET "uciPoints" = NULL
  WHERE "stageRef" = p_stage_ref
    AND "uciPoints" IS NOT NULL;

  SELECT
    r.name, r.gender, r."uciCategory", r."eventClass", r."countryCode", r.year,
    r."raceFormat", r."isGrandTour",
    s."classKind", s."stageNumber", s."isFinalClassification",
    s."eventName", s."raceType", rd."primaryType",
    (
      SELECT count(*)::integer
      FROM public.race_days all_rd
      WHERE all_rd."raceId" = r.id
        AND NOT all_rd."isRestDay"
        AND NOT all_rd."isCancelledDay"
    )
  INTO
    v_race_name, v_gender, v_category, v_event_class, v_country_code, v_year,
    v_race_format, v_is_grand_tour,
    v_class_kind, v_stage_number, v_is_final_classification,
    v_event_name, v_race_type, v_primary_type, v_active_days
  FROM public.race_uci_stages s
  JOIN public.races r ON r.id = s."raceId"
  LEFT JOIN public.race_days rd ON rd.id = s."raceDayId"
  WHERE s.id = p_stage_ref;

  IF NOT FOUND OR v_category IS NULL THEN
    RETURN;
  END IF;

  -- Juegos continentales y olímpicos: baremo de su clase de evento (CC y
  -- Mundiales). Juegos regionales: el de la prueba (clase 2, igual que JR).
  IF v_event_class IN ('JC', 'JO') THEN
    v_category := v_event_class;
  END IF;

  v_name_context := public.fold_name(
    coalesce(v_race_name, '') || ' ' || coalesce(v_event_name, '')
  );
  v_is_one_day := v_race_format = 'one_day';
  v_is_final := v_is_one_day
    OR v_is_final_classification
    OR v_stage_number IS NULL;
  v_allow_overall := v_is_one_day OR v_active_days = 0 OR v_active_days > 1;
  v_is_ttt :=
    lower(coalesce(v_primary_type, '')) = 'ttt'
    OR upper(coalesce(v_race_type, '')) = 'TTT'
    OR v_name_context LIKE '%team time trial%'
    OR v_name_context LIKE '%contrarreloj por equipos%'
    OR v_name_context LIKE '%crono por equipos%';
  v_is_itt := NOT v_is_ttt AND (
    lower(coalesce(v_primary_type, '')) = 'itt'
    OR upper(coalesce(v_race_type, '')) = 'ITT'
    OR v_name_context LIKE '%individual time trial%'
    OR v_name_context LIKE '% contrarreloj individual%'
    OR v_name_context LIKE '% cri %'
    OR v_name_context LIKE '% cri'
  );
  v_is_u23 :=
    v_category IN ('1.2U','2.2U')
    OR v_name_context LIKE '%sub23%'
    OR v_name_context LIKE '%sub 23%'
    OR v_name_context LIKE '%u23%'
    OR v_name_context LIKE '%under 23%';

  -- Los juegos regionales solo tienen baremo élite (art. 2.10.008).
  IF v_event_class = 'JR' AND v_is_u23 THEN
    RETURN;
  END IF;

  -- WorldTour y Women's WorldTour.
  IF v_category IN ('1.UWT','2.UWT','1.WWT','2.WWT') THEN
    IF v_class_kind = 'stage' AND NOT v_is_one_day THEN
      v_scale_key := private.uci_worldtour_scale_key(v_race_name, 'stage');
      v_split_team := v_is_ttt;
    ELSIF v_class_kind = 'gc' AND NOT v_is_final AND v_allow_overall THEN
      v_scale_key := private.uci_worldtour_scale_key(v_race_name, 'leader');
    ELSIF v_is_final
          AND v_class_kind IN ('gc','stage')
          AND v_allow_overall THEN
      v_scale_key := private.uci_worldtour_scale_key(v_race_name, 'final');
      v_split_team := v_is_ttt AND v_is_one_day;
    ELSIF v_is_final
          AND v_class_kind IN ('points','kom')
          AND v_is_grand_tour
          AND v_allow_overall THEN
      v_scale_key := private.uci_worldtour_scale_key(v_race_name, 'secondary');
    END IF;

  -- ProSeries y clases continentales.
  ELSIF v_category IN (
    '1.Pro','2.Pro','1.1','2.1','1.2','2.2','1.2U','2.2U'
  ) THEN
    IF v_class_kind = 'stage' AND NOT v_is_one_day THEN
      v_scale_key := CASE
        WHEN v_category = '2.Pro' THEN 'pro_stage'
        WHEN v_category = '2.1' THEN 'class1_stage'
        WHEN v_category = '2.2U' THEN 'u23_class2_stage'
        WHEN v_category = '2.2' THEN 'class2_stage'
      END;
      v_split_team := v_is_ttt;
    ELSIF v_class_kind = 'gc' AND NOT v_is_final AND v_allow_overall THEN
      v_scale_key := CASE
        WHEN v_category = '2.Pro' THEN 'pro_leader'
        WHEN v_category = '2.1' THEN 'class1_leader'
        WHEN v_category = '2.2U' THEN 'u23_class2_leader'
        WHEN v_category = '2.2' THEN 'class2_leader'
      END;
    ELSIF v_is_final
          AND v_class_kind IN ('gc','stage')
          AND v_allow_overall THEN
      v_scale_key := CASE
        WHEN v_category IN ('1.Pro','2.Pro') THEN 'pro_final'
        WHEN v_category IN ('1.1','2.1') THEN 'class1_final'
        WHEN v_category IN ('1.2U','2.2U') THEN 'u23_class2_final'
        WHEN v_category IN ('1.2','2.2') THEN 'class2_final'
      END;
      v_split_team := v_is_ttt AND v_is_one_day;
    END IF;

  -- Campeonatos nacionales.
  ELSIF v_category = 'CN'
        AND v_is_final
        AND v_class_kind IN ('gc','stage') THEN
    IF v_is_u23 THEN
      v_scale_key := CASE WHEN v_is_itt THEN 'cn_u23_itt' ELSE 'cn_u23_road' END;
    ELSE
      v_cn_a := private.uci_cn_category_a(v_year, v_gender, v_country_code);
      IF v_cn_a IS NOT NULL THEN
        v_scale_key := CASE
          WHEN v_is_itt AND v_cn_a THEN 'cn_elite_itt_a'
          WHEN v_is_itt THEN 'cn_elite_itt_b'
          WHEN v_cn_a THEN 'cn_elite_road_a'
          ELSE 'cn_elite_road_b'
        END;
      END IF;
    END IF;

  -- Campeonatos / juegos continentales.
  ELSIF v_category IN ('CC','JC')
        AND v_is_final
        AND v_class_kind IN ('gc','stage') THEN
    v_scale_key := CASE
      WHEN v_is_ttt THEN 'cc_ttt'
      WHEN v_is_u23 AND v_is_itt THEN 'cc_u23_itt'
      WHEN v_is_u23 THEN 'cc_u23_road'
      WHEN v_is_itt THEN 'cc_elite_itt'
      ELSE 'cc_elite_road'
    END;
    v_split_team := v_is_ttt;

  -- Mundiales / Juegos Olímpicos.
  ELSIF v_category IN ('WC','CM','JO')
        AND v_is_final
        AND v_class_kind IN ('gc','stage') THEN
    v_scale_key := CASE
      WHEN v_is_ttt THEN 'wc_ttt'
      WHEN v_is_u23 AND v_is_itt THEN 'wc_u23_itt'
      WHEN v_is_u23 THEN 'wc_u23_road'
      WHEN v_is_itt THEN 'wc_elite_itt'
      ELSE 'wc_elite_road'
    END;
    v_split_team := v_is_ttt;
  END IF;

  IF v_scale_key IS NULL THEN
    RETURN;
  END IF;

  IF v_split_team THEN
    -- Dos codificaciones reales de CRE:
    --  A) todos los corredores repiten el puesto del equipo;
    --  B) solo el líder lleva puesto y sus compañeros llevan rank=NULL.
    -- La startlist resuelve el equipo de forma preferente. Sin ella, el
    -- fallback reproduce el agrupamiento por continuidad usado por las apps.
    WITH base AS (
      SELECT
        rr.id,
        rr.rank,
        rr.irm,
        rr."sortOrder",
        rr."timeText",
        rr."teamId",
        slr."teamId" AS startlist_team_id,
        lag(rr.rank) OVER (
          ORDER BY rr."sortOrder" NULLS LAST, rr.id
        ) AS previous_rank,
        count(*) FILTER (WHERE rr.rank IS NOT NULL) OVER () AS ranked_rows,
        count(*) OVER () AS total_rows
      FROM public.race_uci_results rr
      LEFT JOIN public.startlist_riders slr
        ON slr."raceId" = rr."raceId"
       AND slr.dorsal = CASE
         WHEN rr.bib ~ '^[0-9]+$' THEN rr.bib::integer
       END
      WHERE rr."stageRef" = p_stage_ref
    ),
    grouped AS (
      SELECT
        b.*,
        CASE
          WHEN b.startlist_team_id IS NOT NULL
            THEN 'sl:' || b.startlist_team_id
          WHEN b."teamId" IS NOT NULL
            THEN 'manual:' || b."teamId"
          WHEN b.ranked_rows < b.total_rows
            THEN 'seq:' || sum(
              CASE WHEN b.rank IS NOT NULL THEN 1 ELSE 0 END
            ) OVER (ORDER BY b."sortOrder" NULLS LAST, b.id)
          ELSE 'rank:' || sum(
            CASE WHEN b.rank IS DISTINCT FROM b.previous_rank THEN 1 ELSE 0 END
          ) OVER (ORDER BY b."sortOrder" NULLS LAST, b.id)
        END AS team_key,
        upper(coalesce(b.irm, '')) NOT IN ('DNF','ABD','DNS','OTL','DSQ')
          AS is_finisher
      FROM base b
    ),
    team_summary AS (
      SELECT
        team_key,
        min(rank) FILTER (WHERE rank IS NOT NULL) AS team_rank,
        count(*) FILTER (WHERE is_finisher) AS finishers
      FROM grouped
      GROUP BY team_key
    ),
    tied_teams AS (
      SELECT
        ts.*,
        count(*) OVER (PARTITION BY ts.team_rank) AS tie_count
      FROM team_summary ts
      WHERE ts.team_rank IS NOT NULL
        AND ts.finishers > 0
    ),
    team_awards AS (
      SELECT
        tt.team_key,
        NULLIF((
          SELECT sum(coalesce(private.uci_points_at(v_scale_key, pos::integer), 0))
          FROM generate_series(
            tt.team_rank,
            tt.team_rank + tt.tie_count - 1
          ) AS pos
        ), 0) / tt.tie_count / tt.finishers AS per_rider_points
      FROM tied_teams tt
    ),
    row_awards AS (
      SELECT
        g.id,
        CASE WHEN g.is_finisher
          THEN round(ta.per_rider_points, 2)
          ELSE NULL
        END AS points
      FROM grouped g
      JOIN team_awards ta ON ta.team_key = g.team_key
    )
    UPDATE public.race_uci_results rr
    SET "uciPoints" = ra.points
    FROM row_awards ra
    WHERE rr.id = ra.id
      AND ra.points IS NOT NULL;
  ELSE
    -- Ex-aequo individual: una igualdad en rank ocupa rank..rank+n-1.
    WITH ranked AS (
      SELECT
        rr.id,
        rr.rank,
        count(*) OVER (PARTITION BY rr.rank) AS tie_count
      FROM public.race_uci_results rr
      WHERE rr."stageRef" = p_stage_ref
        AND rr.rank IS NOT NULL
        AND upper(coalesce(rr.irm, '')) NOT IN ('DNF','ABD','DNS','OTL','DSQ')
    ),
    awards AS (
      SELECT
        r.id,
        round(NULLIF((
          SELECT sum(coalesce(private.uci_points_at(v_scale_key, pos::integer), 0))
          FROM generate_series(r.rank, r.rank + r.tie_count - 1) AS pos
        ), 0) / r.tie_count, 2) AS points
      FROM ranked r
    )
    UPDATE public.race_uci_results rr
    SET "uciPoints" = a.points
    FROM awards a
    WHERE rr.id = a.id
      AND a.points IS NOT NULL;
  END IF;
END;
$function$;

drop trigger races_points_metadata on public.races;
create trigger races_points_metadata
  after update of name, gender, "uciCategory", "eventClass", "countryCode", year, "raceFormat", "isGrandTour"
  on public.races
  for each row execute function private.trg_uci_points_from_race();

do $$
declare
  v_stage_ref text;
begin
  for v_stage_ref in
    select s.id from public.race_uci_stages s
    join public.races r on r.id = s."raceId"
    where r."eventClass" is not null
  loop
    perform private.refresh_uci_points_for_stage(v_stage_ref);
  end loop;
end
$$;
