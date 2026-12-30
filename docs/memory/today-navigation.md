# Navegación Hoy / Mes / Temporada

## Vista Hoy — filtros y ordenación

Cambio de filtros (5.6 y web de 2026-12-13): Hoy de carretera y de Ciclocross
vuelve al día en curso y, si no tiene carreras del filtro, salta al siguiente
que las tenga; en un torneo de Ciclocross conserva el día.

Día sin carreras del filtro (desde la 5.2.5 y la web de 2026-11-20): Hoy de
carretera y de Ciclocross salta siempre al siguiente día con carreras que pasen
la selección, al abrir, al cambiar de día y al cambiar los filtros. El botón
«Ir al próximo día con carreras» solo aparece si no hay ningún día posterior.

Filtros (desde la 5.2.4 y en la web desde 2026-11-19): menú «Filtros» de
opciones marcables, el del Mercado de Fichajes, en Hoy, Mes, Temporada y la
agenda de Ciclocross. Dentro de un grupo se suman y entre grupos se combinan;
un grupo con todo marcado no filtra y nunca queda vacío; «Limpiar filtros»
marca todo. Carretera: nivel (WorldTour, Profesional, Campeonatos, .2) y
género (Masculino, Femenino), separados por un filete y sin rótulo. Ciclocross: Big, UCI y
Nacional (sin Nacional en inglés). Reglas en «Reglas de filtros». Ordenación:
Nivel (solo carretera y predeterminado desde la 5.3) / Cat. UCI / Hora TV /
Hora de meta, recordada por disciplina (web `cc_road_sort` y `cc_cx_sort`;
apps `road_sort_mode` y `cx_sort_mode`). En la web el predeterminado no se
guarda: quien tenía Cat. UCI sin haberlo cambiado pasa a Nivel. «Ordenar» muestra las
flechas y el orden activo en las tres plataformas (web
`js/components/sort-menu.js`).

Burbujas de la primera visita (apps desde la 5.2.4; retiradas en la web el
2026-12-20): en iOS (`TodayTips.swift`) y Android (`TodayTips.kt`), la primera
vez que se ve Hoy de carretera y la primera vez que se ve Hoy de Ciclocross,
una sobre «Filtros» y, tras «Siguiente», otra sobre «Ordenar». Nunca bajo el
arranque, la bienvenida, la hoja de apoyo o el aviso de cookies.

Posición: en Hoy de carretera y de Ciclocross, «Filtros» y «Ordenar» van a la
derecha de la fila de la fecha (el día y el mes a la izquierda, «24 de
octubre», sin el día de la semana que ya muestra la tira). Web: botón
`.agenda-filter-btn` con el aspecto de «Ordenar»; en Mes y Temporada, un chip
`.tcat-btn` en la primera fila de la barra (en móvil, en su propia línea).
iOS: etiqueta «Filtros» con `line.3.horizontal.decrease.circle` (relleno con
filtros) en Hoy y Ciclocross; el icono solo, en la barra de Mes y Temporada.
Android: `Icons.Filled.FilterList` con texto en Hoy y Ciclocross y en la fila
de Año y País de Temporada; el icono con punto de aviso en la barra de Mes.
Código: web `js/components/filter-menu.js` y `js/race-filters.js`; iOS
`RaceFilters.swift`; Android `RaceFilters.kt` y `ui/components/RaceFiltersMenu.kt`.

Franja web (Hoy de carretera y de Ciclocross, desde 2026-10-21): conmutador
«CX | Ruta» (si existe) y fecha a la izquierda, categoría y «Ordenar» a la
derecha y filete antes de las tarjetas. Fecha completa, «Miércoles, 21 de
octubre», salvo en móvil sin conmutador, donde comparte fila con los
desplegables y queda en «21 de octubre»; en móvil con conmutador pasa a su
propia línea sobre el filete. `agendaDateHtml` (`js/shared/agenda-date.js`), `.agenda-date`.

Las carreras seleccionadas como destacadas solo reciben prioridad y presentación especial en Nivel y Categoría. En Hora TV y Hora meta se ordenan por su horario y usan tarjetas normales; la selección se conserva y el formato destacado reaparece al volver a Nivel o Categoría. En layouts de varias columnas, solo las destacadas de Nivel y Categoría ocupan todo el ancho.

