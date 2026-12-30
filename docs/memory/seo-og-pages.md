# SEO, páginas pre-renderizadas y web estática

## Hosting y limitaciones

**GitHub Pages** (despliega desde `main`, `.nojekyll` activo). Cloudflare solo aporta DNS. `_redirects` no se procesa. Las únicas formas de entregar contenido para una URL: (a) fichero estático en esa ruta, o (b) `404.html` con JS que redirige.

## Arquitectura hidratada

Los `index.html` pre-generados son SPAs standalone (sin redirect). Cargan los mismos scripts que `jornada.html`/`competicion.html`/etc. con rutas absolutas (`/js/...`, `/css/app.css`), y la SPA se activa sobre el contenido pre-renderizado.

**Fallback en `404.html`:** script al inicio del `<head>` detecta rutas limpias en `location.pathname` y redirige al SPA correspondiente antes de pintar nada. Cuando el `index.html` existe, GitHub Pages lo sirve directamente y el 404 no se toca. Rutas cubiertas:

| Patrón | Redirige a |
|---|---|
| `/perfil/{slug}/` | `/perfil.html?id={slug}` |
| `/orden-salida/{slug}/` | `/orden-salida.html?slug={slug}` |
| `/en/start-order/{slug}/` | `/en/start-order/?slug={slug}` |
| `/en/stage/{slug}/` | `/en/stage/?slug={slug}` |
| `/en/race/{slug}/` | `/en/race/?slug={slug}` |
| `/en/startlist/{slug}/` | `/en/startlist/?slug={slug}` |

Esto es clave para contenido recién creado: la página estática la genera `build-site.yml`, así que puede existir una ventana breve tras la primera publicación en la que el `index.html` aún no existe. El fallback hace que la URL limpia funcione al instante (el SPA carga en vivo desde Supabase) en lugar de quedarse en el 404.

**Regeneración solo en la creación inicial:** el publicador del VPS crea la página de una jornada nueva (desde el 2026-11-06; antes lo pedía el panel con `admin_mark_web_pages_dirty()`). La migración `20260814162106_stop_regenerating_published_race_days.sql` retira los triggers históricos de `start_order_entries` y `startOrderImportedAt`. Una jornada cuya página ya existe no se regenera por cambios de orden de salida, resultados, TV, assets o contenido editorial: la SPA los lee en vivo desde Supabase.

**Defensa en og-pages.yml:** `git add competicion/ jornada/ inscritos/ perfil/` aborta con `bash -eo pipefail` si alguna ruta no existe. Por eso `os.makedirs("perfil", exist_ok=True)` se ejecuta antes del bucle.

## Jornadas con contenido generado en el build (2026-10-21)

Plan: `docs/plans/fase-3-jornadas-estaticas.md`. Operación (interruptor
`PRERENDER_JORNADAS`, validación, paridad local): «Prerender de jornadas» en
`docs/runbooks/pages-build-selectivo.md`. Presupuesto del job y fases del
resto de páginas: `docs/plans/contenido-generado-build.md`.

- `gen_og_pages.py` sigue generando la página completa (`<head>` con título,
  descripción, canonical, hreflang y JSON-LD; `.static-prerender` en `<main>`).
  Con el interruptor activo, `tools/site/prerender-jornadas.mjs` sustituye en
  `_site` el interior de `<main id="jornadaContent">` por `jornadaHtml()` y la
  cabecera vacía por `headerHtml()`, con el mismo código que el navegador
  importado en Node. Desde el 2026-12-11 `page-loading.js` ya no exige el
  marcador: sin él, muestra la pantalla de carga si la navegación supera 400 ms
  y el navegador aún no ha pintado contenido. En el VPS, ninguna página que
  publica el publicador lleva marcador; el módulo entra por su isla
  (`tools/publicacion/cliente/comun.js`, más `isla-resultados` e
  `isla-calendario`), así que la capa no tapa una página publicada ya pintada
  y, si se monta, se retira al terminar el HTML y sus fuentes, sin esperar a
  las imágenes (ver `docs/plans/publicacion-por-pagina.md`).
- El navegador conserva el DOM generado si su propio HTML tiene la misma
  huella (`data-prerendered`, FNV-1a de `js/html-fingerprint.js`); si no, lo
  repinta como antes. La cabecera escrita se conserva siempre (`js/header.js`).
- ES se pinta con `TZ=Europe/Madrid` y región de España, el caso de un
  visitante peninsular. EN, en `Etc/GMT`, sin región y con «GMT» escrito junto a
  las horas. El navegador solo lleva esa etiqueta en EN y en una zona sin
  desplazamiento en todo el año (`visitorTimeZoneLabel()` de
  `js/jornada-html.js`): en `Etc/GMT` o `UTC` conserva el DOM; en el resto de
  zonas repinta con las horas y la región del visitante, sin etiqueta.
- Frescura: la del build (cada push y 05:00 UTC). Un lector sin JS puede ver
  datos de hasta ~24 h; con JS, `render()` repinta si la huella no coincide.
- **Regla de marcado:** el HTML de `jornadaHtml()`, `stageProfileHtml()`,
  `headerHtml()` y sus dependencias no puede depender del dispositivo, del ancho
  de pantalla, de `localStorage` ni del momento de carga, y las fechas y
  decimales salen de tablas fijas (sección «Fechas en SEO»). Lo interactivo se
  monta después sobre el DOM (`mountStageProfile`, embebidos de TV, visor de
  documentos por manejador delegado). Las listas que llegan de la base de
  datos se piden ordenadas por `id` en el navegador y en el build. Si el
  marcado diverge, la huella no coincide y se pierde el beneficio sin error
  visible: la comprobación de paridad local
  (`tools/site/check-prerender-parity.mjs`) es obligatoria antes de integrar
  cambios en ese código.

## Inscritos con contenido generado en el build (2026-10-21)

Origen: prioridad 1 de `docs/informes/estudio-prerender-paginas-20261021.md`.
Operación (interruptor `PRERENDER_INSCRITOS`, ámbito, validación, paridad):
«Prerender de inscritos» en `docs/runbooks/pages-build-selectivo.md`.

- Mismo esquema que las jornadas: `tools/site/prerender-inscritos.mjs`
  sustituye el interior de `<main id="inscritosContent">` (EN
  `startlistContent`) por `inscritosHtml()` (`js/inscritos-html.js`) y la
  cabecera vacía por `headerHtml()`; `js/inscritos.js` conserva el DOM con
  `applyPrerenderedHtml()` si la huella coincide. La carga y la preparación de
  la lista viven en `js/startlist/data.js` (`loadStartlistData()` lee;
  `prepareStartlistData()` prepara sin red y la usa también el build).
- Interruptor `PRERENDER_INSCRITOS` en `all` desde el 2026-10-21 y en
  `listas` (todas las carreras con lista, ES y EN) desde el 2026-10-22.
- Ámbito: carreras con lista y fin en los últimos 7 días o futuras (`es`,
  `all`) o todas (`listas`). Sin hora, zona ni región en el marcado: la huella
  coincide en ES y EN en cualquier zona.
- Datos: del volcado compartido del build (`site_data.py`, solo para el
  ámbito activo) o, sin él, por la API con las mismas consultas.
- La regla de marcado de las jornadas se aplica a `inscritosHtml()` y sus
  dependencias. Los meses abreviados de la cabecera salen de `seoShortMonth()`
  (`js/shared/dates.js`, igual que `toLocaleDateString('es-ES' | 'en-GB', { month:
  'short' })`), también en el PDF. Las filas de corredor llevan la bandera sin
  estilo en línea (tamaño y esquinas en `.startlist-rider__flag img`) y sin
  sangrado: ~260 B por fila (antes 462 B).
- Equipos, corredores, documentos de la jornada de un día y filas de abandono
  se piden con desempate por `id`. Efecto visible: los corredores sin dorsal de
  un mismo equipo salen por `id` (antes, en el orden arbitrario de la base de
  datos).

