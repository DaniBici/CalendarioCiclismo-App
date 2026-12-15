-- Solo lectura: candidatos a cambio de equipo CX desde el 1 de enero.
-- Para cada corredor con ficha que corre desde el 1 de enero del segundo año
-- de la temporada, compara el equipo que publica la fuente (última carga de la
-- categoría en private.cx_change_log) con el que publicaban para él las
-- fuentes de la misma temporada antes de esa fecha. Si no hay fuente anterior
-- con equipo, lo compara con el equipo de la ficha.
-- Una fila es evidencia para revisar, no autorización para cambiar la ficha
-- (procedimiento en .agents/skills/cc-cx-carreras/references/equipos.md).
--
--   node scripts/db/sql.mjs --read-only --file scripts/data-preflight/cx-cambios-equipo.sql
--
-- motivo: «cambio respecto a la temporada» si el equipo de la fuente difiere
-- del de su última manga anterior al 1 de enero; «difiere de la ficha» si no
-- hay manga anterior con equipo. Un nombre que comparte una palabra
-- distintiva con el de la ficha o el de la manga anterior es una variante del
-- mismo equipo y no sale. equipo_resuelto NULL: el texto no resuelve a
-- un único equipo (club nuevo, grafía distinta o varios posibles). Quedan
-- fuera las selecciones y los textos sin equipo.
WITH mangas AS (
  SELECT r.id AS race_id, r.name AS race_name, r."seasonKey", c.category,
         coalesce(c."dateKey", r."dateKey") AS manga,
         make_date(left(r."seasonKey", 4)::int + 1, 1, 1) AS corte
  FROM public.cx_races r
  JOIN public.cx_race_categories c ON c."raceId" = r.id
),
temporadas AS (
  SELECT DISTINCT "seasonKey" FROM mangas WHERE manga >= corte
),
ultima_carga AS (
  SELECT DISTINCT ON (l."raceId", l.category) l."raceId", l.category, l.after -> 'rows' AS filas
  FROM private.cx_change_log l
  JOIN mangas m ON m.race_id = l."raceId" AND m.category = l.category
  JOIN temporadas s ON s."seasonKey" = m."seasonKey"
  WHERE l.operation = 'replace_results' AND jsonb_typeof(l.after -> 'rows') = 'array'
  ORDER BY l."raceId", l.category, l.id DESC
),
bruto AS (
  SELECT m.race_id, m.race_name, m."seasonKey", m.category, m.manga, m.manga >= m.corte AS posterior,
         f ->> 'globalRiderId' AS rider_id,
         btrim(regexp_replace(f ->> 'teamName', '\s+', ' ', 'g')) AS texto
  FROM mangas m
  JOIN ultima_carga u ON u."raceId" = m.race_id AND u.category = m.category
  CROSS JOIN LATERAL jsonb_array_elements(u.filas) f
  WHERE nullif(f ->> 'globalRiderId', '') IS NOT NULL
    AND nullif(btrim(f ->> 'teamName'), '') IS NOT NULL
),
-- Solo los corredores que han corrido desde el 1 de enero.
candidatos AS MATERIALIZED (
  SELECT b.* FROM bruto b
  WHERE EXISTS (SELECT 1 FROM bruto p WHERE p.posterior AND p.rider_id = b.rider_id
                                        AND p."seasonKey" = b."seasonKey")
    AND NOT public.is_startlist_no_team_placeholder(b.texto)
    AND lower(b.texto) !~ '(national|nationalmannschaft|nationale ploeg|selecci[oó]n|s[eé]lection)'
),
-- Mismo criterio que private.cx_ensure_team: nombre o alias plegado de un
-- equipo sin padre; con más de un equipo posible no resuelve.
plegados AS MATERIALIZED (
  SELECT pliegue, CASE WHEN count(DISTINCT id) = 1 THEN min(id) END AS team_id
  FROM (
    SELECT t.id, public.fold_team_name(n) AS pliegue
    FROM public.cx_teams t
    CROSS JOIN LATERAL unnest(array_prepend(t.name, coalesce(t."nameAliases", '{}'))) n
    WHERE t."parentTeamId" IS NULL
  ) x
  WHERE pliegue IS NOT NULL
  GROUP BY pliegue
),
textos AS MATERIALIZED (
  SELECT texto, public.fold_team_name(texto) AS pliegue
  FROM (SELECT DISTINCT texto FROM candidatos) d
),
fuente AS (
  SELECT c.*, t.pliegue, p.team_id
  FROM candidatos c
  JOIN textos t ON t.texto = c.texto
  LEFT JOIN plegados p ON p.pliegue = t.pliegue
),
anterior AS (
  SELECT DISTINCT ON (rider_id, "seasonKey") rider_id, "seasonKey", texto, pliegue, team_id, manga
  FROM fuente
  WHERE NOT posterior
  ORDER BY rider_id, "seasonKey", manga DESC
),
-- Palabras distintivas de un nombre plegado: cuatro letras o más, sin las
-- genéricas de un nombre de equipo.
genericas(lista) AS (
  SELECT ARRAY['team','cycling','club','ciclista','ciclismo','cycliste','cyclisme',
    'cycle','cycles','cyclo','cross','ciclocross','cyclocross','velo','bike','bikes','racing',
    'sport','sports','factory','equipo','equip','fundacion','fundacio','grupo','group',
    'deportivo','esportiu','esportiva','union','unio','escola','escuela','academy',
    'development','continental','elite','women','femenino','femenina','junior','juniors',
    'kluba','klub','ploeg','project','wielerclub','radsport','association','asociacion']
),
fichas AS (
  SELECT id, "currentTeamId", "currentTeamSince" FROM public.cx_riders_men
  UNION ALL
  SELECT id, "currentTeamId", "currentTeamSince" FROM public.cx_riders_women
)
SELECT f.rider_id,
       CASE WHEN a.rider_id IS NULL THEN 'difiere de la ficha' ELSE 'cambio respecto a la temporada' END AS motivo,
       ft.name AS equipo_ficha, ft.category AS tipo_equipo_ficha, fi."currentTeamSince" AS vigente_desde,
       a.texto AS equipo_fuente_anterior, a.manga AS manga_anterior,
       f.texto AS equipo_fuente, nt.name AS equipo_resuelto,
       f.manga, f.race_id, f.race_name, f.category
