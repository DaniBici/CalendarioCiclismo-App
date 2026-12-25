# Cintillo "Hoy" (today_highlights)

Carrusel editorial mostrado encima del selector de días en la vista Hoy
(web + iOS + Android). Se edita por SQL. Cada entrada apunta a
**uno** de los destinos elegibles: jornada, competición, dorsales, orden de
salida, calendario de una temporada, entrada personalizada (web) o, en
Ciclocross, prueba o torneo.

El cintillo de la sección **Ciclocross es independiente** del de carretera: la
columna `scope` (`road`/`cx`) separa ambas fuentes editoriales. La vista Hoy y
el resto de superficies de carretera leen `road`; la agenda de Ciclocross lee
`cx`. Las apps guardan un dismiss por sección.

**Cintillo único en el modo ciclocross (2026-10-19 a 2026-12-31):** mientras
Ciclocross ocupa la home (web, `cyclocrossHome`) o Hoy de carretera está oculta
(apps 5.1, `RoadTodayAvailability`), la agenda de Ciclocross muestra un solo
cintillo con las entradas `cx` seguidas de las `road`, cada grupo por
`position`, con el dismiss de Ciclocross en web e iOS. Fuera del periodo de Ciclocross (de la Chrono des Nations al primer lunes del año) cada vista vuelve a
leer solo su sección.

Sustituye la lógica automática previa (WorldTour 15d) del cintillo web.

## Tabla Supabase

`today_highlights` — migración 066.

| Campo            | Tipo  | Notas                                                     |
|------------------|-------|-----------------------------------------------------------|
| `id`             | text  | PK (uuid generado)                                        |
| `position`       | int   | Orden en el carrusel                                      |
| `scope`          | text  | `road` (defecto) \| `cx`. Sección del cintillo            |
| `targetType`     | text  | `raceDay` \| `race` \| `startlist` \| `startOrder` \| `custom` \| `championships` \| `transfers` \| `featuredTeams` \| `teams` \| `season` \| `cxRace` \| `cxTournament` (CHECK) |
| `raceId`         | text? | FK → `races`. Obligatorio si `targetType` es `race` o `startlist` |
| `raceDayId`      | text? | FK → `race_days`. Obligatorio para `raceDay`/`startOrder` |
| `cxRaceId`       | text? | FK → `cx_races`. Obligatorio para `cxRace` (solo `scope='cx'`) |
| `cxTournamentId` | text? | FK → `cx_tournaments`. Obligatorio para `cxTournament` (solo `scope='cx'`) |
| `featuredRiderIds` | text[]? | Solo `teams`: exactamente cuatro ids de `riders_men`/`riders_women`, sin nulos; nulo en el resto (CHECK, mig. `20261220172914`) |
| `seasonYear`     | smallint? | Obligatorio para `season` y nulo en el resto (≥ 2026; migración `20260930051425`) |
| `customTitle`    | text? | Override ES                                               |
| `customTitleEn`  | text? | Override EN                                               |
| `customDetail`   | text? | Subtítulo opcional ES                                     |
| `customDetailEn` | text? | Subtítulo opcional EN                                     |
| `visibleFrom`    | timestamptz? | Programación: aparece desde este instante (mig. 067)  |
| `visibleUntil`   | timestamptz? | Programación: deja de aparecer tras este instante      |
| `createdAt`      | tstz  |                                                           |
| `updatedAt`      | tstz  | trigger BEFORE UPDATE                                     |

**RLS:** SELECT público, INSERT/UPDATE/DELETE solo usuarios autenticados.

**Validación**: CHECK condicional por `scope`. En `cx`, `cxRace` exige `cxRaceId` y
`cxTournament` exige `cxTournamentId` (sin IDs de carretera). En `road`, se exige
`raceId` para `startlist`/`race` y `raceDayId` para `raceDay`/`startOrder`, y ningún
ID CX.

**Precisión horaria** (migración 067): `visibleFrom` y `visibleUntil` son
`TIMESTAMPTZ` (escribirlos con zona horaria). La consulta del
cintillo compara contra `now()` (precisión al segundo).

## Dismiss persistente por hash

Cuando el usuario pulsa la X, se guarda en almacenamiento local el **hash de contenido**
(`id:targetType:position:updatedAt` concatenado con `|`). Si se reordenan, editan
o añaden entradas, el hash cambia y el cintillo reaparece automáticamente.

