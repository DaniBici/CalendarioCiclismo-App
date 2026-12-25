# Fichas de App Store y Google Play

Copia de los metadatos de las tiendas. La fuente de verdad sigue siendo App
Store Connect y Play Console: tras cambiar una ficha, actualizar este archivo
en el mismo cambio. Las notas de versión viven en `docs/releases/`.
Auditoría, propuesta y datos de partida:
`docs/informes/aso-auditoria-20261025.md`.

Última lectura y edición: 2026-12-24. Ficha vigente: `docs/releases/6.1-stores.md`
(textos completos de las dos tiendas); la anterior, en «Ficha de la 6.0».

## App Store (iOS)

- ID de Apple `6761902611`, bundle `app.calendariociclismo`, SKU
  `calendariociclismo`.
- Idioma principal: Español (España). Categorías: Deportes (principal) y
  Noticias. Clasificación por edades: 17+ global (16+ en 173 países).
- Límites: nombre 30, subtítulo 30, palabras clave 100, texto promocional 170,
  descripción 4000. Indexan nombre, subtítulo, palabras clave y nombre del
  desarrollador; la descripción y el texto promocional no indexan.

### Estado

- Publicada: 5.1.3, solo en Español (España), con nombre `Calendario
  Ciclismo`, subtítulo `Horarios, TV e info esencial` y palabras clave
  `ciclismo,calendario,carreras,etapas,Tour,Giro,Vuelta,Roubaix,Flandes,danibici,pelotón,cycling`.
  El texto promocional de la 5.1.3 ya es el nuevo (se cambia sin versión).
- En preparación: 5.1.4, creada el 2026-10-25 en App Store Connect sin build.
  Lleva los metadatos de las tablas siguientes, que se publican cuando la 5.1.4
  se apruebe. Falta el texto de novedades de cada idioma. El build debe salir
  con `MARKETING_VERSION` y `versionName` 5.1.4.

- 5.4 (2026-12-08): capturas, encabezado y resultados de búsqueda de la serie
  V14. Español (España) lleva las castellanas y Español (México) las hereda.
  Inglés (Reino Unido) lleva las inglesas (`--en`) e Inglés (EE. UU.) las
  hereda del Reino Unido. Una localización sin capturas propias muestra las del idioma principal
  o las de la variante con la que comparte idioma.
- Series propias de iPhone: 6,3" y 6,5", en español y en inglés (Reino Unido).
  El hueco de 6,9" no tiene serie: usa la de 6,3".
- 6.0.1 (2026-12-22): borrador completo con la compilación 1789, textos de
  `docs/releases/6.0.1-stores.md` y material V16.1 (piezas 02 y 03, encabezado y
  resultados de búsqueda). Enviada a revisión ese día, con publicación automática.
- 6.1 (2026-12-24): textos de `docs/releases/6.1-stores.md` en los cuatro idiomas y
  material V16.2 (capturas de 6,3", 6,5", iPhone Duo e iPad 13", encabezado y
  resultados de búsqueda) en Español (España) e Inglés (Reino Unido). Enviada a
  revisión con la compilación 1796 y retirada para cambiarla por la 1797, con la
  cabecera del corredor en un solo paso; vuelta a enviar ese día, con publicación
  automática.
- App Store Connect ordena las capturas por orden de subida. El arrastre no
  responde a eventos simulados: si una pieza falla al procesarse, quitarla y
  subir otra vez la serie, o pedir a Dani que la mueva.

### Metadatos de la 5.1.4