## Resultados: HTML común con el build (2026-10-22)

Fase 2 de `docs/plans/contenido-generado-build.md`. Integradas las subfases 1
y 2 (navegador) y el prerender (3–5), activado el 2026-10-22
(`PRERENDER_RESULTADOS=es`; plan, fila 2; operación en
`docs/runbooks/pages-build-selectivo.md`, «Prerender de resultados»).

- `js/resultados-html.js` produce sin DOM la página de `/resultados/…`:
  esqueleto (cabecera de carrera, botones, selector de etapas, pestañas,
  panel del perfil vacío) y huecos (estado de la barra, filtro por equipo,
  aviso de publicación, tabla con «m.t.» ya calculado, datos de la jornada).
  `js/resultados.js` conserva lecturas y sondeo; pinta el esqueleto con
  `applyPrerenderedHtml()` y cada hueco con `updateResultsHtml()`
  (`js/results/dom.js`), que conserva el contenido generado con la misma
  huella y, con `data-rows`, añade el resto de filas sin sustituir las
  primeras. Lo demás, y los refrescos, se pinta sobre lo que hay
  (`patchHtml()` de `js/dom-patch.js`, filas con `data-key`).
- La regla de marcado de las jornadas se aplica a `js/resultados-html.js` y
  sus dependencias. La hora de salida de los datos de la jornada depende de la
  zona del visitante y va en su propio hueco; el resto del HTML no depende de
  la zona. Decimales con `fixedDecimal()` (`useGrouping: 'always'` para el
  desnivel).
- Listas con desempate por `id` en el navegador: clasificaciones, jornadas,
  inscritos, equipos de la lista (`startlistTeamsQuery`, también en orden de
  salida), documentos y filas.
- Filas de ~780 B (antes ~1.110): franjas de equipo en un `<span>` con
  variables (`teamStripes`), bandera sin estilo en línea (`.so-flag > img`),
  sin sangrado ni `data-gap` vacío.
- Build: `tools/site/prerender-resultados.mjs` escribe el esqueleto y los
  huecos de las páginas ES cerradas, con la tabla en 20 filas (`data-rows`);
  datos del volcado compartido y caché entre builds en
  `.pages-prerender/resultados`.

## Perfil, mapa y orden de salida con contenido generado en el build (2026-10-22)

Fase 3 de `docs/plans/contenido-generado-build.md`, solo ES. Operación
(interruptor `PRERENDER_AUXILIARES`, validación, paridad): «Prerender de
perfiles, mapas y órdenes de salida» en
`docs/runbooks/pages-build-selectivo.md`.

- `js/perfil-mapa-html.js` (`perfilHtml`, `mapaHtml`) y
  `js/orden-salida-html.js` (`ordenSalidaHtml`) producen sin DOM el contenido
  de `/perfil/`, `/mapa/` y `/orden-salida/`. `js/perfil-pub.js`,
  `js/mapa-pub.js` y `js/orden-salida.js` conservan lecturas, SEO y enlaces
  de la cabecera; pintan con `applyPrerenderedHtml()` y montan después el
  perfil interactivo, el mapa y los filtros. `tools/site/prerender-auxiliares.mjs`
  escribe ese HTML con el núcleo de `prerender-jornadas.mjs`.
- La regla de marcado de las jornadas se aplica a los dos módulos y sus
  dependencias. Las horas (rejilla, horas de paso, conversión del orden de
  salida) van en la zona del visitante: el build ES las pinta en
  `Europe/Madrid` y en otra zona el navegador repinta. Distancias con
  `fixedDecimal()`; horas de la rejilla en `<time datetime>`.
- Perfil y mapa leen las columnas de `PERFIL_DAY_COLUMNS` /
  `MAPA_DAY_COLUMNS` y `STAGE_PAGE_RACE_COLUMNS` (`js/services/races.js`), las
  mismas con las que pinta el build. Etapas hermanas (`sortStagePageSiblings`),
  documentos y filas del orden de salida con desempate por `id`.
- Filas del orden de salida sin sangrado, con la bandera sin estilo en línea
  (`.so-flag > img`) y `loading="lazy"`: una CRI lleva hasta ~190 banderas
  del CDN que, sin diferir, competían con el CSS y el JS (el retraso de LCP
  medido en inscritos).
- `/perfil/` y `/en/profile/` solo existen con `elevationProfile` y sin
  `profileNotViewable`, como en el sitemap y `gen_asset_canonicals.py`
  (corregido el 2026-10-22: el `select` de `gen_og_pages.py` no leía la
  columna y generaba 26 páginas de más con «Perfil no disponible»). Una URL
  retirada pasa por `404.html` a `perfil.html` (`&lang=en` en EN), que muestra
  el aviso. El aviso del prerender (`notice`) queda para una jornada que cambie
  entre el bloque OG y el volcado.

## Fichajes con contenido generado en el build (2026-10-29)

Páginas `/fichajes/` y `/en/transfers/` (fuentes manuales). Operación
(interruptor `PRERENDER_FICHAJES`, datos, validación, paridad): «Prerender de
fichajes» en `docs/runbooks/pages-build-selectivo.md`.

- `js/fichajes-html.js` prepara el mercado (`buildMarket()`, fichas con
  `attachRiders()`) y produce sin DOM la portada: `marketHomeHtml()` con el
  titular, el feed de Fichajes y Renovaciones y los equipos de la división
  inicial (WT). `js/fichajes.js` conserva la vista de equipo y el historial y
  usa la lectura compartida `fetchMarket()` de `js/services/page-snapshots.js`;
  pinta con `applyPrerenderedHtml()` y delega
  los clics de botones y tarjetas en sus contenedores.
  `tools/site/prerender-fichajes.mjs` escribe ese HTML en ES y EN.
- La regla de marcado de las jornadas se aplica a `js/fichajes-html.js` y sus
  dependencias. Fechas del feed con `seoWeekdayDayMonth()`, sin horas: la
  huella no depende de la zona. Bandera de las filas sin estilo en línea
  (`.tr-row__flag > img`) y con `loading="lazy"`; también en la vista de
  equipo.
- El mercado cambia varias veces al día y ningún build lo sigue: el HTML es el
  del último build y, si la huella no coincide, el navegador actualiza con los
  datos vivos solo lo que difiere (`patchHtml()` de `js/dom-patch.js`, filas
  con `data-key`; los movimientos nuevos entran con `slideIn()`; feed de altura
  fija). Con portada generada, el navegador espera a la red en lugar de pintar
  la copia local.
- Bloque estático de las fuentes visible desde el 2026-10-29 (antes recortado
  por CSS): solo queda en la página si el prerender no se ejecuta.

## Equipos y Corredores publicados por el publicador (2026-12-20)

Páginas `/equipos/`, `/equipos/<slug>-<temporada>/`, `/corredores/<id>/` (EN
`/en/teams/`, `/en/teams/<slug>-<temporada>/`, `/en/riders/`), de
`tools/publicacion/familia-equipos.mjs` con los datos de
`tools/publicacion/equipos.mjs`; la isla es `tools/publicacion/cliente/isla-equipos.js`
y la hoja `css/equipos.css`. Desde el 2026-12-25 las páginas de equipo llevan
el año al final (`-2027`) y el sufijo `-we` solo en equipos femeninos que
comparten nombre con un equipo masculino (sin `-me` en los masculinos); sus
títulos, descripciones y JSON-LD añaden «femenino» (ES) o «Women» (EN) para no
duplicar metadatos. Las URL anteriores sin año o con `-me` redirigen con 301
(`deploy/publicador-vps/nginx-mapas.inc` y `nginx-sitio.inc`).

