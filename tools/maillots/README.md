# Calco de maillots de campeón

Herramientas para convertir una foto o un documento oficial en las capas
(`layers`) de `champion_jersey_designs.spec`: polígonos en unidades de la
silueta de 18 × 18 (torso x 4-14, y 0,7-17,3), regla par-impar. Python 3 con
OpenCV y numpy; cada script recibe una configuración JSON y escribe un JSON con
`{"layers": [...]}`.

- `trace.py`: clasifica cada píxel al color más cercano de la paleta (Lab),
  limpia la máscara (apertura y cierre), extrae contornos y los lleva a la
  silueta con una afín de tres puntos por región. Opciones: `inpaint` y
  `inpaintPoly` (cremalleras, cintas de medalla), `median`, `upscale`,
  `exclude`, `groups`, `dropSideTouch`.
- `strokes.py`: pinceladas por umbrales Lab (amarillo, morado, verde, rojo,
  negro) y contornos; `bridge` cierra el hueco de la cremallera con las
  columnas vecinas.
- `stripes3.py`: franjas por columnas, en orden fijo de arriba abajo, con
  bordes ajustados por polinomio robusto; para fotos con la cinta de la medalla
  encima (`mask`).
- `fitswirl.py`, `swirl_emit.py`: ajustan un logotipo plano (alfa) a la foto
  por escala, giro y desplazamiento, y lo emiten recortado dentro de la franja
  con los colores oficiales de cada pieza.
- `chest_emit.py`: coloca un logotipo plano en una caja del pecho.
- `labels.py`, `band_rect.py`, `merge.py`, `uec_merge.py`: utilidades; `merge.py`
  une varios JSON de capas en el orden dado.

Método: buscar la foto más limpia del modelo (frente, sin pliegues) o el
documento oficial; si existe el logotipo en plano, usarlo en lugar del calco
de la foto; medir posiciones con perfiles de columna; comparar el resultado a
16, 32, 96 y 480 px junto a la foto antes de enseñarlo. Las imágenes de
referencia no se versionan.
