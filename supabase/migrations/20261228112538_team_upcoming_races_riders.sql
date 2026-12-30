-- Ficha de equipo: corredores previstos de cada carrera en «Calendario previsto»
-- de `team_upcoming_races`. Mantiene todas las columnas anteriores y añade
-- `riders` (jsonb, array vacío si aún no hay inscritos) ordenado por dorsal
-- ascendente (> 0) y, sin dorsal, por ránking UCI vigente y apellido.
-- SECURITY DEFINER para consultar `uci_rider_ranking` igual que `season_team_riders`.

DROP FUNCTION public.team_upcoming_races(text, date);

CREATE FUNCTION public.team_upcoming_races(p_team_id text, p_from date DEFAULT NULL)
RETURNS TABLE(
  "raceId" text, slug text, "slugEn" text, name text, "nameEn" text, "startDate" text, "endDate" text,
  "raceFormat" text, gender text, "uciCategory" text, "countryCode" text, "hideFlag" boolean, "logoUrl" text, "colorHex" text,
  "isProvisional" boolean, "isConfirmed" boolean, riders jsonb)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
  with ultimo as (
    select k.gender, max(k."rankingDate") as d
    from public.uci_rider_ranking k
    group by k.gender
  ),
  st_match as (
    select st.id as "stId", st."raceId", st."isConfirmed", r.gender as "raceGender"
    from public.startlist_teams st
    join public.races r on r.id = st."raceId"
    left join public.teams t on t.id = st."teamId"
    where (st."teamId" = p_team_id or (t."specialEdition" and t."parentTeamId" = p_team_id))
      and r."endDate" >= to_char(coalesce(p_from, (now() at time zone 'Europe/Madrid')::date), 'YYYY-MM-DD')
      and r."isCancelled" is not true
  ),
  race_riders as (
    select distinct on (sm."raceId", coalesce(sr."globalRiderId", sr.id))
      sm."raceId",
      sr."globalRiderId" as "riderId",
      coalesce(m."firstName", w."firstName", sr."firstName") as "firstName",
      coalesce(m."lastName", w."lastName", sr."lastName") as "lastName",
      lower(coalesce(m.nationality, w.nationality, sr."countryCode")) as "countryCode",
      nullif(sr.dorsal, 0) as dorsal,
      coalesce(m."photoThumbUrl", w."photoThumbUrl") as "photoThumbUrl",
      k.rank::integer as "uciRank"
    from st_match sm
    join public.startlist_riders sr on sr."raceId" = sm."raceId" and sr."teamId" = sm."stId"
    left join public.riders_men m on coalesce(sr."riderGender", sm."raceGender") = 'male' and m.id = sr."globalRiderId"
    left join public.riders_women w on coalesce(sr."riderGender", sm."raceGender") = 'female' and w.id = sr."globalRiderId"
    left join ultimo u on u.gender = coalesce(sr."riderGender", sm."raceGender")
    left join public.uci_rider_ranking k on k.gender = coalesce(sr."riderGender", sm."raceGender")
      and k."rankingDate" = u.d
      and k."uciProfileId" = coalesce(m."uciProfileId", w."uciProfileId")
    order by sm."raceId", coalesce(sr."globalRiderId", sr.id), nullif(sr.dorsal, 0) nulls last, sr.id
  ),
  riders_by_race as (
    select
      rr."raceId",
      jsonb_agg(
        jsonb_build_object(
          'riderId', rr."riderId",
          'firstName', rr."firstName",
          'lastName', rr."lastName",
          'countryCode', rr."countryCode",
          'dorsal', rr.dorsal,
          'photoThumbUrl', rr."photoThumbUrl"
        )
        order by rr.dorsal nulls last, rr."uciRank" nulls last, rr."lastName", rr."firstName"
      ) as riders
    from race_riders rr
    group by rr."raceId"
  )
  select r.id, r.slug, r."slugEn", r.name, r."nameEn", r."startDate", r."endDate", r."raceFormat",
         r.gender, r."uciCategory", r."countryCode", r."hideFlag", r."logoUrl", r."colorHex",
         coalesce(r."startlistProvisional", false),
         coalesce(bool_or(sm."isConfirmed"), false),
         coalesce(rbr.riders, '[]'::jsonb)
  from st_match sm
  join public.races r on r.id = sm."raceId"
  left join riders_by_race rbr on rbr."raceId" = r.id
  group by r.id, rbr.riders
  order by r."startDate", r.name
$$;

REVOKE ALL ON FUNCTION public.team_upcoming_races(text, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.team_upcoming_races(text, date)
TO anon, authenticated, cc_agent, cc_publicador;