- Separadores visibles: el filete vertical de la web (`SEP` de `js/shared/html.js`,
  `.sep`), nunca el punto medio «·» como texto ni como `content` de CSS (regla
  de las tres plataformas desde la 5.3, `docs/changelog/apps/5.3.md`). Vale en
  la cabecera del corredor (`1,77 m | 61 kg`) y tras la etapa en los resultados
  (`Etapa 21 | Granada`). El «·» solo puede quedar en `title`, `aria-label`,
  metadatos del `<head>` y JSON-LD. Antes de publicar un cambio de estas
  páginas, buscar «·», `&middot;` y `\u00B7` en el código y en el HTML generado
  fuera de atributos y de `.sep`.

## Fichas de carrera CX con contenido generado en el build (2026-10-29)

`/ciclocross/<slug>/`, `…/inscritos/`, `…/resultados/` y sus EN. Operación
(interruptor `PRERENDER_CX`, huecos, datos, validación, paridad): «Prerender
de carreras CX» en `docs/runbooks/pages-build-selectivo.md`.

- `js/cx-race-html.js` prepara la ficha (`cxRaceModel()`, sección y
  categoría de la URL con `cxRaceSelection()`) y produce sin DOM sus huecos:
  esqueleto (`cxRaceSkeletonHtml()`), sección (`cxRaceSectionHtml()`), panel
  de categoría (`cxRacePanelHtml()`) y columna lateral
  (`cxRaceContextHtml()`). `js/cx-race.js` conserva lecturas, SEO, historial y
  manejadores; sin página generada pinta la ficha completa
  (`cxRacePageHtml()`) y, con ella, cada hueco con `applyPrerenderedHtml()`.
  El HTML ya lleva la sección, la categoría y las pestañas activas de la URL;
  `selectSection()` los alterna al navegar.
- La regla de marcado de las jornadas se aplica a `js/cx-race-html.js` y sus
  dependencias. Lo que dependía del ancho o del DOM pasa al HTML: los
  documentos son enlaces con `data-asset-viewer` (visor en escritorio por el
  manejador delegado de `js/shared/asset-viewer.js`) y el logo de la cabecera,
  `cxLogoHtml()` (`js/components/cx-logo.js`) en `buildRaceHeader({ logoHtml })`,
  con la fuente de respaldo del torneo en `onerror`. Fechas del programa con
  `seoLongDate()`. Horas, TV por región y directo o Revive van en los huecos de
  programa y columna lateral.
- Banderas de las tablas de resultados, dorsales y generales (también en la
  página de torneo) sin estilo en línea (`.so-flag > img`) y con
  `loading="lazy"`.
- Torneos (`/ciclocross/torneos/<slug>/`, `/en/cyclocross/series/<slug>/`):
  `js/cx-agenda-html.js` escribe sin DOM las tarjetas de la agenda
  (`cxAgendaCardHtml()`, también en la home de Ciclocross) y la página de
  torneo (`cxTournamentSkeletonHtml()`, `cxTournamentListHtml()`). El logo de
  la tarjeta va en el HTML (`cxLogoHtml()` con `onUnavailable`). Lo que depende
  del momento y de la región (estado de las categorías con horario,
  insignias, marca de hoy) queda fuera de la huella de la lista y lo pone
  `refreshTiming()`. Días con `formatDateLabel()` y fecha del aviso con
  `seoShortMonth()`, tablas fijas.
- Página nueva: la crea el bloque `og-cx`. Un push puede reutilizar la caché
  del día y no crearla. Desde el 2026-12-13 `gh workflow run build-site.yml
  --ref main -f cx_slugs=<slug>` la crea sin regenerar el resto: ficha,
  inscritos y resultados ES/EN, su torneo y las fichas del torneo cuya
  insignia de ronda cambia, más el sitemap (`docs/runbooks/pages-build-selectivo.md`,
  «Páginas nuevas»). Un slug inexistente o fuera de temporada falla antes de
  publicar. El dispatch sin inputs sigue siendo el completo.

## Competiciones con contenido generado en el build (2026-10-29)

`/competicion/<slug>/` y `/en/race/<slugEn>/`. Operación (interruptor
`PRERENDER_COMPETICION`, piezas del momento, validación, paridad): «Prerender
de competiciones» en `docs/runbooks/pages-build-selectivo.md`.

- `js/competicion-html.js` produce sin DOM la página (`competitionPageHtml()`)
  y las tarjetas de jornada (`competitionCardHtml()`), también las del modo
  challenge; `js/competicion.js` conserva lecturas, SEO y modales, pinta con
  `applyPrerenderedHtml()` y delega clics y teclado en el contenedor. Lo que
  depende del momento, de la zona o de la región queda fuera de la huella y lo
  pone `paintCompetitionCard()`, que repinta una tarjeta cuando cambia el
  estado de su jornada. El miniperfil no va en el HTML (banda reservada).
- Fechas de la tarjeta con `seoShortDate()` y meses del rango de la cabecera
  con `seoShortMonth()`, tablas fijas iguales que ICU. Jornadas y documentos
  pedidos con desempate por `id` (`referencedTable`).

## Imagen OG única

Todas las páginas (HTML estáticos, `js/competicion.js`, `js/jornada.js`, `js/inscritos.js`, `tools/site/gen_og_pages.py`) declaran `og:image` y `twitter:image` con una sola imagen: `https://assets.calendariociclismo.app/og/calendario-ciclismo-2026-12.jpg` (1200 × 630, JPG de unos 80 KB, bajo el límite de ~300 KB de WhatsApp y Telegram). La constante vive en `DEFAULT_OG_IMAGE` de `gen_og_pages.py` y `gen_sitemap.py`; los tres scripts del navegador la repiten literal.

- **Sustituye** a `og-default.png` y al Worker `og.calendariociclismo.app`, que componía el logo de cada carrera con satori. La composición caía siempre al redirect a `og-default.png` (los logos de carrera son `.webp`, formato que satori no decodifica; causa probable, no verificada). El Worker, `workers/og/` y `deploy-og-worker.yml` se retiraron del repositorio y el dominio `og.calendariociclismo.app` se eliminó de Cloudflare junto con el Worker `calendario-og` (2026-10-11).
- **Composición:** perfil de altimetría de etapa a todo el ancho con un punto con resplandor y sombra, fondo plano `#10141c`, logotipo en placa de la cabecera de la web (`logo-placa.png` de la skill `cc-graficos-sociales`) y `calendariociclismo.app` en Cronometro Sans (desde el 2026-12-08; hasta entonces, logotipo horizontal y Google Sans en `og/calendario-ciclismo.jpg`). El gráfico sin texto lo genera ImageGen; el logotipo y la URL se componen con la fuente real mediante `tools/og/componer.py`.
- **Binarios:** el arte de ImageGen y el JPG final viven en Drive, `Archivos de trabajo/Imagen OG/`, registrados en el manifiesto de binarios de diseño. Regenerar: `python3 tools/og/componer.py arte-oscuro.png calendario-ciclismo.jpg`.
- **Zona segura:** X cubre con el titular la franja inferior de la tarjeta. El gráfico se sube 90 px y deja los 136 px finales vacíos; no colocar contenido por debajo de y = 494.
- **Caché de las redes:** el nombre nuevo del fichero obliga a recachear. Un cambio posterior de la imagen exige otro nombre.
- **Texto alternativo:** `og:image:alt` y `twitter:image:alt` valen «Calendario Ciclismo» en todas las páginas (`DEFAULT_OG_IMAGE_ALT` en `gen_og_pages.py`; literal en los tres scripts del navegador y en los HTML estáticos). `about/` y `en/about/` conservan su foto de Dani, con su propio alt. Describen la imagen, no la página.
- **Atom:** `media:thumbnail` de los feeds usa el logo de la carrera (`logoUrl`) y, sin él, esta imagen.

## Generador: `og-pages.yml`

Trigger: push a `main`, cron diario 05:00 UTC, `workflow_dispatch`. Python inline.