Nivel (web `compareAgendaByLevel`): destacadas, cola de carreras sin jornada y
canceladas, `races."levelSortIndex"` de mayor a menor (nulo al final) y
desempate con el orden de Categoría. La clave la calcula la base
(`docs/memory/carretera.md`, «Nota de la lista»): una carrera sin lista toma
la referencia de su categoría y conserva el orden Cat. UCI. El widget (`widget_day`) sigue el mismo
orden en carretera desde la migración `20261205142345_widget_day_orden_nivel`.

Orden (web `js/services/today-agenda-order.js`, espejo `RaceLogic` en iOS y
Android): destacadas primero solo en Categoría; carreras sin jornada publicada
y canceladas siempre al final, aunque estén destacadas; después campeonatos
nacionales entre sí, gran vuelta, `categoryRank` (tabla única de
`js/services/race-order.js`), sexo, hora de salida, sector A/B y nombre. El
miniperfil no interviene en el orden. Ningún día tiene destacada obligatoria.

`categoryRank` (desde la 5.2.4 y en la web desde 2026-11-19): Grandes Vueltas,
Mundiales (WC), WorldTour (1.UWT, 2.UWT, 1.WWT, 2.WWT), Continental europeo
(CC con `europa|europe` en el nombre), ProSeries, .1, Continentales de otras
áreas, Nacionales (CN) y .2 (1.2, 2.2, 1.2U, 2.2U y las clases sueltas). Sin
excepciones por país ni para el Tour del Porvenir. Ciclocross, por clase: CM,
CDM, Europeo, C1, C2, otros Continentales, CN y NAC (`cxClassRank` en la web,
`CyclocrossLogic.classRank` en las apps). El widget sigue el mismo orden
(`widget_day`).

Tarjetas web: una sola estructura (logo | datos | horario, miniperfil en banda
inferior) para carreras, carreras sin jornada, canceladas y descansos. Desde
761 px la lista es una rejilla de dos columnas donde cada pareja de la misma
fila iguala su altura automáticamente. El DOM no cambia con el ancho. El ♀ junto
a la categoría se omite si el nombre, la categoría WWT o el filtro femenino ya
lo indican.

Tarjetas de carretera en Hoy (6.1.2 y web de 2026-12-27): el nombre admite
hasta dos líneas (16 medio en todos los anchos), con la
categoría, el acceso a la competición y ♀ fluyendo en línea tras el texto o
cayendo a la segunda línea cuando no caben en la primera. Las tarjetas con
miniperfil comparten el alto mínimo de una tarjeta completa (banda de 40 en
móvil y 58 en tableta/escritorio, con la escala Y común de
`sparklineYBounds` / `MiniElevationProfile`: `padding = max(100, 300 - range·0,1)`,
`yMin = max(0, minAlt - padding)`, `yMax = maxAlt + padding`): `--road-card-h` en `css/app.css` y
plantilla invisible en apps (`heightTemplate` y `RaceCardMinHeightLayout` en
iOS; `RaceCardHeightTemplate` y `RaceCardColumn` en Android), con el perfil
anclado al pie. Las tarjetas sin perfil quedan compactas en una columna sin
reservar el hueco de la banda, y en dos columnas igualan a su pareja de fila.
Cifras y etiquetas ocupan una línea (las cifras usan todo el ancho cuando el
título de dos líneas supera al horario; en web móvil, un subtítulo cuya ruta
oculta no deja cifras se oculta para no abrir hueco bajo el título) y las
etiquetas que no caben se omiten. Al cambiar el relleno, las separaciones o las
tipografías de la tarjeta, cambiar también la plantilla.

En web, «Hora Meta» también muestra la llegada prevista en las tarjetas, aunque
la etapa aún no haya empezado. Al volver a Categoría o Hora TV se recupera la
salida para las etapas pendientes; las que están en curso conservan la meta.
Resultados y Esperando resultados mantienen su prioridad. Una meta sin horario
definido no se sustituye por la hora de salida. En CRI/CRE, la columna usa
«Inicio / Final» en español y «Start / End» en inglés; las demás jornadas
conservan «Salida / Meta» y «Start / Finish».

| Plataforma | ViewModel | Vista |
|---|---|---|
| iOS | `ViewModels/TodayViewModel.swift` | `Views/Today/TodayView.swift` |
| Android | `ui/today/TodayViewModel.kt` | `ui/today/TodayScreen.kt` |
| Web | `js/app.js` | `index.html` |