| Idioma | Nombre | Subtítulo | Palabras clave |
| --- | --- | --- | --- |
| Español (España) | `Calendario Ciclismo` | `Resultados, TV y horarios` | `directo,carreras,etapas,clasificación,ciclocross,fichajes,Tour,Francia,Giro,Italia,Vuelta,España` |
| Español (México) | `Calendario Ciclismo` | `Resultados, TV y horarios` | `vivo,carreras,etapas,clasificación,ciclocross,fichajes,Tour,Francia,Giro,Italia,Vuelta,España` |
| Inglés (Reino Unido) | `Calendario Ciclismo: Cycling` | `Pro cycling results & TV` | `calendar,road,race,live,stage,startlist,transfers,cyclocross,uci,tour,france,giro,vuelta,women` |
| Inglés (EE. UU.) | `Calendario Ciclismo: Cycling` | `Pro cycling results & TV` | `calendar,road,race,live,stage,startlist,transfers,cyclocross,uci,tour,france,giro,vuelta,women` |

Texto promocional (5.1.3 publicada y 5.1.4, español de España y México):

```text
El ciclocross también se vive en Calendario Ciclismo: resultados, TV y horarios de la Copa del Mundo, Superprestige, X2O y todas las pruebas locales en España.
```

Texto promocional (5.1.4, inglés de Reino Unido y EE. UU.):

```text
Cyclocross lives in Calendario Ciclismo too: results, TV and schedules for the World Cup, Superprestige, X2O and every local race in Spain.
```

Descripción en español (5.1.4, España y México; Play usa el mismo texto sin la
última línea):

```text
Calendario Ciclismo es la app definitiva para seguir el ciclismo profesional en ruta y el ciclocross. Consulta todas las carreras del calendario internacional masculino y femenino, desde el WorldTour hasta las pruebas continentales, en un solo lugar.

CALENDARIO, RESULTADOS, FICHAJES Y MUCHO MÁS
· Hoy: descubre de un vistazo qué carreras se disputan cada día, con horarios de salida y llegada estimada. Al terminar la carrera, repasa los resultados (sin spoilers) y revive la prueba por streaming.
· Mes y Temporada: visualiza el calendario completo en formato agenda y mensual para disfrutar a tope del ciclismo.
· Resultados: consulta el listado cronológico con las últimas clasificaciones de las carreras.
· Mercado de Fichajes: rumores, renovaciones, situación de plantilla y los últimos anuncios.

CICLOCROSS
El modo Ciclocross reúne cada día todas las pruebas con sus horarios por categoría, la televisión, los dorsales y los resultados de cada manga: Copa del Mundo, Superprestige, X2O y todas las pruebas locales en España.

INFORMACIÓN DETALLADA DE CADA ETAPA
Consulta perfiles interactivos con detalle de puertos, mapas de recorrido y rutómetros oficiales. Cada jornada incluye localidad de salida y llegada, distancia, tipo de etapa (llana, montaña, contrarreloj...), web oficial y, en las pruebas de máxima categoría, descripción editorial experta en español con las claves de la jornada.

HORARIOS DE TELEVISIÓN
Comprueba en qué cadenas se emite cada carrera para no perderte la acción en directo.

LISTAS DE INSCRITOS Y ÓRDENES DE SALIDA
Consulta los participantes para cualquier carrera del calendario UCI sin salir a ninguna otra web, o accede a los órdenes de salida de contrarreloj individual o por equipos.

NOTIFICACIONES PERSONALIZADAS
Activa las notificaciones push para recibir avisos sobre eventos clave y grandes actualizaciones de contenido, sin spam, o activa avisos para las carreras que te interesen.

Calendario Ciclismo cubre el ciclismo profesional en ruta a nivel UCI, tanto masculino como femenino, y el ciclocross: Giro d'Italia, Tour de Francia, La Vuelta, las Clásicas de Primavera, los Mundiales, la Copa del Mundo de ciclocross y mucho más.

Diseñada con cariño por un periodista con 20 años de experiencia en el pelotón. Por amor al ciclismo. Es un proyecto Open Source con código abierto y accesible. Consulta nuestro perfil de X, @CalCiclismo, para acceder a más info.

Términos de uso: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
```

Descripción en inglés (5.1.4, Reino Unido y EE. UU.; Play en-US usa el mismo
texto sin la última línea):