### Lo que incluye `og_page()` por página

- `<title>`, `<meta description>`, canonical, OG + Twitter cards completas.
- `og:image:alt` / `twitter:image:alt` (fijo: «Calendario Ciclismo») / `og:locale=es_ES`.
- `<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">`.
- Excepción: las carreras con `races.year` de 2025 llevan `noindex, follow` (ver sección «Temporadas archivadas»).
- `hreflang="es"` + `hreflang="x-default"` hacia el canonical y `hreflang="en"` con `en_url=` cuando existe la gemela EN.
- `<link rel="alternate" type="application/atom+xml" href="/atom.xml">`.
- JSON-LD: `SportsEvent` (`startDate`, `endDate`, `location`, `superEvent` para etapas de vuelta, `eventStatus`, `eventAttendanceMode`, `organizer`).
- JSON-LD: `BreadcrumbList` (Inicio › Temporada N › [Competición] › Jornada).
- IDs estables (`jsonld-main`, `jsonld-breadcrumbs`) para que la SPA sobrescriba sin duplicar.
- Body HTML real con `<h1>`, fecha, descripción, distancia, recorrido y breadcrumbs navegables.
- Bloque `.static-prerender` visible (`static-prerender--visible`), bajo la capa de carga hasta que la SPA lo sustituye; `.prerender-loading` muestra puntos hasta que hidrata. Desde el 2026-10-29 ninguna familia lo recorta por CSS (antes, las fichas CX). Portada, calendario y fichajes, fuentes manuales, igual: el texto se ve sin JS y `js/static-text.js` lo retira al pintar y conserva su `<h1>` como título `sr-only`.
- Theme sincrónico vía `/js/theme.js`.
- Scripts SPA al final del `<body>`.

### Detección de slug desde URL path

`jornada.js`, `competicion.js`, `inscritos.js`, `perfil-pub.js` leen `slug` desde `location.pathname` cuando no hay `?id=`/`?slug=`.

### Rest days y cancelados

Rest days: no se emite `SportsEvent` (sí Breadcrumb). Cancelados: `eventStatus=EventCancelled`.

### Cintillo "Hoy" — SEO evergreen para TODAS las vistas de día (NO regresar)

**Decisión definitiva (2026-06-03):** las vistas del cintillo "Hoy" (la home `/` y cualquier `/?date=YYYY-MM-DD`) **no compiten en Google con contenido propio por fecha**. `updateSeoDay` (en `js/app.js`) fija `title`/`description`/`og:title`/`og:description` a los valores **evergreen** del HTML estático y canonicaliza **siempre** a la home del idioma. El SEO por fecha se eliminó por completo (antes solo se suprimía en la home canónica; ahora en todos los días).

**Por qué se abandonó el SEO por fecha en estas páginas:**
1. **El valor real está en las páginas de jornada** (`jornada.html`), que conservan su SEO con fecha propio (ver sección siguiente). Las vistas de día del cintillo no aportaban resultados útiles y generaban N URLs casi-duplicadas (`/?date=…`) compitiendo entre sí y con la home.
2. **Googlebot degrada ICU a inglés:** su Chrome headless arrastra ICU sin datos de locale completos, así que `toLocaleDateString('es-ES', …)` caía a inglés ("Monday, 1 June 2026") en el snippet.
3. **El auto-avance contaminaba el snippet:** Googlebot no envía `Referer`, así que `_autoAdvanceReferrerOK` es `true` y el auto-avance (≥2h) se dispara en el render del crawler, moviendo `dateKey` a un día ajeno al de la URL.

**Comportamiento de `updateSeoDay` (todo evergreen, sin gate):**
```js
const isEn = getLang() === 'en';
// title/description = espejo exacto del index.html del idioma (literal hardcodeado)
// canonical y og:url SIEMPRE → home del idioma:
const canonicalUrl = isEn ? origin + '/en/' : origin + '/';
```
- **Bilingüe obligatorio:** `js/app.js` lo comparten la home ES (`/index.html`, `lang="es"`) y la EN (`/en/index.html`, `lang="en"`). `title`/`description` se eligen por `getLang()` y el canonical EN es `/en/`, no `/`. Si se toca esta función, mantener ambas ramas sincronizadas con sus respectivos `index.html`.
- **El titular VISIBLE encima de las race cards NO se toca** (sigue mostrando "Hoy"/"Mañana"/fecha): es UX, no `document.title`. La línea que lo cambia (`title.innerHTML = …` con `formatDateLabel`) es un elemento del DOM distinto de `document.title`.
- El `sitemap.xml` nunca incluyó URLs `/?date=…` (solo `/`, `/en/` y páginas reales), así que no hay señal contradictoria con el canonical.

**Verificación (navegador headless, ejecutando JS como Googlebot):** `/?date=<futuro>` → title evergreen ES + canonical `/`; `/en/?date=<futuro>` → title evergreen EN + canonical `/en/`.

**Historial:** el enfoque anterior era un gate `isCanonicalHome = _urlDate == null || _urlDate === today` que dejaba evergreen solo `/` y `/?date=<hoy>`, pero seguía emitiendo title/description con fecha (y canonical `/?date=…`) para el resto de días (`479483d21f9`, `8727fff7be2`, `adc30628f13`). El cambio de 2026-06-03 lo extiende a **todos** los días: ya no hay gate, todo es evergreen.

### Fechas en SEO de páginas de detalle — sin ICU

Las páginas de detalle (`jornada`, `competición`, `inscritos`) **sí** llevan fecha dinámica por día en `title`/`description`/`og:*`. Como esa cadena la indexa Googlebot y su renderer degrada `toLocaleDateString('es-ES', …)` a inglés, **NO se usa `toLocaleDateString` para esas fechas**: se construyen con formateadores de tablas fijas en `js/shared/dates.js`:

| Helper (`js/shared/dates.js`) | Salida ES | Salida EN | Equivale a |
|---|---|---|---|
| `seoLongDateWeekday(dateKey, lang?)` | `lunes, 1 de junio de 2026` | `Monday, 1 June 2026` | `{weekday:'long',day,month:'long',year}` |
| `seoLongDate(dateKey, lang?)` | `1 de junio de 2026` | `1 June 2026` | `{day,month:'long',year}` |
| `seoDayMonth(dateKey, lang?)` | `1 de junio` | `1 June` | `{day,month:'long'}` |
| `seoWeekdayDayMonth(dateKey, lang?)` | `lunes 1 de junio` | `Monday 1 June` | `{weekday:'long',day,month:'long'}` sin la coma del español |

- `lang` por defecto sale de `getLang()` (`'en'`→inglés, resto español). Pasar `'es'` explícito donde la descripción es Spanish-only (competición, inscritos).
- Salida **byte-idéntica** al ICU del sistema (verificado), así que en navegadores normales no cambia nada; solo arregla el render de Googlebot.
- Consumidores: `jornada.js` (`fechaLarga` → `seoLongDateWeekday`), `competicion.js` (`fechaFin` → `seoLongDate`, `formatDayMonth` → `seoDayMonth`), `inscritos.js` (`buildFechaParentesis` → `seoLongDate`/`seoDayMonth`), `startlist/data.js` (cabecera de inscritos y PDF → `seoShortMonth`), `fichajes-html.js` (días del feed → `seoWeekdayDayMonth`), `formatDateLabel()` (días de la agenda y del torneo CX → `seoWeekdayDayMonth`), `cx-agenda-html.js` (fecha del aviso de la tarjeta → `seoShortMonth`) y `competicion-html.js` (tarjetas → `seoShortDate`; rango de la cabecera → `seoShortMonth`).
- Para fechas que van al `<head>` y, desde la F0 de `docs/plans/fase-3-jornadas-estaticas.md` (2026-10-21), para el HTML de la jornada, que debe salir igual en el navegador, en el build y en el render de Google: la fecha de la cabecera de carrera (`buildRaceHero` → `formatDateKeyLong`, con mayúscula inicial) usa `seoLongDateWeekday`, y los decimales de `jornadaHtml()` y `js/stage/profile.js` (kilómetros, pendientes) usan `fixedDecimal` (`js/fixed-number.js`, equivalente a `toLocaleString('es-ES' | 'en-GB')`). El resto de fechas visibles del body (date-bar, chips de tarjeta) sigue con `toLocaleDateString`/`getLocale()`.
- El generador Python `og-pages.yml` ya formatea con arrays fijos (`MESES`/`meses`/`dias`), así que el HTML estático y el hidratado coinciden en idioma.

