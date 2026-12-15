#!/bin/bash
# Sitio base en el VPS, con los mismos pasos que .github/workflows/build-site.yml y sin
# GitHub: todas las URL, <head>, sitemap, feeds, EN, JS y CSS. Lo publicado por página se
# sirve por encima de este árbol. Lee los datos por la API con la clave pública.
# Con --rapido, para un código que solo cambia JS, CSS, fuentes o banderas que no lee el prerender
# (tools/publicacion/alcance.mjs): copia el sitio base existente, pone encima esos archivos del checkout y
# repite el empaquetado y el versionado. Sin leer datos ni rehacer páginas.
#   base.sh <checkout> <destino> [--rapido]
set -euo pipefail
REPO="$1"
DESTINO="$2"
cd "$REPO"
inicio=$(date +%s)
PASO=''
paso() { PASO="$1"; echo "[$(($(date +%s) - inicio)) s] $1"; }
# El servicio guarda el final de la salida en el evento `base`: el paso que falla queda a la vista.
trap 'echo "Fallo en el paso: $PASO" >&2; rm -f "$DESTINO.publicando"' ERR
# Un prerender lee por la API con la clave pública, con 3 s de límite por consulta: un «statement timeout»
# pasajero no tira el sitio base entero. Si falla tres veces, el sitio base anterior se queda como está.
con_reintentos() {
  local intento
  for intento in 1 2 3; do
    "$@" && return 0
    echo "Intento $intento fallido: $*" >&2
    [ "$intento" = 3 ] || sleep 5
  done
  return 1
}
publicar() {
  paso 'Publicación del árbol'
  mkdir -p "$DESTINO"
  # Mientras existe, un despliegue con reinicio espera (deploy/publicador-vps/desplegar-codigo.sh).
  touch "$DESTINO.publicando"
  # Restos de una copia cortada (--delay-updates): páginas a medias que el publicador tomaría por páginas.
  find "$DESTINO" -name '.~tmp~' -type d -prune -exec rm -rf {} +
  # Los trozos de JS y CSS anteriores se conservan: una pestaña abierta aún puede pedirlos.
  rsync -a --delete --delay-updates --exclude '/js/' --exclude '/css/' _site/ "$DESTINO/"
  rsync -a --delay-updates _site/js _site/css "$DESTINO/"
  rm -f "$DESTINO.publicando"
  paso "Terminado: $(find "$DESTINO" -type f | wc -l) archivos, $(du -sh "$DESTINO" | cut -f1)"
}

if [ "${3:-}" = --rapido ]; then
  [ -f "$DESTINO/index.html" ] && [ -f "$DESTINO/js/config.js" ] || { echo 'Sin sitio base que reempaquetar' >&2; exit 1; }
  rm -rf _site .module-preload.json
  paso 'Copia del sitio base'
  # Copia, no enlaces: version_assets.py reescribe cada HTML en su sitio. Sin js/ ni css/: los trozos de
  # despliegues anteriores no deben entrar en el empaquetado.
  rsync -a --exclude '/js/' --exclude '/css/' --exclude '.~tmp~' "$DESTINO/" _site/
  paso 'JS, CSS, fuentes y banderas del checkout'
  rsync -a --exclude '__tests__' --exclude '__pycache__' js css fonts flags _site/
  cp "$DESTINO/js/config.js" _site/js/config.js
  paso 'Empaquetado'
  node tools/site/bundle_assets.mjs _site --preload-map .module-preload.json
  python3 tools/site/version_assets.py _site --preload-map .module-preload.json
  publicar
  exit 0
