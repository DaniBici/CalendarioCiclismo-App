# Cronometro Sans

Tipografía propia de Calendario Ciclismo. Es una versión modificada de Google
Sans Flex, con licencia SIL Open Font License 1.1 (`OFL.txt`). No está afiliada
a Google ni lleva sus marcas.

Estado: es la letra de la web, de los PDF de inscritos y de orden de salida y de
las apps de iOS y Android desde el 2026-12-08, y de los gráficos (capturas de
las tiendas, imagen OG, cabecera de X y plantillas sociales) desde la 5.4.

## Ficheros

- `ttf/CronometroSans[wght].ttf`: fuente variable, peso de 400 a 700.
- `ttf/CronometroSans-{Regular,Medium,SemiBold,Bold}.ttf`: pesos estáticos 400,
  500, 600 y 700, instanciados de la variable. Fuente para apps y gráficos.
- `../web/cronometro-sans-{latin,latin-ext,vietnamese}.woff2`: subconjuntos
  variables de la web, con los rangos Unicode de `css/fonts.css`.
- `../pdf/CronometroSans-{Regular,Medium,Bold}.ttf`: TTF para jsPDF en los PDF
  de inscritos y de orden de salida, sin tablas de maquetación y completados
  con los 42 caracteres latinos que Cronometro Sans no cubre, tomados de
  `resto/GoogleSans-{Regular,Medium,Bold}-resto.ttf`.
- `construir.py`: genera todo lo anterior a partir de la base.

Cubre latín, latín extendido y vietnamita (534 caracteres). No tiene cirílico
ni griego: esos textos siguen en Google Sans. Tampoco tiene 51 caracteres
latinos poco frecuentes que sí traía Google Sans; la web los toma de los
ficheros «resto» (`fonts/web/README.md`) y los PDF incorporan los 42 propios de
su juego de caracteres desde `resto/`.

## Diferencias con la base

| Aspecto | Valor |
| --- | --- |
| Instancia de la base | tamaño óptico 24, anchura 94, redondez 62, sin inclinación |
| Pesos | 400, 500, 600 y 700 corresponden a los pesos 405, 500, 549 y 597 de la base, que igualan el grosor de asta de Google Sans; la variable los enlaza con una tabla `avar` |
| G | asta vertical desde el travesaño hasta la línea de base, con la misma estructura de puntos en todos los pesos |
| Interletraje de la G | anulados los ajustes negativos con las letras y signos que quedan junto al asta |
| Altura de las letras | 97,5 % de la base; anchos e interlineado sin cambios |
| Espacio entre palabras | 0,18 del cuerpo, igual en todos los pesos |
| Logos de Google | retirados los glifos de la zona de uso privado (U+E000 a U+E006) y las funciones `calt` y `aalt` que los insertaban |
| Métricas verticales | las de la base, iguales a las de Google Sans |

Respecto a Google Sans, los nombres de corredor en seminegrita ocupan en torno
a un 3 % menos de ancho.

## Regenerar

1. Descargar la base, versión 5.000, de
   `https://github.com/google/fonts/tree/main/ofl/googlesansflex`
   (`GoogleSansFlex[ROND,opsz,slnt,wdth,wght].ttf`). `construir.py` comprueba su
   suma SHA-256 y se detiene si no coincide.
2. Con Python 3.10 o posterior, desde la raíz del repositorio:

   ```bash
   pip install fonttools brotli
   python fonts/cronometro/construir.py <ruta de la base>
   ```

Los parámetros de diseño son las constantes del principio de `construir.py`.
Si cambian, subir `VERSION`.

Las apps generan sus TTF desde `ttf/` con `tools/apps-iconos/genera_fuentes.py`,
que en Android ajusta las métricas verticales a las de Roboto para mantener el
alto de fila (`docs/memory/apps.md`).
