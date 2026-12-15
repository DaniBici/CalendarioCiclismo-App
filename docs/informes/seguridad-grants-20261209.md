# Privilegios de anon, funciones y deriva de migraciones

Lectura de producción del 2026-12-09 (proyecto `bcecwlkynpgovnzhbpah`) y del
código de la web, iOS, Android, el panel, las Edge Functions, los scripts del
VPS y GitHub Actions.

## Aplicado en producción 2026-12-09

Dani aplicó las cuatro migraciones. Las comprobaciones posteriores pasaron.
El SQL registrado es el de estos archivos:

| Versión | Nombre |
|---|---|
| `20261209105241` | `revoke_anon_table_writes` |
| `20261209105306` | `split_duplicate_select_policies` |
| `20261209105321` | `index_uci_ranking_penalties_stage_ref` |
| `20261209105403` | `retire_legacy_push_rpcs` |

La marcha atrás sigue en `supabase/migraciones-pendientes/*.down.sql`. No se
registra. `parse-startlist` sigue desplegada (v47). Dani tiene que borrarla
en el panel de Supabase: Edge Functions, `parse-startlist`, eliminar. El
comando equivalente, que este registro no ejecuta, es
`supabase functions delete parse-startlist --project-ref bcecwlkynpgovnzhbpah`.

## Qué usa cada cliente

La web (`js/supabase-client.js`), iOS, Android y el widget iOS entran con la
clave anónima. No hay sesión de usuario. El panel usa la misma clave y, tras
el inicio de sesión, el JWT del administrador: el rol efectivo es
`authenticated`. `public.cc_check_request()` deja pasar a `anon` y, si el rol
es `authenticated`, solo deja escribir a `private.is_admin()` o a las RPC
`set_push_subscription_*`.

Los scripts del VPS usan `cc_publicador` (lectura), `cc_results_worker`,
`cc_uci_catalog_owner`, `postgres` o `service_role`, según el script. No usan
`anon`. GitHub Actions no escribe tablas: `scheduled-push.yml` llama a
`send-push` con `CRON_SECRET`.

`service_role` tiene `BYPASSRLS`. `anon` y `authenticated` no. RLS está
activa y no forzada en las tablas de abajo. `TRUNCATE` no consulta las
políticas: por eso se revoca aunque la API de PostgREST no lo envíe.

Las apps publicadas llaman `set_push_subscription_v4` y
`delete_push_subscription`. Esas dos se quedan. Las anteriores se retiran en
`retire_legacy_push_rpcs.sql` porque su reemplazo lleva publicado más de un
mes. El corte es el 2026-11-09.

### Matriz de lo que cambia

Operación que el código hace hoy. «—» significa que ese cliente no nombra la
relación. El panel escribe como `authenticated`. La web y las apps leen como
`anon`.