```text
Calendario Ciclismo is the ultimate app for following pro cycling, on the road and in cyclocross. Check every race on the men's and women's international calendar, from the WorldTour to continental events, in one place.

CALENDAR, RESULTS, TRANSFERS AND MORE
· Today: see at a glance which races are on each day, with start and estimated finish times. Once the race is over, check the results (spoiler-free) and relive it via streaming.
· Month and Season: browse the full calendar as a list or month by month.
· Results: a chronological list with the latest race classifications.
· Transfer Market: rumours, renewals, roster status and the latest announcements.

CYCLOCROSS
Cyclocross mode brings together every race of the day with its schedule by category, TV coverage, startlists and results: World Cup, Superprestige, X2O and every local race in Spain.

DETAILED STAGE INFORMATION
Interactive profiles with climb details, route maps and official route books. Each stage includes start and finish towns, distance, stage type (flat, mountain, time trial...), official website and, for the top races, an expert editorial preview in Spanish.

TV GUIDE
Find out which channels broadcast each race so you never miss the live action.

STARTLISTS AND START ORDERS
See the riders for any race on the UCI calendar without leaving the app, and the start orders for individual and team time trials.

CUSTOM NOTIFICATIONS
Turn on push notifications for key events and major content updates, without spam, or set alerts for the races you follow.

Calendario Ciclismo covers UCI men's and women's road racing and cyclocross: Giro d'Italia, Tour de France, La Vuelta, the Spring Classics, the World Championships, the Cyclocross World Cup and much more.

Built with care by a journalist with 20 years in the peloton. For the love of cycling. An open-source project with public code. Follow @CalCiclismo on X for more.

Terms of use: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
```

### Edición en App Store Connect

- Nombre, subtítulo y localizaciones de «Información de la app» solo se editan
  con una versión en preparación.
- Guardar un idioma por vez y recargar la página antes de editar el siguiente.
  La página reenvía los demás idiomas con su estado anterior: al guardar dos
  idiomas nuevos con el mismo nombre devuelve «el nombre de la app que has
  introducido ya se utiliza», puede descartar una localización recién creada y
  llegó a guardar `&amp;` en lugar de `&`.
- Los nombres de idioma del desplegable llevan un espacio duro (U+00A0) antes del
  paréntesis: con un espacio normal no se encuentran. Elegirlos por su orden o
  con `\s`.
- Al borrar todas las capturas de un tamaño opcional en el gestor de recursos
  multimedia, su sección se pliega; hay que abrirla antes de subir la serie.
- El orden final se comprueba por el nombre de archivo de cada captura
  (`appStoreVersionLocalizations/<id>/appScreenshotSets?include=appScreenshots`).
- Comprobar lo guardado con la API interna de la sesión (`/iris/v1/apps/<id>/
  appInfos?include=appInfoLocalizations` y `appStoreVersions?include=
  appStoreVersionLocalizations`), no con el aviso «Guardado».

## Google Play (Android)

- Paquete `app.calendariociclismo.android`. Descargas: 1K+ (ficha pública).
- Límites: título 30, descripción breve 80, descripción completa 4000. Play
  indexa los tres campos; no tiene campo de palabras clave.
- Idiomas de la ficha predeterminada: Español (España) y, desde el
  2026-10-25, Inglés (Estados Unidos). Antes de esa fecha el inglés de la ficha
  pública era la traducción automática de Google.
- Declaración de recursos de IA: «Etiquetar recursos como creados o editados con
  IA». Las etiquetas van por recurso y una imagen nueva llega sin ella: al
  renovar capturas, paso «Reseña» → «Etiquetar recursos generados por IA» y
  marcar las que llevan fondo generado (todas menos el icono). El botón
  «Etiquetar recursos y enviar» no envía nada a revisión: solo aplica las marcas;
  después hay que pulsar «Guardar». «Gestionar etiquetas», en la biblioteca de
  recursos, es otra cosa: etiquetas para ordenar los archivos.
