# Calendario Ciclismo

Guía editorial del ciclismo profesional en ruta, masculino y femenino, y del ciclocross internacional. Reúne el calendario, horarios, recorridos, perfiles, televisión y streaming, inscritos, resultados, victorias, equipos, corredores y mercado de fichajes.

- **Web:** [calendariociclismo.app](https://calendariociclismo.app)
- **iOS:** [App Store](https://apps.apple.com/app/id6761902611)
- **Android:** [Google Play](https://play.google.com/store/apps/details?id=app.calendariociclismo.android)

## Plataformas

El proyecto tiene tres clientes sobre el mismo backend. La web es un sitio estático enriquecido con JavaScript; las apps móviles son nativas y comparten la mayor parte de la experiencia, además de funciones propias como notificaciones, widgets y modo sin conexión.

| Plataforma | Stack | Directorio |
|---|---|---|
| Web | HTML5 + CSS3 + JavaScript (ES modules, sin framework) | raíz |
| iOS | SwiftUI nativa (iOS 18+) | `ios-app/` |
| Android | Kotlin + Jetpack Compose (Android 8.0/API 26+) | `android-app/` |

Las apps móviles son **nativas puras**, sin WebView ni shell híbrida, y consumen directamente la API de Supabase. Todas sus funciones son gratuitas y no muestran anuncios. La membresía Amigo y las aportaciones puntuales son formas voluntarias de ayudar a cubrir los costes del proyecto; solo conceden reconocimiento cosmético.

## Funcionalidades

- **Hoy** — carreras de cada día con horas de salida y meta, estado de TV y accesos a resultados o repeticiones al terminar
- **Calendario** — vistas mensual y de temporada, con filtros por categoría, género y país
- **Competición y jornada** — recorrido, perfil interactivo y oficial, puertos y puntos clave, mapas, rutómetro, libro de ruta y canales de TV/streaming
- **Resultados** — clasificaciones de etapa, general, puntos, montaña, jóvenes y equipos, importadas desde UCI DataRide y desde una treintena de fuentes de cronometraje; incluye la pestaña **Victorias** (ránking de corredores y equipos por género y temporada) y el ránking UCI de equipos masculino y femenino (**Anual | Trienio**, con el criterio deportivo de licencias e invitaciones obligatorias)
- **Equipos y Corredores** — portada por divisiones, fichas de equipo (colores, plantilla, próximas pruebas, victorias y acceso a Altas y bajas) y fichas de corredor (trayectoria UCI, datos físicos, fotografía, calendario previsto, victorias y resultados por temporada)
- **Ciclocross** — calendario UCI de la temporada (agosto a febrero) por torneo y manga, con las seis categorías individuales (Elite, Sub23 y Júnior, masculino y femenino), emisiones, inscritos, resultados oficiales y generales de torneo
- **Mercado de fichajes** — confirmaciones, rumores, renovaciones, contratos y movimientos por equipo y temporada
- **Dorsales y orden de salida** — listas curadas, abandonos y horarios de CRI/CRE
- **Calendarios iCal** — feeds de temporada por categoría y género, además de eventos individuales
- **Apps móviles** — notificaciones personalizables vía APNs/FCM, widgets y descarga automática para consulta sin conexión
- **Experiencia** — castellano e inglés, tema claro/oscuro/automático y soporte de las opciones de accesibilidad del sistema

## Stack

| Capa | Tecnología |
|---|---|
| Web | HTML5, CSS3, JavaScript (ES6 modules, sin framework) |
| iOS | Swift 6, SwiftUI, MapKit, WidgetKit, Swift Concurrency, StoreKit 2 |
| Android | Kotlin 2.2, Jetpack Compose, Room, WorkManager, Glance, Coil 3, MapLibre |
| Datos y API | [Supabase](https://supabase.com) (PostgreSQL, PostgREST, Auth y Edge Functions en Deno) |
| Hosting web | VPS (`nginx` + `cc-publicador`), DNS en Cloudflare (sin proxy) y [GitHub Pages](https://pages.github.com) como reserva manual |
| Assets | [Cloudflare R2](https://developers.cloudflare.com/r2/) |
| Automatización | Scripts Node.js en un VPS para publicación web (`cc-publicador`), resultados, ránking UCI, tiempo y emisiones; GitHub Actions para CI, releases y reserva manual de Pages |
| Cartografía | MapKit en iOS; [OpenFreeMap](https://openfreemap.org) + MapLibre en web y Android |
| Push | APNs HTTP/2 + FCM HTTP v1 (edge function `send-push`) |
| Apoyo voluntario | StoreKit 2 / Google Play Billing para Amigo y aportaciones puntuales, sin funciones exclusivas |
| Analytics | Firebase Analytics (GA4) — opt-in en web, opt-out en las apps |

## Estructura

```
├── *.html, en/, calendario/, …     # Fuentes de la web (castellano e inglés)
├── js/, css/, i18n/                # Módulos JavaScript, hojas de estilo y textos
├── ios-app/                        # App iOS (SwiftUI), widgets y extensión de notificaciones
├── android-app/                    # App Android (Kotlin + Compose) y widgets
├── panel/                          # Panel editorial y de administración
├── supabase/
│   ├── migrations/                 # Migraciones SQL
│   ├── functions/                  # Edge Functions (Deno)
│   └── tests/                      # Pruebas SQL
├── scripts/
│   ├── results-fetchers/           # Motor de resultados (UCI DataRide y cronometradores)
│   ├── cx/                         # Utilidades de ciclocross
│   ├── uci-calendar/, uci-catalog/ # Calendario y catálogo UCI
│   ├── broadcasts-sync/            # Emisiones de TV y streaming
│   ├── db/                         # Acceso SQL y aplicación de migraciones
│   └── fetch-logos.mjs             # Descarga de logos (ver más abajo)
├── tools/site/                     # Generadores de páginas, sitemap y feeds
├── workers/                        # OpenGraph y redirección del dominio legado
├── deploy/                         # Unidades systemd del VPS
└── docs/                           # Arquitectura y memorias técnicas
```

Las páginas generadas por competición, jornada, equipo y corredor —incluidos sus resultados—, el sitemap y los feeds iCal no se versionan. En producción, el publicador del VPS (`cc-publicador` + `nginx`) los regenera desde Supabase y sirve el sitio completo; GitHub Pages queda como reserva manual. Los workflows operativos se excluyen del espejo público para evitar que sus procesos se ejecuten por duplicado.

## Desarrollo y comprobaciones

```bash
npm ci && npm test && npm run knip              # web y scripts (Vitest + código sin uso)
python3 -m unittest discover -s tools/site -p 'test_*.py'  # generadores del sitio
open ios-app/CalendarioCiclismo.xcodeproj       # iOS
cd android-app && ./gradlew testDebugUnitTest assembleDebug  # Android
```

Las apps necesitan archivos de configuración que no se versionan: `Supabase.xcconfig` y `GoogleService-Info.plist` en iOS; `google-services.json` y `secrets.properties` en Android. Hay plantillas `.template` para un entorno de desarrollo. Consulta [`android-app/README.md`](android-app/README.md) para el entorno Android; `ios-app/setup.sh` permite regenerar el proyecto Xcode con XcodeGen cuando sea necesario.

La arquitectura del sistema y los flujos de datos están en [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

### Logos de carreras

Los logos que las apps empaquetan **no están en el repositorio**: son obras de sus respectivos titulares (organizadores, federaciones) y no se redistribuyen. Un clon limpio trae los directorios vacíos.

```bash
node scripts/fetch-logos.mjs
```

Las apps compilan igual sin este paso, pero pierden el logo cuando no hay conexión.

## Licencia

Publicado bajo **[GNU Affero General Public License v3.0](LICENSE)** (AGPL-3.0).

Puedes usar, estudiar, modificar y redistribuir este código bajo los términos de esa licencia. La AGPL exige, además de lo habitual en la GPL, que **si ofreces una versión modificada como servicio en red, publiques el código de esa versión**.

### Qué NO cubre la licencia

La AGPL cubre **el código de este repositorio**. No cubre — ni podría, por no ser obra del autor:

- **Marcas, logotipos y nombres de carreras, equipos, organizadores y patrocinadores.** No se distribuyen aquí, y aparecen en la app a título descriptivo. Ninguna licencia de marca se concede ni se implica.
- **Fotografías de corredores.** No se distribuyen aquí; pertenecen a sus respectivos autores, equipos o titulares de derechos.
- **Datos deportivos** (resultados, startlists, recorridos, horarios) obtenidos de organizadores, cronometradores y federaciones. Los hechos no son propiedad de nadie, pero su compilación puede estar protegida en algunas jurisdicciones.
- **Cartografía y elevación** — ver [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
- **Iconos de banderas** ([flag-icons](https://github.com/lipis/flag-icons), MIT) — compatibles con AGPL, atribuidos en el mismo fichero.
- **SDK propietarios de Google** (Firebase Analytics y Play Billing) — dependencias binarias bajo la [Android SDK License](https://developer.android.com/studio/terms), no redistribuibles. Detalle en [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

Si reutilizas este código, esos materiales son responsabilidad tuya.

## Autor

**[Dani Sánchez](https://danisanchez.info)** — profesional de la comunicación en el ciclismo durante dos décadas: departamento de comunicación de Movistar Team (2011-2024) y editor digital en Eurosport España (2024-2026). Actualmente responsable de contenido web en castellano del Giro d'Italia (2025-), freelance y docente en comunicación digital.

[danisanchez.info](https://danisanchez.info) · [@danibvo_](https://x.com/danibvo_) · [LinkedIn](https://linkedin.com/in/danibvo) · [hola@danisanchez.info](mailto:hola@danisanchez.info)

---

Copyright © 2026 Dani Sánchez
