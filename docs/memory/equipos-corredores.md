# Equipos y Corredores

Portada de Equipos, ficha de equipo y ficha de corredor en la web, iOS y
Android desde la 6.0 (2026-12-21). Diseño y decisiones con su contexto:
`docs/plans/cerrados/equipos-corredores-6-0.md` y las maquetas aprobadas
de Equipos. Lugar, altura, peso y fotos: skill
`cc-fichas-corredor`.

## Alcance

Tienen página los equipos de WT, PT, WWT y PRW de la temporada y sus
corredores con afiliación `regular`. Es una sola regla para las tres
plataformas: donde aparezca un nombre en alcance, enlaza; el resto queda como
texto. En la base son `has_rider_page` y `has_team_page`; para pintar muchos
nombres, una lectura de `season_teams` y otra de `season_team_riders`. La web
usa el índice publicado `/equipos/alcance.json` (`js/equipos-alcance.js`,
`teamLinkUrl` y `riderLinkUrl` de `js/shared/urls.js`).

La temporada es una constante en cada plataforma y se cambia a mano:
«Temporada de Equipos» en `docs/runbooks/mantenimiento-periodico.md`. Los
resultados son los de esa temporada y la anterior.

## Lecturas

Funciones SQL con EXECUTE para `anon` y `cc_publicador`:

| Función | Contenido |
| --- | --- |
| `season_teams(p_season)` | Equipos de las cuatro divisiones, con colores del mercado, `jerseyUrl` de la temporada y número de corredores |
| `season_team_riders(p_season, p_team_id)` | Plantillas, con miniatura, altura, peso, lugar y `uciRank` del último ránking UCI. `SECURITY DEFINER` por el ránking |
| `season_rider_careers(p_season)` | Trayectorias de la temporada por `riderId`: el equipo actual, con `"yearTo"` en el año en que acaba el contrato, y los anteriores, del más reciente al más antiguo. Las apps la guardan con el directorio |
| `season_wins(p_season, p_team_id, p_rider_id)` | Generales, etapas y pruebas de un día ganadas en la temporada |
| `rider_season_results(p_rider_id, p_year)` | Una fila por prueba con general, clasificaciones, etapas, maillots, puntos UCI y totales |
| `team_season_results(p_team_id, p_year)` | Pruebas disputadas con el mejor corredor del equipo; sin campeonatos |
| `rider_upcoming_races`, `team_upcoming_races` | Carreras sin terminar en cuyas listas de inscritos figuran, también las provisionales |
| `cintillo_featured_riders(p_ids)` | Caras del cintillo |

En las apps, la cabecera del corredor sale de su fila de `season_team_riders`; la lectura de `riders_men`/`riders_women` solo sirve para quien no está en ninguna plantilla. En iOS esa lectura se guarda en disco por corredor: si va por delante, una copia anterior a una carga de datos pinta la ficha sin el peso hasta que llega la nueva.

«Calendario previsto» sale solo de las listas de inscritos. Los programas
anunciados se cargan como lista provisional (`cc-startlists-corredores`).

La trayectoria no usa `teams`, que empieza en 2026: `rider_uci_seasons`
guarda las temporadas de cada corredor según la UCI y `uci_team_seasons`, cada
equipo y año con un solo nombre. Se cargan con
`scripts/uci-catalog/rider-history.mjs`; la grafía se revisa en
`scripts/uci-catalog/team-names.json` y desde 2026 manda la de `team_seasons`.
Una fila por estancia seguida en la misma estructura (`"structureId"`), aunque
cambiara de patrocinador, con el último nombre que tuvo en ella. Un periodo a
prueba seguido de contrato en el mismo equipo no lleva fila propia. El equipo
actual es el de `rider_team_affiliations`, aunque la UCI no lo tenga aún.

Victorias de `season_wins`: nunca clasificaciones complementarias. Una
contrarreloj por equipos es del equipo, no del corredor. El equipo es el de la
lista de inscritos, y la edición especial cuenta para su matriz; en un
campeonato nacional, el de su afiliación. Mundiales, continentales y carreras
con selección no suman al equipo. La general cuenta al terminar la carrera; las
etapas, desde que se carga su clasificación. Los campeonatos sub23 no cuentan
(decisión de Dani, 2026-12-24).

Reglas de `rider_season_results` que no se ven en el código de las pantallas:

- Los puntos de una etapa suman los del liderato de ese día. En una
  contrarreloj por equipos, el corredor sin puesto propio lleva el del equipo.
- Una clásica cuya única clasificación está como general intermedia (Bretagne
  Classic, GP de Montréal) cuenta como resultado de la prueba.
- El maillot de una etapa es el de líder que el corredor tiene al terminarla,
  con prioridad general, puntos, montaña y jóvenes. Sin maillots de campeón y
  ninguno en una fila con abandono, fuera de control o no salida, que tampoco
  se repite en la fila de la carrera.
- La última etapa de una vuelta con general final no lleva maillot ni puesto en
  la general: los dos salen en las clasificaciones finales. Mientras no hay
  general final, los conserva.

## Pantallas

- **Portada**: título de división y número de equipos («UCI WorldTeams | 17»).
  Desde 1146 px, las cuatro divisiones a la vez; por debajo, conmutador.