En Android, la cabecera de Hoy contiene el acceso directo a Ajustes (en la de Ciclocross mientras Hoy está oculta, junto al conmutador «CX | Ruta»).
Ajustes no forma parte de `Routes.MAIN_TABS` ni de la barra inferior y presenta
navegación de regreso explícita.

### Reglas de filtros

- **Nivel de carretera** (`uciCategory`): WorldTour = 1.UWT, 2.UWT, 1.WWT,
  2.WWT; Profesional = 1.Pro, 2.Pro, 1.1 y 2.1; Campeonatos = WC, CC y CN
  (sub23 incluidas), desde el 2026-12-02 (Android `771`, iOS `1615`);
  .2 = 1.2, 2.2, 1.2U, 2.2U y la lista cerrada 1.Ncup, 2.Ncup, 1.NE y 2.NE.
  Una clase fuera de las cuatro listas no tiene nivel: solo se ve con el grupo
  entero marcado. Ampliar la lista de .2 es una decisión de Dani.
- **Género:** `gender` masculino o femenino; una carrera sin género y los
  relevos mixtos de WC/CC cuentan en los dos.
- **Ciclocross:** Big = CM, CDM, CC y las pruebas de los torneos Copa del
  Mundo, Superprestige, X2O y HG Cross (antes Exact Cross); Nacional = `NAC`;
  UCI = el resto (C1, C2 y CN de cualquier país, también las pruebas UCI en
  España). En un torneo no se filtra.
- **Solo Femenino marcado:** nombres sin sufijo femenino y sin ♀
  (`needsFemaleMark`/`cleanFeminineName` con `femaleMarkCat` en la web;
  `femaleOnly` en las apps).
- **Auto-navegación:** con o sin filtros (desde la 5.2.5). Se ejecuta al final de `loadDay()` directamente. Al cambiar el filtro con el día ya cargado, iOS la dispara desde `onChange(of: viewModel.filter)` solo si hay items y la carga terminó; Android, desde `skipDayEmptiedByFilter`.
- **`nextDayWithRaces`:** recalcular al cambiar filtros. Flechas prev/next escanean 180 días; fallback ±1 día si `allRaces` no cargado.
- Las CN de la ventana de la página de Campeonatos no se listan sueltas en Mes y Temporada (fila sintética), con o sin filtros. La fila sintética se muestra con «Campeonatos» marcado.

### Memoria de los filtros

La selección se recuerda por disciplina; carretera la comparten Hoy, Mes y
Temporada. Web `localStorage` `cc_road_filters_2` y `cc_cx_filters` (JSON por
grupo; sin clave con todo marcado); iOS `UserDefaults` `road_race_filters` y
`cx_race_filters` (JSON); Android DataStore `road_race_filters` y
`cx_race_filters` (formato del widget, `class:wt,champ;gender:female` y
`level:big`). Una selección de carretera anterior a «Campeonatos» (`cc_road_filters`,
`levels` en el JSON de iOS y `level:` en Android) se convierte al leerla: con
Profesional marcado se añade Campeonatos. La
chincheta de la 5.2.3 (`cc_default_filter`/`defaultFilter`/`default_filter` y
sus equivalentes de CX) se convierte una vez y se retira: WT → WorldTour +
Masculino; WWT → WorldTour + Femenino; Pro → WorldTour + Profesional + Campeonatos; Masc →
WorldTour + Profesional + Campeonatos + Masculino; Fem → Femenino; CX Big → Big; CX Pro →
Big + UCI; España → Nacional. Fichajes recuerda también los suyos
(`cc_transfer_filters` en la web, `transfer_filters` en las apps).

### Auto-recarga al recuperar conectividad

- **iOS:** `.onChange(of: network.isOnline)` → `loadDay(refresh: true)` si `isFromCache || isUncachedOffline || error != nil`.
- **Android:** `LaunchedEffect` colecta `NetworkMonitor.online(context)`; flag `wasOffline`; `vm.refresh()` si `error != null || data == null`.
- **Pull-to-refresh en todos los estados.** iOS: `ScrollView.refreshable` con `minHeight: 320` en estados vacíos.

## Vista Hoy de Ciclocross