- Declaración de ID de publicidad: «No» desde la 6.1. Play la da por
  «incompleta» y bloquea el envío mientras cualquier canal, también uno de
  pruebas sin testers, conserve activa una versión que pida el permiso `AD_ID`.
  Pasó con la 4.3.0 (465) en «Prueba cerrada - Alpha»: se pausó el canal y el
  bloqueo desapareció, y con él la declaración pendiente de permisos de
  ubicación. Antes de reanudarlo, publicar en él una versión actual.
- Publicación gestionada desactivada: los cambios guardados quedan en «Resumen
  de publicación» hasta enviarlos a revisión.

### Estado

6.0 (910) con su ficha, capturas V16 y etiquetas de IA: publicada el
2026-12-21. La 911, con las mismas notas y ficha, se envió a revisión el mismo
día para corregir el cierre del buscador. La descripción breve en inglés pasó ese día de `spoiler-free` a `no
spoilers`: Play avisaba de que podía parecer promocional por contener «free».
Enviada a revisión aparte y publicada el mismo día, después de la 6.0. El aviso de esa
descripción no se recalcula al escribir: hay que guardar como borrador y
recargar la página.

6.0.1 (920): notas, capturas V16.1 y etiquetas de IA, enviadas a revisión el
2026-12-22. La ficha inglesa conservaba el icono marrón de ciclocross; se quitó el
suyo propio y ahora hereda el azul de la española: al cambiar el icono basta con
hacerlo en español.

6.1 (926): notas, ficha, capturas V16.2 con etiqueta de IA, declaración de ID de
publicidad y pausa del canal Alpha, enviadas y publicadas el 2026-12-24.

Orden de las capturas: Play reconoce los archivos que ya tiene y los adjunta con
su nombre antiguo, así que subir una serie con piezas repetidas la desordena.
Para cambiar solo algunas: vaciar el hueco, abrir su biblioteca, subir solo los
archivos nuevos, quitar lo que se adjunte solo, marcar las ocho filas en el
orden deseado (la lista carga más al desplazarla) y «Adjuntar a la ficha». Una
serie en la que todo es nuevo tampoco conserva siempre el orden: comprobarlo y, si
no cuadra, quitarlas y adjuntarlas así. Dar a cada serie nombres nuevos y una
etiqueta de texto propia en el PNG evita que reconozca las piezas repetidas. Límite
de 8 MB por captura: recomprimir sin pérdida las que lo superen.

Capturas V14 y gráfico de funciones en es-ES y en en-US (rótulos en inglés,
`--en`), con etiqueta de IA: enviados a revisión el 2026-12-08.

Capturas V12 y gráfico de funciones (es-ES): enviados a revisión el 2026-12-02.

Enviados a revisión el 2026-10-25 (tres cambios: idioma en-US, descripción
breve y descripción completa en castellano).

| Idioma | Título | Descripción breve |
| --- | --- | --- |
| Español (España) | `Calendario Ciclismo` | `Calendario, resultados y TV de ciclismo en ruta y ciclocross, sin spoilers` |
| Inglés (Estados Unidos) | `Calendario Ciclismo` | `Pro cycling calendar, results and TV guide, road and cyclocross, no spoilers` |

Descripciones completas: las de App Store de cada idioma sin la línea final de
términos de uso.

Valores anteriores: descripción breve `Ciclismo al instante: TV, horarios e
info esencial`; descripción completa igual a la de App Store 5.1.3 sin
ciclocross.

## Propuesta para la 5.6.1

Aprobada el 2026-12-13. Las palabras clave vigentes hasta entonces eran las de
la 5.1.4. Cargada el mismo día:

- App Store: versión 5.6.1 creada en preparación, sin compilación, con
  descripción y palabras clave en los cuatro idiomas, comprobadas por la API
  de la sesión. Su campo de novedades trae copiadas las notas de la 5.6, que
  hay que sustituir por las de la 5.6.1.
- Google Play: descripción completa en es-ES y en-US de la ficha
  predeterminada, enviada a revisión el 2026-12-13 sin versión en curso.
  Descripción breve sin cambios. Mientras siga en revisión, enviar otro cambio
  de ficha reinicia esa revisión.

