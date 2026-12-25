# Push Notifications — arquitectura completa

Documentación técnica de notificaciones push.

3 plataformas: APNs (iOS), FCM (Android), Web Push (`sw.js` + VAPID). Todas guardadas en `push_subscriptions` con columna `platform` ∈ `ios|android|web`.

## Categorías de notificación (Fase 3 del plan 2.0, añadido 2026-05-07)

Las notificaciones se segmentan por tipo (`category`). Todas las categorías son gratuitas desde 4.3.

### Modelo

| Categoría | Tier | Cubre |
|---|---|---|
| `general` | Free (siempre activa, no se puede desactivar) | Anuncios admin, novedades, mejoras de la app — todo lo que entregaba la app 1.4.4. |
| `race_start` | Gratis | Aviso T-30 min antes del banderazo. |
| `tv_start` | Gratis | Aviso T-5 min antes de cada retransmisión. |
| `results` | Gratis | Aviso al guardarse la primera clasificación de la jornada (carretera). |

Las tres categorías enriquecidas dejaron de estar bloqueadas en 4.3.

### Esquema (migración `040_push_subscription_categories.sql`)

| Tabla | Cambio |
|---|---|
| `push_subscription_categories` (nueva) | `subscriptionId` FK a `push_subscriptions(id)` ON DELETE CASCADE + `category` con CHECK in (`general\|race_start\|tv_start\|results`) + UNIQUE(`subscriptionId`, `category`). Solo política RLS de SELECT pública; escritura solo vía RPC. |
| `scheduled_push_notifications` | Nueva columna `category TEXT NOT NULL DEFAULT 'general'` con mismo CHECK. |
| `push_notifications` | Misma columna `category` para historial. |
| Trigger `trg_push_subscriptions_default_category` | AFTER INSERT en `push_subscriptions` → inserta `'general'` automáticamente. Cubre la web (sigue insertando directo, sin pasar por la RPC) y cualquier cliente que no envíe categorías. No se dispara para UPDATEs (no interfiere con renovaciones de token ni con la RPC). |
| Backfill | Cada device preexistente (495 al aplicar) recibió `'general'` para preservar el baseline. |

### RPC `set_push_subscription_with_categories(p_token, p_platform, p_is_active, p_region, p_categories)`

Las apps dejaron de llamarla el 2026-05-13. La sustituyeron `full`, luego v2 y v3, y desde la 5.1 (publicada el 2026-10-19) llaman `set_push_subscription_v4`. Esas cuatro firmas antiguas se retiraron en `20261209105403_retire_legacy_push_rpcs.sql`. v3 permanece solo porque v4 la llama por dentro, sin `EXECUTE` para `anon`.

Una sola llamada atómica: upsert en `push_subscriptions` + `DELETE` + `INSERT` de categorías. `SECURITY DEFINER` con `search_path = public, pg_temp`, `GRANT EXECUTE` a `anon, authenticated`. Retorna el `id` de la subscripción.

Las apps iOS y Android la usan en lugar del upsert directo a la tabla. Beneficios:
1. Atómica — si algo falla, ni el upsert ni el reemplazo se aplican.
2. No requiere políticas RLS de escritura sobre `push_subscription_categories` (que serían difíciles de hacer seguras sin user account).
3. Una sola llamada de red.

### Edge Function `send-push` — filtro por categoría

`doSend(msg, adminClient, category = 'general')` hace:
```sql
SELECT deviceToken, platform, push_subscription_categories!inner(category)
FROM push_subscriptions
WHERE isActive = true
  AND push_subscription_categories.category = $category
```

Solo entrega a devices que tengan esa categoría activa. El handler valida estrictamente `category` contra los 4 valores permitidos (devuelve 400 si no coincide). Modos 1, 2 y 3 (inmediato / scheduled / processScheduled) propagan la categoría.

### Clientes

| Plataforma | Servicio / archivo | Persistencia | Default |
|---|---|---|---|
| iOS | `Services/NotificationCategoryService.swift` (`@MainActor @Observable`) | `UserDefaults` clave `notification_categories` (CSV de rawValues) | `{general}` |
| Android | `data/prefs/NotificationCategoryPreference.kt` + `AppPreferences.notificationCategories` | DataStore `notification_categories` (CSV) | `{GENERAL}` |
| Web | — (no envía categorías) | — | Trigger AFTER INSERT asigna `general` al primer registro |

`general` siempre está en el set y no se puede desactivar (los `setEnabled(.general, false)` son no-op). Las demás categorías se pueden activar sin compra.

### Sección Ajustes

- **iOS:** subsección "Tipos de notificación" dentro de `notificationsSection` en `SettingsView.swift`. Solo visible cuando push está activo.
- **Android:** mismo patrón en `SettingsScreen.kt` — `NotificationCategorySelector` + `NotificationCategoryRow`. Visible solo cuando `push == true`.