| Relación | web | iOS | Android | panel | edge / VPS | Cambio |
|---|---|---|---|---|---|---|
| `assets`, `broadcasts`, `race_days`, `races`, `teams`, `team_seasons`, `today_highlights` | SELECT | SELECT | SELECT | SELECT, INSERT, UPDATE, DELETE | `cc_publicador` SELECT; algunos también `cc_agent` | Quitar IUD y TRUNCATE a `anon`. Quitar TRUNCATE, REFERENCES, TRIGGER y MAINTAIN a `authenticated`. |
| `challenge_groups` | SELECT | SELECT | SELECT | SELECT, INSERT, UPDATE, DELETE | `cc_publicador` SELECT | Igual. |
| `startlist_teams`, `start_order_entries_resolved` | SELECT | SELECT | SELECT | `startlist_teams`: SELECT, UPDATE, DELETE. La vista: no la escribe | `cc_publicador` SELECT | Igual. La vista es `security_invoker`. |
| `start_order_entries`, `startlist_riders` | — | — | — | SELECT, INSERT, UPDATE, DELETE | workers y `cc_agent` donde ya tenían DML | Igual. Las apps leen `startlist_riders_resolved`, que no está en esta lista. |
| `race_uci_links` | — | — | — | SELECT, INSERT, UPDATE, DELETE | `cc_results_worker` y `cc_agent` DML | Igual. |
| `race_uci_results`, `race_uci_stages` | SELECT | SELECT | SELECT | SELECT, INSERT, UPDATE, DELETE | `cc_results_worker` DML, `cc_publicador` SELECT | Igual. |
| `rider_transfers`, `rider_team_affiliations` | SELECT | SELECT | SELECT (`rider_team_affiliations`; transferencias no) | SELECT, INSERT, UPDATE, DELETE | `cc_agent` DML; catálogo UCI según la tabla | Igual. |
| `riders_men`, `riders_women` | SELECT de columnas | SELECT de columnas | SELECT de columnas | SELECT, INSERT, UPDATE, DELETE sobre el nombre de tabla dinámico | `cc_results_worker` DML | Quitar IUD y TRUNCATE de tabla. El SELECT por columna de `anon` se queda. `birthDate` ya no era legible por `anon`. |
| `race_classifications`, `race_day_videos`, `cx_race_featured`, `uci_team_rankings` | SELECT | SELECT | SELECT | `race_classifications` y `cx_race_featured`: escritura. Vídeos: RPC `save_race_day_videos` como `authenticated` | `cc_publicador` SELECT donde ya lo tenía | `anon` no tenía IUD; se le quita TRUNCATE y privilegios de mantenimiento. `authenticated` conserva IUD y SELECT. |
| `push_notifications` | — | — | — | SELECT | `send-push` INSERT con `service_role` | Quitar IUD y TRUNCATE a `anon`. La política de lectura pública se queda. |
| `push_auto_dispatch`, `push_race_filters`, `push_race_subscriptions`, `push_stage_subscriptions`, `push_subscription_categories` | — | — | — | — | las escribe `set_push_subscription_*` como `SECURITY DEFINER` (dueño `postgres`) | Igual. Ningún cliente las nombra. SELECT público se conserva. |
| `push_subscriptions` | — | SELECT en `pushSubscriptionCount`, sin llamadas; RLS solo deja leer a un admin | — | SELECT | `send-push` con `service_role`; `js/cx/push.js` usa el cliente que le pasan | No entra en el revoke de IUD: `anon` ya no tiene DML. Sigue sin SELECT de tabla para `anon`. |
| `pg_cron_config` | — | — | — | — | `send-push` hace UPSERT con `service_role`. pg_cron lee como `postgres` | `REVOKE ALL` a `anon` y a `authenticated`. `service_role` y el propietario siguen. |
| `daily_featured_races`, `saneo_0819_*`, `uci_ranking_penalties`, `uci_ranking_seasons`, `uci_rider_ranking`, `uci_team_ranking_official` | — | — | — | — | dueño, `service_role` o `cc_agent` según la ACL actual | Quitar a `anon` el TRUNCATE (y IUD si lo tenía). No se toca `service_role`. |
| `cx_race_featured`, `race_day_videos` (políticas) | SELECT | SELECT | SELECT | escritura de destacados CX; vídeos por RPC | — | La política `FOR ALL` de admin pasa a INSERT, UPDATE y DELETE. La de lectura no se toca. |
| `uci_ranking_penalties.stageRef` | — | — | — | — | — | Índice nuevo. `raceId` ya lo tenía. |

`TRUNCATE` no aparece en el código de ningún cliente.

### RPC que se quedan

| RPC | Quién la llama | Rol | Decisión |
|---|---|---|---|
| `set_push_subscription_v4` | iOS y Android actuales | `anon` (`authenticated` también puede) | Se conserva. Llama a v3 por dentro. |
| `set_push_subscription_with_categories` | ninguna desde el 2026-05-13 | `anon` | Se elimina. La sustituyó `full` el mismo día; la versión de tienda que ya no la llama es la 3.0.1, en producción el 2026-06-11. |
| `set_push_subscription_full` | ninguna desde el 2026-05-13 | `anon` | Se elimina. La sustituyó v2 el mismo día y v3 el 2026-05-14. Misma publicación, 3.0.1 el 2026-06-11. |
| `set_push_subscription_v2` (dos firmas) | ninguna desde el 2026-05-14 | `anon` | Se eliminan. La sustituyó v3 el 2026-05-14, en producción con la 3.0.1 el 2026-06-11. |
| `set_push_subscription_v3` | ninguna desde la 5.0 (código 2026-09-12); la 4.4.1 del 2026-09-06 aún la llamaba | `anon` | No se borra: v4 la llama. Se revoca `EXECUTE` a `anon`. El reemplazo v4 salió en la 5.1, publicada el 2026-10-19. |
| `delete_push_subscription` | iOS y Android | `anon` y `authenticated` | Se conserva. No comprueba `is_admin`; borra por token. Es el diseño de la baja del dispositivo. |
| `widget_day` | widget iOS (POST con la clave anónima) y Android | `anon` | No es `SECURITY DEFINER`. No se toca. |
| `video_feed_days`, `featured_races_for_dates`, `cx_next_race_date` | web, iOS, Android | `anon` | No se tocan. |
| `admin_*`, `prepare_startlist_import`, `apply_startlist_import`, `get_startlist_import`, `ensure_startlist_team`, `resolve_uci_results`, `cx_rename_rider`, `refresh_startlist_scores`, `refresh_uci_team_rankings`, `uci_team_ranking_preview`, `uci_team_ranking_unattributed` | panel (`js/startlist/import.js` lo importa el panel) | `authenticated` | El cuerpo menciona `is_admin` o el guard de importación. `cc_check_request` corta al usuario que no es admin. No se revoca `EXECUTE`. |

