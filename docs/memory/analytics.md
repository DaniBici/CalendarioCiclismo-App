# Analytics — Google Analytics (web) + Firebase Analytics (apps)

Documentación técnica de Google Analytics.

## Web — Google Analytics 4

- **ID de medición:** `G-80SPH05B5W` (secret `GA_MEASUREMENT_ID`, inyectado en `js/config.js` por `build-site.yml`).
- **Consentimiento previo estricto** (`js/cookie-consent.js`, desde el 2026-10-21): sin elección no se pide nada a Google. No hay temporizador ni cierre sin elegir.
  - Panel no modal (`<section class="cookie-panel">`, primer hijo de `<body>`) abajo a la derecha; en móvil, sobre la barra inferior. Título «Analítica opcional», texto con enlace a `privacidad.html#cookies` (`/en/privacy/#cookies`) y dos botones idénticos: «Aceptar analítica» y «Rechazar analítica».
  - Elección en `localStorage`, clave `cc-cookie-consent`: `{v: 1, choice: 'accepted' | 'rejected', decidedAt, expiresAt}`. Caduca a los 180 días (`TTL`); un registro caducado, mal formado o del formato anterior (texto `accepted` / `rejected`) se borra y el panel vuelve a mostrarse. La clave de sesión retirada `cc-cookie-later` se borra.
  - «Gestión de cookies» en el pie reabre el mismo panel, con el foco en el título y la elección vigente en la línea de estado (`role="status"`). Con elección vigente, Escape lo cierra sin cambiarla.
  - Si el almacenamiento falla, la analítica no arranca y un rechazo se aplica a la página abierta (`ccConsent.saved()` = `false`).
  - API: `window.ccConsent.get()` → `'accepted' | 'rejected' | null`, `.expiresAt()`, `.saved()`; evento `cc-consent` en `window` con la elección en `detail`. Se reconcilia con otras pestañas (`storage`), la caché de ida y vuelta (`pageshow`) y la caducidad (`visibilitychange`).
- **Carga de GA** (`js/analytics.js`, tras `cookie-consent.js`):
  - Solo con `ccConsent.get() === 'accepted'`, al cargar o al aceptar. `ga-disable-<ID>` queda en `true` mientras no se acepta.
  - Consent Mode por defecto: `analytics_storage: 'granted'`; `ad_storage`, `ad_user_data` y `ad_personalization`: `'denied'`. `allow_google_signals` y `allow_ad_personalization_signals` en `false`.
  - `cookie_expires` = segundos que faltan para `expiresAt`: las cookies `_ga` y `_ga_*` no sobreviven a la elección.
  - Sin aceptación vigente, borra al cargar las cookies `_ga`, `_ga_*`, `_gid` y `_gat*` del host y de sus dominios padre (restos del aviso anterior incluidos).
  - Retirada (rechazo, caducidad u otra pestaña con GA cargado): `ga-disable` a `true`, vacía `dataLayer`, quita el script, borra las cookies y recarga la página.
  - No se recortan el referer ni los parámetros de campaña: el panel consulta `sessionSource` y `pagePath`.
- **Page view manual:** `gtag` se inicializa con `send_page_view: false`; cada SPA dispara `page_view` al navegar (`window.__spaDrivenAnalytics`) y las páginas estáticas reciben uno en `load`. Si la aceptación llega con la página abierta, se envía un `page_view` de la página actual, porque el de la carga no llegó a enviarse.
- **Exclusión admin:** detecta token de Supabase Auth en `localStorage` y no carga GA.
- **Serie histórica:** hasta el 2026-10-21 el aviso se autoaceptaba a los 10 s y medía casi todas las visitas web. Desde esa fecha solo cuenta a quien acepta; las cifras web de Métricas no son comparables entre ambos periodos.
- **Estimación sin el filtro del consentimiento:** el informe `web_capture` de `ga-analytics` compara las sesiones orgánicas de Google en GA4 con los clics de Search Console y devuelve la parte de las visitas web que GA4 registra (52 % entre el 5-11 y el 2-12-2026). El panel muestra con ella los usuarios extrapolados en el KPI «Usuarios», la tarjeta Web y las gráficas (tramo aclarado sobre la web), con la cifra medida al lado, pequeña y con asterisco, y sin texto explicativo. En rangos mixtos que cruzan `CONSENT_START` (como «Desde inicio web» u octubre de 2026), `web_capture` devuelve `status: 'partial'` con la tasa calculada desde `CONSENT_START`: el panel deja el KPI y Plataformas con el dato medido y extrapola solo las barras diarias y semanales a partir de esa fecha (prorrateando la semana del cambio). La referencia `CAPTURE_BASELINE` (0,83 sesiones por clic con autoaceptación) y la fecha `CONSENT_START` viven en la función: si el aviso cambia de régimen, actualizar la fecha y, si vuelve a medir a todos, la referencia. Requiere la cuenta de servicio `ga-reader` como usuario «Restringido» en Search Console y la Search Console API activada en `calendario-ciclismo-analytics`.