| Plataforma | Almacenamiento                                           |
|------------|----------------------------------------------------------|
| Web        | `localStorage.cc_giro_dismissed_hash`                    |
| iOS        | `UserDefaults.standard["cc_giro_dismissed_hash"]` (road) / `…_cx` (Ciclocross) |
| Android    | Sin dismiss desde la 4.4 (la clave `today_highlight_dismiss` quedó sin uso) |

## Sin seed inicial

Tras desplegar la migración, la tabla queda vacía y el cintillo no se muestra hasta
que se añaden entradas.

## Comportamiento del carrusel

- Auto-advance 5s entre slides.
- Swipe horizontal manual (drag) cambia de slide y pausa el avance automático.
- Todas las entradas comparten altura, la de la más alta (web, iOS y Android). Las
  apps miden todas ocultas detrás de la visible; en la web se superponen en una celda
  (`.giro-slide`) y las que no tocan van `inert`.
- Indicador de página (dots) en la base.
- Botón X (top-right) para dismiss.
- Fondo neutro, sin tinte de carrera (web, iOS y Android). El color de marca
  solo tiñe el icono de los destinos sin logotipo; en la web, el azul de acento
  `#1a73e8`.

## Resolución del destino → URL/Navegación

| `targetType`  | Destino                                                      |
|---------------|--------------------------------------------------------------|
| `raceDay`     | jornada — web: `jornadaUrl(rd)` / iOS: `StageDetailView(raceDayId)` / Android: `Routes.stage(rdId)` |
| `race`        | competición — web: `raceUrl(race)` / iOS: `RaceDetailView(raceId)` / Android: `Routes.race(raceId)` |
| `startlist`   | inscritos — web: `startlistUrl(race)` / iOS: `StartlistView(raceId)` / Android: `Routes.startlist(raceId)` |
| `startOrder`  | orden de salida — web: `startOrderUrl(rd)` / iOS: `StartOrderView(raceDayId)` / Android: `Routes.startOrder(rdId)` |
| `custom`      | **solo web** — `customUrl`/`customUrlEn` + `customTitle`/`customLogo`. Las apps lo descartan (sin carrera). |
| `cxRace`      | **solo `scope='cx'`** — prueba CX: web `cxRaceUrl(race)`; iOS/Android abren la ficha de la prueba. |
| `cxTournament` | **solo `scope='cx'`** — torneo CX: web `cxTournamentUrl(tournament)` (`/ciclocross/torneos/<slug>/`, `/en/cyclocross/series/<slug>/`); apps reutilizan el deep link de serie por slug. |
| `featuredTeams` | **solo `scope='road'`, web y apps desde la 5.6** — lanzamiento del mercado de fichajes: abre Fichajes igual que `transfers` (web `/fichajes/`, EN `/en/transfers/`; iOS pestaña 2; Android `Routes.TRANSFERS_HIGHLIGHT`). El icono es una rejilla 2 × 2 con los logos de UAE, Lease a Bike (sin Visma), Movistar (la M) y Lidl-Trek (avatar de X), PNG de 192 px en `flags/equipos-destacados/` (UAE y Lease a Bike con variante `-oscuro` para la vista oscura). La web los sirve de ahí (`FEATURED_TEAM_LOGOS` en `js/cintillo.js`, CSS `.giro-countdown__teams`); iOS los lleva en `Assets.xcassets` (`Equipo*`) y Android en `drawable-nodpi/team_*`: mantener los tres juegos iguales. Orígenes: avatares de X de @TeamEmiratesUAE y @LidlTrek, M del avatar de @Movistar_Team y SVG de `lease-a-bike.com`. Título y subtítulo salen de `customTitle`/`customDetail` (y `En`); sin ellos, «Todas las plantillas de 2027». Las apps 5.5.x descartan el tipo desconocido, por eso solo lo ven la 5.6 y la web. Migración `20261212122105_today_highlights_featured_teams.sql`. |
| `teams` | **solo `scope='road'`, 6.0** — abre la portada de Equipos (`/equipos/`, EN `/en/teams/`) con las caras de los cuatro `featuredRiderIds`, en su orden (las tres primeras por debajo de 380 de ancho, en web y apps, para que el título quepa en dos líneas). Los datos salen de `public.cintillo_featured_riders(p_ids text[])` (mig. `20261220173753`): nombre, `photoThumbUrl` y colores de cabecera del equipo de su última afiliación; sin foto, se pintan las iniciales sobre esos colores. Cada cara abre la ficha de su corredor (`/corredores/<id>/`, EN `/en/riders/<id>/`); el resto de la tarjeta, Equipos. Título y subtítulo de `customTitle`/`customDetail` (y `En`); sin ellos, «Equipos y corredores <temporada del mercado>» / «Plantillas, calendarios y resultados». Web: `js/cintillo.js` (CSS `.giro-countdown__faces`); la publicación lee los corredores en `portada.sql` (`cintillo_riders`) y los sirve en `d/cintillo.json`. El cambio de foto de un corredor no republica la portada: se refresca en la siguiente lectura. Apps pendientes; las anteriores a la 6.0 descartan el tipo. Migración `20261220172914_today_highlights_teams.sql`. |
| `season`      | calendario de `seasonYear` — web: `/calendario/?vista=temporada&mes=AAAA-01` (EN `/en/calendar/?view=season&month=AAAA-01`; sin mes si es el año en curso) / iOS: deep link interno `.season(año)` → pestaña Calendario en Temporada (`NotificationManager.pendingSeasonYear`) / Android: `CalendarNavigation.pendingSeasonYear` + subvista `season` → `Routes.CALENDAR`. Apps desde 5.0.11; las anteriores lo descartan. |
| `championships` | **solo apps** (Modo Campeonatos) — iOS: `ChampionshipsView()` / Android: `Routes.CHAMPIONSHIPS`. Sin carrera ni URL: destino fijo por config; `customTitle`/`customDetail` opcionales (si faltan, las apps usan `ChampionshipsConfig`). **La web lo IGNORA** (`js/cintillo.js` lo filtra antes de resolver/render/hash): para web se crea un slide `custom` con logo/URL propios apuntando a Campeonatos. Espejo de `custom` (solo web). `customLogo` queda inerte (las apps pintan su globo nativo). Migración `072_today_highlights_championships.sql`. El CHECK de `targetType` sigue admitiendo `championships` (lo necesitan las apps). |

