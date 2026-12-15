-- Datos de la portada de ciclocross: agenda y rondas de cada temporada, destacadas
-- y lo que lee el cintillo. Mismas filas y JSON que la API (CX_AGENDA_SELECT de
-- js/services/cx-data.js y prerender-cx.sql). Solo lectura.
with publicadas as (
  select r.* from cx_races r where r."editorialStatus" = 'published'
), destacadas as (
  select coalesce(jsonb_agg(jsonb_build_object('cxRaceId', f."cxRaceId") order by f."cxRaceId"), '[]'::jsonb) as filas from cx_race_featured f
), cintillo as (
  select * from today_highlights
)
select
  (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'nameEn', r."nameEn", 'slug', r.slug,
            'slugEn', r."slugEn", 'seasonKey', r."seasonKey", 'dateKey', r."dateKey", 'endDateKey', r."endDateKey",
            'class', r.class, 'countryCode', r."countryCode", 'venue', r.venue, 'venueEn', r."venueEn", 'tournamentId', r."tournamentId",
            'colorHex', r."colorHex", 'logoUrl', r."logoUrl", 'isCancelled', r."isCancelled", 'timezone', r.timezone, 'tvStatus', r."tvStatus",
            'assets', coalesce((select jsonb_agg(jsonb_build_object('type', a.type, 'url', a.url) order by a.id)
                                  from assets a where a."cxRaceId" = r.id), '[]'::jsonb),
            'cx_tournaments', (select jsonb_build_object('id', t.id, 'name', t.name, 'nameEn', t."nameEn", 'slug', t.slug,
                                        'colorHex', t."colorHex", 'logoUrl', t."logoUrl")
                                 from cx_tournaments t where t.id = r."tournamentId"),
            'cx_race_categories', coalesce((select jsonb_agg(jsonb_build_object('category', c.category,
                                        'startTimeUtc', c."startTimeUtc", 'dateKey', c."dateKey", 'sortOrder', c."sortOrder",
                                        'isCancelled', c."isCancelled", 'resultsStatus', c."resultsStatus",
                                        'winnerName', c."winnerName", 'durationFormat', c."durationFormat",
                                        'durationRuleVersion', c."durationRuleVersion", 'durationMinutes', c."durationMinutes",
                                        'durationRuleSourceUrl', c."durationRuleSourceUrl",
                                        'startlistImportedAt', c."startlistImportedAt") order by c.id)
                                        from cx_race_categories c where c."raceId" = r.id), '[]'::jsonb),
            'cx_broadcasts', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'category', b.category,
                                        'channel', b.channel, 'startTimeUtc', b."startTimeUtc", 'url', b.url,
                                        'country', b.country, 'sortOrder', b."sortOrder", 'embeddable', b.embeddable)
                                        order by b.id) from cx_broadcasts b where b."raceId" = r.id), '[]'::jsonb),
            'cx_videos', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'category', v.category, 'title', v.title, 'titleEn', v."titleEn", 'channel', v.channel, 'url', v.url,
                                        'sortOrder', v."sortOrder") order by v.id)
                                        from cx_videos v where v."raceId" = r.id), '[]'::jsonb))
          order by r."dateKey", r.id), '[]'::jsonb)
     from publicadas r
    where r."dateKey" between (left(r."seasonKey", 4) || '-08-01')::date
                          and ((left(r."seasonKey", 4)::int + 1)::text || '-03-01')::date - 1) as agenda,
  (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'tournamentId', r."tournamentId", 'dateKey', r."dateKey",
            'seasonKey', r."seasonKey", 'isCancelled', r."isCancelled",
            'cx_race_categories', coalesce((select jsonb_agg(jsonb_build_object('dateKey', c."dateKey",
                                        'startTimeUtc', c."startTimeUtc", 'isCancelled', c."isCancelled") order by c.id)
                                        from cx_race_categories c where c."raceId" = r.id), '[]'::jsonb))
          order by r.id), '[]'::jsonb)
     from publicadas r
    where r."dateKey" between (left(r."seasonKey", 4) || '-08-01')::date
                          and ((left(r."seasonKey", 4)::int + 1)::text || '-03-01')::date - 1) as rondas,
  (select filas from destacadas) as featured,
  (select coalesce(jsonb_agg(to_jsonb(h) order by h.position), '[]'::jsonb) from cintillo h) as today_highlights,
  (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'nameEn', r."nameEn", 'logoUrl', r."logoUrl",
            'slug', r.slug, 'slugEn', r."slugEn", 'hideFlag', r."hideFlag", 'countryCode', r."countryCode",
            'startlistImportedAt', r."startlistImportedAt")), '[]'::jsonb)
     from races r where r.id in (select "raceId" from cintillo where "raceId" is not null)) as races,
  (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'raceId', d."raceId", 'slug', d.slug, 'slugEn', d."slugEn",
            'date', d.date, 'stageNumber', d."stageNumber", 'startLocation', d."startLocation", 'finishLocation', d."finishLocation",
            'race', (select jsonb_build_object('id', r.id, 'name', r.name, 'nameEn', r."nameEn", 'logoUrl', r."logoUrl",
                       'slug', r.slug, 'slugEn', r."slugEn", 'hideFlag', r."hideFlag", 'countryCode', r."countryCode",
                       'startlistImportedAt', r."startlistImportedAt") from races r where r.id = d."raceId"))), '[]'::jsonb)
     from race_days d where d.id in (select "raceDayId" from cintillo where "raceDayId" is not null)) as race_days,
  (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'nameEn', t."nameEn", 'slug', t.slug,
            'seasonKey', t."seasonKey", 'logoUrl', t."logoUrl")), '[]'::jsonb)
     from cx_tournaments t where t.id in (select "cxTournamentId" from cintillo where "cxTournamentId" is not null)) as cx_tournaments,
  -- Próximas de carretera: carreras que terminan desde hace 5 días o empiezan en los próximos 70, con sus
  -- jornadas publicadas y lo que hace falta para decir qué materiales tienen (perfil visible, GPX, TV, vídeos,
  -- clasificaciones por jornada y meta estimada), más las 150 últimas terminadas antes (sin jornadas) para que
  -- «Recientes» tenga de dónde tirar con un filtro activo. Forma que lee js/services/proximas-road.js.
  (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'nameEn', r."nameEn", 'slug', r.slug, 'slugEn', r."slugEn",
            'year', r.year, 'startDate', r."startDate", 'endDate', r."endDate", 'raceFormat', r."raceFormat", 'uciCategory', r."uciCategory",
            'gender', r.gender, 'countryCode', r."countryCode", 'colorHex', r."colorHex", 'logoUrl', r."logoUrl", 'hideFlag', r."hideFlag",
            'isCancelled', r."isCancelled", 'isGrandTour', r."isGrandTour", 'startlistImportedAt', r."startlistImportedAt",
            'startlistProvisional', r."startlistProvisional",
            'hasResults', exists (select 1 from race_uci_stages s join race_days d on d."raceId" = r.id and d."editorialStatus" = 'published'
                        where s."raceId" = r.id and s."keepForWeb" and s."rowCount" > 0
                          and (s."raceDayId" = d.id or (s."raceDayId" is null and s."stageNumber" is not distinct from d."stageNumber"))),
            'hasVideos', exists (select 1 from race_day_videos v join race_days j on j.id = v."raceDayId"
                        where j."raceId" = r.id and j."editorialStatus" = 'published'),
            'days', case
              when coalesce(r."endDate", r."startDate") >= to_char(current_date - 5, 'YYYY-MM-DD') then coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'slug', d.slug, 'slugEn', d."slugEn", 'dateKey', d."dateKey",
                        'stageNumber', d."stageNumber", 'isRestDay', d."isRestDay", 'isCancelledDay', d."isCancelledDay",
                        'hasProfile', d."elevationProfile"->'points'->1 is not null and not coalesce(d."profileNotViewable", false),
                        'hasRoute', d."routeGpxUrl" is not null, 'tvStatus', d."tvStatus",
                        'estimatedFinishTimeUtc', d."estimatedFinishTimeUtc",
                        'hasResults', exists (select 1 from race_uci_stages s
                                              where s."raceId" = r.id and s."keepForWeb" and s."rowCount" > 0
                                                and (s."raceDayId" = d.id or (s."raceDayId" is null and s."stageNumber" is not distinct from d."stageNumber"))),
                        'finishLocation', d."finishLocation", 'finishLocationEn', d."finishLocationEn") order by d."dateKey", d.id)
                      from race_days d where d."raceId" = r.id and d."editorialStatus" = 'published'), '[]'::jsonb)
              when r."raceFormat" = 'one_day' then coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'slug', d.slug, 'slugEn', d."slugEn",
                        'isRestDay', d."isRestDay", 'isCancelledDay', d."isCancelledDay") order by d."dateKey", d.id)
                      from race_days d where d."raceId" = r.id and d."editorialStatus" = 'published'), '[]'::jsonb)
              else '[]'::jsonb end) order by r."startDate", r.id), '[]'::jsonb)
     from races r
    where r."startDate" is not null
      and ((coalesce(r."endDate", r."startDate") >= to_char(current_date - 5, 'YYYY-MM-DD')
            and r."startDate" <= to_char(current_date + 70, 'YYYY-MM-DD'))
           or r.id in (select p.id from races p
                        where p."startDate" is not null and not p."isCancelled"
                          and coalesce(p."endDate", p."startDate") < to_char(current_date - 5, 'YYYY-MM-DD')
                        order by coalesce(p."endDate", p."startDate") desc, p.id limit 150))) as ruta