Desde 2026-10-08 (apps 5.0.15) la agenda general de Ciclocross es una vista
Hoy con la navegación de carretera; la agenda mensual se retiró. Filtros CX:
Big, UCI y Nacional, combinables y recordados (ver «Memoria de los
filtros»). Rango: temporada CX del día civil (1 de agosto – fin
de febrero); hoy fuera de rango se acota al extremo. Tira de siete días
desplazada en los extremos; flechas y deslizamiento al día con carreras del
filtro o al contiguo, deshabilitados en los extremos. Apertura en el próximo
día con carreras del filtro; después, avance automático desde un día sin
carreras que pasen el filtro (desde la 5.2.5 y la web de 2026-11-20, con o sin
filtros; antes solo con todos marcados). Pruebas de la temporada cargadas una vez; filtro y día en
memoria. La página de torneo conserva la lista de temporada. Las destacadas
(`cx_race_featured`) de la primera pintura desde caché salen de la última
lectura del repositorio (sesión o caché local, `cachedFeaturedRaceIds`), de
modo que la vuelta desde «Ruta» y la apertura no recolocan la lista al
responder la red.

Orden del día (web y apps desde la 5.1.2), con las opciones y la posición de
Hoy de carretera: «Ordenar» al final de la fila de la fecha, a la derecha. En memoria, sin
persistir. Categoría: orden de la agenda, con las destacadas primero. Hora TV:
primero las pruebas con hora de TV (la primera emisión del día de la región
con URL válida que aplica a una categoría no cancelada), por esa hora; después
las de TV sin hora y al final las de sin TV y las canceladas. Hora de meta:
fin estimado de la última manga del día (salida más duración reglamentaria
verificada o 60 min), por esa hora; sin hora y canceladas, al final. En Hora
TV y Hora de meta, los empates siguen el orden canónico sin destacadas. Las
tarjetas no cambian con el orden. Lógica: web `cxSortDayRaces`
(`js/cx/presentation.js`), iOS `CyclocrossPresentation.agendaRaces`, Android
`CxPresentation.agendaRaces`.

Web: cada cambio de día muestra la carga y relee el mes del día de destino.

### Ciclocross en lugar de Hoy fuera de la temporada de carretera

- **Web:** desde el día siguiente al último de la temporada de carretera
  (`js/services/today-season.js`: desde el día siguiente a la Chrono des Nations, el tercer domingo de octubre, hasta el domingo anterior al primer lunes del año siguiente; desde 2026) `/` y
  `/en/` sin `?date=` pintan Ciclocross en la misma URL sin tocar título,
  canonical ni texto estático (`js/home.js`). El menú tiene cuatro destinos:
  Hoy (a `/`, activo en `/`, en `/?date=` y en las páginas de Ciclocross),
  Resultados, Fichajes y Calendario; el destino Ciclocross no aparece.
  `?date=` abre siempre Hoy de carretera, sin límite de navegación; en ese
  periodo conserva `?date=` también en el día actual, salvo con Carretera
  fijada (ver «Chincheta de Carretera» abajo).
- **Apps (5.0.15; rótulo Hoy desde la 5.1.2):** `RoadTodayAvailability` saca
  Hoy de carretera de la barra desde el día siguiente a la Chrono des Nations hasta el domingo anterior al primer lunes del año (regla anual, sin ediciones; mismo periodo en la web). Pestañas Hoy,
  Resultados, Fichajes y Calendario: la primera es la pestaña Ciclocross
  (`cyclocrossTab`, ruta `CYCLOCROSS`) rotulada Hoy con el icono de Hoy, y es
  la inicial. Los enlaces a Hoy van a la pestaña inicial vigente, los destinos
  de carretera siguen accesibles por deep link y Ajustes pasa a la cabecera
  de Ciclocross.
- **Conmutador «CX | Ruta» (web y apps 5.1.2):** en ese mismo periodo, la
  vista Hoy de Ciclocross y la de carretera llevan un conmutador de dos
  opciones («CX | Road» en inglés). Apps: control segmentado nativo
  (`Picker` segmentado en iOS; `SegmentedButton` con `ccSegmentedColors` en
  Android) a la izquierda de Ajustes; la firma de la cabecera queda en solo
  los símbolos, porque firma, conmutador y Ajustes no caben juntos en 393 pt
  o 411 dp. La pestaña Ciclocross alterna su agenda con Hoy de carretera en la
  misma pila y conserva la elección solo durante la sesión (Android: Atrás
  desde Ruta vuelve a CX). Web: al final de la franja de filtros, con la
  opción activa en el estilo del chip activo y «Ciclocross | Carretera» desde
  601 px; enlaza a `/` (o `/en/`) y a `/?date=<hoy>`. Hoy de carretera no
  limita la navegación en ninguna plataforma. Componentes:
  `HomeDisciplineSwitch` (iOS `HeaderBrandView.swift`, Android
  `HeaderBrand.kt`) y `js/components/discipline-switch.js`.