## iOS — Firebase Analytics

- **Config:** `ios-app/CalendarioCiclismo/GoogleService-Info.plist` (local en el Mac, en `.gitignore`). Plantilla con `IS_ANALYTICS_ENABLED=false`.
- **Archivo:** `Services/AnalyticsService.swift`.
- **Toggle:** Settings → Privacidad → "Estadísticas de uso". Persistido en `UserDefaults` clave `analytics_enabled`. **Default ON (opt-out):** si la clave no existe, `stored ?? true` activa analytics automáticamente.
- **API:** `Analytics.setAnalyticsCollectionEnabled(bool)` para activar/desactivar. Helpers `logScreenView(screenName:parameters:)` y `logEvent(name:params:)`.
- **Onboarding:** sin pantalla de consentimiento dedicada. El onboarding de analytics se eliminó en 1.4.5 al pasar al modelo opt-out; analytics arranca activado y se desactiva desde Ajustes → Privacidad.
- **Pantallas trackeadas con parámetros (idénticas a Android):**
  - `upcoming` / `upcoming_cx` — `category_filter` (5.5).
  - `today` — `category_filter`.
  - `month` — `year`, `category_filter`.
  - `season` — `year`, `category_filter`, `country_code`.
  - `videos` / `videos_cx` — sin parámetros (5.2.0).
  - `search` — `search_query`.
  - `race_detail` — `race_id`, `race_name`.
  - `stage_detail` — `race_day_id`, `stage_name`, `race_name`.
  - `elevation_profile` — `race_day_id`.
  - `startlist` — `race_id`, `race_name`.
  - `settings` — sin parámetros.
- **Sin IDFA:** no se solicita el identifier publicitario.

## Android — Firebase Analytics

- **Config:** `google-services.json` (proyecto `calendario-ciclismo-69371`). En CI viene de secret `GOOGLE_SERVICES_JSON_BASE64`.
- **Manifest:** `firebase_analytics_collection_enabled=false` por defecto — es el estado **antes** de aplicar el consentimiento; en el primer arranque `applyStoredConsent()` lo activa (default ON).
- **Archivo:** `data/analytics/AnalyticsService.kt`.
- **Toggle:** DataStore Preferences clave `analytics_enabled`. **Default ON (opt-out)** (`?: true` en `AppPreferences`); se aplica en `CalendarioCiclismoApp.onCreate()` vía `applyStoredConsent()` (blocking) antes del primer `screen_view`.
- **API:** `FirebaseAnalytics.setAnalyticsCollectionEnabled(bool)`. Mismos helpers que iOS (`logScreenView`, `logEvent`).
- **Onboarding:** sin pantalla de consentimiento dedicada (modelo opt-out, igual que iOS).
- **Pantallas trackeadas con parámetros (idénticas a iOS):**
  - `upcoming` / `upcoming_cx` — `category_filter` (5.5).
  - `today` — `category_filter`.
  - `month` — `year`, `category_filter`.
  - `season` — `year`, `category_filter`, `country_code`.
  - `videos` / `videos_cx` — sin parámetros (5.2.0).
  - `search` — `search_query`.
  - `race_detail` — `race_id`, `race_name`.
  - `stage_detail` — `race_day_id`, `stage_name`, `race_name`.
  - `elevation_profile` — `race_day_id`.
  - `startlist` — `race_id`, `race_name`.
- **Sin GAID:** no se solicita el ID de publicidad.

