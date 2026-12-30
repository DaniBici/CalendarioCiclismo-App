# Rutas de la web. Se incluye dentro del server; este define `root` y $sitio_base (sitio base).
# Por visitante, con margen: en móvil muchos comparten IP y cada petición HTTP/2 cuenta.
limit_conn cc_conexiones 256;
if ($cc_bloquear_scraper) { return 429; }
# proxy_pass con variable resuelve en cada petición: sin resolver, los datos dan 502. Los mismos que assets.
resolver 1.1.1.1 8.8.8.8 valid=300s ipv6=off;
resolver_timeout 5s;
absolute_redirect off;
charset utf-8;
charset_types text/css application/javascript application/json text/plain text/markdown;
# Tipos que el mime.types de Ubuntu no trae y Pages sí servía: sin ellos, los módulos .mjs del panel no cargan.
include /etc/nginx/mime.types;
types {
  application/javascript mjs;
  text/markdown md;
  font/ttf ttf;
}
index index.html;
# Brotli ya comprimido por el publicador (módulo libnginx-mod-http-brotli-static); quien no lo acepta recibe gzip.
brotli_static on;
gzip_static on;
gzip on;
gzip_vary on;
gzip_comp_level 4;
gzip_min_length 1024;
gzip_types text/css application/javascript application/json image/svg+xml application/xml text/plain text/calendar application/atom+xml;
etag on;
include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
set $supabase bcecwlkynpgovnzhbpah.supabase.co;

# Slugs EN corregidos el 2026-11-11 (`nameEn` con caracteres C1 partía la letra acentuada: `fl-che-wallonne`).
# La URL antigua, en cualquier sección (/en/race/, /en/stage/, /en/startlist/, /en/results/...), redirige con
# 301 a la vigente. El publicador solo escribe las marcas `r/` y el sitio base se rehace entero: sin esto, la
# URL antigua daría 404.
rewrite ^/en/([a-z-]+)/fl-che-wallonne-(femmes-)?(2026|2027)/?$ /en/$1/fleche-wallonne-$2$3/ permanent;
rewrite ^/en/([a-z-]+)/cl-sica-ja-n-2026/?$ /en/$1/clasica-jaen-2026/ permanent;
rewrite ^/en/([a-z-]+)/due-giorni-marchigiana-gp-citt-di-castelfidardo-2026/?$ /en/$1/due-giorni-marchigiana-gp-citta-di-castelfidardo-2026/ permanent;
rewrite ^/en/([a-z-]+)/gran-prix-panam-2026/?$ /en/$1/gran-prix-panama-2026/ permanent;
rewrite ^/en/([a-z-]+)/trofeo-calvi-2026/?$ /en/$1/trofeo-calvia-2026/ permanent;
rewrite ^/en/([a-z-]+)/trofeo-marratx-puig-de-sant-salvador-felanitx-2026/?$ /en/$1/trofeo-marratxi-puig-de-sant-salvador-felanitx-2026/ permanent;
rewrite ^/en/([a-z-]+)/trofeo-ses-salines-col-nia-sant-jordi-2026/?$ /en/$1/trofeo-ses-salines-colonia-sant-jordi-2026/ permanent;
# Rutas con año hacia el calendario canónico de la temporada vigente.
rewrite ^/(?:calendario-ciclismo-2027|calendario-2027|temporada-2027|calendario/2027)/?$ /calendario/ permanent;
rewrite ^/en/(?:cycling-calendar-2027|calendar-2027|season-2027|calendar/2027)/?$ /en/calendar/ permanent;

# Nombres con hash: nunca cambian.
location ^~ /a/ {
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "public, max-age=31536000, immutable" always;
  add_header Access-Control-Allow-Origin "*" always;
}

# Banderas (flag-icons 7.2.3 y comunidades autónomas): el set no cambia sin cambiar de versión. Una semana
# en caché del navegador; después se revalida sin esperar.
location ^~ /flags/ {
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "public, max-age=604800, stale-while-revalidate=2592000" always;
  add_header Access-Control-Allow-Origin "*" always;
  try_files $uri @base;
}

# RPCs de socios con clave propia: nunca en caché (evita compartir respuestas GET entre clientes).
location ^~ /rest/v1/rpc/partner_key_ {
  limit_req zone=cc_datos burst=120 nodelay;
  proxy_pass https://$supabase;
  proxy_set_header Host $supabase;
  proxy_ssl_server_name on;
  proxy_ssl_name $supabase;
  proxy_http_version 1.1;
  proxy_set_header Connection "";
  proxy_buffer_size 64k;
  proxy_buffers 8 64k;
  proxy_busy_buffers_size 128k;
  proxy_cache off;
  proxy_hide_header Strict-Transport-Security;
  proxy_hide_header X-Content-Type-Options;
  proxy_hide_header Referrer-Policy;
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-store" always;
  add_header X-Cache "BYPASS" always;
}