Las fechas salen del código y de los changelogs, no de una etiqueta git (solo hay `release/1.4.5`). El 2026-06-02 iOS y Android ya llaman a v3 (`9a7b891cd2c`); el changelog de iOS anota la 3.0.1 en producción el 2026-06-11 (`12b903fb0a7`). El 2026-09-06 la 4.4.1 sigue llamando a v3 (`1c712890fa4`). v4 entra en el código de la 5.0 el 2026-09-12 (`bf5b9c6f7ac`, `adc0b301063`). `docs/plans/apps-5-0-15-ajustes.md` da la 5.1 por publicada el 2026-10-19 (iOS `1478`, Android `646`), antes del 2026-11-09. La web no llama a ninguna de estas RPC. `push_subscriptions` no guarda qué firma escribió la fila, así que no hay una fecha de última llamada por RPC; el `updatedAt` de la tabla mezcla v4 y cualquier instalación antigua.

Los comentarios de iOS y Android que aún nombraban v3 o `full` apuntan ahora a v4. No había llamadas que borrar.

## Edge Functions y `verify_jwt`

Producción, leída el 2026-12-09:

| Función | Versión | `verify_jwt` | Qué hace el código del repositorio |
|---|---|---|---|
| `send-push` | 74 | false | Modos 1 y 2: `getUser` y `is_admin`. Modo `processScheduled`: la clave de servicio o `CRON_SECRET`. Hace falta `false` porque esas credenciales no son un JWT. |
| `r2-upload` | 49 | false | `verifyAuth`: usuario y `is_admin` en todas las acciones. El panel manda el access token. |
| `ga-analytics` | 97 | false | `verifyAuth` salvo el GET `report=portfolio_stats`, que es público y solo devuelve tres agregados. |
| `parse-startlist` | 47 | false | Fuera del repositorio. Dani autorizó borrarla del proyecto. |
| `cx-calendar` | 9 | true | `getUser` y `cx_require_admin`. No escribe. |
| `cx-recompute-standings` | 14 | true | Igual, y publica con la RPC del editor. |

`parse-startlist` estuvo en git hasta `f3824c0265a` (2026-05-21). El
despliegue v47 es del 2026-05-02 y solo comprueba que haya un usuario. El
panel dejó de invocarla el 2026-05-05. `config.toml` ya no la declara. Para
borrarla del proyecto `bcecwlkynpgovnzhbpah`, con la sesión de Supabase de
Dani y sin hacerlo desde este cambio:

```
supabase functions delete parse-startlist --project-ref bcecwlkynpgovnzhbpah
```

El panel hace lo mismo: Edge Functions, `parse-startlist`, eliminar. No
redespliega el resto.

`config.toml` ya no declara `parse-startlist`. El `verify_jwt` de las
funciones que quedan no cambia. Pasar `send-push` a `true`
rompería pg_cron y `scheduled-push.yml`. Pasar `ga-analytics` a `true` puede
cortar `portfolio_stats` si el sitio que lo llama no manda un JWT. `r2-upload`
podría admitir `true` en un despliegue posterior porque el panel ya manda el
access token; no se mezcla aquí.

En el repositorio, `send-push` escribe `pg_cron_config` solo después de
autenticar la petición. En producción (v74) esa escritura ocurre antes, con
la clave de servicio de la propia función, también si la petición se rechaza.
El visitante no lee la clave: la política es `USING (false)` y, tras la
migración, `anon` no tiene privilegios. El cambio de orden no está desplegado.

## Advisors que se cierran y los que se quedan

Quedaron cerrados al aplicar las migraciones del 2026-12-09:

- Políticas permisivas duplicadas de SELECT para `authenticated` en
  `cx_race_featured` y `race_day_videos`.
- Clave foránea `uci_ranking_penalties_stageRef_fkey` sin índice.
- `EXECUTE` de `anon` sobre `set_push_subscription_with_categories`,
  `set_push_subscription_full`, las dos firmas de v2 y v3.

Se quedan, a propósito:

- `pg_net` en `public`. La extensión no se puede mover con `ALTER EXTENSION
  … SET SCHEMA`. La usan `pg_cron`, triggers y las RPC que encolan
  `net.http_post` (avisos de web, regeneración, resultados). Drop y create
  vaciaría `net.http_request_queue`. Propuesta aparte, solo si Supabase
  publica una migración sin reinstalar.
- Tras `retire_legacy_push_rpcs`, `anon` solo sigue pudiendo ejecutar
  `set_push_subscription_v4` y `delete_push_subscription`. v3 permanece para
  que v4 la llame, sin `EXECUTE` para `anon`.