Dos cambios.

Primero, la búsqueda «calendario ciclista». El 2026-12-13 la API de búsqueda de
iTunes (tienda `es`) no devolvía la app entre los 50 primeros resultados de
`calendario ciclista`. App Store no indexa la descripción y no trata `ciclista`
como `ciclismo`. Se añade `ciclista` a las palabras clave en castellano: con
`calendario` en el nombre, cubre la búsqueda completa. Entra en lugar de
`Italia`, porque `Giro` ya cubre la búsqueda del Giro. Nombre y subtítulo no
cambian. En Google Play, que indexa la descripción completa, la primera frase
pasa a decir «todo el calendario ciclista internacional».

| Idioma | Palabras clave |
| --- | --- |
| Español (España) | `directo,carreras,etapas,clasificación,ciclocross,fichajes,ciclista,Tour,Francia,Giro,Vuelta,España` (98/100) |
| Español (México) | `vivo,carreras,etapas,clasificación,ciclocross,fichajes,ciclista,Tour,Francia,Giro,Vuelta,España` (95/100) |

Inglés: palabras clave sin cambios.

Segundo, la descripción recoge las funciones de las versiones 5.2 a 5.6: Vídeos,
Próximas, filtros, ránking UCI en vivo, nivel de las carreras, Busca dorsal,
símbolos de dorsales, órdenes de salida con búsqueda y PDF, fichas de puertos,
horas de paso y mapas 3D con el tiempo. Mismo texto
en App Store (España y México; Reino Unido y EE. UU. en inglés) y en Play, sin
la última línea.

Descripción en español:

```text
Calendario Ciclismo es la app definitiva para seguir el ciclismo profesional en ruta y el ciclocross. Consulta todo el calendario ciclista internacional, masculino y femenino, desde el WorldTour hasta las pruebas continentales, en un solo lugar.

CALENDARIO, RESULTADOS, VÍDEOS Y MUCHO MÁS
· Hoy: descubre de un vistazo qué carreras se disputan cada día, ordenadas por el nivel de sus inscritos, con horarios de salida y llegada estimada. Al terminar, repasa los resultados sin spoilers.
· Próximas: las siguientes citas de ruta y ciclocross, con la etapa del día, y las anteriores con sus resultados.
· Resultados: las últimas clasificaciones de cada carrera y el ránking UCI por equipos en vivo, actualizado con cada resultado oficial.
· Vídeos: resúmenes, últimos kilómetros y emisiones completas de carretera y ciclocross, por días y carreras.
· Calendario: la temporada completa en formato agenda y mes a mes.
· Mercado de fichajes: rumores, renovaciones, situación de plantilla y los últimos anuncios.
· Filtros por categoría (WorldTour, Profesional, .2 y Campeonatos) y por carreras masculinas y femeninas, que se recuerdan en toda la app y en el widget.

NIVEL DE CADA CARRERA
Las pruebas profesionales (WorldTour, ProSeries y .1) muestran una puntuación del nivel de sus inscritos, calculada con el ránking UCI vigente, para saber de un vistazo qué carrera reúne a los mejores.

CICLOCROSS
El modo Ciclocross reúne cada día todas las pruebas con sus horarios por categoría, la televisión, los dorsales, los vídeos y los resultados de cada manga: Copa del Mundo, Superprestige, X2O y todas las pruebas locales en España.

PERFILES, PUERTOS Y EL TIEMPO DE CADA ETAPA
Perfiles interactivos con una ficha para cada puerto: longitud, desnivel, pendientes y altitud. Mapas de recorrido con las horas de paso por cada punto clave y, en las grandes carreras, mapas 3D con el viento, las temperaturas y la previsión meteorológica de la etapa. Cada jornada incluye localidad de salida y llegada, distancia, tipo de etapa (llana, montaña, contrarreloj...), rutómetros y libros de ruta oficiales, web oficial y, en las pruebas de máxima categoría, descripción editorial experta en español con las claves de la jornada.

HORARIOS DE TELEVISIÓN
Comprueba en qué cadenas se emite cada carrera para no perderte la acción en directo.

INSCRITOS, DORSALES Y ÓRDENES DE SALIDA
Consulta los participantes de cualquier carrera del calendario UCI, con símbolos para los jóvenes que luchan por su clasificación, los stagiaires y los corredores que pasan entre el equipo de desarrollo y el principal. Con una carrera en directo, Busca dorsal te dice al instante quién es el corredor que ves en la tele. Los órdenes de salida de contrarreloj se buscan por corredor, equipo o dorsal y se descargan en PDF.

NOTIFICACIONES PERSONALIZADAS
Activa las notificaciones push para recibir avisos sobre eventos clave y grandes actualizaciones de contenido, sin spam, o activa avisos para las carreras que te interesen.

Calendario Ciclismo cubre el ciclismo profesional en ruta a nivel UCI, tanto masculino como femenino, y el ciclocross: Giro d'Italia, Tour de Francia, La Vuelta, las Clásicas de Primavera, los Mundiales, la Copa del Mundo de ciclocross y mucho más.

Diseñada con cariño por un periodista con 20 años de experiencia en el pelotón. Por amor al ciclismo. Es un proyecto Open Source con código abierto y accesible. Consulta nuestro perfil de X, @CalCiclismo, para acceder a más info.

Términos de uso: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
```