# Lecturas públicas: copia de pocos segundos y, ante un fallo, la última buena.
location ^~ /rest/v1/ {
  limit_req zone=cc_datos burst=120 nodelay;
  proxy_pass https://$supabase;
  proxy_set_header Host $supabase;
  proxy_ssl_server_name on;
  proxy_ssl_name $supabase;
  proxy_http_version 1.1;
  proxy_set_header Connection "";
  proxy_cache datos;
  proxy_cache_methods GET HEAD;
  proxy_cache_key "$request_uri|$http_range|$http_accept|$http_prefer|$http_range_unit";
  proxy_cache_valid 200 206 3s;
  # PostgREST repite la URL en Content-Location: una lista larga de ids no cabe en los 4 KB por defecto.
  proxy_buffer_size 64k;
  proxy_buffers 8 64k;
  proxy_busy_buffers_size 128k;
  proxy_cache_lock on;
  proxy_cache_use_stale updating error timeout http_500 http_502 http_503 http_504;
  proxy_ignore_headers Cache-Control Expires Set-Cookie;
  proxy_cache_bypass $http_authorization;
  proxy_no_cache $http_authorization;
  proxy_hide_header Strict-Transport-Security;
  proxy_hide_header X-Content-Type-Options;
  proxy_hide_header Referrer-Policy;
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header X-Cache $upstream_cache_status always;
}

# Funciones públicas (aviso de errata de una jornada), sin copia.
location ^~ /functions/v1/ {
  limit_req zone=cc_funciones burst=10 nodelay;
  proxy_pass https://$supabase;
  proxy_set_header Host $supabase;
  proxy_ssl_server_name on;
  proxy_ssl_name $supabase;
  proxy_hide_header Strict-Transport-Security;
  proxy_hide_header X-Content-Type-Options;
  proxy_hide_header Referrer-Policy;
  client_max_body_size 64k;
}

# Próximas es `/` (en enero, con CC_PORTADA=hoy, será Hoy de carretera): sin fechas. Los enlaces antiguos
# `/?date=AAAA-MM-DD` van a Hoy de carretera.
location = / {
  if ($arg_date ~ "^\d{4}-\d{2}-\d{2}$") { return 301 /hoy/carretera/?date=$arg_date; }
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
  try_files /index.html @base;
}
location = /en/ {
  if ($arg_date ~ "^\d{4}-\d{2}-\d{2}$") { return 301 /en/today/road/?date=$arg_date; }
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
  try_files /en/index.html @base;
}
# Hoy por defecto (ciclocross en su temporada, carretera después). Con fecha, a Hoy de carretera.
location = /hoy/ {
  if ($arg_date ~ "^\d{4}-\d{2}-\d{2}$") { return 301 /hoy/carretera/?date=$arg_date; }
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
  try_files /hoy/index.html @base;
}
location = /en/today/ {
  if ($arg_date ~ "^\d{4}-\d{2}-\d{2}$") { return 301 /en/today/road/?date=$arg_date; }
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
  try_files /en/today/index.html @base;
}
# Hoy de carretera: el documento del día con ?date= y, sin fecha, el de hoy; con una fecha sin documento, la
# página que lee datos.
location = /hoy/carretera/ {
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
  try_files /f/hoy-es/$hoy_fecha/index.html $hoy_sin_fecha_es /hoy/carretera/index-ruta.html @base;
}
location = /en/today/road/ {
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
  try_files /f/hoy-en/$hoy_fecha/index.html $hoy_sin_fecha_en /en/today/road/index-ruta.html @base;
}
location ~ "^/campeonatos-nacionales-\d{4}\.html$" {
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
  try_files /f/campeonatos-es/index.html @base;
}
location = /fichajes/ {
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
  try_files /f/mercado-es/$mercado_equipo/index.html /f/mercado-es/$mercado_division/index.html /fichajes/index.html @base;
}
location = /en/transfers/ {
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
  try_files /f/mercado-en/$mercado_equipo/index.html /f/mercado-en/$mercado_division/index.html /en/transfers/index.html @base;
}