- **Cintillo común (apps 5.1.2):** con el conmutador, CX y Ruta muestran el
  mismo cintillo (entradas `cx` y después `road`), que se carga una vez y no
  se recrea al alternar: solo cambian fechas, filtros y carreras. iOS:
  `ContentView.cyclocrossRoot` lo aloja sobre `CyclocrossView` y `TodayView`,
  que omiten el suyo mientras existe el conmutador. Android: un único
  `HighlightsBannerState` en `AppNavHost` (entradas y página del carrusel)
  para `CyclocrossScreen` y `TodayScreen`. La web navega entre páginas y
  vuelve a cargarlo.
- **Chincheta de Carretera (solo web, desde 2026-10-23):** la opción
  Carretera de los conmutadores de Hoy y de Resultados lleva la chincheta de
  los filtros (`.tcat-pin`): en contorno cuando está activa y llena cuando
  está fijada. Es una sola preferencia por navegador (`cc_default_discipline`
  en localStorage; `roadPinned`/`setRoadPinned` y `cyclocrossLanding` en
  `js/services/today-season.js`). Fijada, `/` y `/en/` sin `?date=` abren Hoy
  de carretera (el día actual pierde `?date=`), CX enlaza a `/ciclocross/`
  (o `/en/cyclocross/`), Ruta a `/` y Resultados abre en Carretera; en la
  agenda de Ciclocross la chincheta llena solo indica el estado, dentro del
  enlace a Ruta. Menú, cintillo y Temporada no cambian. Hasta 600 px el icono
  mide 12 px y las opciones llevan 0,6 rem de relleno lateral para que
  conmutador, «Categoría» y «Ordenar» quepan en una fila desde 375 px.
  Código: `disciplineSwitchHtml`, `roadPinButtonHtml` y
  `mountDisciplineSwitch` (`js/components/discipline-switch.js`),
  `syncDayUrl` (`js/app.js`), `js/home.js`, `js/page-loading.js` y
  `viewSwitchHtml` (`js/resultados-feed.js`).
- **Resultados:** en esos mismos periodos, Ciclocross, Carretera, Victorias y
  Ránking UCI con Ciclocross por defecto (web `feedViews`, iOS
  `ResultsFeedTabs`, Android `ResultsSections`). Desde el primer lunes de enero hasta el domingo
  anterior al primer lunes de marzo, y desde el tercer lunes de agosto hasta la
  Chrono des Nations, Carretera, Ciclocross, Victorias y Ránking UCI con
  Carretera por defecto (decisión de Dani, 2026-12-07). En la web forman todo
  el año un conmutador con el estilo del de Hoy («CX | Ruta | Victorias |
  Ránking» hasta 600 px), y con ese mismo estilo van debajo los selectores de
  Victorias y del Ránking UCI.
- **Victorias (decisión de Dani, 2026-12-24):** corredores y equipos, en
  masculino y femenino, por número de victorias: generales finales, etapas
  (desde que se carga su clasificación, sin esperar a la general) y pruebas de
  un día. No cuentan las clasificaciones complementarias ni los campeonatos
  sub23. Abre en la temporada en curso y da acceso a la anterior. Comparte con
  Hoy y Calendario el filtro de nivel; sin filtro cuenta todo. A igual número
  comparten puesto. Datos: `season_win_ranking`.
- **Ránking UCI:** «Anual | Trienio», cada uno en masculino y femenino. El
  trienio es uno solo y no lleva años en el título (decisión de Dani,
  2026-12-24); marca el corte de las licencias WorldTour. Cálculo en
  `docs/runbooks/results-vps.md`.
- **Barra de cinco destinos todo el año (5.2.0, D1 de
  `docs/plans/videos-5-2.md`, confirmada por Dani el 2026-11-11):** Hoy ·
  Resultados · Vídeos · Fichajes · Calendario. Ciclocross queda dentro de Hoy
  con el conmutador «CX | Ruta»; el destino Ciclocross no vuelve a la barra. Apps: iOS `RoadTodayAvailability.tabs` (Vídeos es el valor 7) y
  la pestaña Hoy es `cyclocrossTab`; Android `Routes.MAIN_TABS` y
  `Routes.HOME` (`CYCLOCROSS`). Los enlaces `today` y `cyclocross` abren la
  pestaña Hoy en Ruta y en CX. Web: `PRIMARY_NAV_ITEMS` (`js/header-html.js`).