### Reglas al modificar

- Cambiar título/descripción o añadir schema → reflejar también en el `updateSeo*` de la SPA correspondiente (y viceversa).
- Añadir directorio nuevo (p.ej. `/etapa/`) → incluirlo en `git add` del workflow + `os.makedirs` preventivo.
- Estilos propios de una SPA (p.ej. `.pfe-*` para perfil) → deben vivir en `app.css`, no en el HTML entry. `og_page()` admite `main_class=`.

## Resultados adelantados — página desde que existe la jornada, no cuando hay datos (2026-07-06)

**Decisión de producto (Dani):** igual que las jornadas se publican con tiempo prudencial antes de la carrera, **toda jornada publicada (no descanso) recibe ya su página `/resultados/`**, tenga o no clasificación real volcada (`race_uci_stages.keepForWeb`). Antes, la página de resultados solo existía una vez había datos reales — cero anticipación, indexación tardía justo cuando más tráfico de búsqueda hay (minutos tras meta).

- **`og-pages.yml`** (bloque "RESULTADOS"): `res_by_race` pasa a ser la UNIÓN de `res_real_by_race` (clasificaciones reales, `keepForWeb=true`, como antes) y `res_days_by_race` (toda jornada de `racedays_all` con `isRestDay=false`; para `raceFormat='one_day'` se indexa con `stageNumber=None`, igual que hace una clasificación real de un día). Desde 2026-10-09 la página adelantada y la que ya tiene datos comparten título y descripción: el HTML estático no avisa de que falte la clasificación (ver «Títulos y descripciones de resultados»). Misma URL, mismo canonical y mismo `robots: index, follow` en ambos estados; la SPA solo muestra el aviso «Aún no hay resultados disponibles» en el cuerpo visible. Cuando el cron UCI vuelca la clasificación real, la SPA la pinta sobre esa MISMA página, sin migración de URL ni duplicado.
- **`sitemap.yml`**: mismo patrón (`_res_real_by_race` ∪ `_res_days_by_race`) — la URL entra en el sitemap desde que la jornada se publica, no cuando hay resultados.
- **`js/resultados.js`**: dos estados vacíos distintos, ambos con el mismo tono ("Aún no hay resultados disponibles..."): (a) la carrera entera sin ninguna clasificación real (`stagesAll.length===0`, ya existía) y (b) **nuevo** — se pide una etapa CONCRETA (segmento de path o `?stage=`) que esta carrera no tiene volcada todavía, aunque OTRAS etapas de la misma carrera sí. Antes este caso caía en silencio a la última etapa CON datos (contenido engañoso: la URL de la etapa 10 mostraba la etapa 9); ahora avisa específicamente de que esa etapa está pendiente y NO reescribe la URL. El fallback "sin etapa pedida → la última con datos" se conserva intacto (navegación interna sin segmento explícito).
- **Gating de navegación interna SIN CAMBIOS**: el trofeo/CTA "Ver resultados" (`race-data-modal.js`, `jornada.js`, `campeonatos.js`, `resultados-feed.js`) sigue leyendo `keepForWeb` tal cual — solo se activa con clasificación real (rank 1 existente). Mientras no haya datos, la navegación interna sigue cayendo al modal externos de siempre; la página de resultados adelantada solo es alcanzable por buscador/enlace directo.
- **Alcance**: se aplica a TODA jornada publicada con un `raceId` válido, exista o no fuente UCI configurada (`race_uci_links`) para esa carrera. Una carrera que nunca llegue a tener resultados in-house queda con una página "aún no disponible" permanente — barato y sin `noindex`, pero si la escala crece mucho conviene revisar si acotar a carreras con fuente configurada.
- **404.html**: ya cubría `/resultados/` y `/en/results/` (fallback a SPA con querystring) desde antes — sin cambios.

## Inscritos anticipados — URL en el sitemap antes de la lista (2026-10-14)

**Decisión de producto (Dani):** la página `/inscritos/<slug>/` (y `/en/startlist/<slug>/`) entra en el sitemap desde que la carrera tiene jornadas publicadas, no cuando llega la lista. La página estática ya existía para toda carrera con slug; faltaba su descubrimiento (antes el sitemap exigía filas en `startlist_teams`). Mismo patrón que «Resultados adelantados».

- **Criterio** (`startlist_page_listed()` en `tools/site/gen_sitemap.py`): lista cargada (como antes, sin otra condición) **o** carrera con alguna jornada publicada que no sea descanso, no cancelada, sin `races.resultsOnly` y con `endDate` (o `startDate`, o última `dateKey`) igual o posterior a hoy UTC. Una carrera terminada sin lista sale del sitemap; la página y su canonical se conservan.
- **Mismo título y descripción** con y sin lista. La SPA (`js/inscritos.js`) muestra `startlist.empty` mientras no hay datos. La URL, el canonical y `robots` no cambian al llegar la lista.
- **Cuerpo estático** (`inscritos_body()` e `inscritos_context_html()` en `gen_og_pages.py`, ES y EN): fecha y enlaces rastreables que no dependen de la lista. Carrera de un día: jornada, perfil, mapa y resultados. Carrera por etapas: lista de etapas con enlace a cada jornada, sin días de descanso.
- **Enlaces internos sin cambios:** competición, jornada, perfil, orden de salida, resultados y apps siguen enlazando a inscritos solo con `startlistImportedAt` (`startlist_url()` exige equipos). La página anticipada se alcanza por sitemap, buscador o enlace directo.
- **Pruebas:** `test_sitemap.py` (anticipación y exclusiones) y `test_generated.py` (cuerpo estático).
- **Pendiente de medir:** comparar en Search Console la indexación de `/inscritos/` anticipadas con la de las `/resultados/` anticipadas. Si Google las clasifica como soft 404, acotar la ventana (p. ej. N días antes de la carrera).

## Temporada archivada 2025 — noindex (2026-09-26)

Decisión de producto (Dani): todas las páginas de carrera de la temporada 2025 se publican con `noindex, follow`, incluidos resultados.

- **Criterio:** `races.year` (temporada UCI), no `startDate`: hay carreras de temporada 2021-2025 que empiezan en octubre del año anterior.
- **Fuente del rango:** `tools/site/archived_seasons.py` (`ARCHIVED_SEASONS`, `race_robots`, `race_is_archived`). Espejo JS: `isArchivedSeason`/`setRaceRobots` en `js/shared/page-meta.js`. Cambiar el rango exige tocar ambos; ninguna prueba compara los dos ni fija el rango.
- **Estático:** `og_page()`/`og_page_en()` aceptan `robots=` (por defecto el `index, follow, …` de siempre). Las 14 llamadas de carrera (competición, jornada, inscritos, orden de salida, perfil, mapa y resultados, ES y EN) pasan `robots=race_robots(race)`. Ciclocross y el resto de páginas usan el valor por defecto.
- **SPA:** competición, jornada, inscritos, orden de salida, perfil, mapa y resultados llaman a `setRaceRobots(race)` junto al canonical, lo que cubre las URLs con query string y la navegación interna.
- **Sitemap:** `gen_sitemap.py` descarta esas carreras antes de construir entradas (competición, inscritos, jornadas, perfiles, mapas, órdenes de salida y resultados).
- **Caché del build:** `archived_seasons.py` forma parte de la huella de los bloques OG y del sitemap en `build_generated.py`.

