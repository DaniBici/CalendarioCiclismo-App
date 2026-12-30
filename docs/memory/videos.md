# Vídeos de jornadas de carretera y sección Vídeos

Desarrollo: `docs/plans/videos-5-2.md` (web y apps 5.2.0). Carga de datos:
skill `cc-videos`. Vídeos de ciclocross: `cx_videos` y skill `cc-cx-carreras`.

## Datos

- `public.race_day_videos`: `id`, `raceDayId` (FK con borrado en cascada),
  `kind` (`full`, `summary`, `last_km`, `other`), `title` y `titleEn`,
  `channel` (emisor), `url` (https), `embeddable` (oEmbed; NULL sin comprobar),
  `country` (grupos regionales de `broadcasts`), `sortOrder`, `updatedAt`.
  Lectura pública; escritura de administradores y de `save_race_day_videos`
  (`cc_agent`), con auditoría en `private.race_day_video_log`.
- `video_feed_days(p_from, p_to)`: jornadas de carretera con vídeos propios o,
  con clasificaciones propias, con emisiones de Revive; JSON con la jornada,
  `race`, `videos` y `broadcasts` (estas, solo con Revive). Con `p_from` nulo,
  el último día con contenido hasta `p_to`. Lectura `anon`, `authenticated`,
  `cc_agent` y `cc_publicador`.
- `broadcasts.embeddable` y `cx_broadcasts.embeddable`: 401, 403 y 404 del
  oEmbed de YouTube son `false`.

## Regla común (web `js/services/stage-videos.js`, iOS y Android `StageVideoLogic`)

- Emisión convertida: emisión de Revive de una jornada con clasificaciones
  propias, de YouTube con vídeo fijo y `embeddable` distinto de `false`. Pasa a
  Vídeos como «Emisión de la etapa» / «Emisión de la carrera» (tipo `full`) y
  sale de Revive.
- Orden: emisión completa, resumen, último kilómetro y resto; en cada tipo,
  `sortOrder` (en `full`, primero `race_day_videos`). El mismo vídeo (ID de
  YouTube o URL normalizada) aparece una vez.
- Región: los vídeos con `country` siguen el filtro de las emisiones.
- Reproductor integrado: YouTube (`youtube-nocookie`, `playsinline`) con
  `embeddable` distinto de `false`; el resto, fila externa «<plataforma> ↗».
- Sin reproducción automática en acordeones, paneles y secciones; el modal de
  TV de la web sí arranca solo. La fila abierta va en seminegrita, sin rótulo de
  estado («Reproduciendo» retirado el 2026-11-11).

## Superficies

- Jornada: panel «Vídeos» (`#videos`), acordeón con el primero abierto. En
  pantalla ancha, mampostería: Perfil, Información y Revive en la columna
  principal; Puntos clave y Vídeos en la lateral. Terminada, la Información va
  antes que Revive. Web `stageVideosPanelHtml`; iOS `StageVideosPanel`; Android
  `StageVideosPanel` y `StageScreen`.
- Clasificaciones: vídeos de la jornada tras «Perfil y datos», mismo acordeón.
- Tarjeta terminada de Hoy y Competición: con vídeos propios y emisión íntegra,
  menú «Vídeos» / «Completa» («Videos» / «Broadcast»); con uno de los dos, un
  botón (`cardActions` / `cardVideoActions`).
- Sección Vídeos (`/videos/`, pestaña 3 de las apps): conmutador Ciclocross /
  Carretera (Ciclocross primero en la temporada CX; chincheta de Carretera solo
  en la web), días con cabecera, ventana de 14 días anclada al último día con
  vídeos y «Cargar más carreras» de 7 en 7 hasta el principio de la temporada.
  Cada carrera es una tarjeta que se despliega hacia abajo; plegada, solo la
  carrera y una flecha hacia abajo (que gira al desplegar). Filas: vídeos por
  tipo y, al final, las emisiones de Revive restantes. Sin vídeos, una sola
  emisión da en móvil el botón «Emisión ↗» sin desplegar y desde 761 px abre
  su panel lateral como el resto; varias emisiones despliegan la tarjeta. En
  web, desde 761 px, lista (320-380 px) y panel lateral acotados a 1040 px y
  alineados arriba. Al pie, «Ir a la etapa / carrera / prueba ›».
- Ciclocross en la sección y en la ficha (web `?view=videos`, iOS y Android):
  mismo acordeón (`videoRowsHtml` / `StageVideoList`), sin cabecera repetida,
  con tipo deducido del título (`Carrera completa`, `Resumen`, `Meta`; las
  emisiones de YouTube convertidas son `full`) y las emisiones de Revive
  restantes al final; en la ficha, con la columna lateral de contexto (Mapa y
  Horarios sin categoría resaltada) a la derecha en tablet vertical y
  horizontal (280/320).
- Orden CX (web y apps; decisión de Dani, 2026-11-14, que sustituye a la del
  2026-11-11 con la carrera completa delante): en la ficha y en la sección,
  los vídeos de `cx_videos` por categoría (ME, WE, MU, WU, MJ, WJ; lo común,
  sin categoría, delante) y, dentro de cada una, por tipo (carrera completa,
  resumen, meta y el resto) y después el orden cargado; al final, las
  emisiones convertidas («Carrera completa <categoría>», «Retransmisión
  completa») y el Revive, también por categoría. La TV en directo y el Revive
  de la ficha siguen el mismo orden de categorías; solo la lista de horarios
  conserva el orden cronológico del programa.
