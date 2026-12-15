# Panel de administración

El panel (`panel/app.html`, entrada `js/panel/main.js`) tiene cuatro secciones:
Métricas, Fichajes, Notificaciones y Resultados. La gestión de datos se hace
casi en exclusiva con agentes y las skills `cc-*` (`AGENTS.md`). Dani lo decidió
el 2026-12-12, tras el alcance reducido que regía desde el 2026-11-01; ese mismo
día se retiró el código del resto de secciones. Una función nueva de estas
cuatro secciones se añade también al panel, como las relegaciones del editor de
la clasificación.

## Secciones

| Sección | Hash | Contenido |
| --- | --- | --- |
| Métricas | `#analytics` | Vista inicial cuando el hash no selecciona otra, también al pulsar el logo. Informes de la Edge Function `ga-analytics` (`js/panel/analytics.js`, `docs/memory/analytics.md`). |
| Fichajes | `#fichajes` | Mercado de la temporada `MARKET_SEASON` (`js/panel/fichajes.js`, `team-situation.js`) con los editores de equipo (`teams.js`, `team-roster.js`) y de corredor (`riders.js`, `rider-merge.js`) que abre. |
| Notificaciones | `#notifications` | Un solo formulario con los destinos de carretera y de ciclocross; el destino decide la categoría (`cxRace` o la pestaña Ciclocross, `cyclocross`; el resto, `general`). Programadas e historial reúnen ambas categorías y solo los avisos creados en el panel, sin los automáticos de manga (`cx_auto_dispatch`). `js/panel/notifications.js`, `docs/memory/push-notifications.md`. |
| Resultados | `#agenda` | Agenda de las jornadas de carretera del día, con el icono de trofeo. Al elegir una jornada se abre su editor: cabecera, botón «Ver» y clasificaciones (enlace UCI, política de sincronización, volcado manual y editor de clasificación con su bloque «Relegaciones»). `js/panel/agenda.js`, `jornada-editor.js`, `results*.js`, `uci-link.js`. |

El enlace profundo `?edit=<raceDayId>` (botón de la jornada pública) abre el
editor de esa jornada en Resultados. Cualquier otro hash, incluidos los de las
secciones retiradas, abre Métricas.

## Lo que se hace fuera del panel

| Operación | Vía |
| --- | --- |
| Alta y edición de carreras, jornadas, perfiles, GPX y Campeonatos Nacionales | `cc-alta-carrera`, `cc-jornadas-perfiles` |
| Documentos, logos y mapas | `cc-assets` |
| Emisiones de TV y vídeos | `cc-broadcasts`, `cc-videos` |
| Inscritos, equipos, corredores y orden de salida | `cc-startlists-corredores` |
| Ciclocross: calendario, carreras, inscritos, resultados y generales | `cc-cx-carreras`, `cc-cx-resultados` |
| Cintillo «Hoy» y challenges | SQL (`docs/memory/today-highlights.md`) |
| Monitor de automatizaciones | `select private.get_automation_monitor()` por SQL (`docs/runbooks/results-vps.md`) |

## Implementación

- `js/panel/navigation.js` fija las cuatro vistas y su orden en el rail.
- La agenda de Resultados no crea jornadas ni muestra destacados.
- `css/panel.css` solo contiene los estilos de estas vistas, del cajón y de la
  pantalla de acceso (`panel/index.html`).
- El panel no se empaqueta con el sitio público (`tools/site/bundle_assets.mjs`).