- **Plantilla**: en móvil, dos corredores por fila, 12 a la vista y «Ver los N
  corredores» / «Ver las N corredoras», ordenada por ránking UCI. En vistas
  anchas, lista de la A a la Z. El conmutador recorre Alfabético, Ránking y
  Edad en todas.
- **Calendario previsto** / «Planned schedule»: sin carreras, no aparece. Una
  carrera sin ficha y con inscritos abre su lista.
  Las vueltas llevan el rango de fechas («5-10/4»), en web y apps. En la ficha
  de equipo (`team_upcoming_races` devuelve `riders` ordenados por dorsal y,
  sin dorsal, por ránking UCI), la carrera abre directo, el tic de confirmación
  aparece si la alineación está confirmada (sin contador) y el icono de
  corredores despliega la alineación del equipo con enlace a cada ficha y a
  Inscritos (sin columna de dorsal si no hay dorsales, ni botón si hay 0).
- **Victorias AAAA**: bajo «Calendario previsto», en equipo y corredor. Cinco a
  la vista y «Más»; en el equipo, con el apellido del ganador. Sin victorias en
  la temporada, no aparece.
- **Trayectoria** / «Team history»: el equipo actual, hasta el año en que
  acaba el contrato, y los anteriores. Sin año de contrato, o si es vitalicio, el
  tramo queda abierto («’18-»). En escritorio y tableta horizontal, bajo los datos
  del corredor; en una columna, plegada tras un desplegable de la cabecera, con
  los colores de las filas normales y no los del equipo. Rótulo sin negrita.
  Años en dos cifras («’22-25») y cuatro si es uno solo («2018»). La «S» de
  Inscritos marca un periodo a prueba. Un equipo con página enlaza a ella.
- **Altas y bajas**: enlace de la cabecera del equipo a su ficha de Fichajes.
  La edad media de la plantilla, solo en vistas anchas.
- **Resultados del corredor**: pestañas por año si hay de los dos; con menos de
  cinco días de carrera en el actual, los dos seguidos y sin pestañas. Un
  decimal en los puntos de cada resultado y total entero con punto de miles.
  Cada fila abre su clasificación.
- **Femenino**: ordinales con «ª» y nombres de carrera sin «femenino/femenina»
  ni ♀ (`cleanFeminineName`, `cleanFeminineDisplayName`).
- **Sin foto**: cuadro del mismo tamaño con las iniciales. Si nadie del equipo
  tiene foto, la columna no se pinta.
- **Datos del corredor**: `5.8.1998 (28 años)` y «Lugar» sin el país cuando
  coincide con la nacionalidad. Sin dato, la línea no aparece.
- **Tabletas de las apps**: en vertical, la estética de móvil; en horizontal,
  las dos columnas del escritorio, con el cuadro del corredor fijo al lado.
- **Maillots de equipo**: cada fila de `team_seasons` guarda en `"jerseyUrl"` la URL pública en R2 de la vista frontal de 1024 px (`https://assets.calendariociclismo.app/jerseys/teams/<equipo>-<año>-v<n>-frente-1024.webp`); la miniatura de 256 px comparte clave cambiando `-1024.webp` por `-256.webp`. No se hereda de temporadas anteriores. Aparece en tres sitios sobre fondo neutro del tema: a la izquierda en la portada de Equipos, a la derecha en la cabecera del equipo y sustituyendo a las franjas de color en la ficha de corredor. Sin maillot, todo queda igual y sin hueco. Para dar de alta o renovar uno sin publicar nueva versión de las apps: subir ambas tallas a R2 con clave nueva por versión y actualizar `team_seasons."jerseyUrl"`.
- **Pulsaciones**: en las clasificaciones de móvil toda la fila abre al
  corredor; en vistas anchas, corredor y equipo por separado. Nombres sin
  subrayado.

Separadores, publicación y SEO de estas páginas: `seo-og-pages.md`. Menú,
fecha que abre Calendario y flecha de volver: `today-navigation.md`. Cintillo
de las cuatro caras: `today-highlights.md`. Buscador: `buscador.md`.

## Código

| Parte | Web | iOS | Android |
| --- | --- | --- | --- |
| Datos | `tools/publicacion/equipos.mjs` | `Services/SupabaseService+Teams.swift` | `data/repository/TeamsRepository.kt` |
| Pantallas | `tools/publicacion/familia-equipos.mjs`, `css/equipos.css` | `Views/Teams/` | `ui/teams/` |
| Lógica | `tools/publicacion/cliente/isla-equipos.js` | `Views/Teams/TeamsLogic.swift` | `util/TeamsLogic.kt` |

La web es HTML publicado por el VPS. Las fichas de equipo viven en
`/equipos/<slug>-<temporada>/` (EN `/en/teams/<slug>-<temporada>/`), con `-we`
solo en equipos femeninos cuyo nombre coincide con un masculino (sin `-me`) y
título/descripción SEO diferenciados con «femenino»/«Women». Un cambio en
plantillas, fichas o inscritos repinta estas páginas en un minuto como mucho;
uno de resultados, en cinco (`INTERVALOS` de `tools/publicacion/servicio.mjs`).
Las URL retiradas en junio de 2026 (`/corredor/`, `/equipo/`, `/en/rider/`,
`/en/team/`) y las publicadas sin año o con `-me` hasta el 2026-12-25 redirigen
con 301 (`deploy/publicador-vps/nginx-sitio.inc` y `nginx-mapas.inc`).
