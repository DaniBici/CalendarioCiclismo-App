# Tipografías de la web

Ficheros WOFF2 que `css/fonts.css` declara con `@font-face`. Se sirven desde el
propio dominio, sin hojas ni orígenes externos.

| Familia | Licencia | Uso | Ficheros |
| --- | --- | --- | --- |
| Cronometro Sans | SIL OFL 1.1 | Letra de la web: latín, latín extendido y vietnamita | `cronometro-sans-{latin,latin-ext,vietnamese}.woff2` |
| Google Sans | SIL OFL 1.1 | Cirílico, griego, símbolos y los caracteres latinos que Cronometro Sans no tiene | `google-sans-{cyrillic,cyrillic-ext,greek,greek-ext,symbols}.woff2`, `google-sans-{latin,latin-ext}-resto.woff2` |
| Roboto | Apache-2.0 | Reserva | `roboto-*.woff2` |

Las tres son variables: un fichero por subconjunto, compartido entre pesos
(Cronometro Sans y Google Sans de 400 a 700; Roboto 300, 400, 500 y 700).
Quedan fuera las escrituras que no aparecen en la web (armenio, georgiano,
hebreo, indias, tailandés, etíope, etc.) y `math` de Roboto; sus caracteres
usan la fuente del sistema.

El publicador incrusta los subconjuntos `latin` y `latin-ext` de Cronometro
Sans en la hoja que bloquea el primer pintado (`tools/publicacion/construir.mjs`).

## Cronometro Sans

Versión modificada de Google Sans Flex. Se genera con
`fonts/cronometro/construir.py`, que escribe aquí los tres subconjuntos.
Diferencias con la base y forma de regenerarla: `fonts/cronometro/README.md`.

## Google Sans y Roboto

Origen: respuesta de
`https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;500;600;700&family=Roboto:wght@300;400;500;700&display=swap`
pedida con un `User-Agent` de Chrome reciente (devuelve WOFF2 por
subconjunto). Descarga: 2026-10-13.

Para regenerarlas:

1. Pedir la hoja anterior con un `User-Agent` de Chrome.
2. Para cada bloque `@font-face` de los subconjuntos incluidos, descargar la URL
   `src` y guardarla como `<familia>-<subconjunto>.woff2`.
3. Reescribir `css/fonts.css` con las mismas propiedades y
   `src: url('../fonts/web/<fichero>') format('woff2')`.

Los ficheros «resto» son los subconjuntos `latin` y `latin-ext` de Google Sans
reducidos a los caracteres de su rango que Cronometro Sans no cubre: flechas
verticales, primas, barra de fracción, letras latinas poco frecuentes y signos
de moneda. Sus rangos figuran en `css/fonts.css`. Para rehacerlos, a partir del
subconjunto completo descargado:

```bash
pyftsubset google-sans-latin.woff2 --unicodes='<rango del bloque resto>' --layout-features='*' --flavor=woff2 --output-file=google-sans-latin-resto.woff2
```

Los avisos de licencia están en `THIRD-PARTY-NOTICES.md`.