## Páginas EN — traducidas e indexables (2026-09-30)

Decisión de producto (Dani): las páginas `/en/` se sirven íntegramente en inglés (title, description, OG, Twitter, JSON-LD y texto pre-renderizado), se indexan con el mismo `robots` que su gemela ES y figuran en el sitemap con `hreflang`. Sustituye a la regla de 2026-06-27 (reconfirmada el 2026-07-18) que servía el `<head>` de las páginas EN en castellano. El mismo día se publicó una primera versión con `noindex, follow` y sin URL EN en el sitemap; Dani la revirtió: se acepta que Google muestre la versión inglesa a búsquedas en castellano.

- **Motivo:** con la cabecera castellana, cada página EN era un duplicado de la ES. La página ES no enlazaba siempre de vuelta con `hreflang="en"` y Google trataba ambas como páginas en castellano que competían entre sí. En el Tour 2026, `/en/route-map/tour-de-france-2026-stage-15/` recibió unas 4.450 impresiones con consultas en castellano, sobre todo desde México, Colombia y Venezuela. Las páginas `/en/` sumaban el 15 % de los clics del sitio (2.080 de 13.537 entre el 28-06 y el 27-09-2026).
- **Estático:** `og_page_en()` (páginas con slug y ciclocross) recibe `robots=race_robots(race)` como `og_page()`; las páginas EN de ciclocross solo nacional llevan `noindex, follow`. `tools/build-i18n-html.py` escribe la cabecera inglesa de sus páginas (`PAGE_SEO_EN`) y el texto pre-renderizado de la portada (`PRERENDER_EN`), y conserva el `robots` del maestro ES. Las páginas EN mantenidas a mano en `en/` llevan la cabecera inglesa en el propio HTML; las redirecciones de `tools/site/redirects.py` llevan noindex.
- **SPA:** `js/shared/page-meta.js` no filtra el SEO en EN; cada escritor de SEO redacta su versión inglesa. Los constructores de JSON-LD del SPA de jornada, competición e inscritos son solo castellanos y en EN conservan el bloque estático. `setRaceRobots` aplica en EN la misma regla que en ES.
- **Sitemap:** cada par ES/EN entra con sus dos URL y alternativas `hreflang` `es`, `en` y `x-default` (ES).
- **hreflang en HTML:** cada grupo ES/EN declara las mismas tres alternativas en ambas páginas: `es`, `en` y `x-default` = URL ES, todas canónicas. Estático: `og_page(en_url=…)` y `og_page_en(es_url=…)`. SPA: `setHreflangPair` (`js/shared/page-meta.js`). `js/lang-switch.js` lee esos enlaces para cambiar de idioma.
- **Consolidación EN:** `/en/race/` de un día lleva canonical a `/en/stage/` de su jornada (espejo de `/competicion/` → `/jornada/`), y `/en/stage/` de un alias de slug, a la jornada maestra.
- **Comprobación:** `tools/site/check_hreflang.py _site` (paso «Comprobar hreflang» de `build-site.yml`) avisa de grupos no recíprocos, alternativas no canónicas o `noindex` y `x-default` distintos. `--strict` termina con error.

## Plantillas de título y descripción según Search Console (2026-10-09)

Datos del 7-07 al 6-10-2026 (356 mil impresiones, CTR 3,6 %, posición media 8,5): las jornadas y competiciones acumulan impresiones en posición 8-10 con CTR de 0,5 a 2 %. Cambios en español; las páginas EN no se tocan.

- **Jornada de etapa:** `Etapa 20 del Tour de Francia 2026: A › B · 172,1 km`. Antes omitía el año y el orden no coincidía con la consulta («etapa 20 tour de francia 2026»). Generador: `gen_og_pages.py` (bloque JORNADAS); SPA: `updateSeoJornada`.
- **Competición por etapas:** título `{nombre} {año}: etapas y recorrido`; la descripción añade número de etapas y kilómetros totales (suma de `distanceKm` de las jornadas no de descanso, redondeada, sin separador de miles). Carreras de un día conservan el título anterior.
- **Inscritos:** `{nombre de búsqueda} {año}: dorsales y corredores inscritos` (`corredoras inscritas` en femenino; `lista provisional de inscritos` si `startlistProvisional`). El `<h1>` no cambia.
- **Nombre de búsqueda:** `race_search_name()` (Python) y `raceSearchName()` (`js/shared/seo-names.js`) sustituyen el nombre por el término de las consultas cuando difiere de la marca: `la-vuelta` → «Vuelta a España», `la-vuelta-femenina` → «Vuelta a España Femenina». Solo afecta a títulos de jornada e inscritos. Ampliar `NOMBRE_BUSQUEDA` en ambos lados.
- **Artículo duplicado:** `con_articulo()`/`de_articulo()` (Python) y `conArticulo()`/`deArticulo()` (`js/shared/seo-names.js`) no anteponen artículo a nombres que ya empiezan por «La/El/Las/Los» («de La Vuelta», no «de la La Vuelta»). Con nombre original entre paréntesis, la fecha de la descripción de jornada va entre comas, no entre paréntesis.
- **Artículo del nombre (2026-10-09):** una sola heurística, `articulo_nombre()` (Python) y `articuloNombre()` (`js/shared/seo-names.js`), para jornada, competición, inscritos, orden de salida, perfil, mapa y resultados; devuelve `el`, `la`, `los` o `las`. Femenino por defecto («la París-Tours», «la Milán-San Remo», «la Flecha Valona»: se concuerda con «clásica»). Masculino por primera palabra (`MASCULINOS_NOMBRE`), por patrón (`Tour` u `Omloop` en cualquier posición, `GP` o `Grand Prix` al final, `Grote Prijs`/`Velika Nagrada` al principio) o por excepción explícita (`chrono`, `omloop`, `kuurne-bruselas-kuurne`). Plural masculino: `Juegos …` y «N días» («los Juegos del Mediterráneo», «los Cuatro Días de Dunkerque»). `Il …` se trata como nombre con artículo propio («de Il Lombardia»). Antes, jornada, competición e inscritos usaban `articulo()` (masculino por defecto, con lista de femeninos) y `js/jornada.js` e `js/inscritos.js` copias propias, de modo que una misma carrera salía como «El París-Tours» en la jornada y «la París-Tours» en resultados. Añadir una excepción exige tocar ambos lados.
- **Nombre original repetido (2026-10-09):** `nombre_original_distinto()` (Python) y `originalNameDistinto()` (`js/shared/seo-names.js`) devuelven el `originalName` solo si aporta algo: se omite cuando, sin tildes, mayúsculas ni signos, es igual al nombre o está contenido en él («Il Lombardia (Il Lombardia)», «Paris-Chauny», «Chrono des Nations femenina (Chrono des Nations)»). Se conserva con otro idioma, con patrocinador o en otro alfabeto («Tour de Francia (Tour de France)», «Gooikse Pijl (Lotto Gooikse Pijl)»). Afecta a jornada, competición e inscritos y, al dejar `origName` vacío, la fecha de la descripción de jornada va entre paréntesis y no entre comas. De 522 carreras de 2025-2026 con `originalName`, 44 lo repetían.
- **Home:** `Calendario Ciclismo App: calendario ciclista con horarios, TV y recorridos` (también en `updateSeoDay` de `js/app.js`, que debe coincidir con `index.html`). Consultas de referencia: «calendario ciclismo» (posición 4,5) y «calendario ciclista» (4,2).
- **Home, resultados (2026-10-09):** la descripción pasa a «…todas las carreras con horarios, recorrido, perfil, clasificaciones y cómo ver por TV y streaming…» (ES) y «…schedule, route, profile, standings and how to watch…» (EN); el bloque prerenderizado añade el enlace a `/resultados/` (`/en/results/`) y una frase sobre resultados. El título y el `<h1>` no incluyen «resultados». Cotejo de resultados de búsqueda del 2026-10-09 (ubicación España): «resultados ciclismo» y «clasificación ciclismo» las ocupan Flashscore, Marca, fuente externa, UCI, la web de cada carrera y los diarios, y una portada de calendario no compite en ellas; «calendario ciclismo resultados» sí es alcanzable (la portada EN aparece primera; Marca, Eurosport, AS y El País usan la fórmula «calendario y resultados»). Search Console (7-07 al 6-10-2026, 356 mil impresiones, 12,7 mil clics): las consultas con «resultado» suman 211 impresiones y 5 clics; con «clasificaci», 699 impresiones y 6 clics (casi todas de carrera concreta: «circuito de getxo 2026 clasificacion», «la indurain 2026 clasificacion»). La portada (`/` y `/en/`) recibe 653 clics y 2.940 impresiones, CTR 22,2 %, posición 5,7, todo con «calendario ciclismo», «calendario ciclista», «calendario ciclismo app»; ninguna con resultados. Las páginas `/resultados/` y `/en/results/` suman 981 clics y 23,8 mil impresiones (7,7 % de los clics), casi todos con consultas anonimizadas de carrera y etapa. Conclusión: la demanda de «resultados» o «clasificación» desde la portada es marginal; no tocar título ni `<h1>` por ese motivo. Consulta con margen en la portada: «ciclismo calendario» (513 impresiones, posición 6,4, CTR 0,6 %).
- **Fichajes:** `Fichajes ciclismo 2027: mercado, rumores, altas y bajas`, a partir de las consultas «fichajes ciclismo 2027», «rumores fichajes ciclismo 2027» y «altas y bajas ciclismo 2027». Título fijo en `fichajes/index.html`.
- **Pendiente de medir:** repetir la consulta de páginas con CTR bajo (impresiones ≥ 1.500, CTR < 2,5 %) a las 4-6 semanas de la publicación.