Al cambiar un toggle: persiste en DataStore/UserDefaults + dispara `pushManager.syncCategories()` (Android) / `manager.healSubscriptionIfNeeded()` (iOS) que re-invoca la RPC con el conjunto actualizado.

### Seguimiento de carreras CX (apps)

Las carreras de ciclocross se siguen individualmente, igual que las de carretera: el chip «Notificaciones» de la ficha CX (`CxRaceDetailView.swift` en iOS, `CxRaceScreen.kt` en Android) añade o quita la carrera de la lista persistida (`followed_cx_race_ids`) y la sincroniza con `set_push_subscription_v4` (`p_followed_cx_races`). No hay modos ni filtros CX, ni seguimiento por torneo. El chip solo aparece en las pruebas con resultados en directo (Mundial `CM`, Continental `CC`, Copa del Mundo `CDM` y los torneos Copa del Mundo, Superprestige y X2O), el mismo criterio que la espera de resultados.

El seguimiento es independiente del modo y los filtros de carretera y **no** activa automáticamente la categoría `cyclocross`. Un aviso `cxRace/<id>` exige la categoría `cyclocross` activa y la fila en `push_cx_race_subscriptions`. Ajustes ofrece la lista «Carreras de ciclocross seguidas» (`FollowedCxRacesView` / `FollowedCxRacesScreen`) para quitarlas con deslizamiento.

### Panel admin

La vista Notificaciones de `panel/app.html` (`js/panel/notifications.js`) tiene un solo formulario con los destinos de las dos disciplinas; el destino decide la categoría (`resolveCxPushTarget`) y la vía de envío es la misma:

- Carretera: categoría `general`; destinos de competición, jornada, dorsales, perfil, orden de salida, mercado de fichajes y equipo. El recuento filtra `push_subscription_categories.category='general'`.
- Ciclocross: categoría `cyclocross`; destinos `cxRace/<id>` y pestaña `cyclocross`. El recuento usa `cxPushSubscriberQuery`.
- Ciclocross a todo el público: con destino CX aparece la casilla «Enviar a todo el público (avisos generales)». Marcada, el envío lleva `cxBroadcast: true`, categoría `general` y el destino solo en el deep link (sin `cxRaceId`); el recuento es el de `general`. Sin marcar se conserva la normalización a `cyclocross`. La cola guarda la marca en `scheduled_push_notifications."cxBroadcast"` y «Enviar ahora» la reenvía. Detalle en `docs/runbooks/cc-cx-push.md`.
- `loadScheduledNotifications()` y `loadPushHistory()` reúnen `general` y `cyclocross` y omiten los avisos automáticos de manga (`cx_auto_dispatch`).

Todas las categorías son gratuitas.

### Reglas al modificar

- **Añadir categoría nueva** → tocar 5 sitios:
  1. `CHECK` constraint en migración (`push_subscription_categories.category`, `scheduled_push_notifications.category`, `push_notifications.category`).
  2. `VALID_CATEGORIES` en `supabase/functions/send-push/index.ts`.
  3. Enum iOS (`NotificationCategoryService.NotificationCategory`).
  4. Enum Android (`NotificationCategoryPreference`).
  5. Selector del panel admin + helper `pushCategoryLabel`.
- Ninguna categoría puede depender de Fundador o Amigo. `general` debe seguir siempre activa.
- Las apps que aún no se han actualizado a 2.0 siguen llamando al upsert directo (sin RPC). Eso es OK: el trigger AFTER INSERT les asigna `general` y siguen recibiendo lo de siempre.

## Avisos automáticos de resultados de carretera (2026-09-18)

Los avisos `results` de carretera ya no se programan por reloj. Antes
`auto_dispatch_premium_pushes()` los agendaba a `estimatedFinishTimeUtc + 30 min`
para las jornadas de las próximas 48 h, aunque no hubiera resultados. Ahora:

- El trigger `race_uci_stages_results_push` (función `private.trg_road_results_push()`)
  se dispara la primera vez que una clasificación `stage`/`gc` de scope `stage`
  pasa de `rowCount` 0 a >0 — volcado automático, edición del panel o PDF.
- Crea las dos notificaciones (es/en) con `scheduledAt = now()`, idempotentes por
  jornada vía `push_auto_dispatch` (`eventKey` `results-<raceDayId>-<lang>`), y
  llama a `process_scheduled_push_notifications()` para el envío inmediato.
- Solo jornadas con `dateKey` entre ayer y mañana (Europe/Madrid): una recarga
  histórica no notifica. El ciclocross conserva su dispatcher propio.
