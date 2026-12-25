# Buscador

Popup de la cabecera de la web desde el 2026-12-13 y hoja de las apps (5.6.1). El buscador nativo en pestaña se archivó en la 4.0 (`archive/buscador-apps-2026/`) y no se restaura.

## Qué entra

Solo entra lo que tiene página a la que ir. Las canceladas y las `isNoClickable` no están en el índice; las carreras sin jornadas publicadas, tampoco, salvo las que tienen lista de inscritos.

- Carretera sin jornadas publicadas (2026-12-20, decisión de Dani): entra si `startlistImportedAt` no es nulo (y no está cancelada ni es `isNoClickable`). Una sola entrada de carrera, buscable por el nombre, con las fechas de la carrera. Abre su lista de inscritos (`/inscritos/<slug>/`, `/en/startlist/<slugEn>/`; en las apps, la pantalla de inscritos de la carrera). Bajo el nombre, tras fechas y categoría: «Lista provisional de inscritos» / «Provisional startlist» si `startlistProvisional`; si no, «Inscritos» / «Startlist». Mismo orden que el resto de carreras. Web: `buildRoadIndex` (`startlist`) y `rowOf` de `js/buscador.js`.

- Carretera por etapas: la competición, si tiene jornadas publicadas. Cada jornada de etapa con perfil visible o documentos, buscable por salida y llegada.
- Carretera de un día: su jornada, si tiene perfil visible o documentos (la misma regla de enlace de Temporada). Las de solo datos mínimos sin perfil ni documentos entran solo si tienen `startlistImportedAt` (y no están canceladas), y abren su lista de inscritos como las placeholder.
- Ciclocross: las pruebas publicadas y no canceladas, también entre el 1-3 y el 15-8 (Hoy y Resultados lo ocultan; el buscador no). En inglés no entran las de clase NAC (`cxIsHidden`).
- Equipos: los de las cuatro divisiones del mercado (WT, PT, WWT, PRW), con su vista en Equipos (`hasTeamView`). Coincide también el nombre de la temporada anterior.
- Corredores: los de las plantillas de esas cuatro divisiones (`season_team_riders(p_season)`), buscando por nombre o equipo y abriendo su ficha (`/corredores/<id>/`, `/en/riders/<id>/`).

## Años y relevancia

El índice carga el año civil anterior, el actual y el siguiente. No hay corte por año: el orden separa 2026 de 2027.

1. Coincidencia de texto: empieza por lo tecleado (4), todas las palabras empiezan palabras del nombre (3), coincide salida, llegada, sede, torneo o nombre anterior (2).
2. A igual coincidencia: equipos; después lo en curso o por venir, del más cercano al más lejano; después lo disputado, del más reciente al más antiguo.
3. Nivel (`categoryRank`, `cxClassRank`, orden de divisiones).

Máximo 24 resultados. Con la coincidencia en lo secundario de una prueba de un día, la fila muestra salida y llegada.

## Datos y caché

Una lectura de `races`, `race_days`, `cx_races` y `team_seasons`, paginada. Se guarda el índice ya filtrado (unos cientos de KB) en `local-cache.js` con la clave `buscador:<año>`; una copia de menos de 15 minutos no vuelve a la red. Sin red, se usa la copia aunque esté caducada.

## Cabecera

La lupa va sola, sin rótulo, antes de Apps. Las fichas en móvil ocultan `header-actions` (barra superior propia): ahí solo funcionan los atajos de teclado. Las páginas del publicador cablean el buscador en sus islas, no en `js/header.js`.

## Apps

Mismas reglas que la web, con dos diferencias:

- Carreras de un día: entran las que tienen una jornada publicada, aunque no tengan perfil ni documentos, porque las apps abren su pantalla de jornada (la web las abre en un modal de datos y por eso las deja fuera). Las jornadas de etapa buscables son todas las no descanso ni canceladas.
- Las apps no usan `slug`: el destino es el identificador (`Routes.race`, `Routes.stage`, `Routes.cxRace`, `Routes.transfersTeam` en Android; `.race`, `.stage`, `.cxRace`, `.team` en iOS).

Código y orden idénticos en las tres plataformas (`SearchLogic.kt`, `SearchLogic.swift`, `js/services/search-index.js`): al cambiar una regla de coincidencia u orden, cambiarla en las tres. La hoja ocupa la pantalla; la lupa va a la izquierda del tema en Hoy, Próximas y Ciclocross y en la barra superior en Resultados, Vídeos y Calendario. En iOS un resultado se abre en la pila de Hoy o Próximas si es la pestaña activa; en la de Resultados, solo si tiene resultados publicados (`searchResultHasResults`, con los gates de sus fichas). Android, igual desde Resultados (`hasResults` de `SearchSheet`; sin resultados cambia a Hoy) y en la pestaña activa en el resto. En el resto de casos, también desde Vídeos y Calendario, se abre como un enlace profundo (pila de Hoy, rehecha por `resetCxStack`). La lectura se guarda 15 minutos en memoria (`searchSource`).