## Títulos y descripciones de resultados (2026-10-09)

Datos de Search Console del 7-07 al 6-10-2026: las páginas `/resultados/` y `/en/results/` suman 981 clics y 21,8 mil impresiones (CTR 4,1 %, posición media 8,9); el 89 % de las impresiones está entre las posiciones 4 y 10. Entre las consultas visibles que llegan a esas páginas, las que llevan «clasificaci» suman 727 impresiones y las que llevan «resultad», 247 (el 88 % de las impresiones llega por consultas anonimizadas). La competencia abre con «Clasificaciones» (Sportmaniacs, Buscametas, Race Center de La Vuelta).

- **Título ES:** `Clasificación y resultados etapa 3 Vuelta al Ecuador 2026`; prólogo: `… prólogo …`; un día: `Clasificación y resultados {nombre} {año}`; general final: `Clasificación final y resultados …`. Sin sufijo de marca. El nombre sale de `race_search_name()` / `raceSearchName()`. La mediana mide 61 caracteres (el recorte ronda los 60): las dos palabras clave van al principio y lo que se pierde es la cola del nombre de la carrera.
- **Título EN:** `Vuelta a Burgos 2026 stage 1 results and classification`; un día: `{name} {year} results and classification`; final: `{name} {year} final classification and results`.
- **Descripción:** empieza por «Clasificación de la 3ª etapa de …» (EN: «Classification and results for stage 3 of the …») con ruta, km y día de la jornada. La etapa cancelada conserva su aviso de cancelación. Ninguna variante dice «aún no disponible»: la página adelantada y la que ya tiene datos llevan la misma cadena, de modo que el buscador no muestra que falta la clasificación.
- **Sin cambios:** el `<h1>`, el texto alternativo de la imagen y los canonical.
- **Dónde:** bloque RESULTADOS de `tools/site/gen_og_pages.py` (estático) y `resultsSeoTitle`/`resultsSeoDescription` en `js/resultados.js` (la SPA reescribe título y descripción al hidratar; en la página sin datos solo reescribe el título). Hay que mantener ambos y las ramas ES/EN sincronizados.
- **Medir:** CTR de 4,1 % y posición 8,9 antes del cambio; repetir la consulta de páginas `/resultados/` a las 4-6 semanas.

### Creación de las páginas de resultados (verificado 2026-10-09)

- **Cuándo (hasta el 2026-11-06):** al publicar una jornada cuya URL canónica respondía 404, el panel marcaba `admin_mark_web_pages_dirty()`; `web_pages_regen_tick()` despachaba `build-site.yml` tras 45 s de reposo, sin `stage_slugs`, y ese `workflow_dispatch` regeneraba todos los bloques, incluido `og-results`. Hoy las crea el publicador del VPS. La página de resultados existe desde ese build, con o sin clasificación. El cron de las 05:00 UTC reconcilia el resto.
- **Comprobación en producción:** las 154 URL `/resultados/…` que corresponden a las jornadas publicadas no de descanso con fecha desde el 2026-09-20 (incluidas las futuras) responden 200.
- **Incremental:** desde el 2026-12-13 `gh workflow run build-site.yml -f stage_slugs=…` (vía de `cc-nucleo`) también crea la página de resultados de esas jornadas (`og-results` forma parte de `STAGE_BLOCKS` en `tools/site/build_generated.py`; `gen_og_pages.py --family results --stage-slugs` limita sus lecturas a las carreras pedidas y emite las páginas de esas jornadas, más la de resultado de carrera completa si existe). Antes quedaba sin página hasta el siguiente build completo y la URL del sitemap respondía 404. Una jornada de descanso no tiene página de resultados.

## Sitemap + Atom

`sitemap.yml` genera `sitemap.xml` (URLs limpias `/jornada/{slug}/`, `/competicion/{slug}/`, `/inscritos/{slug}/`: con lista cargada o anticipada, ver «Inscritos anticipados») y `atom.xml` (ventana `[hoy-7d, hoy+30d]`, máx. 50 entradas). En local, `tools/site/gen_sitemap.py`.

## El sitio inglés vive en `/en/` — `cyclocal.app` es solo un puente de redirección

**Estado actual (revertido):** el sitio EN se sirve en `calendariociclismo.app/en/` (GitHub Pages). No hay dominio inglés dedicado. La marca de la edición EN es **"Calendario Ciclismo"** (igual que las apps, que no traducen `app_name` en `values-en/`), no "CycloCal".

Cómo lo controla el código:
- **`CONFIG.enDomain` / `EN_DOMAIN` vacíos** (`js/config.js`, generados por `inject-web-config.yml` desde `js/config.template.js`). Con el valor vacío: `isEnHost()` siempre `false`, `enBase()` (`js/shared/urls.js`) devuelve `'/en'`, y el auto-redirect de `lang-switch.js` lleva a `/en/` (no se aplica a rastreadores: Googlebot renderiza en inglés y sin estado, y indexaría `/` con el contenido de `/en/`). Para reintroducir un dominio EN dedicado bastaría con volver a poner el dominio en esos tres sitios.
- **Generador de páginas EN estáticas:** `tools/build-i18n-html.py` (canonical/hreflang/og:url con `base_en = ".../en"`, sin script de redirect, marca sin tocar).
- **Generador de páginas EN de detalle:** `og-pages.yml` (`EN_BASE_URL` default `.../en`, URLs `/en/race/…`, marca "Calendario Ciclismo"). ⚠️ Si existe la **repo variable `EN_BASE_URL`** (Settings → Variables) apuntando a un dominio, anula el default — verificar que esté vacía o en `.../en`.

### `cyclocal.app` — Worker de redirección

Estado, reglas del Worker y tareas de Cloudflare: `docs/memory/i18n-region.md` → «Dominios web».

## Modal Apps en la navegación web