- Enlaces: `calendariociclismo://stage/<id>#videos`, `/jornada/<slug>/#videos`
  y `/en/stage/<slugEn>/#videos` abren la jornada desplazada al panel;
  `calendariociclismo://tab/videos`, la sección.

## SEO de la sección Vídeos

- El VPS publica `/videos/` y `/en/videos/` como familia propia
  (`tools/publicacion/familia-videos.mjs`): al cambiar vídeos, emisiones o
  jornadas, como mucho cada 10 s, y al cambiar el ciclocross. Usa el pintado de
  `tools/site/prerender-videos.mjs`, que también deja las dos páginas en el sitio
  base (`PRERENDER_VIDEOS=all` en `tools/publicacion/vps/base.sh`): son la
  plantilla y el respaldo.
- `prerender-videos.mjs` pinta la vista inicial con el código del navegador y la región de la audiencia principal (sin restricción, ES y
  EUROPA), y añade en el `<head>` JSON-LD `CollectionPage` con
  `BreadcrumbList` e `ItemList` (hasta 40 carreras de las dos disciplinas, con
  enlace a la jornada `#videos` o a la ficha CX `?view=videos`).
- Con conmutador (de agosto a marzo), la otra vista va en
  `<template data-videos-view>` y el conmutador de Carretera con la chincheta
  puesta en `<template data-videos-pin>`, cada uno con la huella de lo que pinta
  el navegador sin filtros. Las dos vistas traen los mismos días que el
  navegador (15 con vídeos como mínimo; `shownStartKey` en Carretera,
  `resultsStartKey` en Ciclocross): si trajeran menos, la lista crecería al
  llegar los datos. Carretera lleva además, ocultos, días anteriores de reserva
  hasta 80 KB (menos si la página pasaría de 256 KB). Cada tarjeta de
  carretera lleva `data-level` y `data-genders`; el panel, `data-ventana`,
  `data-desde` y `data-completo` (la reserva llega al principio de la
  temporada).
- El script en línea de `videos/index.html` (igual en `en/`) elige la vista
  antes del primer pintado (Carretera fijada con `cc_default_discipline`
  cambia a su plantilla), aplica el filtro de carretera guardado sobre las
  tarjetas (`window.ccVideosPreparar`) y atiende el conmutador hasta que
  `js/videos-feed.js` lo toma (`ccVideosListo`; la vista elegida pasa en
  `ccVideosVista`). Solo espera, con «Cargando vídeos», si el filtro deja menos
  de 15 días en lo que trae la página (fuera de temporada, WorldTour o
  Femenina, por ejemplo), con filtros de ciclocross o con una página de otra
  temporada.
- Un script en el `<head>` de las mismas páginas calcula la vista de partida
  (`ccVideosInicial`) y la pone en `html[data-videos-vista]`: mientras el
  parser no llega al script del cambio de vista, css/app.css oculta
  `#videosContent` si trae la otra vista, así que no se ve un fotograma de
  Ciclocross con Carretera fijada. También recoge en `ccVideosVista` un toque
  en el conmutador antes de ese script, que entonces abre esa vista.
- `js/videos-feed.js` conserva ese HTML sin capa de carga (`data-prerendered`
  con `htmlFingerprint`) y solo repinta si los datos vivos o la región del
  visitante dan otro HTML. El conmutador cambia a la vista del build mientras
  esa vista no tiene datos, y la vista que deja se guarda para volver a ella.
- **Datos sin Supabase:** la página publicada carga
  `tools/publicacion/cliente/isla-videos.js`, que espera a que el navegador esté
  libre para traer `js/videos-feed.js` (al momento con un filtro que pide más
  días, desde 761 px o al tocar la sección) y repite lo pulsado antes de que
  llegue. En el paquete, `js/services/video-feed-data.js` (lecturas de Supabase)
  se sustituye por `cliente/videos-datos-estaticos.js`, que lee `d/videos/ruta.json`,
  `d/videos/ruta-AAAA-MM.json` (los meses que pida un filtro o «Cargar más»),
  `d/videos/cx-<temporada>.json` y la versión `v/videos.txt`. Los dos módulos
  exponen las mismas funciones: un cambio en uno va también al otro.
- `video_feed_days` la usan también las apps; la web publicada ya no la llama
  desde el navegador, solo el publicador.
- Título visible para buscadores: `h1` «Vídeos de ciclismo» / «Cycling
  videos» (`videos.pageTitle`); título, descripción, canonical, hreflang, OG,
  sitemap y `llms.txt` en las páginas fuente.

## Analítica

- `video_open` con `platform` (`youtube`, `rtve_play`, `etb_on`, `raiplay`,
  `auvio`, `other`) y `video_kind`, en las tres plataformas.
- Pantallas `videos` (Carretera) y `videos_cx` (Ciclocross) de la sección
  Vídeos en iOS y Android, al abrir y en cada cambio de disciplina. Hoy registra
  `today` (Ruta) y `cyclocross` (CX); Calendario, `month` y `season`.