- **Desde el primer lunes del año hasta la Chrono des Nations** (la primera vez, el 4 de enero de 2027), la disciplina inicial pasa a Ruta: Hoy abre
  en carretera (apps: `RoadTodayAvailability.isVisible`) y Resultados y Vídeos
  en Carretera, con Ciclocross detrás. Sustituye, en lo relativo a la pestaña
  Ciclocross, la vuelta a la configuración del 17-18 de octubre de 2026.
- **Sin Ciclocross del primer lunes de marzo al domingo anterior al tercer
  lunes de agosto** (decisión de Dani, 2026-12-07; en 2027, del 1-3 al 15-8):
  Hoy muestra solo Hoy de carretera, sin conmutador «CX | Ruta»; Resultados,
  Últimos resultados, Victorias y Ránking UCI; Vídeos, Carretera sin conmutador. La web
  conserva `/ciclocross/` y `/resultados/ciclocross/` por URL. Regla anual:
  web `cyclocrossAvailable` (`js/services/today-season.js`), apps
  `RoadTodayAvailability.isCyclocrossAvailable`; se reevalúa al volver a
  primer plano (apps) y al cambiar de día (Vídeos web y publicador).
- **Icono de las apps (5.2.2, adelantado desde enero de 2027):** el icono
  Original vuelve al azul y Tierra seca queda como «Ciclocross», elegible por
  cualquier usuario en Ajustes. La vista por días de Ciclocross sigue
  sustituyendo a la agenda mensual.

Tarjeta CX de altura única en Hoy y Torneos: la fila de estado reserva el alto
de la copa, la variante sin horarios reserva caja y estado, y nombre y línea
secundaria ocupan una línea con puntos suspensivos (la sede se recorta antes
que el torneo).

Fila de badges de la tarjeta CX, tras la clase y como en Hoy de carretera: TV
con la hora de la primera emisión del día visible en la región del usuario y,
desde su inicio, «En directo» hasta que concluyen todas las categorías del día;
enlaza a la primera emisión y, al alcanzarse la hora de otra posterior de una
categoría aún en directo, a la última iniciada. «Dorsales», en la misma línea,
lleva a la primera categoría del día con lista cargada sin resultados ni
cancelación (`cxAgendaBroadcast`, `cxAgendaStartlistCategory`). Web desde el
2026-10-10 (criterio de TV del 2026-10-11); apps en 5.1.

| Plataforma | Lógica | Vista |
|---|---|---|
| Web | `js/cx/today.js`, `js/components/day-swipe.js` | `js/ciclocross.js` |
| iOS | `CyclocrossLogic`, `CyclocrossAgendaModel` | `Views/Cyclocross/CyclocrossView.swift` |
| Android | `util/CyclocrossLogic.kt`, `CyclocrossAgendaState.kt` | `ui/cyclocross/CyclocrossScreen.kt` |

## Pull-to-refresh en jornadas

Re-descarga sin togglear `isLoading`. Éxito → háptico `.success`.

**Sin red → modal antes del spinner:**
- Offline ON + en rango → "Sin conexión".
- Offline ON + fuera de rango → "Jornada fuera de rango".
- Offline OFF → "Sin conexión" + CTA "Activar modo sin conexión".

| Plataforma | API | Método |
|---|---|---|
| iOS | `.refreshable { … }` en el contenedor de `StageDetailView` (no en el `ScrollView` interno) | `StageDetailViewModel.refresh(raceDayId:)` |
| Android | `PullToRefreshBox` (`@OptIn(ExperimentalMaterial3Api::class)`) envolviendo `LazyColumn` | `loadStageData(app, stageId, raceId)` |

## Vista Temporada — Mes "Todos" + colapso por país

- Subvista inicial de Calendario: sin subvista guardada abre Temporada (desde
  el 2026-10-21; antes, Mes); después, la última elegida (iOS
  `calendar_subview` en `CalendarTabView`, Android
  `AppPreferences.calendarSubview`, web `cc-cal-subview` en
  `resolveInitialSubview` de `js/calendario.js`). Las apps lo aplican en ancho
  compacto (la maqueta ancha muestra ambas). Los enlaces que piden Mes
  (`?vista=mes`, `?mes=AAAA-MM`, `mes.html`) siguen abriendo Mes.
