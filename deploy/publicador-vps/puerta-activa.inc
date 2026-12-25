# Activa la puerta de frescura (nginx-sitio.inc, /__puerta). Se instala a mano en /etc/nginx/cc-publicador/ y se
# retira borrándolo; en los dos casos, `nginx -t` y `systemctl reload nginx`. Requiere el publicador con
# PUERTA_PUERTO=8790 (cc-publicador.service). docs/runbooks/publicador-vps.md, «Puerta de frescura».
auth_request /__puerta;
error_page 500 502 503 504 = @sin_puerta;
# Sin esto, tras pasar por @sin_puerta la 404 de una ruta que no existe salía con la página desnuda de nginx.
recursive_error_pages on;
