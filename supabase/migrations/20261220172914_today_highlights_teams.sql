-- Cintillo «teams» (6.0): abre la portada de Equipos con las caras de cuatro
-- corredores elegidos en el panel (featuredRiderIds, ids de riders_men o
-- riders_women). Las apps anteriores a la 6.0 descartan el tipo desconocido
-- (iOS: TodayHighlightTarget devuelve nil; Android: mapNotNull) e ignoran la
-- columna nueva (Codable y kotlinx con ignoreUnknownKeys).
ALTER TABLE public.today_highlights ADD COLUMN "featuredRiderIds" text[];

ALTER TABLE public.today_highlights DROP CONSTRAINT today_highlights_targettype_check;
ALTER TABLE public.today_highlights ADD CONSTRAINT today_highlights_targettype_check
  CHECK ("targetType" = ANY (ARRAY['raceDay','startlist','startOrder','race','custom','championships','transfers','season','cxRace','cxTournament','featuredTeams','teams']));

ALTER TABLE public.today_highlights DROP CONSTRAINT today_highlights_target_check;
ALTER TABLE public.today_highlights ADD CONSTRAINT today_highlights_target_check CHECK (
  (scope = 'cx' AND (
    ("targetType" = 'cxRace' AND "cxRaceId" IS NOT NULL AND "cxTournamentId" IS NULL AND "raceId" IS NULL AND "raceDayId" IS NULL AND "customUrl" IS NULL)
    OR ("targetType" = 'cxTournament' AND "cxTournamentId" IS NOT NULL AND "cxRaceId" IS NULL AND "raceId" IS NULL AND "raceDayId" IS NULL AND "customUrl" IS NULL)))
  OR (scope = 'road' AND "cxRaceId" IS NULL AND "cxTournamentId" IS NULL AND (
    ("targetType" = ANY (ARRAY['startlist','race']) AND "raceId" IS NOT NULL)
    OR ("targetType" = ANY (ARRAY['raceDay','startOrder']) AND "raceDayId" IS NOT NULL)
    OR ("targetType" = 'custom' AND "customUrl" IS NOT NULL)
    OR "targetType" = ANY (ARRAY['championships','transfers','season','featuredTeams','teams'])))
);

-- Exactamente cuatro corredores, sin nulos, en «teams»; en el resto, sin lista.
ALTER TABLE public.today_highlights ADD CONSTRAINT today_highlights_featured_riders_check CHECK (
  CASE WHEN "targetType" = 'teams'
    THEN "featuredRiderIds" IS NOT NULL AND array_ndims("featuredRiderIds") = 1
         AND cardinality("featuredRiderIds") = 4 AND array_position("featuredRiderIds", NULL) IS NULL
    ELSE "featuredRiderIds" IS NULL
  END
);