- Veintiuna funciones `SECURITY DEFINER` ejecutables por `authenticated`,
  incluidas las `admin_*`. Todas las de esa lista mencionan un control de
  administración salvo `delete_push_subscription` y `set_push_subscription_v4`,
  que son el registro y la baja del dispositivo.
- Tablas de respaldo sin clave primaria e índices sin uso. El runbook ya dice
  que no se borran por el advisor.

`anon` también tiene algún privilegio de escritura en `cron.job_run_details`,
`net.http_request_queue`, `net._http_response`, `realtime.messages` y
`storage.objects`. No se revocan aquí: forman parte de extensiones y de
Storage, y mover o recortar `pg_net` es la propuesta aparte.

## Deriva de migraciones

El detalle está al final de `supabase/migrations/MIGRACIONES-SIN-ARCHIVO.md`.
La comparación por nombre que daba unas 98 filas solo en producción y unas 37
solo en el repositorio cuenta como ausente un cambio que sí está, con otra
versión o con el nombre de la tabla de renombres. Cruzando versión, nombre y
esos 19 pares, no queda ningún archivo del repositorio sin fila, y las filas
sin archivo son las 73 ya documentadas el 2026-09-28 más
`20261006110002_merge_frydkjaer_patrick_duplicate`.

No se crean placeholders. No se copia el SQL de esas filas. No se relanza nada.

## Plan de aplicación

Aplicado el 2026-12-09. Las versiones están en la sección de arriba. El plan
que se siguió era este. No usar
`supabase db push`, `db reset` ni `db diff`.

1. Confirmar que la última fila sigue siendo `20261208174446`
   `drop_reports_form`. Si `origin/main` ha avanzado, actualizar antes esta
   rama.
2. Opcional, de una en una y solo como simulación:
   `node scripts/db/apply-migration.mjs revoke_anon_table_writes supabase/migraciones-pendientes/revoke_anon_table_writes.sql --dry-run`
   y lo mismo con `split_duplicate_select_policies`,
   `index_uci_ranking_penalties_stage_ref` y `retire_legacy_push_rpcs`. El
   script revierte la transacción.
   No pasar los archivos `.down.sql`.
3. Aplicar en este orden, sin `--dry-run`:
   1. `revoke_anon_table_writes`
   2. `split_duplicate_select_policies`
   3. `index_uci_ranking_penalties_stage_ref`
   4. `retire_legacy_push_rpcs`
   Cada archivo comprueba al final que el privilegio o la política quedaron
   como toca y aborta la transacción si no.
4. Copiar cada SQL aplicado a `supabase/migrations/<versión>_<nombre>.sql` con
   la versión que registre el script o `apply_migration`, y quitar el borrador
   de `supabase/migraciones-pendientes/`. El `.down.sql` no lleva versión.
5. `NOTIFY pgrst` ya va en las migraciones que cambian privilegios, políticas
   o funciones. Recargar el esquema si el panel siguiera viendo la caché
   anterior.

### Comprobación después

- Advisors: desaparecen el índice de `stageRef`, las dos políticas
  duplicadas y el aviso de `anon` sobre `with_categories`, `full`, v2 y v3.
  Siguen `pg_net`, `set_push_subscription_v4`, `delete_push_subscription` y
  las funciones de administración.
- Web, con la clave anónima: portada, una carrera, una jornada, inscritos,
  resultados y el ranking de equipos. Tienen que seguir leyendo.
- iOS y Android de la versión que está en las tiendas (5.4, que llama a v4):
  Hoy, una jornada, inscritos, resultados y el alta de notificaciones. Una
  instalación anterior a la 5.1 (2026-10-19) dejará de poder registrar el
  token por v3; es el corte de un mes que autorizó Dani.
- Panel, con un administrador: guardar una jornada, un destacado y un
  destacado de ciclocross. Un usuario que no esté en `private.admin_users`
  sigue recibiendo el rechazo de `cc_check_request`.
- `send-push` en producción no cambia hasta que se despliegue. El cron de
  cada cinco minutos y el workflow manual siguen igual mientras no se
  despliegue.

### Marcha atrás

Aplicar el `.down.sql` homónimo con la credencial administradora, dentro de
una transacción, en orden inverso: RPC de push, índice, políticas,
privilegios. No
registrarlos como migraciones nuevas si la ida tampoco se va a dejar
registrada. Si la ida ya está en `schema_migrations`, la vuelta es otra
migración con el texto del `.down.sql`, no un borrado de la fila.

## Qué no se ha podido ensayar aquí

`docs/runbooks/migraciones.md` prohíbe `supabase start` y `db reset`: el
historial tiene versiones repetidas, cargas de datos y dependencias de Vault
y de `pg_cron`, y no reconstruye producción. No se ha levantado un Supabase
local ni se ha ejecutado el SQL, ni siquiera en `--dry-run`, contra el
proyecto real.
