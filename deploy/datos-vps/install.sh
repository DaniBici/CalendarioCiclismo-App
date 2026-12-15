#!/bin/sh
# Instala el proxy de datos (docs/runbooks/datos-vps.md). Requiere el certificado de datos.calendariociclismo.app.
set -eu

if [ "$(id -u)" -ne 0 ]; then
  printf '%s\n' 'La instalación requiere root.' >&2
  exit 1
fi

root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
cert=/etc/letsencrypt/live/datos.calendariociclismo.app/fullchain.pem

if [ ! -e "$cert" ]; then
  printf '%s\n' "Falta $cert: emitir antes el certificado (runbook, paso 2)." >&2
  exit 1
fi

install -o root -g root -m 0644 "$root/deploy/datos-vps/nginx-datos.conf" /etc/nginx/sites-available/calendariociclismo-datos
ln -sfn /etc/nginx/sites-available/calendariociclismo-datos /etc/nginx/sites-enabled/calendariociclismo-datos
nginx -t
systemctl reload nginx
printf '%s\n' 'Proxy de datos instalado.'
