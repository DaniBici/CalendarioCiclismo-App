-- El rollover anual del 1-ene actualizó currentTeamId y el trigger de doble
-- escritura insertó una afiliación simple 'panel' sin fechas aunque ya existía
-- la afiliación regular con fechas del mismo corredor, equipo y año. Esas filas
-- duplicadas repetían corredores en las plantillas y dejaban huecos en las apps.
DELETE FROM public.rider_team_affiliations a
WHERE a.source = 'panel'
  AND a."affiliationType" = 'regular'
  AND a."dateFrom" IS NULL
  AND a."dateTo" IS NULL
  AND EXISTS (
    SELECT 1
    FROM public.rider_team_affiliations b
    WHERE b.year = a.year
      AND b."riderId" = a."riderId"
      AND b."riderGender" = a."riderGender"
      AND b."teamId" = a."teamId"
      AND b."affiliationType" = 'regular'
      AND b.id <> a.id
      AND (b."dateFrom" IS NOT NULL OR b."dateTo" IS NOT NULL)
  );

CREATE OR REPLACE FUNCTION public.sync_rider_to_affiliation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_year   integer := extract(year from now())::int;
  v_gender text := TG_ARGV[0];
BEGIN
  -- No reaccionar cuando el que escribe currentTeamId es el INVERSO (evita bucle).
  IF pg_trigger_depth() > 1 THEN
    RETURN NEW;
  END IF;

  -- Si ya existe la afiliación regular con fechas del mismo equipo y año, esa
  -- es la fuente de verdad: solo retirar la afiliación simple duplicada.
  IF NEW."currentTeamId" IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.rider_team_affiliations a
    WHERE a."riderId" = NEW.id
      AND a."riderGender" = v_gender
      AND a.year = v_year
      AND a."teamId" = NEW."currentTeamId"
      AND a."affiliationType" = 'regular'
      AND (a."dateFrom" IS NOT NULL OR a."dateTo" IS NOT NULL)
  ) THEN
    DELETE FROM public.rider_team_affiliations
    WHERE "riderId" = NEW.id
      AND "riderGender" = v_gender
      AND year = v_year
      AND "affiliationType" = 'regular'
      AND "dateFrom" IS NULL
      AND "dateTo" IS NULL;
    RETURN NEW;
  END IF;

  -- Borrar solo la afiliación habitual simple (sin fechas) del rider en el año (no solo la del
  -- id que coincidiría) → corrige el bug de colisión de id (cambio de equipo dejaba
  -- punteros obsoletos vivos).
  DELETE FROM public.rider_team_affiliations
  WHERE "riderId" = NEW.id
    AND "riderGender" = v_gender
    AND year = v_year
    AND "affiliationType" = 'regular'
    AND "dateFrom" IS NULL
    AND "dateTo" IS NULL;

  -- Insertar la nueva simple solo si tiene equipo (NULL = sin equipo → sin afiliación simple).
  IF NEW."currentTeamId" IS NOT NULL THEN
    INSERT INTO public.rider_team_affiliations (
      id, "riderId", "riderGender", "teamId", year,
      "dateFrom", "dateTo", source, verified, "createdAt", "updatedAt"
    ) VALUES (
      NEW.id || '__' || NEW."currentTeamId" || '__' || v_year,
      NEW.id, v_gender, NEW."currentTeamId", v_year,
      NULL, NULL, 'panel', COALESCE(NEW.verified, false), now(), now()
    )
    ON CONFLICT (id) DO UPDATE SET
      "teamId"    = EXCLUDED."teamId",
      verified    = EXCLUDED.verified,
      "updatedAt" = now();
  END IF;

  RETURN NEW;
END $function$;

-- La plantilla devuelve una sola fila por corredor y equipo aunque existan
-- varias afiliaciones regulares del mismo año (prefiere la que tiene fechas).
CREATE OR REPLACE FUNCTION public.season_team_riders(p_season integer, p_team_id text DEFAULT NULL)
RETURNS TABLE(
  "teamId" text, "riderId" text, "riderGender" text, "firstName" text, "lastName" text,
  nationality text, "birthDate" date, "photoThumbUrl" text, "dateFrom" date, "dateTo" date,
  "uciRank" integer, "heightCm" integer, "weightKg" integer, "birthPlace" text,
  "birthPlaceCountry" text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  with ultimo as (
    select k.gender, max(k."rankingDate") as d
    from public.uci_rider_ranking k
    group by k.gender
  ),
  elegido as (
    select distinct on (a."teamId", a."riderId", a."riderGender")
      a."teamId", a."riderId", a."riderGender",
      coalesce(m."firstName", w."firstName") as "firstName",
      coalesce(m."lastName", w."lastName") as "lastName",
      coalesce(m.nationality, w.nationality) as nationality,
      coalesce(m."birthDate", w."birthDate") as "birthDate",
      coalesce(m."photoThumbUrl", w."photoThumbUrl") as "photoThumbUrl",
      a."dateFrom", a."dateTo",
      k.rank::integer as "uciRank",
      coalesce(m."heightCm", w."heightCm")::integer as "heightCm",
      coalesce(m."weightKg", w."weightKg")::integer as "weightKg",
      coalesce(m."birthPlace", w."birthPlace") as "birthPlace",
      coalesce(m."birthPlaceCountry", w."birthPlaceCountry") as "birthPlaceCountry"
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
    order by a."teamId", a."riderId", a."riderGender",
      (a."dateFrom" IS NULL), a."dateFrom" DESC NULLS LAST,
      a."updatedAt" DESC, a.id
  )
  select "teamId", "riderId", "riderGender", "firstName", "lastName", nationality,
         "birthDate", "photoThumbUrl", "dateFrom", "dateTo", "uciRank", "heightCm",
         "weightKg", "birthPlace", "birthPlaceCountry"
  from elegido
  order by "teamId", "lastName", "firstName"
$function$;
REVOKE ALL ON FUNCTION public.season_team_riders(integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.season_team_riders(integer, text)
  TO anon, authenticated, cc_agent, cc_publicador;