## Gestión

Las entradas se crean, editan y ordenan por SQL (vía de `cc-nucleo`); la pestaña
«Cintillo» del panel se retiró el 2026-12-12. Al escribir:

- `scope='road'` admite los destinos de carretera; `scope='cx'`, solo prueba
  (`cxRace`) o torneo (`cxTournament`). El CHECK de la tabla rechaza IDs del
  otro ámbito.
- `season`: temporada actual o siguiente.
- No apuntar a `startlist` si la carrera no tiene inscritos importados
  (`races."startlistImportedAt"` nulo) ni a `startOrder` si la jornada no tiene
  orden de salida (`race_days."startOrderImportedAt"` nulo).
- `position` fija el orden del carrusel; renumerar las filas al reordenar.
- `teams`: los cuatro corredores los elige Dani y los escribe un agente por SQL en `featuredRiderIds`; antes, comprobar con `cintillo_featured_riders` que existen y avisar si alguno no tiene `photoThumbUrl`.

## Archivos clave

### Web
- `js/app.js::initGiroCountdown` — reemplazada para leer `today_highlights`.
- `js/app.js::_buildHighlightAutoDetail` — texto fallback "Hoy"/"Mañana"/fecha.

### iOS
- `ios-app/CalendarioCiclismo/Models/TodayHighlight.swift` — DTOs + `TodayHighlightView` con race/raceDay resueltas.
- `ios-app/CalendarioCiclismo/ViewModels/TodayHighlightsViewModel.swift` — fetch + dismiss hash.
- `ios-app/CalendarioCiclismo/Views/Today/TodayHighlightsBanner.swift` — UI SwiftUI con TabView.
- Inserción en `TodayView.mainStack`, justo encima del `DateBarView`.

### Android
- `android-app/.../data/model/TodayHighlight.kt`
- `android-app/.../data/remote/SupabaseService.kt::todayHighlights`
- `android-app/.../data/repository/CalendarRepository.kt::todayHighlights / raceDaysByIds / racesByIds`
- `android-app/.../ui/today/TodayHighlightsBanner.kt` — UI Compose con HorizontalPager.
- Inserción en `TodayScreen` justo encima de `DateBarWithControls`.

## No es Premium

El cintillo es gratis en las 3 plataformas. Coherente con la regla de no degradar
features que estuvieron disponibles antes del paywall.
