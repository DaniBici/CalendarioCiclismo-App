# Buscador

Popup de la cabecera de la web desde el 2026-12-13 y hoja de las apps (5.6.1). El buscador nativo en pestaña se archivó en la 4.0 (`archive/buscador-apps-2026/`) y no se restaura.

## Qué entra

Solo entra lo que tiene página a la que ir. Las carreras sin jornadas publicadas, las canceladas y las `isNoClickable` no están en el índice.

- Carretera por etapas: la competición, si tiene jornadas publicadas. Cada jornada de etapa con perfil visible o documentos, buscable por salida y llegada.
- Carretera de un día: su jornada, si tiene perfil visible o documentos (la misma regla de enlace de Temporada). Las de solo datos externos, que Temporada abre en un modal, no entran.
- Ciclocross: las pruebas publicadas y no canceladas, también entre el 1-3 y el 15-8 (Hoy y Resultados lo ocultan; el buscador no). En inglés no entran las de clase NAC (`cxIsHidden`).
- Equipos: los de las cuatro divisiones del mercado (WT, PT, WWT, PRW), con su vista en Fichajes (`hasTeamView`). Coincide también el nombre de la temporada anterior.
- Corredores: no, porque no tienen ficha pública.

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

Código y orden idénticos en las tres plataformas (`SearchLogic.kt`, `SearchLogic.swift`, `js/services/search-index.js`): al cambiar una regla de coincidencia u orden, cambiarla en las tres. La hoja ocupa la pantalla; la lupa va a la izquierda del tema en Hoy, Próximas y Ciclocross y en la barra superior en Resultados, Vídeos y Calendario. En iOS un resultado se abre en la pila de Hoy o de Próximas si es la pestaña activa y, desde las demás, como un enlace profundo (pila de Hoy). La lectura se guarda 15 minutos en memoria (`searchSource`).