Descripción en inglés:

```text
Calendario Ciclismo is the ultimate app for following pro cycling, on the road and in cyclocross. Check the whole international cycling calendar, men's and women's, from the WorldTour to continental events, in one place.

CALENDAR, RESULTS, VIDEOS AND MORE
· Today: see at a glance which races are on each day, ranked by the strength of their startlists, with start and estimated finish times. Once the race is over, check the results spoiler-free.
· Upcoming: the next road and cyclocross races, with the stage of the day, and the latest ones with their results.
· Results: the latest classifications of every race, plus the live UCI team ranking, updated with every official result.
· Videos: highlights, final kilometres and full broadcasts of road and cyclocross races, by day and race.
· Calendar: the full season as a list or month by month.
· Transfer Market: rumours, renewals, roster status and the latest announcements.
· Filters by category (WorldTour, Pro, .2 and Championships) and by men's and women's races, remembered across the app and the widget.

RACE LEVEL
Pro races (WorldTour, ProSeries and .1) show a score for the strength of their startlist, based on the current UCI ranking, so you can tell at a glance which race has the best field.

CYCLOCROSS
Cyclocross mode brings together every race of the day with its schedule by category, TV coverage, startlists, videos and results: World Cup, Superprestige, X2O and every local race in Spain.

PROFILES, CLIMBS AND STAGE WEATHER
Interactive profiles with a page for every climb: length, elevation gain, gradients and altitude. Route maps with passing times at every key point and, for the biggest races, 3D maps with the wind, temperatures and the stage forecast. Each stage includes start and finish towns, distance, stage type (flat, mountain, time trial...), official route books, official website and, for the top races, an expert editorial preview in Spanish.

TV GUIDE
Find out which channels broadcast each race so you never miss the live action.

STARTLISTS, BIB NUMBERS AND START ORDERS
See the riders for any race on the UCI calendar, with symbols for young riders in the running for their classification, stagiaires and riders moving between the development team and the main one. During a live race, Find bib tells you instantly who the rider on TV is. Time trial start orders can be searched by rider, team or bib number and downloaded as PDF.

CUSTOM NOTIFICATIONS
Turn on push notifications for key events and major content updates, without spam, or set alerts for the races you follow.

Calendario Ciclismo covers UCI men's and women's road racing and cyclocross: Giro d'Italia, Tour de France, La Vuelta, the Spring Classics, the World Championships, the Cyclocross World Cup and much more.

Built with care by a journalist with 20 years in the peloton. For the love of cycling. An open-source project with public code. Follow @CalCiclismo on X for more.

Terms of use: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
```

