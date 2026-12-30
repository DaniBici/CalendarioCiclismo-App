# Panel de administración

El panel (`panel/app.html`, entrada `js/panel/main.js`) tiene dos secciones:
Métricas y Notificaciones. La gestión de datos se hace con los agentes y las
skills `cc-*` (`AGENTS.md`). Dani lo decidió el 2026-12-26: se retiraron
Fichajes, Resultados y el cajón lateral. Hasta ese día el panel tenía cuatro
secciones, desde el recorte del 2026-12-12.

## Secciones

| Sección | Hash | Contenido |
| --- | --- | --- |
| Métricas | `#analytics` | Vista inicial, también al pulsar la marca. El rango al entrar es Hoy. Informes de la Edge Function `ga-analytics` (`js/panel/analytics.js`, `docs/memory/analytics.md`). |
| Notificaciones | `#notifications` | Un solo formulario con los destinos de carretera y de ciclocross; el destino decide la categoría (`cxRace` o la pestaña Ciclocross, `cyclocross`; el resto, `general`). Programadas e historial reúnen ambas categorías y solo los avisos creados en el panel, sin los automáticos de manga (`cx_auto_dispatch`). Las carreras, los equipos y los corredores de los desplegables se cargan en `js/panel/notifications.js`. `docs/memory/push-notifications.md`. |

La cabecera lleva el conmutador entre las dos secciones, el acceso a la
verificación en dos pasos y Salir. Cualquier otro hash, incluidos `#fichajes`
y `#agenda`, abre Métricas. El enlace `?edit=` ya no abre un editor.

## Lo que se hace fuera del panel

| Operación | Vía |
| --- | --- |
| Alta y edición de carreras, jornadas, perfiles, GPX y Campeonatos Nacionales | `cc-alta-carrera`, `cc-jornadas-perfiles` |
| Documentos, logos y mapas | `cc-assets` |
| Emisiones de TV y vídeos | `cc-broadcasts`, `cc-videos` |
| Inscritos, equipos, corredores y orden de salida | `cc-startlists-corredores` |
| Mercado de fichajes | `cc-fichajes` |
| Ciclocross: calendario, carreras, inscritos, resultados y generales | `cc-cx-carreras`, `cc-cx-resultados` |
| Resultados de carretera | `cc-resultados-pdf`, `cc-resultados-automaticos`, `cc-saneo-resultados`, `cc-reparacion-resultados` |
| Cintillo «Hoy» y challenges | SQL (`docs/memory/today-highlights.md`) |
| Monitor de automatizaciones | `select private.get_automation_monitor()` por SQL (`docs/runbooks/results-vps.md`) |

## Implementación

- `js/panel/navigation.js` fija las dos vistas. Métricas es la inicial.
- `css/panel.css` contiene los estilos de estas vistas, del diálogo de
  verificación en dos pasos y de la pantalla de acceso (`panel/index.html`).
- El panel no se empaqueta con el sitio público (`tools/site/bundle_assets.mjs`).