> **Importante — paridad para reportes del panel admin:** los nombres de parámetros y de pantalla deben coincidir EXACTAMENTE entre iOS y Android, porque los reportes `top_races` y `top_stages` agrupan por `customEvent:race_id` + `customEvent:race_name` (carreras) y `customEvent:stage_name` + `customEvent:race_name` + `customEvent:race_day_id` (etapas) en GA4. Si Android envía `stage_id` en lugar de `race_day_id`, o no envía `race_name`, los datos no se mezclan en el mismo reporte. Estos parámetros también tienen que estar registrados como **Dimensiones personalizadas** (ámbito Evento) en GA4 Admin → Custom Definitions de la propiedad de apps; sin registrarlas, la Data API responde `400 INVALID_ARGUMENT`.

> **Implementación Android:** `race_detail` y `stage_detail` se loggean desde `RaceScreen.kt` y `StageScreen.kt` (no desde `AppNavHost`), porque `AppNavHost` solo tiene los IDs de la ruta y necesitamos los nombres del ViewModel. El `LaunchedEffect(state)` dispara cuando el state pasa a `Ready`. Mismo patrón que iOS con `.onAppear` tras cargar.

## Eventos personalizados (`logEvent`)

Emitidos en **ambas plataformas** con los mismos nombres y parámetros:

| Evento | Parámetros | Notas |
|---|---|---|
| `onboarding_view` | `onboarding_step` | Pasos de la bienvenida única, al mostrarse cada uno: `language_announcement`, `notifications` y `premium_showcase` (nombres anteriores a la 5.2.2, conservados). `offline` es histórico. |
| `onboarding_action` | `onboarding_step`, `action` | Idioma: `es` o `en`. Notificaciones: `accepted` o `skipped`. Apoyo: `open_support` u `open_contributions` al abrir la hoja; `continue_free`, `continue_founder` o `continue` al entrar en la app. |
| `support_view` | `source` | Origen del acceso a la pantalla de sostenimiento. |
| `support_subscribe_tap` | `plan`, `source` | `plan`: `monthly`/`yearly`. |
| `support_contribution_tap` | `product_id` | Aportación puntual seleccionada. |
| `support_restore_tap` | — | Solicitud de restauración. |
| `support_purchase_success` | `plan`, `product_id` | Compra de Amigo o aportación confirmada. |
| `support_purchase_error` | `plan`, `error` | Error de compra. |

> **Android — compra:** `support_purchase_success`/`support_purchase_error` se emiten desde `BillingManager` vía callbacks que `PremiumService` conecta con `analytics.logEvent`. El `plan` se rastrea desde el `basePlanId` lanzado en `launchSubscription`; `support_restore_tap` se emite al solicitar una restauración.

> **Alcance:** estos eventos de compra alimentan el embudo de GA4/Firebase Console, **no** los reportes del panel admin (`ga-analytics`), que solo usan `screen_view` (top_screens/top_races/top_stages/app_content) + métricas estándar + `push_subscriptions`.

> **`top_stages` y las pruebas de un día (2026-06-28):** el reporte "Etapas más vistas" filtra las pantallas sin carrera (Hoy/Buscar/Ajustes/feed) por `customEvent:race_day_id` (`(not set)`/`''`), **no** por `stage_name`. Motivo: las pruebas de un día (clásicas, Campeonatos Nacionales) tienen `stageNumber` NULL → `stageLabel`=`""` → `stage_name` vacío, pero `race_day_id` poblado; filtrar por `stage_name` las descartaba injustamente. El informe `top_stages` ya no lo consume el panel (sustituido por `app_content` el 2026-10-15).

## Privacidad — resumen

- **iOS y Android: Default ON (opt-out).** La web es opt-in estricto: sin aceptación expresa no carga Google Analytics.
- **Sin identificadores publicitarios:** ni IDFA (iOS), ni GAID (Android), ni cookies de seguimiento entre sitios (web).
- **Consentimiento granular:** push, offline y analytics se piden por separado en Settings → Privacidad.

## Pantallas de sección y de ciclocross (`screen_view` sin `race_day_id`)

Ambas plataformas emiten, con el mismo nombre:

