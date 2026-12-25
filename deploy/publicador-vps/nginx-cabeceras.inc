# Cabeceras de seguridad comunes para respuestas HTTPS.
# En Nginx cualquier `add_header` dentro de un `location` anula los del `server`,
# por eso este archivo se incluye tanto en `server` como en cada `location` con `add_header`.
add_header Strict-Transport-Security "max-age=31536000" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
