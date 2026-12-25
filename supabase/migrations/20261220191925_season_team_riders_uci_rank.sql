-- Plantillas con el puesto del corredor en el último ránking UCI individual
-- publicado de su género (Dani, 2026-12-20): en móvil la rejilla de caras de
-- la ficha de equipo va por ránking; en vistas anchas, la lista empieza A-Z con
-- un conmutador a ránking. Cruce por "uciProfileId" (como la nota de las
-- listas, docs/memory/carretera.md). Sin puesto, "uciRank" nulo.
-- SECURITY DEFINER porque anon no lee uci_rider_ranking ni "uciProfileId":
-- solo expone el puesto, que es público en uci.org.
DROP FUNCTION public.season_team_riders(integer, text);

CREATE FUNCTION public.season_team_riders(p_season integer, p_team_id text DEFAULT NULL)
RETURNS TABLE(
  "teamId" text, "riderId" text, "riderGender" text, "firstName" text, "lastName" text,
  nationality text, "birthDate" date, "photoThumbUrl" text, "dateFrom" date, "dateTo" date,
  "uciRank" integer)
LANGUAGE sql STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
  with ultimo as (
    select k.gender, max(k."rankingDate") as d
    from public.uci_rider_ranking k
    group by k.gender
  )
  select a."teamId", a."riderId", a."riderGender",
         coalesce(m."firstName", w."firstName"), coalesce(m."lastName", w."lastName"),
         coalesce(m.nationality, w.nationality), coalesce(m."birthDate", w."birthDate"),
         coalesce(m."photoThumbUrl", w."photoThumbUrl"), a."dateFrom", a."dateTo",
         k.rank::integer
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
  order by a."teamId", coalesce(m."lastName", w."lastName"), coalesce(m."firstName", w."firstName")
$$;

REVOKE ALL ON FUNCTION public.season_team_riders(integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.season_team_riders(integer, text)
  TO anon, authenticated, cc_agent, cc_publicador;
