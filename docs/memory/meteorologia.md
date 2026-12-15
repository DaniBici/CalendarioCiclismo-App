# Tiempo en carrera

Contrato de la previsión (MET Norway). Diseño y decisiones: `docs/plans/meteorologia-en-carrera.md`;
operación del VPS: `docs/runbooks/weather-vps.md`.

## Datos

- `race_locations`: salida y meta (`start`, `finish`) por jornada o sede (`venue`) por carrera de ciclocross.
  `source` `gpx` (primer y último punto del GPX, `exact`), `geocoded` (`locality` o `approx`) o `manual`.
  El GPX manda sobre la geocodificación y `manual` sobre ambos. `reliability` baja = revisar.
- `race_weather`: una fila por jornada o carrera. `summary` (v 1): `icon`, `symbol` (código de MET con
  `_day`/`_night`), `tempC`, `windKmh`, `windFromDeg` (de dónde sopla), `approx`, `startUtc`, `finishUtc`.
  `forecastIssuedAt` es la hora de la previsión que cambió por última vez los valores. Todo en UTC.
- Solo lee la web y las apps; no llaman a MET. Atribución: «Datos de MET Norway» con enlace.
- Web publicada en el VPS: las islas de jornada, perfil y mapa no leen Supabase. El publicador escribe
  `d/tiempo.json` (jornadas con resumen, ventana desde hace 3 días) al arrancar y con cada cambio de
  `race_weather`, y `tools/publicacion/cliente/tiempo.js` monta la columna sobre ese archivo. La capa del mapa
  va aparte, en `d/tiempo-mapa.json` (solo filas con `segments`), que lee `tools/publicacion/cliente/mapa.js`.

## Valor de la tarjeta Horario

- Horas: salida neutralizada en el lugar de salida y llegada estimada en el de llegada; sin llegada, solo la
  salida; sin horario, 12:00 y 16:00 locales en la salida. Ciclocross: un solo día, el de la Elite masculina
  o, sin ella, el último con mangas; primera salida y última llegada estimada de ese día y, sin llegadas
  estimadas, salida de la última manga.
- Temperatura: media de las dos horas, interpolada entre pasos de MET. Viento: dirección por media vectorial,
  velocidad media aritmética. Icono: el más desfavorable de la ventana que dura al menos 2 horas (tormenta,
  1); orden: tormenta, nieve, aguanieve, lluvia fuerte, lluvia, chubascos, llovizna, niebla, nubes,
  intervalos, despejado.
- Horizonte: de hoy a pasado mañana, paso horario; de 3 a 6 días, `approx` (se muestra con «≈» y sin enlace
  al mapa); más allá, oculto. Jornada disputada: la última previsión pasa a `final` y se oculta al acabar el
  día siguiente.

## Ciclocross

El valor va en la cabecera de la tarjeta «Horarios» de la ficha de la carrera, a la derecha del título:
icono, temperatura y viento en una línea, en la web (también en escritorio), iOS y Android. Se lee
`race_weather` por `cxRaceId` y se oculta con la misma regla de plazo, contada desde el día de la previsión.

## Mapa del tiempo (`segments` y `points`)

- Solo jornadas con GPX, horas y previsión horaria en todo el recorrido (de hoy a pasado mañana); si no, las dos
  columnas quedan a `null` y el mapa queda como siempre. Lo calcula `scripts/weather/route-weather.mjs`; los
  clientes no recalculan nada y solo leen las dos columnas en la pantalla del mapa.
- Cálculo: traza remuestreada cada 100 m (km oficial = km del GPX escalado a `distanceKm`); hora de paso por
  interpolación lineal entre las horas de la guía de Puntos clave; viento del punto de previsión más cercano
  (cada 10 km más salida y meta, uno por celda de 0,05°, como mucho 25 peticiones por jornada). Índice
  `I = L · (1 + T / 45)` con guiñada aparente de 25° o más, media de 2,5 km; clases 15, 25 y 35; sin franja en
  pendientes de más del 4 % ni en contrarreloj (ahí, viento de la mitad de la ventana).
- `segments` (v 1): `mountain`, `itt` y `stripes` [{`c` 1-3, `side` `R`/`L` (lado del que sopla en el sentido de
  la carrera), `km0`, `km1`, `passUtc`, `coords` [[lon, lat]]}].
- `points` (v 1): `markers` [{`km`, `lat`, `lon`, `passUtc`, `symbol`, `tempC`, `windKmh`, `windFromDeg`}] (3 a 5:
  meta, salida si no la sustituye otro paso y relleno a un 15 % del recorrido o más, lejos de los pines) y
  `arrows` [{`km`, `lat`, `lon`, `c`, `toDeg` (hacia donde sopla), `windKmh`}] (como mucho 10; 3 en montaña; 5 en
  contrarreloj).
- Interfaz igual en las tres plataformas: franja de 5 px a 7 px del eje (`#F5C542`, `#E8590C`, `#8E1B4F`, borde
  `#3c4043` o blanco en oscuro), flechas fijas a sotavento, marcadores sin acción, leyenda «Viento lateral» e (i)
  con «Datos de MET Norway, previsión de las HH:MM». En la web y Android el (i) lleva también los créditos del mapa
  base (sin control de atribución ni logotipo de MapLibre); en iOS el aviso legal de Apple sigue en su sitio y sin
  capa no hay (i). iOS desplaza la franja en la app al terminar cada gesto (MapKit no tiene `line-offset`).

## Pasos repetidos

Cuando varios pasos de la carrera coinciden sobre la misma geometría (circuitos, tramos repetidos, ida y
vuelta; 30 m o menos, sin considerar el sentido), se muestra el dato del último paso, el más cercano a la meta.
Vale para franja, flechas y marcadores de la fase del mapa.