- **JS:** `js/apps-modal.js` — IIFE standalone. `<script>` al final del `<body>` en las 10 páginas raíz.
- **CSS:** `.nav-apps-btn`, `.apps-modal__*` en `css/app.css`.
- **HTML:** `<button class="nav-apps-btn" id="navAppsBtn">Apps</button>` antes de "Sobre nosotros" en los 10 HTMLs.
- **Contenido:** iOS → `https://apps.apple.com/app/id6761902611`. Android → card desactivada "Próximamente".
- **Mobile:** al añadir `<button>` en `.site-nav`, añadir estilos desktop + `@media (max-width: 600px)` imitando `.nav-apps-btn`.

## Footer "Principales carreras" — ELIMINADO (2026-06-04)

El bloque "Principales carreras" / "Top races" (9 enlaces a carreras debajo del copyright) **se retiró por completo**: no aportaba SEO, que era su único objetivo. El `<footer class="site-footer">` ahora es solo el copyright + Privacidad.

Lo que se eliminó:
- `js/footer-races.js`, `/footer-races.html`, `/en/footer-races.html` (borrados).
- `og-pages.yml`: funciones `get_ga_top_races`, `calc_race_views`, `pick_grand_tours`, `pick_next_wt`, `pick_top_visited`, `_select_footer_picks`, `build_top_races_nav`/`_en`, `race_url`/`_en`, `parse_iso_date`, constantes `GRAND_TOUR_SLUG_PREFIXES`/`WT_*_CATEGORIES`, el placeholder `{TOP_RACES_NAV}` de `SITE_FOOTER_HTML`/`_EN`, la dependencia pip `google-analytics-data google-auth` y el secret `GOOGLE_ANALYTICS_SERVICE_ACCOUNT_BASE64` (este workflow ya no consume GA4).
- El `<script src="…/js/footer-races.js">` de todas las páginas raíz ES/EN.
- El `<nav class="footer-races">` embebido se eliminó de todas las páginas pre-renderizadas (y `og_page()` ya no lo emite).
- Las reglas CSS `.footer-races*` en `css/app.css`.

Si en el futuro se quisiera reintroducir un bloque de enlaces en el footer, este historial git tiene la implementación completa.

## PDFs de assets: canonical HTTP (2026-10-09)

Los PDF de `assets.calendariociclismo.app` aparecían en Google y captaban clics que debían llegar a la web (Search Console: `…/volta-a-portugal-do-futuro/2026/stage-2/map.pdf`, 252 clics y 5.095 impresiones). Cada PDF declara como canonical la página HTML equivalente mediante la cabecera `Link: <URL>; rel="canonical"`.

- **Mapa:** `tools/site/gen_asset_canonicals.py` genera `/asset-canonicals.json` (`{"/races/…/map.pdf": "https://calendariociclismo.app/…"}`, unas 2.100 rutas, 270 KB) dentro del bloque `sitemap` de `build_generated.py` (misma caché diaria; la ampliación incremental lo regenera entero). Verificación: JSON con al menos 100 entradas, todas con ruta `.pdf` y destino bajo `https://calendariociclismo.app/`.
- **Aplicación en nginx:** `assets.calendariociclismo.app` se sirve desde el VPS sin proxy de Cloudflare (bloqueos de LaLiga a las IP de Cloudflare), así que un Worker no puede actuar y la cabecera se añade en nginx. `scripts/assets-canonical/sync-map.mjs` (temporizador horario `cc-assets-canonical`, `deploy/assets-canonical-vps/`) descarga el JSON y escribe `/etc/nginx/cc-assets-canonicals.map` (ruta decodificada → valor de `Link`); `map $uri $cc_canonical_link` y `add_header Link $cc_canonical_link always;` en `assets-proxy` lo emiten solo para rutas del mapa. Valida con `nginx -t` antes de recargar y restaura el mapa anterior si falla. Instalación: `docs/runbooks/assets-canonical-vps.md`.
- **Alcance:** solo PDF. Se omiten jornadas no publicadas, temporada archivada 2025 (`noindex`, ver «Temporadas archivadas») y rutas compartidas por jornadas de carreras distintas (p. ej. `technicalGuide.pdf` de los Campeonatos de Europa o de Giro del Veneto), que tendrían dos destinos. Los mapas de ciclocross son imágenes y quedan fuera; las guías técnicas CX se asocian a `/ciclocross/{slug}/` solo en la temporada vigente.

| Tipo de asset | Página canónica | Si la jornada no tiene esa página |
|---|---|---|
| `map` | `/mapa/{slug}/` (con `routeGpxUrl`) | `/jornada/{slug}/` |
| `profile`, `ports` | `/perfil/{slug}/` (con `elevationProfile` y sin `profileNotViewable`) | `/jornada/{slug}/` |
| `roadbook` | `/jornada/{slug}/` | — |
| `technicalGuide` (carretera) | `/competicion/{slug-carrera}/` en carreras por etapas; `/jornada/{slug}/` en carreras de un día (su `/competicion/` ya apunta a `/jornada/`) | — |
| `technicalGuide` (ciclocross) | `/ciclocross/{slug}/` | sin entrada |

`{slug}` es el slug maestro de la jornada (el mismo que usa el sitemap para alias). En el ejemplo de Search Console, la etapa 2 no tiene `routeGpxUrl`, por lo que su `map.pdf` apunta a `/jornada/volta-a-portugal-do-futuro-2026-etapa-2/`.

**Limitaciones**
- Google trata `rel="canonical"` como indicio, no como directiva: puede mantener el PDF en los resultados si considera que su contenido difiere de la página. La consolidación tarda semanas.
- No activar el proxy de Cloudflare ni rutas de Workers sobre `assets` (ver `docs/ARCHITECTURE.md`, «Assets: R2 detrás del proxy nginx del VPS»).
- Un PDF nuevo o un cambio de destino llega a nginx con el siguiente build de Pages (diario o incremental) más la hora del temporizador.

**Comprobación**
- `curl -sI https://assets.calendariociclismo.app/races/volta-a-portugal-do-futuro/2026/stage-2/map.pdf | grep -i '^link'` debe mostrar `link: <https://calendariociclismo.app/jornada/volta-a-portugal-do-futuro-2026-etapa-2/>; rel="canonical"`. Con `-H 'Range: bytes=0-99'` el estado sigue siendo 206 y `Link` se mantiene.
- `curl -s https://calendariociclismo.app/asset-canonicals.json | head -c 300` confirma que el mapa está publicado.
- Search Console, Inspección de URL sobre el PDF: «Página canónica declarada por el usuario» debe ser la página web y, tras el rastreo, «Canónica seleccionada por Google» coincidir con ella. En el informe de rendimiento, filtrar por páginas que contengan `assets.calendariociclismo.app` y comprobar que las impresiones descienden.

## Texto para buscadores y asistentes de IA (2026-12-06)

Un asistente de IA lee el HTML sin JavaScript ni CSS: título, descripción y texto. No ve `data-tooltip` y varios extractores descartan los elementos con `style="display:none"` en línea. Plan: `docs/plans/cerrados/geo-llm.md`.

- El dato que responde a una pregunta (quién ganó, a qué hora, en qué cadena) va como texto en el HTML. Si la pantalla lo muestra solo en una sugerencia, se repite en un `<span class="sr-only">`.
- La página sirve el mismo HTML a personas y a rastreadores. `sr-only` rotula lo que la pantalla ya muestra; no añade contenido que el usuario no tenga.
- Lo que el usuario despliega con un botón (emisiones de otra región) se oculta por clase en `css/app.css`, no con un estilo en línea.
- Resultados: `resultsSeoDescription()` nombra al ganador solo con el podio de una clasificación no provisional. Lo aplica `tools/publicacion/familia-carrera.mjs` en las páginas publicadas; `gen_og_pages.py` y `js/resultados.js` generan la descripción genérica.
- Medición: `scripts/trafico-ia.mjs` sobre el registro de acceso de nginx del VPS.