# Equipos y corredores 2027 (familia `equipos` del publicador). Lo que no tiene página (un corredor fuera de la
# temporada, un equipo de otra división) recibe la 404 de la sección, con su estado y un enlace a Equipos.
location = /equipos { return 301 /equipos/; }
location = /en/teams { return 301 /en/teams/; }
location = /corredores { return 301 /equipos/; }
location = /corredores/ { return 301 /equipos/; }
location = /en/riders { return 301 /en/teams/; }
location = /en/riders/ { return 301 /en/teams/; }
location ^~ /equipos/ {
  limit_req zone=cc_fichas burst=15 nodelay;
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
  set $equipo_sin_anio "";
  if ($uri ~ "^/equipos/([^/.]+)/?$") { set $equipo_sin_anio $1; }
  if ($equipo_con_anio) { return 301 /equipos/$equipo_con_anio/; }
  rewrite "^(/equipos/[^/.]+)$" $1/ permanent;
  error_page 404 /equipos/_404/index.html;
  try_files $uri $uri/index.html =404;
}
location ^~ /corredores/ {
  limit_req zone=cc_fichas burst=15 nodelay;
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
  rewrite "^(/corredores/[^/.]+)$" $1/ permanent;
  error_page 404 /equipos/_404/index.html;
  try_files $uri $uri/index.html =404;
}
location ^~ /en/teams/ {
  limit_req zone=cc_fichas burst=15 nodelay;
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
  set $equipo_sin_anio "";
  if ($uri ~ "^/en/teams/([^/.]+)/?$") { set $equipo_sin_anio $1; }
  if ($equipo_con_anio) { return 301 /en/teams/$equipo_con_anio/; }
  rewrite "^(/en/teams/[^/.]+)$" $1/ permanent;
  error_page 404 /en/teams/_404/index.html;
  try_files $uri $uri/index.html =404;
}
location ^~ /en/riders/ {
  limit_req zone=cc_fichas burst=15 nodelay;
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
  rewrite "^(/en/riders/[^/.]+)$" $1/ permanent;
  error_page 404 /en/teams/_404/index.html;
  try_files $uri $uri/index.html =404;
}
# Fichas retiradas en junio de 2026: la página nueva del corredor y, para un equipo, la de su equipo en la
# temporada (mapa $equipo_nuevo, nginx-mapas.inc) o la portada de Equipos.
location ^~ /corredor/ {
  rewrite "^/corredor/([^/]+)/?$" /corredores/$1/ permanent;
  return 301 /equipos/;
}
location ^~ /en/rider/ {
  rewrite "^/en/rider/([^/]+)/?$" /en/riders/$1/ permanent;
  return 301 /en/teams/;
}
location = /corredor.html {
  if ($arg_id ~ "^[A-Za-z0-9-]+$") { return 301 /corredores/$arg_id/; }
  return 301 /equipos/;
}
location ^~ /equipo/ {
  if ($uri ~ "^/equipo/([^/]+)/?$") { set $equipo_antiguo $1; }
  if ($equipo_nuevo) { return 301 /equipos/$equipo_nuevo/; }
  return 301 /equipos/;
}
location ^~ /en/team/ {
  if ($uri ~ "^/en/team/([^/]+)/?$") { set $equipo_antiguo $1; }
  if ($equipo_nuevo) { return 301 /en/teams/$equipo_nuevo/; }
  return 301 /en/teams/;
}
location = /equipo.html {
  set $equipo_antiguo $arg_slug;
  if ($arg_team) { set $equipo_antiguo $arg_team; }
  if ($equipo_nuevo) { return 301 /equipos/$equipo_nuevo/; }
  return 301 /equipos/;
}

# Feeds y sitemap, con los tipos de Pages: nginx sirve .ics como binario y algunas apps de calendario lo rechazan.
location ~ \.ics$ {
  root $sitio_base;
  types { text/calendar ics; }
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
}
location ~ \.xml$ {
  root $sitio_base;
  types { application/xml xml; }
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
}

# Últimos resultados y Próximas de ciclocross sin barra final: a su página. El sitio base tiene además
# resultados.html y ciclocross.html, las vistas por parámetros, y la regla general de abajo las serviría antes de
# llegar a la redirección. Con esos parámetros se conserva su vista.
location = /resultados {
  if ($arg_slug) { return 302 /resultados.html?$args; }
  if ($arg_race) { return 302 /resultados.html?$args; }
  return 301 /resultados/$is_args$args;
}
location = /ciclocross {
  if ($arg_torneo) { return 302 /ciclocross.html?$args; }
  return 301 /ciclocross/$is_args$args;
}