- `auto_dispatch_premium_pushes()` mantiene solo `race_start` y `tv_start`. Las
  programaciones `results` por reloj pendientes se cancelaron al desplegar.

## Textos y caducidad de los avisos automáticos (2026-12-05)

Formato elegido por Dani el 2026-12-05: la carrera en el título y un solo dato
en el texto. Imagen: el logo de la carrera (`races.logoUrl`; en ciclocross,
`cx_races.logoUrl` o el del torneo). Sin punto centrado en ningún aviso.

| Aviso | Título | Texto |
| --- | --- | --- |
| Salida (`race_start`) | «Vuelta del Biobío, etapa 4» | «Salida en 30 min. Lebu → San Pedro de la Paz, 152 km»; sin meta, «Lieja, 260 km»; sin lugares, «108 km» |
| Emisión (`tv_start`) | igual | «📺 Eurosport (HBO Max) en 5 min» |
| Resultados (`results`) | igual | «Resultados de la etapa» o «Resultados de la carrera» |
| CX, primera emisión | «Ruddervoorde» | «📺 Sporza en 5 min» |
| CX, resultados | «Ruddervoorde» | «Resultados oficiales» |

En inglés: «Starts in 30 min», «📺 <canal> in 5 min», «Stage results»/«Race
results», «Official results». En vueltas el título lleva «, etapa N» («, stage
N»). Migraciones `20261205111442_push_avisos_carrera_arriba_y_tv_cx`,
`20261205111743_push_cx_resultados_todas_las_categorias` y
`20261205112136_push_avisos_logo_y_emoji_tv`.

Ciclocross ya no avisa de la salida de cada manga. La primera emisión de cada
día se avisa por grupo de países 5 minutos antes (`cc-cx-push.md`), y los
resultados con un único aviso por carrera y día cuando todas sus categorías
están oficiales.

En Android, los avisos automáticos (`createdBy` `auto_dispatch` y
`cx_auto_dispatch`) con imagen se envían solo con datos (`imageStyle` =
`thumbnail`): desde la versión 786 la app pone el logo como icono grande y no
lo amplía al desplegar; las anteriores lo muestran en grande.

En iOS, `send-push` añade `aps.category` = `race_logo` a los mismos avisos
cuando llevan imagen (`imageAsThumbnail`). La extensión de servicio adjunta el
logo como siempre, y la extensión de contenido `NotificationContentExtension`
(categoría `race_logo`, `UNNotificationExtensionDefaultContentHidden`) despliega
el aviso con título, texto y el logo a 38 pt a la derecha. Con una extensión de
contenido el sistema no muestra el adjunto en el aviso desplegado. Como
`UNNotificationExtensionDefaultContentHidden` quita también el título y el
texto del sistema, la vista los repite. La app registra la categoría
en `AppDelegate`; las versiones sin la extensión (5.2.10 y anteriores) ignoran
la categoría y siguen ampliando el logo. La extensión enlaza
`UserNotificationsUI.framework` de forma explícita en `project.yml`: sin él se
cierra al arrancar y el aviso desplegado sale vacío.

Para probarlo en el simulador: `xcrun simctl push` no ejecuta la extensión de
servicio (Xcode 27.2), así que el aviso llega sin adjunto y la vista desplegada
sale sin logo. El logo se prueba con un aviso local con adjunto y la categoría
`race_logo`, programado desde un parche temporal de la app. El aviso se
despliega arrastrando el banner hacia abajo.

Límites de la imagen de un aviso manual: la extensión de servicio de iOS tiene
unos 24 MB y decodifica la imagen a tamaño completo antes de reducirla, así que
lo que cuenta son los píxeles, no el peso. Medido con su mismo código, una foto
de 1600 × 1067 (450 KB) llega a 22,6 MB de pico y no se adjunta (Van der Poel y
Van Aert, 19-12-2026); a 1200 px, 15,7 MB; a 1080 px, 13,5 MB. El botón «Subir»
del panel recodifica siempre a JPEG de 1080 px como máximo en el lado largo,
0,8 MP y 300 KB (`preparePushImage` de `js/panel/notifications.js`). Una URL
pegada a mano no se recodifica: el panel avisa al previsualizarla si excede
esos límites.

`send-push` cancela sin enviar los `race_start` y `tv_start` de
`auto_dispatch` que se procesan más de 10 minutos después de su `scheduledAt`
(`errorMessage` «Aviso automático caducado sin enviar»). Cubre las carreras
que vencen fuera de la franja 08:00–22:00 y las caídas del cron. Los
`results` sí se envían a las 08:00.

Quien sigue una jornada suelta recibe el `tv_start` de su grupo de países,
como el resto de públicos; antes recibía uno por cada grupo.

## Edge Function `supabase/functions/send-push/index.ts`