FROM fuente f
JOIN fichas fi ON fi.id = f.rider_id
LEFT JOIN public.cx_teams ft ON ft.id = fi."currentTeamId"
LEFT JOIN public.cx_teams nt ON nt.id = f.team_id
LEFT JOIN anterior a ON a.rider_id = f.rider_id AND a."seasonKey" = f."seasonKey"
CROSS JOIN genericas g
CROSS JOIN LATERAL (
  SELECT array(SELECT w FROM regexp_split_to_table(f.pliegue, '[^a-z0-9]+') w
               WHERE length(w) >= 4 AND w <> ALL (g.lista)) AS fuente,
         array(SELECT w FROM regexp_split_to_table(
                 concat_ws(' ', public.fold_team_name(ft.name), a.pliegue), '[^a-z0-9]+') w
               WHERE length(w) >= 4 AND w <> ALL (g.lista)) AS previas
) pal
WHERE f.posterior
  -- La fuente ya publica el equipo de la ficha (o su gemelo): nada que cambiar.
  AND (ft.id IS NULL OR (f.team_id IS DISTINCT FROM ft.id AND f.team_id IS DISTINCT FROM ft."parentTeamId"))
  -- Nombre recortado por la fuente («MEGAMO CYCLING TEAM CLUB ESPOR»).
  AND NOT (f.team_id IS NULL AND ft.id IS NOT NULL
           AND starts_with(public.fold_team_name(ft.name), f.pliegue))
  AND CASE
        WHEN a.rider_id IS NOT NULL THEN
          coalesce(f.team_id, f.pliegue) IS DISTINCT FROM coalesce(a.team_id, a.pliegue)
        ELSE ft.id IS NOT NULL
      END
  -- Solo un nombre claramente distinto: una palabra distintiva compartida con
  -- el equipo de la ficha o con la manga anterior es una variante del mismo
  -- equipo («La Vila Joiosa - Fundación Euskadi» y «Euskaltel - Euskadi»).
  AND NOT (pal.fuente && pal.previas)
ORDER BY f.rider_id, f.manga, f.race_id, f.category;