fi
ORIGEN=https://calendariociclismo.app
# Configuración pública: la del sitio ya generado. Tras el corte el dominio es esta máquina y en una
# máquina nueva no responde: ahí vienen del entorno (publicador.env).
if [ -f "$DESTINO/js/config.js" ]; then CONFIG_PUBLICA=$(cat "$DESTINO/js/config.js")
elif [ -n "${SUPABASE_ANON_KEY:-}" ]; then CONFIG_PUBLICA=''
else CONFIG_PUBLICA=$(curl -fsS "$ORIGEN/js/config.js"); fi
valor() { printf '%s\n' "$CONFIG_PUBLICA" | sed -nE "s/.*$1[[:space:]]*[:=][[:space:]]*'([^']*)'.*/\1/p" | head -1 || true; }
# La URL va dentro de la condición del panel en el config.js que escribe este script.
SUPABASE_URL=${SUPABASE_URL:-$(printf '%s\n' "$CONFIG_PUBLICA" | grep -oE 'https://[a-z0-9]+\.supabase\.co' | head -1 || true)}
SUPABASE_ANON_KEY=${SUPABASE_ANON_KEY:-$(valor SUPABASE_ANON_KEY)}
GA_MEASUREMENT_ID=${GA_MEASUREMENT_ID:-$(valor gaId)}
[ -n "$SUPABASE_URL" ] && [ -n "$SUPABASE_ANON_KEY" ] || { echo 'Sin configuración pública: docs/runbooks/publicador-vps.md' >&2; exit 1; }
export SUPABASE_ANON_KEY
export PAGES_DATA="$REPO/.pages-data"
export RESULTADOS_CACHE="$REPO/.pages-prerender/resultados"
export EN_BASE_URL="$ORIGEN/en"
export PRERENDER_JORNADAS=all PRERENDER_INSCRITOS=listas PRERENDER_RESULTADOS=all PRERENDER_AUXILIARES=all
export PRERENDER_FICHAJES=all PRERENDER_CX=all PRERENDER_COMPETICION=all PRERENDER_VIDEOS=all

rm -rf _site .pages-data .pages-generated .pages-build-state.json
mkdir -p .pages-prerender/resultados
paso 'Plan'
python3 tools/site/build_generated.py prepare

paso 'Fuentes'
shopt -s nullglob dotglob
SITE=( *.html *.txt CNAME .nojekyll favicon* apple-touch-icon.png manifest.json sw.js LICENSE THIRD-PARTY-NOTICES.md .well-known
       css js flags fonts i18n abierto about apoyar apps calendario fichajes panel resultados suscripcion videos hoy carretera proximas en )
mkdir -p _site
rsync -a --relative "${SITE[@]}" _site/ \
  --exclude '__tests__' --exclude '__pycache__' \
  --include '/resultados/index.html' --exclude '/resultados/*' \
  --exclude '/en/cyclocross/' --exclude '/en/race/' --exclude '/en/stage/' --exclude '/en/startlist/' --exclude '/en/profile/' \
  --include '/en/results/index.html' --exclude '/en/results/*' --exclude '/en/route-map/' --exclude '/en/start-order/' --exclude '/en/feed/'
shopt -u dotglob
cp docs/cc-cx-points-schemes.json _site/panel/cx-points-schemes.json
mkdir -p _site/ciclocross
cp ciclocross.html _site/ciclocross/index.html
python3 tools/site/redirects.py --out _site

# Las páginas públicas leen por el mismo origen; el panel, directo.
cat > _site/js/config.js <<CONFIG
const CONFIG = {
  basePath: '',
  gaId: '${GA_MEASUREMENT_ID}',
  webOrigin: '${ORIGEN}',
  enDomain: '',
};
var EN_DOMAIN = '';
const SUPABASE_URL      = location.pathname.startsWith('/panel') ? '${SUPABASE_URL}' : location.origin;
const SUPABASE_ANON_KEY = '${SUPABASE_ANON_KEY}';
CONFIG

paso 'Páginas EN'
python3 tools/build-i18n-html.py --out _site
for bloque in og-races og-stages og-results og-extras og-cx sitemap feeds; do
  paso "Bloque $bloque"
  python3 tools/site/build_generated.py run "$bloque"
done
for paso_node in prerender-jornadas prerender-inscritos prerender-resultados prerender-auxiliares prerender-fichajes prerender-cx prerender-competicion prerender-videos; do
  paso "$paso_node"
  con_reintentos node "tools/site/$paso_node.mjs" _site
done
paso 'Páginas de Últimos resultados'
node tools/site/results-views.mjs _site
paso 'Páginas de Hoy'
# Las lee el servicio tras cada sitio base (copiarHoyRuta): sin ellas el sitio base no se publica.
for pagina in hoy/carretera/index.html en/today/road/index.html; do
  [ -f "_site/$pagina" ] || { echo "Falta _site/$pagina: revisar la lista SITE" >&2; exit 1; }
done
paso 'Verificación'
python3 tools/site/build_generated.py verify
python3 tools/site/check_hreflang.py _site
paso 'Empaquetado'
node tools/site/bundle_assets.mjs _site --preload-map .module-preload.json
python3 tools/site/version_assets.py _site --preload-map .module-preload.json
publicar