# Ruta sin barra final ni extensión, como en Pages: <ruta>.html si existe y, si es un directorio,
# redirección con barra (la hace el propio nginx al servir un directorio sin try_files).
location ~ "^/[^.]*[^/]$" {
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
  try_files $uri $uri.html @sin_barra;
}
location @sin_barra {
  root $sitio_base;
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
  try_files $uri $uri.html @directorio;
}
location @directorio {
  root $sitio_base;
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
  error_page 404 /404.html;
}

# Página de error, directa del sitio base y sin puerta: con el publicador parado, la puerta fallaba también aquí y
# una ruta que no existe daba 500 en vez de 404.
location = /404.html {
  root $sitio_base;
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
}

# Puerta de frescura (tools/publicacion/puerta.mjs): antes de servir una página publicada o sus archivos, el
# publicador la pinta si aún no lleva el código vigente. Solo actúa con puerta-activa.inc instalado; si el
# publicador no responde, la página se sirve como está (@sin_puerta). La consultan solo las rutas que la necesitan.
location = /__puerta {
  internal;
  proxy_pass http://127.0.0.1:8790;
  proxy_pass_request_body off;
  proxy_set_header Content-Length "";
  proxy_set_header X-Original-URI $request_uri;
  proxy_connect_timeout 1s;
  proxy_read_timeout 6s;
}
location @sin_puerta {
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
  try_files $uri $uri.html $uri/index.html @base;
}

# Panel de administración: servido desde el sitio base, sin permitir incrustarlo en marcos ajenos.
location ^~ /panel/ {
  root $sitio_base;
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Content-Security-Policy "frame-ancestors 'none'" always;
  add_header X-Frame-Options "DENY" always;
  try_files $uri $uri.html $uri/index.html =404;
}

# Todo lo publicado se revalida: una página nueva se ve en la siguiente petición.
# Con puerta de frescura, solo las familias de `familiaDe` (puerta.mjs): jornadas, inscritos, resultados por carrera,
# perfil, mapa y orden de salida, con sus archivos. La puerta responde desde el proceso que pinta: tras un despliegue
# puede tardar segundos, y las demás páginas no tienen que esperarla.
location ~ "^/(jornada|inscritos|resultados|perfil|mapa|orden-salida|en/(stage|startlist|results|profile|route-map|start-order)|[dfv]/((etapa|inscritos|carrera)-)?(es|en))/[^/]" {
  limit_req zone=cc_html burst=25 nodelay;
  include /etc/nginx/cc-publicador/puerta-activa*.inc;
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
  try_files $uri $uri.html $uri/index.html @base;
}
location / {
  limit_req zone=cc_html burst=25 nodelay;
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
  try_files $uri $uri.html $uri/index.html @base;
}

# Sitio base: páginas sin versión publicada, feeds, sitemap y activos versionados.
location @base {
  root $sitio_base;
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
  try_files $uri $uri.html $uri/index.html @legado;
}

# Rutas de resultados sin página publicada (la general de una prueba por etapas en curso, una jornada nueva): 404.html las
# reenviaba con JavaScript y se veía un destello oscuro con el título «Página no encontrada». Mismo destino que 404.html,
# por redirección del servidor. El resto sigue sirviendo 404.html con estado 404.
location @legado {
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  if ($uri ~* "^/resultados/([^/]+)/etapa-([0-9]+[a-z]?)/?$") { return 302 /resultados.html?slug=$1&stage=$2; }
  if ($uri ~* "^/resultados/([^/]+)/prologo/?$") { return 302 /resultados.html?slug=$1&stage=0; }
  if ($uri ~* "^/resultados/([^/]+)/?$") { return 302 /resultados.html?slug=$1; }
  if ($uri ~* "^/en/results/([^/]+)/stage-([0-9]+[a-z]?)/?$") { return 302 /en/results/?slug=$1&stage=$2; }
  if ($uri ~* "^/en/results/([^/]+)/prologue/?$") { return 302 /en/results/?slug=$1&stage=0; }
  if ($uri ~* "^/en/results/([^/]+)/?$") { return 302 /en/results/?slug=$1; }
  error_page 404 /404.html;
  return 404;
}

# Apps: enlaces universales con el tipo que exigen.
location = /.well-known/apple-app-site-association {
  root $sitio_base;
  default_type application/json;
  include /etc/nginx/cc-publicador/nginx-cabeceras.inc;
  add_header Cache-Control "no-cache" always;
  add_header Access-Control-Allow-Origin "*" always;
}