| Pantalla | Parámetros | Notas |
|---|---|---|
| `transfers`, `transfers_team` | — | Mercado de fichajes y detalle de equipo. |
| `results_feed`, `uci_team_ranking` | — | Últimos resultados y ránking UCI de equipos. |
| `results_feed_cx` | — | Pestaña Ciclocross de Resultados. En iOS desde 5.1.1. |
| `results` | `race_id`, `race_name`, `race_day_id`, `stage_name` | Clasificación de una carrera de carretera. |
| `cyclocross` | — | Pestaña Ciclocross (agenda general). |
| `upcoming`, `upcoming_cx` | `category_filter` | Sección Próximas: Carretera y Ciclocross, al abrir y en cada cambio de disciplina. Desde 5.5. |
| `videos`, `videos_cx` | — | Sección Vídeos: Carretera y Ciclocross, al abrir y en cada cambio de disciplina. Desde 5.2.0. |
| `cx_tournament` | `race_id`, `race_name` | Página de torneo. `race_id` es el id del torneo. Desde 5.1.1. |
| `cx_race` | `race_id`, `race_name` | Ficha de carrera de ciclocross. Desde 5.1.1. |
| `teams` | — | Portada de Equipos. Desde 6.0. |
| `team_profile` | `team_id`, `team_name` | Ficha de equipo, con el nombre ya cargado. Desde 6.0. |
| `rider_profile` | `rider_id`, `rider_name` | Ficha de corredor, con el nombre ya cargado. Desde 6.0. |

Evento `video_open` (5.2.0, web y apps): `platform` (`youtube`, `rtve_play`, `etb_on`, `raiplay`, `auvio`, `other`) y `video_kind` (`full`, `summary`, `last_km`, `other`) al abrir un vídeo o una emisión desde los paneles y la sección Vídeos (`docs/memory/videos.md`).

`cx_race` y `cx_tournament` reutilizan `race_id` y `race_name`, ya registrados como dimensiones personalizadas; no llevan `race_day_id`. `team_profile` y `rider_profile` usan `team_id`, `team_name`, `rider_id` y `rider_name`, registrados como dimensiones de evento en la propiedad de apps el 2026-12-21; GA4 no las rellena con datos anteriores a esa fecha. Antes de la 5.1.1, iOS no registraba la ficha ni el torneo y Android registraba la plantilla de la ruta (`cx_race/{raceId}?…`). `AppNavHost` registra con `destination.route` cualquier ruta que no excluya, de modo que una pantalla nueva con argumentos debe excluirse allí y registrarse desde su composable; de otro modo llega la plantilla sin identidad. Hoy `startlist/…`, `start_order/…`, `results/…` y `transfers_team/…` registran además la plantilla; el panel la ignora.

## Panel admin

La vista Métricas de `panel/app.html` (`js/panel/analytics.js`) consume la edge function `ga-analytics`. Muestra dos rankings con la misma estructura y nombres equiparables: «Contenidos más vistos (apps móviles)» (informe `app_content`, `buildAppContent`) y «Contenidos más vistos (web)» (informe `web_content`, `buildWebContent` en `supabase/functions/ga-analytics/web-content.ts`).

