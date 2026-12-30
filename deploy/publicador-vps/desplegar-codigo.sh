#!/bin/bash
# Lleva a la web el código nuevo de main, como root, desde cc-publicador-codigo.timer. Sustituye al build de
# Pages por push. No mueve el checkout de los workers: solo lee su origin/main.
#   deploy/publicador-vps/desplegar-codigo.sh [checkout]
set -euo pipefail
CHECKOUT="${1:-/opt/calendario-ciclismo}"
FUENTE=/var/lib/cc-publicador/fuente
TRABAJO=/var/lib/cc-publicador/trabajo
# Con este archivo, los cambios que no tocan el núcleo del publicador se recargan sin reiniciarlo
# (docs/plans/despliegue-incremental-publicador.md). Sin él, el alcance solo se anota.
RECARGA_ACTIVA=/var/lib/cc-publicador/recarga-activa
REINICIO_MINIMO=900
REINICIO_APLAZADO="$TRABAJO/reinicio-aplazado"
repo() { runuser -u cc-results -- git -C "$CHECKOUT" "$@"; }

INICIO=$(date +%s%N)
# Milisegundos desde que empezó esta vuelta, para el diario.
paso() { echo "[$(( ($(date +%s%N) - INICIO) / 1000000 )) ms] $1"; }

reinicio_aplazado_vigente() {
  [ -n "$1" ] || return 1
  local seg
  seg=$(date -d "$1" +%s 2>/dev/null) || return 1
  [ $(( $(date +%s) - seg )) -lt "$REINICIO_MINIMO" ]
}

# Servicio retirado a propósito o arrancando: nada que hacer en esta vuelta. El arranque dura hasta que el
# servicio ha pintado las familias baratas (menos de un minuto); el resto de la primera pasada no hace esperar.
systemctl is-enabled -q cc-publicador.service || exit 0
[ "$(systemctl show -p SubState --value cc-publicador.service)" != start ] || exit 0
# Recarga pendiente o arrancando procesos de pintado: el servicio lee el código de $FUENTE en ese rato (unos
# segundos), y una copia a mitad le quitaba archivos (5-12-2026). La siguiente vuelta lo intenta de nuevo.
[ ! -e "$TRABAJO/recarga.json" ] && [ ! -e "$TRABAJO/recargando" ] || exit 0

# Referencia propia: no bloquea origin/main a quien actualice el checkout a mano.
repo fetch -q --no-write-fetch-head origin +refs/heads/main:refs/cc-publicador/main
NUEVO=$(repo rev-parse refs/cc-publicador/main)
ANTERIOR=$(cat "$FUENTE/.codigo" 2>/dev/null || true)
if [ "$NUEVO" = "$ANTERIOR" ]; then
  rm -f "$REINICIO_APLAZADO"
  exit 0
fi

# Si (ANTERIOR, NUEVO) ya se clasificó como reinicio aplazado para el mismo arranque del servicio y aún no
# vence REINICIO_MINIMO, salir sin extraer el archivo ni evaluar alcance.mjs con esbuild cada 10 s.
if [ -f "$REINICIO_APLAZADO" ]; then
  ARRANQUE=$(systemctl show -p ActiveEnterTimestamp --value cc-publicador.service)
  {
    IFS= read -r APL_ANTERIOR || true
    IFS= read -r APL_NUEVO || true
    IFS= read -r APL_ARRANQUE || true
    IFS= read -r APL_MODO || true
  } < "$REINICIO_APLAZADO"
  if [ "$APL_ANTERIOR" = "$ANTERIOR" ] && [ "$APL_NUEVO" = "$NUEVO" ] \
    && [ -n "$ARRANQUE" ] && [ "$APL_ARRANQUE" = "$ARRANQUE" ] \
    && { [ "$APL_MODO" = reinicio ] || [ ! -f "$RECARGA_ACTIVA" ]; } \
    && reinicio_aplazado_vigente "$ARRANQUE"; then
    exit 0
  fi
  rm -f "$REINICIO_APLAZADO"
fi

# Commits sin nada de la web: se anotan sin reiniciar. De scripts/ la web solo usa scripts/db/ y de deploy/ solo
# deploy/publicador-vps/ (los demás son unidades de otros servicios del VPS); las pruebas
# (__tests__/) no llegan al sitio. De tools/ ni base.sh ni el publicador usan og/, gpx-to-profile/ ni los
# dos scripts sueltos; de la raíz, la configuración de Git, Deno, knip, tipos y vitest y el README.
TODOS=''
if repo cat-file -e "$ANTERIOR^{commit}" 2>/dev/null; then
  TODOS=$(repo diff --name-only "$ANTERIOR" "$NUEVO")
  CAMBIOS=$(printf '%s\n' "$TODOS" \
    | grep -vE '^(android-app|ios-app|supabase|workers|archive|\.github|\.agents|\.claude)/|^docs/|^(AGENTS|CLAUDE)\.md$|(^|/)__tests__/' \
    | awk '!/^deploy\// || /^deploy\/publicador-vps\//' \
    | grep -vE '^tools/(og|gpx-to-profile|apps-iconos)/|^tools/(seed-classification-colors|static-server)\.mjs$' \
    | grep -vxE '\.gitignore|\.ignore|deno\.lock|jsconfig\.json|knip\.json|vitest\.config\.js|README\.md|.*\.d\.ts' \
    | awk '!/^scripts\// || /^scripts\/db\//' || true)
  if [ -z "$CAMBIOS" ] && ! printf '%s\n' "$TODOS" | grep -qx 'docs/cc-cx-points-schemes.json'; then
    printf '%s\n' "$NUEVO" > "$FUENTE/.codigo"
    exit 0
  fi
