-- Cintillo «team» y «rider» (6.0.2): abren la ficha de un equipo concreto
-- (`teamId`) o de un corredor concreto (`riderId`) dentro de Equipos.
-- Las apps anteriores a la 6.0.2 descartan los targetType desconocidos
-- (iOS: TodayHighlightTarget devuelve nil; Android: mapNotNull) e ignoran las
-- columnas nuevas (Codable y kotlinx con ignoreUnknownKeys).
ALTER TABLE public.today_highlights
  ADD COLUMN "teamId" text,
  ADD COLUMN "riderId" text;

ALTER TABLE public.today_highlights DROP CONSTRAINT today_highlights_targettype_check;
ALTER TABLE public.today_highlights ADD CONSTRAINT today_highlights_targettype_check
  CHECK ("targetType" = ANY (ARRAY['raceDay','startlist','startOrder','race','custom','championships','transfers','season','cxRace','cxTournament','featuredTeams','teams','team','rider']));

ALTER TABLE public.today_highlights DROP CONSTRAINT today_highlights_target_check;
ALTER TABLE public.today_highlights ADD CONSTRAINT today_highlights_target_check CHECK (
  (scope = 'cx' AND "teamId" IS NULL AND "riderId" IS NULL AND (
    ("targetType" = 'cxRace' AND "cxRaceId" IS NOT NULL AND "cxTournamentId" IS NULL AND "raceId" IS NULL AND "raceDayId" IS NULL AND "customUrl" IS NULL)
    OR ("targetType" = 'cxTournament' AND "cxTournamentId" IS NOT NULL AND "cxRaceId" IS NULL AND "raceId" IS NULL AND "raceDayId" IS NULL AND "customUrl" IS NULL)))
  OR (scope = 'road' AND "cxRaceId" IS NULL AND "cxTournamentId" IS NULL AND (
    ("targetType" = 'team' AND "teamId" IS NOT NULL AND "riderId" IS NULL AND "raceId" IS NULL AND "raceDayId" IS NULL AND "customUrl" IS NULL)
    OR ("targetType" = 'rider' AND "riderId" IS NOT NULL AND "teamId" IS NULL AND "raceId" IS NULL AND "raceDayId" IS NULL AND "customUrl" IS NULL)
    OR ("targetType" = ANY (ARRAY['startlist','race']) AND "raceId" IS NOT NULL AND "teamId" IS NULL AND "riderId" IS NULL)
    OR ("targetType" = ANY (ARRAY['raceDay','startOrder']) AND "raceDayId" IS NOT NULL AND "teamId" IS NULL AND "riderId" IS NULL)
    OR ("targetType" = 'custom' AND "customUrl" IS NOT NULL AND "teamId" IS NULL AND "riderId" IS NULL)
    OR ("targetType" = ANY (ARRAY['championships','transfers','season','featuredTeams','teams']) AND "teamId" IS NULL AND "riderId" IS NULL)))
);

COMMENT ON COLUMN public.today_highlights."teamId" IS 'Destino de equipo (targetType = team): id de team_seasons/teams.';
COMMENT ON COLUMN public.today_highlights."riderId" IS 'Destino de corredor (targetType = rider): id de riders_men o riders_women.';