## Ficha de la 6.0

Sustituye a los textos anteriores. Google Play: publicada el 2026-12-21. App
Store: enviada a revisión ese mismo día con la compilación 1782, con publicación
automática al aprobarse. Nombre, subtítulo y palabras clave no cambian. Play usa
el mismo texto sin la última línea.

### Texto promocional (App Store, máximo 170)

Español (167):

```text
Las plantillas de 2027 ya están en la app: equipos WorldTour y ProTeam, masculinos y femeninos, con la ficha, el calendario previsto y los resultados de cada corredor.
```

Inglés (134):

```text
The 2027 rosters are in the app: men's and women's WorldTeams and ProTeams, with a page, planned schedule and results for every rider.
```

### Descripción en español (3960 de 4000)

```text
Calendario Ciclismo es la app definitiva para seguir el ciclismo profesional en ruta y el ciclocross. Consulta todo el calendario ciclista internacional, masculino y femenino, desde el WorldTour hasta las pruebas continentales, en un solo lugar.

CALENDARIO, RESULTADOS, EQUIPOS Y VÍDEOS
· Hoy: descubre de un vistazo qué carreras se disputan cada día, ordenadas por el nivel de sus inscritos, con horarios de salida y llegada estimada. Al terminar, repasa los resultados sin spoilers.
· Próximas: las siguientes citas de ruta y ciclocross, con la etapa del día, y las anteriores con sus resultados.
· Resultados: las últimas clasificaciones de cada carrera y el ránking UCI por equipos en vivo, actualizado con cada resultado oficial.
· Vídeos: resúmenes, últimos kilómetros y emisiones completas de carretera y ciclocross, por días y carreras.
· Calendario: la temporada completa en formato agenda y mes a mes, al pulsar la fecha en Hoy.
· Mercado de fichajes: rumores, renovaciones, situación de plantilla y los últimos anuncios.
· Buscador de carreras, etapas, equipos y corredores.
· Filtros por categoría (WorldTour, Profesional, .2 y Campeonatos) y por carreras masculinas y femeninas, que se recuerdan en toda la app y en el widget.

EQUIPOS Y CORREDORES
Las plantillas de los equipos WorldTour y ProTeam, masculinos y femeninos, con el ránking UCI de cada corredor, el calendario previsto y las pruebas disputadas. La ficha de cada corredor reúne sus datos, sus próximas carreras previstas y sus resultados por temporada, con días de carrera y puntos UCI.

NIVEL DE CADA CARRERA
Las pruebas profesionales (WorldTour, ProSeries y .1) muestran una puntuación del nivel de sus inscritos, calculada con el ránking UCI vigente, para saber de un vistazo qué carrera reúne a los mejores.

CICLOCROSS
El modo Ciclocross reúne cada día todas las pruebas con sus horarios por categoría, la televisión, los dorsales, los vídeos y los resultados de cada manga: Copa del Mundo, Superprestige, X2O y todas las pruebas locales en España.

PERFILES, PUERTOS Y EL TIEMPO DE CADA ETAPA
Perfiles interactivos con una ficha para cada puerto: longitud, desnivel, pendientes y altitud. Mapas de recorrido con las horas de paso por cada punto clave y, en las grandes carreras, mapas 3D con el viento, las temperaturas y la previsión meteorológica de la etapa. Cada jornada incluye localidad de salida y llegada, distancia, tipo de etapa (llana, montaña, contrarreloj...), rutómetros y libros de ruta oficiales, web oficial y, en las pruebas de máxima categoría, descripción editorial experta en español con las claves de la jornada.

HORARIOS DE TELEVISIÓN
Comprueba en qué cadenas se emite cada carrera para no perderte la acción en directo.

INSCRITOS, DORSALES Y ÓRDENES DE SALIDA
Consulta los participantes de cualquier carrera del calendario UCI, con símbolos para los jóvenes que luchan por su clasificación, los stagiaires y los corredores que pasan entre el equipo de desarrollo y el principal. Con una carrera en directo, Busca dorsal te dice al instante quién es el corredor que ves en la tele. Los órdenes de salida de contrarreloj se buscan por corredor, equipo o dorsal y se descargan en PDF.

NOTIFICACIONES PERSONALIZADAS
Activa las notificaciones push para recibir avisos sobre eventos clave y grandes actualizaciones de contenido, sin spam, o activa avisos para las carreras que te interesen.

Calendario Ciclismo cubre el ciclismo profesional en ruta a nivel UCI, tanto masculino como femenino, y el ciclocross: Giro d'Italia, Tour de Francia, La Vuelta, las Clásicas de Primavera, los Mundiales, la Copa del Mundo de ciclocross y mucho más.

Diseñada con cariño por un periodista con 20 años de experiencia en el pelotón. Por amor al ciclismo. Es un proyecto Open Source con código abierto y accesible. Consulta nuestro perfil de X, @CalCiclismo, para acceder a más info.

Términos de uso: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
```

