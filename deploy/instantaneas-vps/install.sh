#!/bin/sh
# Instala las instantáneas vivas de páginas (docs/runbooks/instantaneas-vps.md). Requiere el proxy de datos
# (deploy/datos-vps/install.sh), que sirve /d/ desde /var/lib/cc-instantaneas/d/.
set -eu

if [ "$(id -u)" -ne 0 ]; then
  printf '%s\n' 'La instalación requiere root.' >&2
  exit 1
fi

root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
env_file=/etc/calendario-ciclismo/instantaneas.env

if ! id cc-instantaneas >/dev/null 2>&1; then
  useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin cc-instantaneas
fi

# La clave pública de Supabase: si falta el archivo, se toma de js/config.js de la web publicada.
if [ ! -e "$env_file" ]; then
  key=$(curl -fsS https://calendariociclismo.app/js/config.js | sed -n "s/.*SUPABASE_ANON_KEY *= *'\([^']*\)'.*/\1/p")
  if [ -z "$key" ]; then
    printf '%s\n' "Falta $env_file con SUPABASE_ANON_KEY=<clave pública> (runbook, «Instalar»)." >&2
    exit 1
  fi
  printf 'SUPABASE_ANON_KEY=%s\n' "$key" > "$env_file"
fi
chown root:cc-instantaneas "$env_file"
chmod 0640 "$env_file"

install -o root -g root -m 0644 "$root/deploy/instantaneas-vps/cc-instantaneas.service" /etc/systemd/system/cc-instantaneas.service
install -o root -g root -m 0644 "$root/deploy/instantaneas-vps/cc-instantaneas.timer" /etc/systemd/system/cc-instantaneas.timer
systemctl daemon-reload
systemctl start cc-instantaneas.service
systemctl enable --now cc-instantaneas.timer

sh "$root/deploy/datos-vps/install.sh"
printf '%s\n' 'Instantáneas vivas instaladas.'