- Píldora "Todos" siempre primera (`month = 0` como sentinel).
- Por defecto: mes en curso (año actual) o primer mes real disponible (otros años).
- **Colapso automático:** país activo + carreras filtradas < 5 → solo "Todos". Sin país → nunca colapsar.
- **Challenges** (`challenge_groups`): sus pruebas visibles (al menos dos) forman una sola fila en el mes de la primera prueba. Web y apps despliegan las pruebas bajo la fila al pulsarla (apps desde la 5.0.11, `SeasonChallengeLogic` en iOS y Android; web en `renderChallengeGroup` de `js/temporada.js`, estado en `expandedChallenges`). La fila ya no enlaza a `/competicion.html?challenge=<slug>`; esa página sigue existiendo pero Temporada no la enlaza.
- **CN sin hueco de logo:** las filas `CN` de Calendario no reservan el hueco del logo (`.t-race--no-logo` en la web, `showLogo` en `SeasonRowLayout` de las apps). Las demás lo conservan.
- **Campeonatos agrupados:** las pruebas `CC` y `WC` de un campeonato, las que llevan «Panamericano» o «Juegos» en el nombre y las `CN` fuera de la ventana de la página de Campeonatos (`queryStart`–`queryEnd`, sin el año) forman la misma fila desplegable (desde la 5.1.7). No están en `challenge_groups`: se deducen del nombre sin la prueba (`_buildChampionshipGroups` en `js/temporada.js`, `SeasonChallengeLogic.championshipGroups` en iOS y Android). Un país con pruebas a ambos lados de la ventana forma un grupo por cada lado. Bajo la fila, cada prueba muestra solo su nombre, con el género concordado con la modalidad («CRI femenina»); en los datos y en el resto de vistas sigue «femenino». Las `CN` de la ventana siguen en la fila «Campeonatos Nacionales». Mes no agrupa: web y apps listan por día las `CN` de fuera de la ventana (`isOnChampionshipsPage` en la web, `isOnChampionshipsScreen` en las apps) y las de dentro quedan para la fila sintética de la semana de Campeonatos.

| Plataforma | ViewModel | Vista |
|---|---|---|
| iOS | `SeasonViewModel.swift` — `racesByMonth`, `shouldCollapseToAll` | `SeasonView.swift` — `bestMonthIndex()`, `syncMonthIndex()` |
| Android | estado local en `SeasonScreen` | `SeasonScreen.kt` — `bestPageIndex()` |

## Menú de la web con Equipos y Calendario desde la fecha (6.0, 2026-12-20)

- Escritorio y tableta: Hoy · Próximas · Resultados · Equipos · Vídeos · Calendario. Barra inferior de móvil (hasta 760 px):
  Hoy · Próximas · Resultados · Equipos · Vídeos, como las apps. `PRIMARY_NAV_ITEMS` y `NAV_DESKTOP_ONLY = {calendar}` en
  `js/header-html.js`; `css/app.css` oculta `.primary-nav__main--desktop` hasta 760 px.
- La fecha de la franja de Hoy y Próximas de carretera (todos los anchos) es un enlace a Calendario: icono de calendario, fecha
  y flecha, `aria-label` «Abrir calendario» / «Open calendar» (`agendaDateLinkHtml` y `paintAgendaDate` en `js/shared/agenda-date.js`).
  Abre Mes en el mes de la fecha (`/calendario/?vista=mes&mes=AAAA-MM`, `/en/calendar/?view=month&month=AAAA-MM`;
  en Hoy sigue al día elegido); en ciclocross la fecha es texto (`agendaDateTextHtml`), porque Calendario es solo de carretera. Próximas no
  tenía fecha en la web: lleva la de hoy, como las apps. La pintan `js/app.js`, `js/ciclocross.js`, `js/proximas.js` y, en
  lo publicado, `familia-hoy.mjs`, `familia-portada.mjs` y `familia-proximas.mjs`.
- En Calendario y Fichajes, hasta 600 px ningún destino de la barra está activo: ambas llevan flecha de volver
  (`back-btn--movil`, que `headerHtml` pone sola si la
  sección activa está en `BACK_MOVIL`); desde 761 px es el hueco invisible de siempre. Va a la página de origen si es del
  sitio y, si no, a la portada: `volverMovil` (`tools/publicacion/cliente/volver.js`) en lo publicado, que descarta las
  páginas cuya flecha lleva a la sección (fichas de Equipos, jornadas en Calendario), y `js/header.js` en el resto. Con la
  flecha, las acciones de la cabecera se estrechan (como por debajo de 360 px) para caber en una fila desde 360 px.