| Contenido | Tipo | Apps (`app_content`) | Web (`web_content`) |
|---|---|---|---|
| Una prueba de un día | Carrera | `race_detail`, `stage_detail`, `results`, `startlist`, `start_order`, `elevation_profile`, `route_map`, `climb_detail`, agrupadas por `race_name` | `/competicion/`, `/jornada/`, `/inscritos/`, `/resultados/`, `/perfil/`, `/mapa/`, `/orden-salida/`, `/modal/` y sus `/en/…`, resueltas a `races.id` |
| Una etapa de una vuelta por etapas | Etapa | `stage_detail`, `results`, `start_order`, `elevation_profile`, `route_map`, `climb_detail`, agrupadas por `race_day_id`; se rotula «Carrera · Etapa n» | `/jornada/`, `/perfil/`, `/mapa/`, `/orden-salida/`, `/resultados/<slug>/etapa-n/` y sus `/en/…`, agrupadas por carrera y etapa |
| La vuelta por etapas fuera de sus etapas | Ficha e inscritos | `race_detail`, `startlist` y las `results` sin `race_day_id`, agrupadas por `race_name` | `/competicion/`, `/inscritos/`, `/resultados/<slug>/`, `/modal/` y sus `/en/…` |
| Una carrera de ciclocross | Carrera de ciclocross | `cx_race` (todas las categorías), agrupada por `race_id` | `/ciclocross/<slug>/`, `/inscritos/`, `/resultados/` y sus `/en/cyclocross/…`, resueltas a `cx_races.id` |
| Un torneo de ciclocross | Torneo de ciclocross | `cx_tournament`, agrupado por `race_id` | `/ciclocross/torneos/<slug>/` y `/en/cyclocross/series/<slug>/` |
| Hoy de carretera | Pestaña / Sección | `today` | `/hoy/carretera/`, `/en/today/road/`, y `/` o `/hoy/` cuando todo el rango es temporada de carretera |
| Hoy de ciclocross | Pestaña / Sección | `cyclocross` | `/hoy/ciclocross/`, `/en/today/cyclocross/`, y `/hoy/` (o `/` y `/ciclocross/` antes del 2026-12-09) en temporada de ciclocross |
| Próximas de carretera | Pestaña / Sección | `upcoming` (desde 5.5) | `/proximas/carretera/`, `/carretera/`, `/en/upcoming/road/`, `/en/road/` y `/proximas/` en temporada de carretera |
| Próximas de ciclocross | Pestaña / Sección | `upcoming_cx` (desde 5.5) | `/proximas/ciclocross/`, `/ciclocross/`, `/en/upcoming/cyclocross/`, `/en/cyclocross/` y `/` o `/proximas/` en el tramo de portada de Próximas CX (`2026-12-09`–`2027-01-03`) |
| Resultados | Pestaña / Sección | `results_feed`, `results_feed_cx`, `uci_team_ranking` y `season_wins`: todas las vistas de la pestaña Resultados | `/resultados/`, `/resultados/ciclocross/` y sus `/en/results/…` (Ránking UCI y Victorias aparecen como secciones propias agrupando género, trienio e idioma) |
| Vídeos | Pestaña / Sección | `videos` («Vídeos de carretera») y `videos_cx` («Vídeos de ciclocross») | `/videos/` y `/en/videos/` («Vídeos»; las subrutas por disciplina se rotulan igual que en apps) |
| Fichajes | Pestaña / Sección | `transfers` y `transfers_team` | `/fichajes/` y `/en/transfers/` |
| Equipos | Pestaña / Sección | `teams` (desde 6.0) | `/equipos/` y `/en/teams/` |
| Un equipo | Equipo | `team_profile`, agrupada por `team_id` (desde 6.0); los 6 femeninos con homónimo masculino llevan «(femenino)» | `/equipos/<slug>/`, `/en/teams/<slug>/`, `/equipo/<antiguo>/` y `/en/team/<antiguo>/` (con o sin `-2027` y `-me`), resueltos al mismo `teamId` |
| Un corredor | Corredor | `rider_profile`, agrupada por `rider_id` (desde 6.0) | `/corredores/<id>/`, `/en/riders/<id>/`, `/corredor/<id>/` y `/en/rider/<id>/` |
| Calendario | Pestaña / Sección | `month` y `season`: Mes y Temporada son la misma pestaña | `/calendario/`, `/en/calendar/`, `/calendario-mes.html` y `/temporada.html` |
| Fichas y torneos sin nombre | Ciclocross | Plantillas `cx_race/…` y `cx_tournament/…` de las apps anteriores a la 5.1.1 | — |

Cada grupo se consulta aparte en GA4 para que los usuarios se deduplicen dentro del contenido; sumar los usuarios de pantallas o rutas distintas los contaría dos veces. En `web_content`, tras una primera consulta por `pagePath`, cualquier grupo del top 15 que reúna más de una ruta cruda se reconsulta con `inListFilter` para obtener sus usuarios deduplicados. En rangos que cruzan un cambio de portada o de temporada, `/`, `/proximas/`, `/hoy/` y `/ciclocross/` se rotulan como «Portada», «Próximas», «Hoy» y «Ciclocross» para no mezclar periodos distintos. Una carrera es una vuelta por etapas si alguna de sus jornadas tiene `stage_name` (apps) o `raceFormat !== 'one_day'` (web). La lista de inscritos es de toda la carrera y no se reparte entre etapas: va en «Ficha e inscritos». El nombre de etapa en inglés («Stage 3», «Prologue») se normaliza a castellano («Etapa 3», «Prólogo»). Las fichas y las pruebas de un día en apps se identifican por `race_name`: dos ediciones con el mismo nombre dentro del rango se suman. En web, si dos ediciones distintas coinciden en tipo y nombre dentro del top, añaden su año o temporada entre paréntesis. Quedan fuera del ranking Ajustes (apps) y las páginas utilitarias o de sistema (web: `/apps/`, `/suscripcion/`, `/privacidad.html`, `/panel/`, etc.). Una pantalla de carrera nueva solo entra en el ranking de apps si lleva `race_name` y se añade a `ROAD_RACE_SCREENS` en `ga-analytics`. `panel/health.html` cubre el estado editorial y no consume GA.