### Descripción en inglés (3393 de 4000)

```text
Calendario Ciclismo is the ultimate app for following pro cycling, on the road and in cyclocross. Check the whole international cycling calendar, men's and women's, from the WorldTour to continental events, in one place.

CALENDAR, RESULTS, TEAMS AND VIDEOS
· Today: see at a glance which races are on each day, ranked by the strength of their startlists, with start and estimated finish times. Once the race is over, check the results spoiler-free.
· Upcoming: the next road and cyclocross races, with the stage of the day, and the latest ones with their results.
· Results: the latest classifications of every race, plus the live UCI team ranking, updated with every official result.
· Videos: highlights, final kilometres and full broadcasts of road and cyclocross races, by day and race.
· Calendar: the full season as a list or month by month. Tap the date in Today to open it.
· Transfer Market: rumours, renewals, roster status and the latest announcements.
· Search for races, stages, teams and riders.
· Filters by category (WorldTour, Pro, .2 and Championships) and by men's and women's races, remembered across the app and the widget.

TEAMS AND RIDERS
The rosters of the men's and women's WorldTeams and ProTeams, with each rider's UCI ranking, the planned schedule and the races already ridden. Every rider has a page with their details, their next planned races and their results by season, with race days and UCI points.

RACE LEVEL
Pro races (WorldTour, ProSeries and .1) show a score for the strength of their startlist, based on the current UCI ranking, so you can tell at a glance which race has the best field.

CYCLOCROSS
Cyclocross mode brings together every race of the day with its schedule by category, TV coverage, startlists, videos and results: World Cup, Superprestige, X2O and every local race in Spain.

PROFILES, CLIMBS AND STAGE WEATHER
Interactive profiles with a page for every climb: length, elevation gain, gradients and altitude. Route maps with passing times at every key point and, for the biggest races, 3D maps with the wind, temperatures and the stage forecast. Each stage includes start and finish towns, distance, stage type (flat, mountain, time trial...), official route books, official website and, for the top races, an expert editorial preview in Spanish.

TV GUIDE
Find out which channels broadcast each race so you never miss the live action.

STARTLISTS, BIB NUMBERS AND START ORDERS
See the riders for any race on the UCI calendar, with symbols for young riders in the running for their classification, stagiaires and riders moving between the development team and the main one. During a live race, Find bib tells you instantly who the rider on TV is. Time trial start orders can be searched by rider, team or bib number and downloaded as PDF.

CUSTOM NOTIFICATIONS
Turn on push notifications for key events and major content updates, without spam, or set alerts for the races you follow.

Calendario Ciclismo covers UCI men's and women's road racing and cyclocross: Giro d'Italia, Tour de France, La Vuelta, the Spring Classics, the World Championships, the Cyclocross World Cup and much more.

Built with care by a journalist with 20 years in the peloton. For the love of cycling. An open-source project with public code. Follow @CalCiclismo on X for more.

Terms of use: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
```
