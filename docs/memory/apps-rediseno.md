# Rediseño de las apps (iOS y Android)

Traslado a las apps del lenguaje del rediseño web (rama `redesign/web-figma`,
`docs/memory/web-rediseno.md` allí). Fuente única de valores para las dos
plataformas: mismos nombres, mismas cifras. Primera pasada: fundamentos y
pantallas principales (Hoy, Resultados, Fichajes, Calendario, carrera/etapa).

## Paleta
Claro = Figma; oscuro = Grafito (el que ya usan las apps). Nombres de token
entre paréntesis (iOS `AppTheme` / Android `CCColors`).

| Token | Claro | Oscuro |
|---|---|---|
| background | #f5f8fd | #0b0c0f |
| card (cardBackground) | #f5f8fd | #24262b |
| cardHover | #e8f1ff | #2e3036 |
| header (headerBackground) | #f5f8fd | #222429 |
| tint (cabeceras de panel, hover) | #e8f1ff | #2e3036 |
| border | #c3ccd8 | #3a3d44 |
| borderLight | #cfd7e2 | #4c5058 |
| borderStrong (contorno de tarjetas: el máximo) | #7c8a9f | #8f949d |
| controlBorder (controles; 42 % texto sobre fondo) | #959fad | #6c6d70 |
| textPrimary | #10233f | #f2f3f5 |
| textMuted | #44546b | #a9adb5 |
| textDim | #56657b | #8f949d |
| accent | #1769e0 | #1a73e8 |
| accentText | #1455c0 | #6aa6f8 |
| brand (logotipo) | #1769e0 | #b7f34a |
| inverseBg (seleccionado) | #10233f | #f2f3f5 |
| inverseText | #ffffff | #0b0c0f |

## Tipografía
- Montserrat estática (Regular 400, Medium 500, SemiBold 600, Bold 700) para
  todo el texto; Momo Trust Display para el nombre del logotipo. SIL OFL 1.1,
  instancias generadas de `google/fonts` (ofl/montserrat, ofl/momotrustdisplay).
  - iOS: `Resources/Fonts/Montserrat-{Regular,Medium,SemiBold,Bold}.ttf`,
    `MomoTrustDisplay-Regular.ttf` (nombres PostScript iguales al fichero).
  - Android: `res/font/montserrat_{regular,medium,semibold,bold}.ttf`,
    `momo_trust_display.ttf`.
- Misma escala de siempre (12/13/14/16/20/28/36) y Dynamic Type / sp.
- Pesos: títulos de tarjeta 600; nombres en resultados 700; cifras 600.

## Logotipo
Placa redondeada del color `brand` con los dos iconos de siempre (calendario y
bicicleta) calados en el color del fondo, y a la derecha «Calendario Ciclismo»
en Momo Trust Display del color `brand`. Sin «by Dani Sánchez».

## Superficies y controles
- Tarjetas: contorno de 1 pt/dp `borderStrong`, radio `surface` (8), sin
  sombra ni elevación. Cabeceras de panel con fondo `tint`.
- Controles (conmutadores, chips, filtros, pestañas, flechas, botón Hoy):
  contorno `controlBorder`, radio `control` (4), siempre más suave que el de
  las tarjetas.
- Un único estado seleccionado en toda la app: relleno `inverseBg`, texto e
  iconos `inverseText`, peso 600–700. Sin subrayados ni tintes de acento como
  marca de selección.

## Teselas de la etapa (Distancia, Desnivel, Perfil, Final)
Escala 1–5 de más fácil a más duro (fondo / borde / texto, iguales en claro y
oscuro):
1 #c9f6c2 / #18b400 / #1a6410 · 2 #c2f6e7 / #4fd3a5 / #006b43 ·
3 #eef6c2 / #9cb400 / #546300 · 4 #f6e7c2 / #e0bf62 / #6b4e00 ·
5 #f6c2c2 / #b40000 / #8f0000. Etiqueta en #10233f.
- Distancia (km): <150 →1, <175 →2, <200 →3, <225 →4, resto 5.
- Desnivel (m): <1000, <1750, <2500, <3250 → 1–4, resto 5.
- Perfil por tipo: flat 1, ttt 1, itt 2, rolling 2, cotas 3, cobbles 3,
  sterrato 3, ribinou 3, uphill_finish 3, medium_mountain 4, high_mountain 5,
  chrono_climb 5; con secondary summit_finish o chrono_climb, +1 (máx. 5).
- Final (pendiente media del puerto de meta, %): <3, <4,5, <6, <8 → 1–4, resto 5.
- Horario / velocidad: tesela neutra (contorno `controlBorder`).

## Fichajes
- Colores del Figma por equipo: tabla de `js/fichajes-figma-colors.js` de la
  rama web (`git show redesign/web-figma:js/fichajes-figma-colors.js`), por
  teamId: fondo, texto y tres franjas. Losetas, banner y franjas de las filas
  usan esa tabla si el equipo tiene entrada; si no, los colores del panel.
- RUMOR: fila con fondo `accent` al 9 % y etiqueta «RUMOR» en `accentText`.

## Calendario
Marca de género solo con la lista mixta (filtros Todas/Pro): ♀ y ♂ por
igual, círculo de 16 pt/dp con tinte al 12 % y símbolo en su color —
♀ #ad1457 (oscuro #f48fb1), ♂ #1565c0 (oscuro #90caf9). Con filtro de un
solo género, sin marca.

## Grandes Vueltas
Acento en las pantallas de Tour, Giro y Vuelta (masculinos y femeninos):
etapa actual, pestaña activa y filete superior de la cabecera.
Tour #FFE100 / tinta #10233f · Giro #EF5A9D / tinta #10233f ·
Vuelta #E30613 / tinta #ffffff. Detección por slug de la carrera
(tour-de-francia / tour-de-france, giro-de-italia / giro-ditalia,
la-vuelta, más sus variantes femeninas).
