-- Datos de perfil, mapa y orden de salida de unas carreras ($1, lista de ids): las lecturas de
-- tools/site/prerender-auxiliares.sql acotadas a ellas, con las mismas columnas y el mismo orden.
-- buildIndex() de tools/site/prerender-auxiliares.mjs agrupa todo por carrera o por jornada, así
-- que una carrera sale igual que en el volcado completo. Un cambio en aquel archivo se repite aquí.
-- Solo lectura; quien la ejecuta fija antes `set local timezone = 'UTC'` en la misma transacción.
with dias as (
  select d.* from race_days d where d."editorialStatus" = 'published' and d."raceId" = any($1::text[])
), orden_days as (
  select d.id, d."raceId" from dias d where d."startOrderImportedAt" is not null
), visible_teams as (
  select t.* from teams t where not t."historicalCatalogOnly"
)
select
  (select coalesce(json_agg(to_json(d) order by d.id), '[]'::json) from dias d) as days,
  (select coalesce(json_agg(to_json(r) order by r.id), '[]'::json) from races r where r.id = any($1::text[])) as races,
  (select coalesce(json_agg(to_json(a) order by a.id), '[]'::json)
     from assets a where a."raceDayId" in (select id from dias)) as assets,
  (select coalesce(json_agg((to_jsonb(a) || jsonb_build_object('race_days',
            jsonb_build_object('raceId', d."raceId", 'dateKey', d."dateKey"))) order by a.id), '[]'::json)
     from assets a join race_days d on d.id = a."raceDayId"
    where a.type = 'technicalGuide' and d."raceId" = any($1::text[])) as guides,
  (select coalesce(json_agg(json_build_object('raceId', u."raceId", 'raceDayId', u."raceDayId",
            'stageNumber', u."stageNumber") order by u.id), '[]'::json)
     from race_uci_stages u where u."keepForWeb" and u."rowCount" > 0 and u."raceId" = any($1::text[])) as uci,
  (select coalesce(json_agg(to_json(e) order by e."sortOrder", e.id), '[]'::json)
     from start_order_entries_resolved e where e."raceDayId" in (select id from orden_days)) as orden_entries,
  (select coalesce(json_agg(json_build_object('raceId', st."raceId", 'teamId', st."teamId", 'team', (
              select jsonb_build_object('id', t.id, 'name', t.name, 'category', t.category,
                       'nameAliases', t."nameAliases", 'badgeTorsoCenter', t."badgeTorsoCenter",
                       'badgeTorsoSides', t."badgeTorsoSides", 'badgeShorts', t."badgeShorts",
                       'badgeInnerCircle', t."badgeInnerCircle", 'teamKind', t."teamKind",
                       'selectionScope', t."selectionScope", 'countryCode', t."countryCode",
                       'selectionCode', t."selectionCode", 'jerseyUrl', t."jerseyUrl", 'parentTeamId', t."parentTeamId")
                     || case when r.year is null then '{}'::jsonb else jsonb_build_object('team_seasons', coalesce((
                         select jsonb_agg(jsonb_build_object('teamId', s."teamId", 'name', s.name,
                                  'category', s.category, 'headerBg', s."headerBg", 'headerText', s."headerText",
                                  'badgeTorsoCenter', s."badgeTorsoCenter", 'badgeTorsoSides', s."badgeTorsoSides",
                                  'badgeInnerCircle', s."badgeInnerCircle", 'badgeShorts', s."badgeShorts", 'jerseyUrl', s."jerseyUrl")
                                  order by s.id)
                           from team_seasons s where s."teamId" = t.id and s.year = r.year), '[]'::jsonb)) end
                from visible_teams t where t.id = st."teamId"))
          order by st.id), '[]'::json)
     from startlist_teams st join races r on r.id = st."raceId"
    where st."raceId" in (select "raceId" from orden_days)) as orden_teams,
  (select coalesce(json_agg(json_build_object('id', srr.id, 'raceId', srr."raceId", 'globalRiderId', srr."globalRiderId")
          order by srr.id), '[]'::json)
     from startlist_riders_resolved srr
    where srr."globalRiderId" is not null and srr."raceId" in (select "raceId" from orden_days)) as orden_rider_ids;