## Próximas y rutas de Hoy (web, desde 2026-12-09)

Rutas: Próximas en `/`, `/ciclocross/` y `/carretera/` (SEO de cada disciplina) y en `/proximas/`, `/proximas/ciclocross/` y
`/proximas/carretera/` (SEO propio; permanentes); solo `/` lleva el SEO de la home (EN `/en/`, `/en/cyclocross/`, `/en/road/`, `/en/upcoming/`,
`/en/upcoming/cyclocross/`, `/en/upcoming/road/`). El cintillo va entre la cabecera y la barra, como en Hoy; Hoy en `/hoy/` (la disciplina de la temporada), `/hoy/ciclocross/` y `/hoy/carretera/` (EN
`/en/today/…`). El menú tuvo cinco destinos (Hoy · Próximas · Resultados · Vídeos · Calendario, como las apps desde 2026-12-12, hasta la 6.0: ver arriba; Fichajes solo en el pie y el cintillo; `PRIMARY_NAV_ITEMS` y `FOOTER_SECTION_ITEMS` en `js/header-html.js`), también en la barra inferior móvil, con Hoy siempre resaltado. Entre Próximas y Hoy hay un botón de vista
(`viewLinkHtml` en `js/components/discipline-switch.js`; la burbuja de primera visita se retiró en la web). El conmutador de disciplina conserva la vista: `disciplineSwitchHtml(…, 'hoy'|'proximas')`.
Chincheta en Próximas (web): `/` y `/proximas/` se publican en Ciclocross durante la temporada; `familia-proximas.mjs` les añade un script en el `<head>` que, con `cc_default_discipline=road`, redirige a `/carretera/` (`/en/road/`) antes de pintar. Android e iOS la leen al arrancar (`showsRoadToday`).

Cambio de enero: se automatiza con la fecha de las apps. Desde el primer lunes de 2027 (4-1-2027,
`homeIsToday` en `js/services/today-season.js`) `/` y `/en/` pasan a ser Hoy de carretera (`familia-hoy.mjs` los publica y
`familia-proximas.mjs` deja de pintar `prox-home`; `/proximas/` sigue existiendo) y las plantillas base `index.html` y
`en/index.html` redirigen a `/hoy/carretera/` y `/en/today/road/` si se sirven. `CC_PORTADA=hoy` sigue forzándolo antes de la fecha.
El conmutador CX / Ruta pone delante la disciplina inicial («CX | Ruta» hasta el primer lunes del año, «Ruta | CX» desde
entonces: `cyclocrossHome` en `disciplineSwitchHtml`). La web ya no tiene botón Hoy / Próximas ni burbuja de presentación.

Apps: barra de cinco destinos, desde la 6.0 Hoy · Próximas · Resultados · Equipos · Vídeos (en la 5.6, Vídeos ·
Calendario al final; ahora Calendario se abre desde la fecha de Hoy y Próximas). Fichajes, fuera de la barra, se
abre desde el cintillo y los enlaces sobre la pila de Hoy o de Próximas. Próximas es la pestaña inicial hasta el primer
lunes de 2027 (4-1-2027) y Hoy desde entonces (`RoadTodayAvailability.isUpcomingDefault`, iOS y Android). Próximas y Hoy
comparten el conmutador «CX | Ruta» con chincheta en Ruta (`default_discipline` en `UserDefaults` / `AppPreferences`),
el cintillo editorial común y los menús de filtros. El conmutador de Hoy, Próximas y Vídeos pone delante la disciplina
inicial («Ruta | CX» desde el primer lunes del año). Sin botón «Hoy» / «Próximas» ni burbuja de presentación. Enlaces
profundos: `calendariociclismo://tab/upcoming` (`/cx`, `/road`) y las rutas web `/proximas/`. En Android, con el móvil
en horizontal, la navegación va en el carril lateral.

Materiales de Próximas: el botón lleva a lo que anuncia, no a una ficha genérica. En ciclocross, Libro de ruta abre
el PDF y Mapa la imagen; Horarios y TV van al programa. En carretera, TV, Recorrido y Perfil de una prueba por etapas
abren la jornada con ese material (la siguiente desde hoy o, si ya pasó, la última) y TV y Perfil hacen scroll a su
panel (`#tv`, `#pfeProfile`; en la web de ciclocross, `#cx-schedule`, `#cx-map` y `#cx-tv`).