Tres modos en una sola función:
- **Inmediato:** payload normal → `doSend()`.
- **`scheduledAt`:** guarda en tabla `scheduled_push_notifications` (status `pending`) y retorna inmediatamente.
- **`processScheduled`:** lee filas `pending` con `scheduledAt <= now()` y las envía vía `doSend()` (helper compartido).

Ramas dentro de `doSend()`:
- `platform='ios'` → APNs HTTP/2 con JWT firmado en cada invocación.
- `platform='android'` → FCM HTTP v1 API con OAuth2 (token de service account generado on-the-fly).
- `platform='web'` → cifrado RFC 8291 (aes128gcm) + VAPID JWT.

## Envíos programados (añadido 2026-05-01)

El panel permite programar una notificación para que se envíe automáticamente en el futuro.

### Flujo

1. Admin rellena el formulario, activa "Programar para más tarde" y elige fecha/hora local.
2. Panel hace POST a `send-push` con `{ ..., scheduledAt: "<ISO UTC>" }` → edge function guarda en `scheduled_push_notifications` (status `pending`) y retorna inmediatamente.
3. Supabase `pg_cron` invoca `send-push` cada 5 minutos. La Edge Function solo reclama y entrega las pendientes entre las 08:00 y las 22:00 de España peninsular (`Europe/Madrid`), por lo que aplica correctamente CET/CEST; fuera de la franja las deja pendientes para la mañana siguiente.
4. La edge function actualiza atómicamente las `pending` con `scheduledAt <= now()` a `processing`, las envía una a una (reutilizando `doSend()`), e inserta cada envío en `push_notifications` (historial).
5. La sección "Programadas" del panel muestra estado en tiempo real (pending / failed / cancelled).

### Archivos clave

| Archivo | Qué hace |
|---|---|
| `supabase/migrations-archivo/032_scheduled_push_notifications.sql` | Tabla `scheduled_push_notifications` + RLS + índice parcial (aplicada sin registro en `schema_migrations`) |
| `supabase/functions/send-push/index.ts` | Tres modos: inmediato / `scheduledAt` / `processScheduled` |
| `supabase/migrations/036_pg_cron_scheduled_push.sql` | Crea el job `pg_cron` que invoca `processScheduled` cada 5 min |
| `.github/workflows/scheduled-push.yml` | Ejecución manual de diagnóstico de `processScheduled` con `CRON_SECRET` |
| `panel/app.html` | Toggle "Programar para más tarde" + campo datetime-local + sección "Programadas" |
| `js/panel/notifications.js` | `loadScheduledNotifications()`, `cancelScheduledNotification()`, lógica en `sendPushNotification()` |

**Secret de GitHub necesario:** `CRON_SECRET` (Settings → Secrets → Actions del repo).

**Cancelación:** El panel hace `UPDATE status='cancelled' WHERE status='pending'` — si el cron ya lo reclamó (`processing`) no se puede cancelar.

**Reclamación atómica:** La edge function hace un único UPDATE `pending → processing` con `.lte('scheduledAt', now)` y `.select()`. Si dos runners corren a la vez, solo uno obtiene filas (el segundo UPDATE no encuentra `pending`). Evita doble envío sin necesidad de tabla de locks.

## Web Push (añadido 2026-04-30)

| Archivo | Qué hace |
|---|---|
| `sw.js` (raíz) | Service Worker: manejador `push` → `showNotification`, `notificationclick` → abrir URL |
| `js/push-web.js` | Registro del SW, `subscribe()`, `unsubscribe()`, upsert en `push_subscriptions` |
| `manifest.json` | Web App Manifest mínimo (necesario para SW en todos los navegadores) |
| `index.html` / `en/index.html` | Botón `btn-alerts` + modal de onboarding + inline script de control |

### VAPID keys

Generadas con `web-push generate-vapid-keys`:
- `VAPID_PUBLIC_KEY` (pública, no sensible): hardcodeada en `js/config.js` y `js/config.template.js`.
- `VAPID_PRIVATE_KEY` + `VAPID_PUBLIC_KEY`: secrets de la Edge Function `send-push` (Supabase Dashboard → Edge Functions → send-push → Secrets).

### Suscripciones web

En `push_subscriptions`: `platform='web'`, `deviceToken = JSON.stringify(PushSubscription.toJSON())`.

### UX en la web

La web no ofrece alertas push en la jornada ni tiene barra de acciones aparte
(`.ical-bar`, retirada el 2026-12-08): «Añadir al calendario» va al final de la
tira de acciones de la tarjeta de cabecera (`js/stage/ical-modal.js`).

Texto del modal: el de la antigua pantalla de notificaciones de las apps (anterior a la bienvenida única de la 5.2.2), con "web" en lugar de "app".
