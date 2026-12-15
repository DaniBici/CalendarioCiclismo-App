-- Cintillo «featuredTeams»: cuatro equipos destacados que abren Fichajes.
-- Solo lo pintan la web y las apps desde la 5.6; las anteriores lo descartan.
ALTER TABLE public.today_highlights DROP CONSTRAINT today_highlights_targettype_check;
ALTER TABLE public.today_highlights ADD CONSTRAINT today_highlights_targettype_check
  CHECK ("targetType" = ANY (ARRAY['raceDay','startlist','startOrder','race','custom','championships','transfers','season','cxRace','cxTournament','featuredTeams']));

ALTER TABLE public.today_highlights DROP CONSTRAINT today_highlights_target_check;
ALTER TABLE public.today_highlights ADD CONSTRAINT today_highlights_target_check CHECK (
  (scope = 'cx' AND (
    ("targetType" = 'cxRace' AND "cxRaceId" IS NOT NULL AND "cxTournamentId" IS NULL AND "raceId" IS NULL AND "raceDayId" IS NULL AND "customUrl" IS NULL)
    OR ("targetType" = 'cxTournament' AND "cxTournamentId" IS NOT NULL AND "cxRaceId" IS NULL AND "raceId" IS NULL AND "raceDayId" IS NULL AND "customUrl" IS NULL)))
  OR (scope = 'road' AND "cxRaceId" IS NULL AND "cxTournamentId" IS NULL AND (
    ("targetType" = ANY (ARRAY['startlist','race']) AND "raceId" IS NOT NULL)
    OR ("targetType" = ANY (ARRAY['raceDay','startOrder']) AND "raceDayId" IS NOT NULL)
    OR ("targetType" = 'custom' AND "customUrl" IS NOT NULL)
    OR "targetType" = ANY (ARRAY['championships','transfers','season','featuredTeams'])))
);
