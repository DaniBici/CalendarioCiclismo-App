# Iconos y fuentes de las apps

Generadores de los iconos de la familia de la web (Lucide, de trazo) y de los
pesos de Google Sans que usan iOS y Android. Contexto y decisiones:
`docs/plans/apps-tipografia.md`.

Requisitos: Python 3 con `fonttools`, `brotli` y `picosvg`, y los SVG de Lucide
(`npm install lucide-static` en esta carpeta o `LUCIDE_ICONS=<ruta a icons>`).

- `gen_ios.py`: crea en `ios-app/CalendarioCiclismo/Assets.xcassets` un símbolo
  propio `cc.<nombre del sistema>` por cada entrada de `mapa_ios.py`, y los
  cinco de la barra inferior (`cc.tab.*`) desde `svg/tab-*.svg`, que son los
  vectores de la barra de la web. `ESCALA` (3,8) fija el tamaño general,
  `ESCALA_TAB` (3,69) el de la barra inferior y `TRAZO` (1,6) el grosor.
  Los nombres generados deben figurar en `CCIcons.names`
  (`ios-app/CalendarioCiclismo/Theme/CCIcons.swift`).
- `simbolo.py`: convierte un SVG de trazo en contorno y escribe la plantilla de
  símbolo con los tres pesos de referencia. Sin ellos, el símbolo no se pinta
  en barras y botones.
- `gen_android.py`: escribe
  `android-app/.../ui/theme/CCIcons.kt` y sustituye en el código los
  `Icons.*` de Material con equivalente.
- `genera_fuentes.py <raíz del repositorio> <carpeta de salida>`: pesos Regular,
  SemiBold y Bold desde los ficheros variables de `fonts/web` (latín, latín
  extendido, vietnamita y flechas). En Android, además, `hhea` y `OS/2` llevan
  las métricas verticales de Roboto (928 y -244).
- `svg/moon.svg`: luna de la cabecera, más fina que la de Lucide.
