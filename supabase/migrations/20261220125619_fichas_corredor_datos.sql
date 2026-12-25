-- Fichas de corredor (v6.0, docs/plans/equipos-corredores-6-0.md): lugar de nacimiento,
-- altura, peso y foto en riders_men y riders_women.
-- Lugar de nacimiento: localidad en grafía local y país ISO-2 en minúsculas como "nationality".
-- Altura y peso: Wikidata, webs de equipos o fuente externa (excepción decidida por Dani).
-- Foto: WEBP cuadrado alojado en assets.calendariociclismo.app, 256 px (ficha) y 64 px (listas).
-- profileSource guarda fuente y fecha por campo y no es público.

ALTER TABLE public.riders_men
  ADD COLUMN "birthPlace" text,
  ADD COLUMN "birthPlaceCountry" text,
  ADD COLUMN "heightCm" smallint,
  ADD COLUMN "weightKg" smallint,
  ADD COLUMN "photoUrl" text,
  ADD COLUMN "photoThumbUrl" text,
  ADD COLUMN "photoSeason" smallint,
  ADD COLUMN "photoCredit" text,
  ADD COLUMN "profileSource" jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD CONSTRAINT riders_men_birth_place_country_iso2 CHECK ("birthPlaceCountry" ~ '^[a-z]{2}$'),
  ADD CONSTRAINT riders_men_height_cm_range CHECK ("heightCm" BETWEEN 140 AND 215),
  ADD CONSTRAINT riders_men_weight_kg_range CHECK ("weightKg" BETWEEN 35 AND 110),
  ADD CONSTRAINT riders_men_photo_season_range CHECK ("photoSeason" BETWEEN 2026 AND 2100),
  ADD CONSTRAINT riders_men_profile_source_object CHECK (jsonb_typeof("profileSource") = 'object');

ALTER TABLE public.riders_women
  ADD COLUMN "birthPlace" text,
  ADD COLUMN "birthPlaceCountry" text,
  ADD COLUMN "heightCm" smallint,
  ADD COLUMN "weightKg" smallint,
  ADD COLUMN "photoUrl" text,
  ADD COLUMN "photoThumbUrl" text,
  ADD COLUMN "photoSeason" smallint,
  ADD COLUMN "photoCredit" text,
  ADD COLUMN "profileSource" jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD CONSTRAINT riders_women_birth_place_country_iso2 CHECK ("birthPlaceCountry" ~ '^[a-z]{2}$'),
  ADD CONSTRAINT riders_women_height_cm_range CHECK ("heightCm" BETWEEN 140 AND 210),
  ADD CONSTRAINT riders_women_weight_kg_range CHECK ("weightKg" BETWEEN 35 AND 100),
  ADD CONSTRAINT riders_women_photo_season_range CHECK ("photoSeason" BETWEEN 2026 AND 2100),
  ADD CONSTRAINT riders_women_profile_source_object CHECK (jsonb_typeof("profileSource") = 'object');

-- Fotos solo en el dominio propio y en WEBP.
CREATE FUNCTION private.guard_rider_photo_hosted()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  col text;
  new_url text;
  old_url text;
BEGIN
  FOREACH col IN ARRAY ARRAY['photoUrl', 'photoThumbUrl'] LOOP
    new_url := nullif(btrim(to_jsonb(NEW) ->> col), '');
    old_url := CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ->> col END;
    IF new_url IS NOT NULL AND new_url IS DISTINCT FROM old_url
       AND new_url !~ '^https://assets\.calendariociclismo\.app/.+\.webp$' THEN
      RAISE EXCEPTION 'La foto del corredor debe ser WEBP alojado en https://assets.calendariociclismo.app/ (%): %', col, new_url USING ERRCODE = '23514';
    END IF;
  END LOOP;
  RETURN NEW;
END
$function$;

REVOKE ALL ON FUNCTION private.guard_rider_photo_hosted() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER guard_rider_photo_hosted
  BEFORE INSERT OR UPDATE OF "photoUrl", "photoThumbUrl" ON public.riders_men
  FOR EACH ROW EXECUTE FUNCTION private.guard_rider_photo_hosted();
CREATE TRIGGER guard_rider_photo_hosted
  BEFORE INSERT OR UPDATE OF "photoUrl", "photoThumbUrl" ON public.riders_women
  FOR EACH ROW EXECUTE FUNCTION private.guard_rider_photo_hosted();

-- anon: columnas públicas de ficha (profileSource queda fuera). El resto de roles
-- (authenticated, cc_agent, cc_publicador, service_role) tiene permiso de tabla.
GRANT SELECT ("birthPlace", "birthPlaceCountry", "heightCm", "weightKg", "photoUrl", "photoThumbUrl", "photoSeason", "photoCredit") ON public.riders_men TO anon;
GRANT SELECT ("birthPlace", "birthPlaceCountry", "heightCm", "weightKg", "photoUrl", "photoThumbUrl", "photoSeason", "photoCredit") ON public.riders_women TO anon;
GRANT SELECT ON public.riders_men, public.riders_women TO cc_publicador;
GRANT SELECT, INSERT, UPDATE ON public.riders_men, public.riders_women TO cc_agent;