fi

COPIA=$(mktemp -d /var/tmp/cc-codigo.XXXXXX)
# mktemp la crea con 700: rsync -a pasaría ese modo a $FUENTE y el servicio dejaría de leer su código.
chmod 755 "$COPIA"
trap 'rm -rf "$COPIA"' EXIT
# Sin lo que actualizar.sh no copia a la fuente.
repo archive "$NUEVO" | tar -x -C "$COPIA" --exclude=android-app --exclude=ios-app --exclude=docs/informes --exclude=archive
printf '%s\n' "$NUEVO" > "$COPIA/.codigo"
paso 'Código extraído'

# Alcance con el código nuevo y el esbuild ya instalado. Sin commit anterior, o si falla, reinicio.
ALCANCE='{"modo":"reinicio","familias":[],"base":true,"motivo":"sin-commit-anterior"}'
if [ -n "$TODOS" ]; then
  ALCANCE=$(printf '%s\n' "$TODOS" | node "$COPIA/tools/publicacion/alcance.mjs" --raiz "$COPIA" --esbuild "$FUENTE/node_modules" 2>/dev/null) \
    || ALCANCE='{"modo":"reinicio","familias":[],"base":true,"motivo":"alcance-fallo"}'
fi
MODO=$(printf '%s' "$ALCANCE" | node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(0, "utf8")).modo)')
paso "Alcance de $NUEVO: $ALCANCE"

# Solo herramientas que el servicio no ejecuta (tools/publicacion/alcance.mjs, SIN_SERVICIO).
if [ "$MODO" = nada ]; then
  printf '%s\n' "$NUEVO" > "$FUENTE/.codigo"
  exit 0
fi

if [ -f "$RECARGA_ACTIVA" ] && { [ "$MODO" = caliente ] || [ "$MODO" = base ]; } && systemctl is-active -q cc-publicador.service; then
  "$COPIA/deploy/publicador-vps/actualizar.sh" "$COPIA" --sin-reinicio
  # El servicio la recoge en su siguiente vuelta; hasta que la termina, no se copia más código.
  node -e '
    const fs = require("fs");
    const [archivo, codigo, alcance] = process.argv.slice(1);
    const { familias, base, baseRapida } = JSON.parse(alcance);
    fs.writeFileSync(`${archivo}.nuevo`, JSON.stringify({ codigo, familias, base, baseRapida }));
    fs.renameSync(`${archivo}.nuevo`, archivo);
  ' "$TRABAJO/recarga.json" "$NUEVO" "$ALCANCE"
  chown cc-publicador:cc-publicador "$TRABAJO/recarga.json"
  paso "Recarga $NUEVO"
  exit 0
fi
# Reinicio. Cada uno repinta el sitio entero (unos 6 min de CPU compartida con nginx) y corta el sitio base en
# curso: varios seguidos dejaban la web lenta durante horas (12-12-2026). Tras un arranque se esperan
# REINICIO_MINIMO segundos; los commits que lleguen entretanto se despliegan juntos en la primera vuelta posterior.
ARRANQUE=$(systemctl show -p ActiveEnterTimestamp --value cc-publicador.service)
if reinicio_aplazado_vigente "$ARRANQUE"; then
  if [ "$MODO" = reinicio ] || [ ! -f "$RECARGA_ACTIVA" ]; then
    printf '%s\n%s\n%s\n%s\n' "$ANTERIOR" "$NUEVO" "$ARRANQUE" "$MODO" > "$REINICIO_APLAZADO.tmp"
    mv -f "$REINICIO_APLAZADO.tmp" "$REINICIO_APLAZADO"
  fi
  paso "Reinicio de $NUEVO aplazado: el servicio arrancó a las $ARRANQUE"
  exit 0
fi
# El sitio base corre sobre una copia propia del código y parar el servicio lo corta sin más, salvo
# mientras copia su resultado al árbol base (unos 30 s): cortarlo ahí dejaba el árbol mezclado entre dos versiones.
if [ -e /var/lib/cc-publicador/base.publicando ] && pgrep -f 'tools/publicacion/vps/base\.sh' >/dev/null; then exit 0; fi
"$COPIA/deploy/publicador-vps/actualizar.sh" "$COPIA"
paso "Desplegado $NUEVO"
