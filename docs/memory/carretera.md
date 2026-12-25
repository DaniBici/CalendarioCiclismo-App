# Carretera

Referencia de reglas y datos de carretera: carreras y jornadas, corredores, equipos e inscritos, orden de salida, perfil de jornada, resultados manuales y fichajes de mitad de temporada. El contrato de datos y el procedimiento del agente viven en las skills `cc-*` (`.agents/skills/`, tabla en `AGENTS.md`); esta nota no los sustituye.

Procedimientos que se ejecutan por separado:

- [Resultados automáticos en el VPS](../runbooks/results-vps.md).
- [Catálogo UCI diario en el VPS](../runbooks/uci-catalog-vps.md).
- [Sincronización de emisiones en el VPS](../runbooks/broadcasts-vps.md); referencia de emisiones en [broadcasts.md](broadcasts.md).
- [Calendario UCI de carretera](../runbooks/calendario-uci-carretera.md): volcado anual de fichas fuera del WorldTour.

Historia: [importación de inscritos y resultados, 2026-09-04](../informes/importacion-inscritos-resultados-20260904.md), [carga de stagiaires 2026](../informes/stagiaires-2026-20260904.md) y [saneo de resultados, 2026-06-11](../informes/saneo-resultados-20260611.md).

Secciones: [Carreras y jornadas](#carreras-y-jornadas) · [Corredores](#corredores) · [Equipos e inscritos](#equipos-e-inscritos) · [Orden de salida](#orden-de-salida-cri--cre) · [Detección de puertos](#detección-de-puertos-y-perfil-de-elevación) · [Guía simplificada](#guía-simplificada-de-horarios-de-paso) · [Resultados](#resultados-fuentes-e-importación-manual) · [Mercado de fichajes](#mercado-de-fichajes)

## Carreras y jornadas

### Alta de carrera o etapa

Las carreras y jornadas se crean y actualizan por SQL con las skills: carrera
completa con `cc-alta-carrera`; jornadas, perfiles y Campeonatos Nacionales con
`cc-jornadas-perfiles`; emisiones con `cc-broadcasts`; documentos y logos con
`cc-assets`. El panel no edita fichas de carrera ni de jornada desde el
2026-12-12 (`docs/memory/panel-alcance.md`). Los cambios llegan a todas las
plataformas sin caché agresiva en datos de carreras.

#### Juegos Olímpicos, continentales y regionales (`races.eventClass`)

`eventClass` vale `JO`, `JC` o `JR` cuando la UCI clasifica el evento como
Juegos Olímpicos, juegos continentales o juegos regionales. `uciCategory`
guarda el valor que leen las apps anteriores a la 5.6.1: `WC` en JO (mismo
nivel y baremo élite que los Mundiales) y la clase de la prueba, 1.2, en JC y
JR. Desde la 5.6.1, la web (`applyEventClass` en `js/supabase-client.js`), iOS
(`Race.init(from:)`) y Android (`Race.withEventClass`) leen `eventClass` como
categoría: rótulo «JO», «JC» o «JR», nombre completo, filtro Campeonatos,
agrupación como los CC y orden de JO junto a WC y de JC y JR tras todas las .2.

Orden Nivel de Hoy (`levelSortIndex`, lo calcula la base y vale en todas las
versiones): con nota, F de 2 a 3 hasta S desde 8; sin nota, Grandes Vueltas, WC
y JO 9, WorldTour 7,7, Europeo 6,5, ProSeries 5,4, .1 3,7, otros continentales
3, CN 2,5, .2 y clases sueltas 2, JC 1 y JR 0.

Puntos UCI (`private.refresh_uci_points_for_stage`): JC con el baremo de los
campeonatos continentales (los Juegos Asiáticos 2026 dan 250 y 70, como en el
directorio UCI), JO con el de los Mundiales y JR con el de la prueba (clase 2,
igual que el de JR); las pruebas sub23 de JR no puntúan. El reglamento solo da
puntos a los juegos continentales que el Comité Directivo de la UCI designa
cada año: antes de cargar unos JC nuevos, comprobar en el directorio UCI que su
clasificación lleva puntos. Reglas: `docs/plans/juegos-regionales-continentales.md`.

#### Verificación

- La jornada aparece en la vista **Hoy** de la web en la fecha correspondiente.
- La jornada aparece en iOS y Android tras refrescar (pull-to-refresh).
- Las emisiones TV se muestran en la ficha de jornada.
- Los assets se pueden abrir desde el botón correspondiente.

#### Si falla

- **Jornada no aparece en la web** → Verificar `editorialStatus = 'published'` y que `dateKey` tiene el formato `YYYY-MM-DD`.
- **Logo no se muestra** → Verificar que la URL en `races.logoUrl` apunta a `assets.calendariociclismo.app`.
- **Error al guardar emisiones** → Revisar el error de la consulta SQL; los rechazos de RLS o de permisos de `cc_agent` aparecen ahí.
- **Doble sector sin sufijo A/B** → `RaceLogic.annotateDoubleSectors` asigna sufijos solo cuando hay ≥ 2 etapas con el mismo `stageNumber` y mismo `dateKey` en la misma carrera. Verificar esos campos.

### Logos de carrera — 3 capas de almacenamiento

`RaceLogo` (iOS: `Views/Components/RaceLogo.swift` · Android: `ui/components/RaceLogo.kt`) resuelve en este orden:

1. **Bundle empaquetado** — `ios-app/CalendarioCiclismo/BundledLogos/` y `android-app/app/src/main/assets/bundled_logos/`. Embebido en el binario. Permite render sin red en el primer arranque.
2. **Caché offline en disco** — `OfflineCache/Images/logo_<sha1Prefix(url)>.<ext>`. Solo se rellena si el modo offline está activo (sync diario: `OfflineManager` iOS / `OfflineSyncWorker` Android).
3. **URL remota** (Cloudflare R2) — fallback con `CachedAsyncImage` (iOS) / Coil (Android).

**Hash compartido:** `sha1(url)[:20]` idéntico en `CacheManager.logoFilename` (iOS), `ImageAssetCache` (Android) y `scripts/fetch-logos.mjs`/`bundle-logos.yml`. Si cambia en uno, hay que tocar los tres.

#### ⚠️ De dónde salen los logos del bundle (cambió el 2026-07-18)

Los logos de carrera son **obras de terceros** (organizadores, federaciones) → con el repo público bajo AGPL **NO se redistribuyen**: `ios-app/CalendarioCiclismo/BundledLogos/` y `android-app/app/src/main/assets/bundled_logos/` están en **`.gitignore`** (solo se versiona un `.gitkeep`). Se **reconstruyen** desde `races.logoUrl` en Supabase (la fuente de verdad; antes se descargaban de R2 y se **commiteaban** al repo — eso ya NO se hace):

- **Local (día a día y release Android):** `node scripts/fetch-logos.mjs` **antes** de compilar iOS/Android. Descarga solo la temporada activa y siguientes (en nov-dic omite las ya terminadas del año que cierra y conserva las aún en curso) y purga por defecto los archivos viejos (`--force` re-descarga, `--all` incluye temporadas cerradas, `--no-prune` conserva los archivos previos).
- **iOS release (Xcode Cloud):** `ios-app/ci_scripts/ci_pre_xcodebuild.sh` descarga los logos con el mismo filtro de temporada activa y purga los archivos obsoletos justo antes del build (no bloqueante: si falla, el bundle queda con lo que hubiera y las apps caen a la capa 3 = red).
- **Bundle optimizado (opcional):** `bundle-logos.yml` (cron **DESACTIVADO**; solo `workflow_dispatch`) además redimensiona a 192 px y comprime con `pngquant`+`oxipng`, y publica el resultado como **artefacto** (ya **NO** commitea al repo). Requiere binarios de sistema.

**iOS — `BundledLogos` es una REFERENCIA DE CARPETA, no una lista de archivos.** En `ios-app/project.yml` va como `type: folder` (excluido del escaneo recursivo de `CalendarioCiclismo`) → el `.pbxproj` tiene **una** entrada de carpeta, no ~500 `PBXFileReference`. Así el build empaqueta lo que haya en disco (o nada). **Motivo:** cuando los logos se enumeraban archivo a archivo, cada vez que un `logoUrl` cambiaba (nuevo hash) o se purgaba, el `.pbxproj` quedaba apuntando a ficheros inexistentes y el build fallaba con `The file logo_….webp couldn't be opened because there is no such file` (roto al mover los logos a `.gitignore`, 2026-07-18). **NO volver a enumerar los logos en el proyecto**: si `setup.sh`/xcodegen empieza a listarlos otra vez, revisar que la exclusión `- BundledLogos` + el source `type: folder` siguen en `project.yml`. Android no sufre esto: los `assets/` se empaquetan como carpeta por naturaleza.

**Esquema offline v2:** `OfflineManager.cacheSchemaVersion = 2` añadió descarga de logos. Bump al añadir nuevos tipos de artwork descargado.

### Assets documentales de jornadas

**DB:** `assets` (`id`, `raceDayId`, `type`, `sourceType='external'`, `url`). Flag denormalizado: `race_days.hasAssets` (no lo activa `live_text`).

**Storage:** Cloudflare R2 vía `supabase/functions/r2-upload/index.ts`. URL: `https://assets.calendariociclismo.app/{ts}-{slug}.{ext}`.

#### Tipos, orden y labels

| Tipo | Etiqueta | iOS SF Symbol | Android Material | En competición |
|---|---|---|---|---|
| `startOrder` | Orden Salida | `timer` | `Icons.Filled.Timer` | No |
| `roadbook` | Rutómetro | `doc.text` | `Icons.Filled.Description` | Sí |
| `profile` | Perfil | `chart.line.uptrend.xyaxis` | `Icons.Filled.ShowChart` | Sí |
| `ports` | Puertos | `mountain.2` | `Icons.Filled.Terrain` | No |
| `map` | Mapa | `map` | `Icons.Filled.Map` | Sí |
| `live_text` | Live texto | `text.bubble` | `Icons.Outlined.ChatBubbleOutline` | No |

Orden en jornada: Inscritos → `startOrder` → `roadbook` → `profile` → `ports` → `map` → `live_text`.

`profile` + `ports` coexistiendo en web (`js/jornada.js`, `js/race-data-modal.js`) → dos botones separados "Perfil" y "Puertos" (o "Sterrato"/"Ribinou" si `primaryType === 'sterrato'`).

Añadir tipo nuevo → tocar constantes en las 3 plataformas y el contrato de `cc-assets`.

### Botón Web oficial en jornadas

`races.websiteUrl` (TEXT, migración `010_races_website_url.sql`) — primer botón de "Documentación", antes de Inscritos. Enlace externo siempre. Replicado en web (`js/jornada.js`, `js/race-data-modal.js`), iOS (`Race.swift` + `StageDetailView.swift`, icono `globe`), Android (`Race.kt` + `RaceEntity.kt` + `StageScreen.kt`, icono `Icons.Outlined.Language`).

- El campo vive en `races`, no en `race_days`.
- La condición de visibilidad de "Documentación" debe incluir `race?.websiteUrl != nil/null`.
- Room version bump (2→3) al añadir la columna.

### Override de país por jornada (`race_days.countryCode`)

Sobrescribe **solo la bandera visual**. Nunca afecta filtros de país. Migración `011_race_days_country_code.sql`. Room bump 3→4.

- **Override vence a `hideFlag`:** si `race.hideFlag = true` pero `rd.countryCode` tiene valor, esa jornada sí muestra bandera. Regla: `race.hideFlag && !rd.countryCode` (web) / `race.hideFlag != true || rd.countryCode != nil` (iOS/Android).
- **Helper web:** `effectiveCountryCode(rd, race)` en `js/shared/countries.js` → `rd.countryCode || race.countryCode`.
- **Dónde aplica:** Hoy (cards), Mes (modo agenda), Jornada (cabecera), modal `race-data-modal.js`.
- **Dónde NO aplica:** vista de competición, Temporada, Buscar, PlaceholderModal.
- **iOS/Android:** patrón `rd.countryCode ?? race?.countryCode`.
- `race-data-modal.js` pinta la cabecera dos veces para evitar parpadeo — no simplificar.

### Botones de resultados

No hay enlaces a fuentes externas (fuentes externas): las columnas
`races.extId` y `races.extSlug` se retiraron en la migración
`20260918210000_drop_race_external_result_ids.sql`.

Web, iOS y Android muestran el CTA "Ver clasificaciones" solo cuando la jornada
tiene clasificaciones propias (`race_uci_stages.keepForWeb`); sin ellas no hay
botón. El CTA abre la pantalla/página nativa de resultados. La jornada cancelada
conserva su CTA propio (aviso + generales arrastradas).

## Corredores

Introducida en `058_riders.sql`. Ampliada en `060_riders_source_verified_and_indexes.sql` y `061_startlist_riders_resolved_view.sql`. Permite normalizar nombres de corredores en startlists sin tener que corregir manualmente en cada carrera, y sustenta la futura página individual `/rider/<id>`.

### Esquema

Dos tablas separadas (`riders_men`, `riders_women`) con las mismas columnas:

| Columna | Tipo | Descripción |
|---|---|---|
| `id` | TEXT PK | Slug: `tadej-pogacar`. Colisión de nombre+apellido → añadir año: `carlos-rodriguez-1997` |
| `firstName` | TEXT | Nombre canónico (formato título) |
| `lastName` | TEXT | Apellido canónico (formato título) |
| `otherNames` | TEXT | Comas: alias completos para matching. Ver sección abajo. |
| `nationality` | TEXT | ISO 3166-1 alpha-2: `es`, `fr`, `si` |
| `birthDate` | DATE | `YYYY-MM-DD` |
| `currentTeamId` | TEXT FK→teams | Equipo actual. `ON DELETE SET NULL`. |
| `source` | TEXT | Origen: `external_import`, `manual`, `startlist_auto`, `secondary_import`. Default `manual`. |
| `verified` | BOOLEAN | `true` cuando el admin ha revisado/confirmado los datos. Auto-creados de startlist arrancan en `false`. Default `true`. |
| `uciProfileId` | TEXT | Identificador interno numérico de la antigua ficha pública UCI (`/rider-details/<id>`). No es el código de licencia, pero lo determina: UCI ID = `10` + perfil con siete cifras + resto módulo 97 de esas nueve cifras (`uciIdFromProfile` en `scripts/uci-catalog/source.mjs`). Único cuando está informado. |

Las tablas no almacenan actualmente el código UCI de licencia de 11 cifras. La retirada está documentada en [`docs/informes/retirada-uci-id-20260830.md`](../informes/retirada-uci-id-20260830.md). `uciProfileId` se conserva como referencia de la ficha pública cuando existe.

`startlist_riders.globalRiderId` (TEXT, sin FK estricta para permitir riders huérfanos durante migraciones) almacena el ID del rider de la BD que se matcheó al guardar una startlist. Índice parcial `idx_startlist_riders_global_rider_id` para acelerar joins.

### Vista `startlist_riders_resolved`

Vista pública (migración 061) que sirve a la web y las apps. Hace `COALESCE` entre la BD canónica y el snapshot de `startlist_riders`:

- **Si hay `globalRiderId`** → `firstName`/`lastName` vienen de `riders_men/women`.
- **Si no** → caen al snapshot del propio `startlist_riders`.
- **`countryCode`** se invierte: el override de la startlist (selecciones nacionales, Mundial, JJOO) GANA sobre la nacionalidad de BD.
- Expone también `verified`, `source`, `birthDate` (siempre NULL para anon), `currentTeamId`, `race_gender`.
- `youthEligible` (migración `startlist_distintivos`, 2026-12-03): `birthYear` de la ficha ≥ `races.youthBirthYearFrom`; `false` sin ficha, sin año o sin dato en la carrera. Distintivo J/Y.
- `teamRole`: `worldteam` o `proteam` si el corredor tiene afiliación `regular` a la matriz (WT/WWT o PT/PRW por la categoría de la temporada) y está inscrito con su filial; `development` si es de una filial de esa matriz y está inscrito con ella; NULL en el resto. Cuenta la afiliación vigente el primer día de la carrera; las de `startlist_club` no cuentan como propias y un stagiaire sigue siendo de su equipo. Lo calcula `private.startlist_team_role` (`SECURITY DEFINER`, porque anon no lee `team_development_links`). Distintivos W, P y D (migraciones `startlist_distintivos` y `startlist_distintivos_proteam_stagiaire`).
- `isTrainee`: afiliación `trainee` con el equipo inscrito vigente el primer día de la carrera (`private.startlist_is_trainee`). Distintivo S. Un stagiaire que viene de la filial lleva D y S.
- Coste: unos 25 ms por lista de 150 corredores; el `select *` de todas las inscripciones de 2026 pasa de 0,3 a 7 s, también en la lectura diaria por lotes del publicador. Las lecturas con columnas explícitas que no piden `teamRole` ni `isTrainee` no las calculan.

Shape compatible con `startlist_riders` para que las apps puedan migrar sin tocar DTOs.

**Quién lee qué:**
- Web `js/inscritos.js` y orden de salida → vista resuelta.
- iOS `StartlistViewModel.swift` + Android `SupabaseService.kt` → vista resuelta.
- Apps en versiones anteriores → tabla `startlist_riders` directa. Funcionan indefinidamente porque los snapshots se mantienen sincronizados (ver siguiente sección).

### Sincronización snapshot ↔ BD canónica

Para que apps antiguas (que leen la tabla, no la vista) sigan viendo nombres correctos:

1. **Importación de inscritos (`prepare_startlist_import` y `apply_startlist_import`, skill `cc-startlists-corredores`)**: usa preparación persistente y aplicación atómica. Reutiliza identidad exacta/alias/identificador UCI únicos; las variantes se revisan. Solo crea fichas tras completar nacionalidad y nacimiento (`source='startlist_import'`, `verified=false`). Sincroniza snapshots y enlaces por dorsal una vez.
2. **`saveRider` (`js/panel/riders.js`, editor de corredor que abre Fichajes)**: al editar un rider de BD, se hace `UPDATE startlist_riders SET firstName=…, lastName=… WHERE globalRiderId=…`. El `countryCode` NO se propaga (preserva overrides de selecciones nacionales).
3. **`deleteRider` (`js/panel/riders.js`)**: avisa cuántas startlists tienen el rider linkado, hace `UPDATE startlist_riders SET globalRiderId=NULL WHERE globalRiderId=…` antes de `DELETE`, evita huérfanos. El snapshot del nombre se preserva como fallback.

### Campo `otherNames`

Separados por coma. Cada alias es un nombre completo («Nombre Apellidos»); no se guardan nombres ni apellidos sueltos. Se usa para detectar variantes del nombre que aparecen en startlists importadas (no altera `firstName`/`lastName`):

| Caso | `lastName` | `otherNames` |
|---|---|---|
| Segundo apellido hispano | `Rodríguez` | `Carlos Rodríguez Cano` |
| Variante ortográfica | `O'Connor` | `Ben OConnor` |
| Segundo nombre o apellido intermedio | `Anderson` | `Solbjørk Minke Anderson` |
| Nombre de pila alternativo | `Warbasse` | `Lawrence Warbasse` |

### Matching y altas

`private.plan_startlist_import` busca primero `globalRiderId` explícito o clave de
identidad, alias curado e identificador de perfil UCI. Un único candidato exacto
se enlaza; una fecha o referencia UCI discrepante exige revisión. Para ausentes,
busca nombres por tokens o apellido e inicial antes de permitir un alta. No aplica
un umbral difuso automáticamente.

Las altas requieren nombre, apellidos, nacionalidad y nacimiento verificado. Si
existen candidatos razonables, hay que enlazar el correcto o descartarlos de forma
explícita por id. Las fichas nuevas se crean dentro de la transacción de la lista;
las incorporaciones a clubes `CLUBM/CLUBW` generan afiliación por temporada
(`source=startlist_club`, sin verificación de contrato). El equipo actual se
deriva preservando la prioridad de afiliaciones curadas. Las selecciones y los
equipos UCI no generan afiliación por una convocatoria. Los slugs proceden de
`resolve_riders`/`fold_name`, no de una segunda implementación de normalización.

Los documentos importados pasan
por el matching del servidor al guardar.

### Categorías de equipo (`teams.category`)

| Valor | Significado |
|---|---|
| `WT` | WorldTour masculino |
| `WWT` | WorldTour femenino |
| `PT` | ProTeam masculino |
| `PRW` | ProTeam femenino |
| `CT` | Continental masculino |
| `CTW` | Continental femenino |
| `NTM` | Selección nacional masculina |
| `NTW` | Selección nacional femenina |
| `CLUBM` | Club masculino |
| `CLUBW` | Club femenino |

`teams.gender` (`'male'` / `'female'`) se deriva de `category`; el editor de equipo del panel lo rellena al elegirla.

### Carga del editor

`openStartlistEditor` consulta equipos de la lista y catálogo de equipos en paralelo;
lee los inscritos desde la vista resuelta. Los datos de plantilla se cargan solo
si se usan para completar una entrada manual. No hay un barrido de 2.000 fichas ni
consultas nominales individuales durante la importación del archivo.

### Mantenimiento

- **Selecciones**: `teamKind=selection` o categoría `NTM/NTW` no admiten
  afiliaciones ni `currentTeamId`. Sus convocatorias se guardan en startlists;
  cualquier corredor puede participar con ellas o incorporarse después a un club.
  El panel oculta su plantilla. Detalle y estudio de clubes:
  [plantillas-clubes-selecciones-20260904.md](../informes/plantillas-clubes-selecciones-20260904.md).
- **Clubes desde startlists**: un alta o enlace futuro de ficha canónica en
  `CLUBM/CLUBW` la incorpora automáticamente a la plantilla de esa temporada.
  Se conserva cualquier afiliación previa; una afiliación curada mantiene la
  prioridad como equipo actual. No se duplica ni se hace un backfill global.

- **Cambio de equipo**: actualizar solo `currentTeamId`. NO crear nueva fila — el `id` es el identificador canónico del corredor.
- **Corrección de nombre** (erratas): editar `firstName`/`lastName` (SQL, o editor de corredor del panel desde Fichajes). Se propaga al instante a las startlists linkadas y cambia el nombre en todo lo publicado, también en carreras anteriores.
- **Cambio de nombre con vigencia** (matrimonio, cambio de apellido): no editar `firstName`/`lastName`. Usar «Cambio de nombre con vigencia» del editor de corredores o `admin_change_rider_name(p_gender, p_rider_id, p_first_name, p_last_name, p_valid_to, p_reason, p_source_url)`. La ficha pasa al nombre nuevo; el anterior queda en `rider_name_history` hasta `validTo` (último día vigente), en `otherNames` y, como clave de identidad, en `rider_identity_aliases`. Una carrera muestra el nombre de la fila con la menor `validTo` mayor o igual que `races."startDate"`; sin fila, el de la ficha. `startlist_riders_resolved` lo aplica a las inscripciones y los clientes lo aplican a las lecturas directas de fichas (`js/rider-name-history.js`, `RiderNameHistory` en Android, `historicalName` en iOS). Los nombres guardados en `startlist_riders` no se tocan. La fusión de fichas no mueve el historial. Plan y razones: `docs/plans/historial-nombres-corredores.md`.
- **Cambio de slug**: el `id` es editable (editor de corredor del panel en carretera; SQL en CX). Las RPC `admin_rename_rider` (carretera) y `cx_rename_rider` (CX, migración `admin_rename_rider_rpc`) reasignan el `id` y re-vinculan en una transacción las referencias blandas. Carretera (migraciones `admin_rename_rider_full_relink` y `admin_rename_rider_affiliations_first`): afiliaciones con su `id` determinista regenerado, antes que inscritos para que la sincronización de plantillas de club no cree una afiliación duplicada; inscritos, resultados, transferencias, alias de identidad, `private.rider_uci_profile_aliases` y `private.uci_catalog_changes`. Filtra por género, ya que `riders_men` y `riders_women` comparten ids; si el id existe en ambas tablas y una referencia sin género no permite decidir, se detiene. `start_order_entries."riderId"` referencia `startlist_riders` y no se modifica. En CX (`cx_rename_rider`), además, las generales de torneo; inscritos, resultados y generales se filtran por la inicial de la categoría (M/W), como defensa adicional: desde la migración `cx_rider_id_unique_across_genders` un trigger impide ids compartidos entre `cx_riders_men` y `cx_riders_women`, y la ingesta elige un id libre en ambas tablas. Ante choque de `identityKey`, si es la misma persona se fusiona; si son homónimos reales, se declara con la clave `base-añoNacimiento` (requiere fecha de nacimiento). Lógica compartida en `js/rider-rename-logic.js`.
- **IDs únicos entre géneros**: un id no puede existir a la vez en `riders_men` y `riders_women` (trigger `a01_rider_id_unique_across_genders`); los generadores de la base de datos y el editor de corredor eligen un id libre en ambas tablas. Mismo contrato en CX.
- **Añadir variante**: editar `otherNames` (SQL, o editor de corredor del panel; comas como separador).
- **Añadir equipo nuevo**: dar de alta el equipo y su plantilla con `cc-startlists-corredores` o, para el mercado, con `cc-fichajes`.
- **Revisar auto-creados**: consultar las fichas con `verified=false` (`source` da el contexto) y marcarlas por SQL; `cc-saneo-resultados` audita las pendientes.
- **Fusionar duplicados**: si un rider auto-creado coincide con uno ya existente, abrir el unverified, ir al canónico y reasignar manualmente la startlist (o eliminar el unverified — al borrar, `deleteRider` desenlaza primero y conserva el snapshot, sin huérfanos).

## Equipos e inscritos

Documentación técnica de equipos y startlists enriquecidas.

Asignar un equipo global (tabla `teams`) a cada `startlist_teams.teamId` para pintar la cabecera con colores propios y mostrar el cuadrado de colores del equipo junto al nombre. Todas las listas se enriquecen: web y apps actuales deciden el render por equipo, según exista `teamId` con ficha en `teams`, y no consultan `races.enrichedStartlist`.

### Base de datos (`019_teams.sql`, `058_riders.sql`)

| Tabla / columna | Qué es |
|---|---|
| `teams` | Equipos globales. `headerBg` guarda el fondo público y `headerText` se deriva automáticamente por contraste. Los tres colores del cuadrado se guardan en columnas con nombre heredado (equivalencias en `AGENTS.md`; detalle en «Colores de equipo», más abajo). `nameAliases` = alias separados por `\n` para matching. |
| `teams.category` | Categoría UCI: `WT`, `WWT`, `PT`, `PRW`, `CT`, `CTW`, `CLUBM`, `CLUBW`, `NTM`, `NTW`. |
| `teams.gender` | `'male'` / `'female'`. Se deriva de `category`. |
| `startlist_teams.teamId` | FK nullable a `teams` (`ON DELETE SET NULL`). |
| `startlist_teams.isDev` | ⛔ **RETIRADO — columna eliminada en producción el 2026-08-29.** Marcaba el equipo como filial añadiendo " (Devo)" al nombre. Redundante desde que cada filial tiene su **ficha propia** en `teams` (nombre y colores propios): la condición vive en el `teamId` canónico. La 063 limpió los datos, la 128 ejecutó el `DROP COLUMN` tras publicar y adoptar la 4.0, y el checkbox del panel y la lectura en web/iOS/Android ya no existen. |
| `races.enrichedStartlist` | Columna generada `GENERATED ALWAYS AS (true) STORED` desde la migración `20260904062430_startlist_enrichment_default.sql`. Solo mantiene la lectura de apps anteriores; no representa un estado por carrera ni admite escritura. |

Ver [Corredores](#corredores) para la BD de corredores y su matching en el editor de startlist.

### Matching — `findMatchingTeam(name, teams)` en `js/shared/team-match.js`

1. Normaliza (minúsculas, sin acentos, sin stopwords: `pro`, `team`, `cycling`, `wt`, `continental`, `women`…).
2. Coincidencia exacta normalizada contra `name` o cualquier alias.
3. Fallback: contención bidireccional (≥ 4 caracteres).

### Colores de equipo — `teamStripes(team)` en `js/team-appearance.js`

Modelo y equivalencias de columnas heredadas: `AGENTS.md`, sección «Colores de equipo».

- Cuadrado: un `<span class="team-stripes">` vacío de 14 × 15 px con borde de 1 px, cuyas tres franjas son un degradado con las variables `--a`, `--b` y `--c` (`css/app.css`, `css/panel.css`). Es la única representación de los colores de equipo en web y panel.
- Orden de pintado: `--a` = `badgeTorsoSides`, `--b` = `badgeTorsoCenter`, `--c` = `badgeShorts`.
- Visibilidad: `hasCustomTeamColors` (`js/team-colors.js`) devuelve falso, y `teamStripes` una cadena vacía, si falta una franja o si las tres coinciden con la paleta neutra de la base de datos (centro `#ffffff`; laterales y culote `#000000` o `#111111`). `resultTeamStripes` omite el cuadrado en las selecciones nacionales.
- Cabecera: `teamHeaderColors` lee `headerBg` y `headerText`. Los editores solo piden el fondo; `automaticTeamHeaderText` calcula el texto por contraste WCAG.
- Fichajes: `badgeVisible` publica los colores de la temporada de mercado y `prevColorsHidden` los suprime hasta confirmar la denominación (ver la sección de Fichajes).
- Apps: `Team.hasVisibleBadge`, `Team.hasResultBadge` (iOS y Android) y `TransfersLogic.badgeSeason` conservan el nombre heredado; designan la visibilidad del cuadrado y la elección de la temporada de sus colores.
- `badgeInnerCircle`: vaciada el 2026-11-10 en `teams`, `team_seasons` y `cx_teams` (436 filas; valores previos en la carpeta de notas de la sesión). Los editores de equipos, de temporada y de CX guardan `null`. Las apps publicadas y `Team.kt`/`Team.swift` conservan la lectura, que con `null` no tiene efecto. El trigger `sync_team_to_season` y la RPC `admin_save_team_season` siguen copiando la columna: al actualizar `teams` por SQL, `set_config('app.historical_catalog','on',true)` evita que el trigger reescriba la temporada en curso.

### Panel — editor de equipo

Lo abre el mercado de Fichajes (la vista Equipos se retiró el 2026-12-12). Cuatro pares color-picker+hex sincronizados: tres cuadrados cromáticos y el fondo de pestaña/barra de título. La vista previa reproduce esas dos salidas; el texto de cabecera se calcula automáticamente. Funciones en `js/panel/teams.js`: `openTeamEditor`, `saveTeam`, `deleteTeam`, `refreshTeamPreview`.

### Editor e importación (2026-09-04)

Todas las listas se cargan con la skill `cc-startlists-corredores` y se
enriquecen; el editor de inscritos del panel se retiró el 2026-12-12. El contrato interno conserva
nombres separados, países, nacimiento, identificadores y fuentes.

`prepare_startlist_import` conserva el borrador y resuelve identidades en servidor.
`apply_startlist_import` guarda la lista y sus altas en una transacción. Las fichas
nuevas requieren nacionalidad y fecha de nacimiento; los equipos ausentes se crean
como club o selección mediante `ensure_startlist_team`. Las coincidencias ambiguas
se revisan antes de aplicar.

No se borran todas las filas para reconstruirlas: se conservan los ids por dorsal y
solo se actualizan diferencias. Cada `importId` se aplica una sola vez. Las listas
históricas no se reclasifican en masa; la columna `enrichedStartlist` se conserva, como constante `true`, para los clientes móviles
existentes. Procedimiento: [importación de inscritos](#importación-de-inscritos).

### Render público (`js/inscritos.js`)

`js/startlist/data.js` carga los `teams` referenciados por `teamId` (y su `team_seasons` del año) en una sola consulta, sin leer `race.enrichedStartlist`, y `js/inscritos.js` pinta:
- Header con `background/color` del equipo + cuadrado de colores + clase `.startlist-team__header--enriched`.
- Equipos sin `teamId` o sin ficha en `teams` → estilo estándar (gris).

### Orden de equipos — por dorsal del primer corredor (cliente, 2026-06-11)

`startlist_teams.sortOrder` es el **orden de inserción** ("al tuntún") y NO se usa como
orden principal: las tres plataformas ordenan en cliente por el **mínimo dorsal > 0** de cada
equipo (= dorsal del primer corredor mostrado). Equipos sin ningún dorsal (0/null) van al final
conservando `sortOrder` entre ellos → una startlist entera sin dorsales queda en el orden de inserción.
- Web: `js/inscritos.js` (sort in-place del array `teams` tras agrupar corredores; el PDF
  `js/inscritos-pdf.js` comparte ese array → hereda el orden).
- Android: `util/StartlistLogic.teamsByFirstDorsal`, cableado en
  `CalendarRepository.loadStartlistData`.
- iOS: sort al final de `StartlistViewModel.fetchTeams` (espejo del de Android — cambios en paralelo).
No hay nada que tocar en BD; los corredores dentro del equipo ya se ordenaban por dorsal.

### CSS (`css/app.css`)

- `.startlist-team__header` ahora es `display:flex; align-items:center; gap:0.55rem` para acomodar el cuadrado de colores.

### Inscritos (startlists)

#### `races.startlistImportedAt`

Marca `TIMESTAMPTZ` (nullable). Quien guarda o borra una lista de inscritos (`apply_startlist_import`, o el borrado por SQL) mantiene la columna en sync. Al guardar → `new Date().toISOString()`. Al borrar → `null`.

**Importación con IA deshabilitada (2026-05-05):** solo edición manual. El código de `parse-startlist` se eliminó del repositorio el 2026-05-21 (`f3824c0265a`) y nada la invoca. La función v47 sigue en el proyecto de Supabase hasta que se borre con el paso de `docs/informes/seguridad-grants-20261209.md`.

**Consumo:** botón "Inscritos" se deriva de `race.startlistImportedAt != null`. Ubicaciones: `js/jornada.js` (`hasStartlist`), `StageDetailViewModel.swift`, `StageScreen.kt`.

#### Carrera sin página con lista de inscritos (web, 2026-12-20, decisión de Dani)

Una carrera de carretera sin página clicable (sin jornadas publicadas, o clásica de un día sin perfil ni documentos que abriría el modal de datos mínimos) que no está cancelada y tiene `startlistImportedAt` enlaza directamente a su lista (`/inscritos/<slug>/`, `/en/startlist/<slugEn>/`), sin aviso ni modal de por medio, en todas las listas de carreras. Sin lista sigue el modal de datos mínimos (si hay datos) o el aviso «Sin información extra»; cancelada, «Carrera cancelada» y sin enlace. Con ficha clicable, el enlace de siempre.
- Regla: `placeholderStartlistUrl(race)` (`js/shared/urls.js`); quien llama comprueba que no tiene página clicable.
- Mes (`js/calendario-mes.js`, `raceRowHtml`): fila `_placeholder` o clásica no clicable (no día de descanso ni cancelada) → `<a class="cal-race" data-nav="1">`.
- Temporada (`js/temporada-html.js`, `renderRaceRow`): `<a class="t-race">` en vez del botón de modal o del `<div class="t-race--placeholder">`.
- Hoy (`js/today-agenda-html.js`, `placeholderCardHtml` y `stageCardHtml`): `role="link" tabindex="0" data-href`, como las demás tarjetas.
- Campeonatos (`js/campeonatos-html.js`, `js/campeonatos.js`): `data-nav="startlist"` en vez de `modal` si no es clicable y tiene inscritos.
- Próximas (`js/proximas-road.js`, `url` del adaptador): sin jornadas enlaza a la lista en lugar de a la competición vacía. Los grupos (campeonatos) no.
- Buscador: entran y abren la lista (`docs/memory/buscador.md`).
- Próximas, tarjeta en marcha sin jornadas: sin trofeo de Resultados (`hasPage` del adaptador; `/resultados/<slug>/` no existe).
- Datos: `startlistImportedAt` y `startlistProvisional` en `MONTH_RACE_COLUMNS`, `SEASON_RACE_COLUMNS` (`js/services/page-snapshots.js`), `ACTIVE_RACE_COLUMNS` (`js/services/today-nav.js`) y en lo publicado (`tools/publicacion/temporada.sql`, `hoy.sql`). Próximas ya los tenía.
- Su página de inscritos sin jornadas publicadas no enlaza a la competición ni a ninguna jornada (la de un día daría 404): título sin enlace y sin «Ficha de la carrera» (`inscritosHtml`, `racePage` de `buildActionButtons`); sin miga de la carrera (`js/inscritos.js`, `camposInscritos*` de `tools/publicacion/head.mjs`, `tools/site/gen_og_pages.py`); «Volver» va a la procedencia o a `/` (`data-volver` vacío en `tools/publicacion/trabajador.mjs`). Equipos y corredores sí enlazan a sus fichas cuando están en alcance (web, iOS y Android; decisión revisada por Dani el 2026-12-20). La web oficial se mantiene. Con jornada publicada, la página de inscritos mantiene su enlace a la ficha.
- Pruebas: `js/__tests__/placeholder-startlist.test.js`.

#### Nacionalidad por corredor (`startlist_riders.countryCode`)

`TEXT` nullable, ISO 3166-1 alpha-2 en minúsculas (acepta sub-tag `es-ct`). Migración `034_startlist_riders_country_code.sql`. **Solo se renderiza en la página pública `/inscritos/{slug}/`** — no en iOS, Android ni en el PDF.

- **Editor:** input `.sl-country` por fila; `.sl-flag-preview` muestra mini-bandera en vivo.
- `saveStartlistEdits` valida con regex `/^[a-z]{2}(-[a-z0-9]{2,4})?$/` y guarda `null` si no es válido.
- **Render web:** `js/inscritos.js` añade `<span class="startlist-rider__flag">` con `countryFlag()`.

### Importación de inscritos

El contrato compartido vive en `js/startlist/source.mjs`. La entrada conserva
identificadores, nacionalidades, nacimientos y fuentes; no existe la extracción
mínima con nombre combinado ni una opción de lista sin enriquecer.

1. `prepare_startlist_import`: valida recuentos e identidades, conserva el documento
   y una instantánea de la lista en `private.startlist_imports` y devuelve solo
   recuentos y excepciones. Una importación no aplicada caduca a los 30 días; las
   aplicadas, a los 180 salvo la última de cada carrera. No escribe equipos ni fichas públicas.
2. `apply_startlist_import`: aplica por `importId`, con correcciones por dorsal o
   índice de equipo si hacen falta. Recomprueba el estado actual y guarda las
   altas y la lista en una transacción. Conserva los ids por dorsal y actualiza
   únicamente diferencias; elimina únicamente filas retiradas de la lista.

La ruta sin excepciones usa dos RPC de escritura/preparación, independientemente
del número de equipos y corredores. Una respuesta perdida se reintenta con el
mismo id y no duplica altas.

Los equipos ausentes se crean como club o selección mediante la lógica existente
`ensure_startlist_team`. Los estados sin equipo siguen siendo placeholders. Los
ciclistas nuevos exigen nacionalidad y nacimiento válido; no se inventan fechas.
Las incorporaciones futuras a clubes `CLUBM/CLUBW` crean automáticamente la
afiliación de temporada sin duplicarla ni sustituir afiliaciones curadas. Las
convocatorias con selecciones o equipos UCI no generan afiliación. Los posibles homónimos y discrepancias de
fecha/identificador UCI se presentan para revisión antes del alta.

Las RPC son de administración; el esquema privado no permite leer los documentos
de preparación a usuarios ordinarios. El indicador editable está retirado: la
columna `races.enrichedStartlist` es una constante generada `true` exclusivamente
para los clientes móviles ya publicados. Web y código móvil nuevo leen las
fichas siempre y no consultan ese campo. No escribirlo en INSERT/UPDATE. La RPC
antigua `ingest_startlist` está retirada y remite a preparación/aplicación completa.
Las apps nuevas consultan solo los equipos y las temporadas de la lista abierta,
evitando descargar catálogos completos y el truncamiento a 1000 filas.

En el editor, los equipos se asocian al abrir y editar su nombre, con el
catálogo completo y sus alias de temporada; si falta uno, se muestra el aviso y
«Crear equipo», y ante homónimos se exige selección. No añadir botones de
auto-asociación, desasignación ni re-sync canónico: la lectura resuelta y el
guardado mantienen los datos. Preparar el alta de un corredor en el selector
conserva sus datos hasta guardar la lista.

El CLI `scripts/data-preflight/startlist-import.mjs` genera los SELECT para la vía SQL de `cc-nucleo`;
no conecta directamente a la base. La skill pasa su stdout directamente
al MCP o a `scripts/db/sql.mjs`, sin transcribir de nuevo el documento.

Los tests del contrato y CLI comprueban conservación de datos,
recuperación tras una respuesta perdida y bloqueo del SQL cuando falla la validación.

### Autocompletado entre equipos matriz y de desarrollo

Implementado el 4 de septiembre de 2026 para el editor de inscritos del panel
(retirado el 2026-12-12). `public.startlist_team_roster(p_race_id, p_team_id)`
sigue disponible como consulta de solo lectura de la plantilla de un equipo en
una carrera, con las reglas siguientes.

#### Modelo y fuente

`public.team_development_links` conserva `mainTeamId`, `developmentTeamId`, `year`,
`sourceUrl` y `verifiedAt`. La clave de filial/temporada impide varias matrices
para una misma filial ese año. Las relaciones requieren equipos regulares del
mismo género y no admiten ciclos ni cadenas. `teams.parentTeamId` conserva su
función de vincular maillots especiales; no se utiliza para inferir filiaciones
deportivas. El vínculo antiguo de Tudor U23 permanece sin cambios.

Se han registrado 28 relaciones para 2026 a partir de la página 3 de la
[tabla oficial UCI del 20 de marzo de 2026](https://assets.ctfassets.net/761l7gh5x5an/3EjeIEEJpI38fDQOoc54AI/a0a1b2a14930864325e7c0ec17a9b72d/Article2.2.001_Participation_Equipes_2026_20032026.pdf).
Se utilizan los nombres canónicos vigentes del catálogo para INEOS, Canyon y
UAE femenino. La migración exige resolver cada nombre/género a una única ficha
regular; no asigna equipos por similitud de patrocinador.

La carga comprende las 17 parejas masculinas WorldTeam/continental de la tabla,
las de Euskaltel, Kern Pharma, Solution Tech, Novo Nordisk, TotalEnergies y Tudor,
y las cinco parejas femeninas de AG Insurance, Canyon, Fenix, Liv y UAE.
No constituye una carga de todas las estructuras juveniles o de formación del
documento. Las parejas cuya equivalencia con el catálogo no se verificó no se
han añadido. Las nuevas temporadas requieren su propia comprobación y fila.

#### Consulta y emparejamiento

- Desde la matriz: plantilla propia y filiales directas de la temporada.
- Desde una filial: plantilla propia y matriz, sin ampliar a filiales hermanas.
- Las afiliaciones deben corresponder al género, año y fechas de la carrera.
- Las identidades de maillot se resuelven a su equipo regular, tanto en la
  selección del equipo como en las afiliaciones almacenadas. Las fechas de
  vigencia del diseño no sustituyen las fechas de afiliación deportiva.
- El recurso a `currentTeamId` solo se admite en la temporada actual para
  corredores sin ninguna afiliación anual. No recupera afiliaciones caducadas ni
  transporta la plantilla actual a carreras históricas.
- Cada corredor se devuelve una sola vez, aunque tenga varias afiliaciones.
  Nombre y apellido restringen conjuntamente la coincidencia. Ante varios
  candidatos se revisan sus equipos antes de elegir.

La RPC devuelve JSONB completo, evitando el límite de filas de las respuestas
tabulares. Su lectura no altera fichas, afiliaciones ni listas. El guardado
mantiene el equipo inscrito y la ficha del corredor; la importación ya resuelve
las identidades exactas en el catálogo global.

#### Acceso y mantenimiento

La RPC es `SECURITY INVOKER`, con `search_path` vacío, y solo admite administración
o `service_role`. La tabla tiene RLS de lectura para administradores; los
usuarios anónimos no tienen acceso. Las escrituras se reservan a `service_role`
y a la administración de base de datos mediante MCP.

Desde el 2026-12-03 las relaciones también dan los distintivos W, P y D de la
lista pública de inscritos (`teamRole` de `startlist_riders_resolved`). Sin
las parejas de una temporada, sus listas no los muestran.

Al registrar o modificar una relación, verificar temporada, género, identidades
regulares y fuente oficial. No modificar plantillas ni `currentTeamId` como
consecuencia de esa relación. Abrir de nuevo el editor invalida su caché.

Migraciones:

- `20260904063403_startlist_development_team_rosters.sql`.
- `20260904063625_startlist_roster_special_edition_affiliations.sql`.

El mismo día se trasladaron las diez afiliaciones de Canyon//SRAM Generation
desde el maillot antiguo de zondacrypto al equipo regular, por petición expresa.
[Manifiesto, respaldo y reversión](../informes/canyon-generation-plantilla-20260904.md).

### Stagiaires: afiliación individual de prueba

#### Modelo

`rider_team_affiliations.affiliationType` distingue `regular` de `trainee`.
Las filas existentes quedaron como `regular`. Una prueba tiene UUID propio,
corredor/género, equipo UCI canónico, temporada, fechas inclusivas, `sourceUrl`,
`uciTeamProfileId`, `verifiedAt` y `dateBasis`. Solo se permite un vínculo
de prueba por corredor, género, anfitrión y temporada.

La prueba no sustituye afiliaciones habituales, no modifica `currentTeamId` y
no representa un contrato o fichaje. Puede coexistir con una afiliación habitual
al mismo equipo. Añadir, editar o retirar una prueba conserva la ficha; al
reclasificar una afiliación habitual se recalcula el equipo habitual restante.

Stagiaire y ciclista de un equipo de desarrollo son conceptos independientes.
No se crean ni modifican `team_development_links` desde una prueba.
`parentTeamId` únicamente normaliza maillots especiales.

#### Fuente y fechas

La evidencia es la condición **Trainee** del corredor en la ficha oficial UCI.
Desde el 18/12/2026 la fuente compartida es `scripts/uci-catalog/source.mjs`
(`Collector.teamRoster`), que lee el directorio `uci-teams.tech.uci.ch` y separa
`Riders`/`Neo`/`Specialists` de `Trainees` según `riderStatusName`; el personal
no figura en la plantilla. Una condición desconocida detiene la extracción. Las
cachés antiguas de la ingesta ordinaria no se reutilizan.

- `regulatory_window`: 1 de agosto–31 de diciembre del año. La UCI confirma la
  condición de prueba; estas fechas son la ventana reglamentaria, no fechas
  contractuales publicadas.
- `official`: fechas individuales documentadas. Un inicio en julio requiere
  acreditar la excepción reglamentaria de carreras que comienzan en julio y
  terminan en agosto; no debe anticiparse automáticamente toda prueba a julio.

Referencia normativa del censo:
[Reglamento UCI de carretera, versión 01.09.2026](https://assets.ctfassets.net/761l7gh5x5an/6FEzFHeA2oKMBGb5sdIvQ7/9da669a83c210f198edf4783dcb49113/2-ROA-20260901-E.pdf).
El autómatch identifica personas: **no certifica elegibilidad deportiva**. Una
inscripción de prueba en WorldTour requiere revisión; no cambiar la identidad
para resolver una incompatibilidad reglamentaria.

#### Alta y mantenimiento

Usar Supabase MCP, con administración o servicio, y la RPC
`public.upsert_rider_trainee`. Parámetros:

| Parámetro | Contenido |
| --- | --- |
| `p_rider_id`, `p_gender` | Ficha existente y `male`/`female` |
| `p_team_id`, `p_year` | Anfitrión canónico y temporada |
| `p_date_from`, `p_date_to` | Fechas inclusivas |
| `p_source_url`, `p_uci_team_profile_id` | Evidencia y perfil del equipo UCI |
| `p_date_basis`, `p_verified_at` | Base de las fechas y consulta de la fuente, en UTC |

La RPC devuelve el UUID del vínculo; repetir la misma clave lógica actualiza
esa fila. No elimina otros anfitriones, afiliaciones habituales o temporadas.
No fusiona personas ni transforma una afiliación habitual existente.
La reclasificación exige diagnóstico autorizado, copia previa y selección
por id exacto; debe liberar la antigua clave determinista para futuras altas
habituales. No confundir el perfil del equipo con la licencia del corredor.

El panel muestra cada afiliación por su id real, permite retirar una sola fila
y distingue la prueba únicamente con un badge «Stagiaire», sin reborde destacado,
fechas, fuente ni indicaciones adicionales en la fila. Los datos del vínculo
se conservan y se mantienen con la RPC y evidencia actualizada.
Las fechas habituales siguen siendo editables. Las fusiones distinguen también
el tipo de afiliación.

#### Autómatch

`startlist_team_roster` incorpora las pruebas únicamente al anfitrión solicitado
(o su maillot especial), en la misma temporada y género, cuando el vínculo cubre
las fechas de carrera. Solapar parcialmente agosto no basta. No propaga la
prueba por vínculos entre equipos. Las reglas previas de afiliaciones habituales
se mantienen sin cambios.

Web, panel, iOS y Android filtran `affiliationType=regular` al consultar o
materializar plantillas del mercado. Nunca usar el fin de una prueba como fin
de contrato.

#### Verificación

Carga de 2026, copia privada, artefactos locales y ensayo de reversión: [informe](../informes/stagiaires-2026-20260904.md).

## Nota de la lista (nivel S–F)

Desde el 2026-12-05 (versión 5.3). Plan, estudio y decisiones de Dani:
`docs/plans/cerrados/nivel-listas-ranking-uci.md`. Operación del VPS:
`docs/runbooks/results-vps.md` («Ránking UCI individual y nota de las listas»).

- Alcance: `races."uciCategory"` en `1.UWT`, `2.UWT`, `1.WWT`, `2.WWT`,
  `1.Pro`, `2.Pro`, `1.1` y `2.1`, con `gender`, sin cancelar y con lista.
  Campeonatos y .2 quedan fuera.
- Puntuación (`races."startlistScore"`): suma de todos los inscritos según su
  puesto en el ránking UCI individual del último martes anterior a la salida
  (`"startlistScoreRankingDate"`, `"rankingDate" < "startDate"`). Cruce por
  `riders_*."uciProfileId"`, el ID de uci.org: cifras 3 a 9 del UCI ID de 11
  cifras, sin ceros a la izquierda (10058736615 → 587366). No es el `ObjectId`
  de DataRide, que solo coincide en corredores antiguos y queda en
  `uci_rider_ranking."dataRideId"`. Sin ese ID, 0 puntos.
- Tabla y cortes en un solo lugar: `private.startlist_score_points` y
  `private.startlist_grade_cuts` (migraciones
  `20261205141351_nivel_listas_ranking_uci`,
  `20261205143214_nivel_listas_cruce_licencia` y `20261205143538_nivel_listas_refresh_desde`). Se revisan una vez al año con una
  migración; las apps no necesitan publicarse.
- Antes de la salida, la nota se recalcula con cada cambio de lista o de
  ránking. El día de salida (hora de Madrid) queda fija
  (`"startlistScoreFrozen"`). Abandonos, no salidos y correcciones posteriores
  no la cambian.
- Umbral (desde el 2026-12-07, `docs/plans/cerrados/nivel-listas-umbral.md`):
  una lista definitiva (`"startlistProvisional" = false`) siempre tiene nota.
  Una provisional solo la tiene con al menos `ceil(0,9 × pelotón esperado)`
  inscritos (`private.startlist_score_visible`). Pelotón esperado
  (`private.startlist_expected_riders`): inscritos de la edición anterior con
  lista, por `"raceSeriesId"` y género; sin ella, el percentil 10 de 2026 de su
  categoría y género. Por debajo, puntuación, nivel y fecha de ránking quedan en
  `NULL` y no se muestra nada; si sigue así el día de salida, la nota llega en
  cuanto se importa la lista definitiva o se alcanza el umbral.
- Contrarrelojes individuales (todas las jornadas con `primaryType = 'itt'`,
  `private.race_is_individual_tt`): sin nota, tampoco congelada. La
  contrarreloj por equipos conserva la nota.
- `races."levelSortIndex"`: clave del orden Nivel de Hoy. Con nota, índice
  común a los dos géneros (F 0–1 … S desde 6). Sin nota, la referencia de su
  categoría (`private.race_level_reference`).
- Presentación: cuadrado con la letra sobre el color del nivel y la puntuación
  debajo, a la derecha de la cabecera de inscritos (web `js/startlist/level.js`,
  colores `--level-*` de `css/tokens.css`). Solo en la lista de inscritos.

## Orden de salida (CRI / CRE)

Vista de horarios de salida en contrarreloj. Web tiene la página propia
(`orden-salida.html` / `start-order/`); iOS y Android ahora también la tienen como
vista nativa (antes abrían Safari/Chrome Tabs).

**Dos modos según el tipo de jornada:**
- **CRI (`primaryType=itt`)** — salen corredores. Tabla de 4 columnas:
  **Salida · Dorsal · Corredor (+bandera) · Equipo**. Cruce por dorsal contra la startlist.
- **CRE (`primaryType=ttt`)** — salen equipos. Tabla de 2 columnas: **Salida · Equipo**
  (sin dorsal, sin bandera, sin corredor) y **sin** los filtros Contrarrelojistas/General.
  Cruce por **nombre de equipo** contra `startlist_teams` (nombre canónico vía `teams`).

En web, ambos modos comparten la segunda columna de Resultados: perfil
interactivo/oficial y datos de la jornada (`js/stage/profile.js` y
`js/stage/context.js`). La columna mide 320 px desde 1100 px de viewport; por
debajo se coloca tras la tabla. Se respetan los vetos de perfil y se omiten los
nombres de sus puntos, como en Resultados. Los filtros y la nota de zona horaria
permanecen con la tabla en la columna principal.

### Tabla Supabase

`start_order_entries` — migraciones 055 (creación), 056 (favoritos), 057 (dos grupos de filtros).

| Campo        | Tipo    | Notas                                                            |
|--------------|---------|------------------------------------------------------------------|
| `id`         | text    | PK                                                               |
| `raceDayId`  | text    | FK → `race_days`                                                 |
| `sortOrder`  | int     | Orden de presentación                                            |
| `dorsal`     | int     | Dorsal del corredor                                              |
| `startTime`  | text    | "HH:MM" o "HH:MM:SS" en hora local de la carrera                 |
| `riderId`    | text?   | FK → riders_men/women (cuando hay match)                         |
| `riderName`  | text?   | Snapshot si no hay match canónico                                |
| `teamName`   | text?   | Equipo (snapshot)                                                |
| `countryCode`| text?   | ISO-2                                                            |

Los filtros de "Contrarrelojistas" / "General" viven en `race_days`:
- `startOrderTtDorsals: int[]` — dorsales considerados TT specialists.
- `startOrderGcDorsals: int[]` — dorsales considerados GC.

#### Vista `start_order_entries_resolved` (migración 070)

`start_order_entries` guarda un **snapshot** de `riderName`/`teamName`/`countryCode`
tomado al importar. Cuando después se matchea un dorsal a su ficha canónica
(`riders_men`/`riders_women`) o se corrige un nombre de corredor/equipo, el
snapshot quedaba obsoleto y las páginas mostraban el nombre viejo hasta que el
admin pulsaba "Re-sincronizar" a mano.

La vista `start_order_entries_resolved` resuelve los nombres **en tiempo de
lectura**, igual que `startlist_riders_resolved` hace para las startlists:

- **`riderName`**: se resuelve por `(raceId, dorsal)` contra
  `startlist_riders_resolved` (que ya aplica la precedencia BD↔snapshot). Si no
  hay match por dorsal, cae al snapshot de `start_order_entries`.
- **`teamName`**: sigue la cadena
  `startlist_riders_resolved.teamId → startlist_teams.id → startlist_teams.teamId
  → teams.name`, cayendo a `startlist_teams.teamName` y, en último término, al
  snapshot.
- **`countryCode`**: el resuelto (respeta override de selección nacional); si no
  hay match, el snapshot.

El match por dorsal usa `LEFT JOIN LATERAL ... LIMIT 1` para no multiplicar filas
si hubiese dorsales duplicados. Shape idéntico a la tabla → web/iOS/Android leen
la vista sin tocar DTOs.

**Quién lee la vista** (público): web `js/orden-salida.js`, iOS
`StartOrderViewModel`, Android `SupabaseService.startOrderEntries`.
**Quién lee/escribe la tabla directa**: la importación del orden de salida
(`cc-startlists-corredores`) al importar y re-sincronizar. Las apps antiguas que aún leen la tabla siguen funcionando gracias
a los snapshots sincronizados (save, botón Re-sincronizar,
`sync_startlist_riders_to_canonical`).

**Modo CRE:** una entrada por equipo (`HH:MM nombre equipo`) con el nombre resuelto
por nombre normalizado contra `startlist_teams` y, en su defecto, contra el catálogo;
sin dorsales TT/GC; se guarda con `dorsal=0`. La descripción SEO de la
página estática (`.github/workflows/og-pages.yml`) usa "cada equipo"/"each team" en CRE.

### Lógica común a las 3 plataformas

1. La jornada debe ser CRI (`primaryType=itt`) o CRE (`primaryType=ttt`).
2. El layout depende del tipo (`isTtt = primaryType === 'ttt'`):
   - **CRI:** 4 columnas **Salida · Dorsal · Corredor (+bandera) · Equipo**.
   - **CRE:** 2 columnas **Salida · Equipo** (sin dorsal, sin bandera, sin corredor).
3. Si `race_days.timezone` ≠ TZ del usuario, las horas se convierten a la hora local
   del usuario con sufijo `+1d`/`-1d` si la fecha resultante difiere. (Idéntico en ambos modos.)
4. Filtros "Todos / Contrarrelojistas / General": solo en **CRI** y si hay dorsales TT/GC
   definidos. En **CRE no se muestran nunca** (se basan en dorsales de corredor).

#### Modelo de datos CRE (placeholder `dorsal=0`)

`start_order_entries.dorsal` es `INTEGER NOT NULL`. En CRE no hay dorsal, así que cada
entrada de equipo se guarda con `dorsal=0`, `riderId=null`, `riderName=null`,
`countryCode=null` y `teamName` = **nombre canónico** del equipo (o el snapshot pegado si
no hubo match). La vista `start_order_entries_resolved` matchea corredor por `(raceId, dorsal)`;
con `dorsal=0` no hay match → `riderName` queda null y `teamName` se sirve desde el snapshot.
Por eso la importación guarda el nombre canónico (no hace falta re-sync en CRE).

### Entradas a la vista

| Origen                          | Web                                | iOS                                              | Android                                         |
|---------------------------------|------------------------------------|--------------------------------------------------|-------------------------------------------------|
| Racecard de "Hoy" (badge)       | Asset `startOrder` → `orden-salida/{slug}` | `RaceCardView.startOrderBadge` → sheet `StartOrderView` | `StartOrderBadge` → `Routes.startOrder(rd.id)` |
| Detalle de jornada (chip asset) | Asset `startOrder`                 | `StageDetailView` → sheet `StartOrderView`       | `StageScreen` → `Routes.startOrder(rd.id)`      |
| Cintillo (today_highlights)     | Slide con destino `startOrder`     | Slide en `TodayHighlightsBanner`                 | Slide en `TodayHighlightsBanner.kt`             |

Antes del rework (2026-05-28), iOS abría el badge en `SafariViewController` y
Android en `CustomTabsIntent`. La vista nativa coexiste con la web (que sigue
siendo la fuente canónica para SEO, deep links externos, e iCal).

### Archivos clave

#### iOS
- `ios-app/CalendarioCiclismo/Models/StartOrderEntry.swift` — DTOs.
- `ios-app/CalendarioCiclismo/ViewModels/StartOrderViewModel.swift` — fetch + filtros + conversión TZ.
- `ios-app/CalendarioCiclismo/Views/StartOrder/StartOrderView.swift` — UI SwiftUI.

#### Android
- `android-app/.../data/model/StartOrderEntry.kt` — `StartOrderEntry`, `StartOrderRaceDay`, `StartOrderData`.
- `android-app/.../data/remote/SupabaseService.kt::startOrderRaceDay / startOrderEntries`.
- `android-app/.../data/repository/CalendarRepository.kt::loadStartOrderData`.
- `android-app/.../ui/startorder/StartOrderScreen.kt` — UI Compose.
- `android-app/.../ui/navigation/Routes.kt::START_ORDER` + `startOrder(raceDayId)`.

#### Strings (Android)
`start_order_title`, `start_order_empty`, `start_order_riders`, `start_order_filter_*`,
`start_order_col_*`, `start_order_type_*`, `start_order_stage_*`, `start_order_tz_note`
(en `res/values/strings.xml` y `res/values-en/strings.xml`).

### No degradar el badge

La vista nativa y todas sus funciones son gratuitas. Fundador y Amigo no intervienen en su disponibilidad.

### Página web y reglas

Página `/orden-salida/{rdSlug}/` para CRI/CRE.

**DB:** tabla `start_order_entries` (`id`, `raceDayId`, `sortOrder`, `dorsal`, `startTime`, `riderId` nullable FK startlist_riders, `riderName`, `teamName`, `countryCode`) + columnas `race_days.startOrderImportedAt TIMESTAMPTZ`, `race_days.startOrderTtDorsals INT[]`, `race_days.startOrderGcDorsals INT[]`, `race_days.timezone TEXT` (IANA, p.ej. `Asia/Tokyo`). Migración `055_start_order.sql` + `add_timezone_to_race_days`.

**Web:** `orden-salida.html` + `js/orden-salida.js`. Pre-renderizado por `og-pages.yml`. Incluido en `sitemap.yml`. Si `rd.timezone` está informado y difiere de la zona del visitante, las horas se renderizan en la zona del usuario con tooltip mostrando la hora local de la carrera, y se anota un prefijo `±Nd` cuando la conversión cruza la medianoche.

**Enlace:** `startOrderUrl(rd)` (`js/shared/urls.js`) → URL relativa.

**Importación** (`cc-startlists-corredores`; el editor del panel se retiró el 2026-12-12), solo CRI/CRE: (1) elimina entradas antiguas, (2) inserta nuevas cruzando por dorsal con `startlist_riders`, (3) actualiza `startOrderImportedAt`, grupos TT/GC y `timezone` (IANA), (4) crea o reemplaza el asset `startOrder` (URL por slug ES o, en su defecto, `/orden-salida.html?id=…`). Zona y grupos se pueden actualizar sin tocar las entradas.

**Reglas:**
- Solo aplica a jornadas `primaryType == "itt"` o `"ttt"` en apps. La web no tiene esta restricción.
- El cruce por dorsal requiere startlist importada; si no hay match, la entrada se guarda con `riderName/teamName/countryCode = null`.
- Al eliminar: borra `start_order_entries`, limpia `startOrderImportedAt` + grupos TT/GC (la `timezone` se preserva), elimina el asset `startOrder`.

## Detección de puertos y perfil de elevación

### Detector heurístico — `js/stage/climb-detection.js` (dual-pass)

#### `detectClimb(points, summitKm)`

Dos pases:

1. **Estricto:** itera hacia atrás desde la cima; solo extiende si la pendiente del primer `LOCAL_WINDOW_KM = 2` km desde el candidato es ≥ `MIN_LOCAL_GRADIENT_PCT = 3 %`. Evita absorber valles suaves previos.
2. **Permisivo** (si el estricto devuelve null): umbral `MIN_LOOSE_GRADIENT_PCT = 1 %`. Captura puertos largos suaves continuos (Göygöl 13.7 km al 2.3 %) sin absorber mesetas llanas.

Filtros comunes: longitud máx 50 km / mín 0.5 km, pendiente media final ≥ `MIN_GRADIENT_PCT = 2 %`.

**Tolerancia en summitKm:** si supera el último punto del GPX hasta 2 km, se trata como si estuviera en el último punto (evita rechazar Angliru por discrepancia de 0.02 km).

#### `computeClimbStats(points, startKm, summitKm, summitAltOverride?)`

Para render: deriva longitud y % a partir del `startKm` ya guardado. Si la cima tiene `altitude` manual, se respeta como override para el cálculo del desnivel.

#### `effectiveSummitAlt(summit, points)`

Fuente de verdad de la altitud para el render. Con GPX, devuelve siempre la altitud interpolada de la curva (ignora `summit.altitude` manual). Sin GPX cae al valor manual. Aplica en `stage/elevation-profile.js` (anchor del summit + zona sombreada) y en las cajas "Puertos" de `perfil-pub.js` y `perfil.js`.

### Render

#### Summits fuera de rango del GPX

`stage/elevation-profile.js` capea summits cuyo km supere `xMax` del GPX en hasta 2 km (`SUMMIT_OVERSHOOT_TOL`). **Misma tolerancia que el detector — paridad obligatoria.**

#### Perfil general (web, desde diciembre de 2026)

`buildElevationProfileSVG` delega en `js/stage/elevation-profile-pro.js` (estética de gran vuelta: silueta del color de la carrera, regla de km, palos y rótulos verticales, textura de baja opacidad) salvo con `iconsOnly` (sin llamadas desde que el mapa y el panel dejaron de usarlo) o `style: 'legacy'`, que conservan el dibujo anterior. Mismo contrato de `hoverData`. Los tramos de puerto se pintan con la clase `ep-climb-tone` (la regla CSS que anula `ep-climb-zone` no les afecta).

- Rótulos: la anchura del texto se calcula con una tabla de anchuras medidas de Cronometro Sans en negrita (`textWidth`, con un 3 % de holgura), no con un ancho fijo por letra, que sobreestimaba un 25 % y recortaba nombres que cabían (Col de la Croix de Fer). El nombre solo se recorta si de verdad no cabe; el nombre propio de la cima (`honor`) va después del nombre y solo si cabe el rótulo completo. Las apps miden con su motor de texto.
- Densidad: cada elemento tiene una importancia (categoría, `honor`, `featured`, longitud × pendiente², cercanía a meta; en sectores, longitud y `stars`) y conserva texto por capas (completo, nombre, solo icono). Todos los iconos se dibujan siempre; los de un mismo punto se apilan. Los palos y marcadores no cruzan el texto de otro elemento.
- Colores de cima, sprint y bonificación por tema (`tour`, `giro`, `vuelta`): `js/stage/profile-theme.js`, elegido por el slug de la carrera (`profileThemeName`). Doce temas para las 26 pruebas por etapas del World Tour, con el maillot de la montaña y el de los puntos como referencia y la bonificación en ámbar; criterio, fuentes y casos por verificar en `docs/plans/perfiles-colores-worldtour.md`. Una prueba nueva es una fila en `PROFILE_THEMES` y una línea en `THEME_BY_SLUG`. El mapa 3D aún pinta sus pines con el tema `tour`.
- Campos opcionales de cima y waypoint (`honor`, `featured`, `stars`): contrato en `.agents/skills/cc-jornadas-perfiles/references/perfil-y-gpx.md`; se escriben por SQL.
- Datos de cimas (2026-12-12): pie en 1.952 de 2.225 cimas, `detail` en 443 (GPX) y `honor` en Passo Giau y Col du Galibier. Scripts `scripts/perfiles/puertos-pie.mjs` y `puertos-detail.mjs`; reglas y límites en `perfil-y-gpx.md`.
- iOS y Android conservan el dibujo anterior hasta las fases siguientes (docs/plans/perfiles-estetica-puertos.md).

#### Ficha de puerto (web, desde diciembre de 2026)

`js/stage/climb-sheet.js` (`openClimbSheet`) abre un `<dialog>` modal con el perfil de un puerto: sin página ni URL nuevas. Se carga bajo demanda (`import()` desde `js/stage/profile.js`).

- Se abre pulsando un puerto con `startKm` en el perfil interactivo (marcador y nombre llevan `data-climb-km`; el tramo es la zona bajo la curva entre el pie y la cima; sobre cualquiera de los tres el ratón muestra el cursor de clic, `style.cursor` del gráfico según `climbAtPointer` en `profile.js`; Enter con el punto seleccionado dentro de un puerto) o su fila, o la del pie, en Puntos clave. Los demás puntos de Puntos clave siguen seleccionando. El doble clic sobre la zona sombreada ya no mide el puerto: lo sustituye la ficha. Un puerto sin `startKm` o con perfil no dibujable conserva el comportamiento anterior.
- Datos: el perfil de la jornada (`elevationProfile.points` y `profileSummits`); con `detail` (altitudes cada 100 m desde `startKm`, jornadas con GPX) la serie sustituye al perfil de la jornada: puntos anteriores a la cima, cerrados con `altitude` en el km de la cima; así en web, iOS y Android (acuerdo entre las tres sesiones). Sin `detail` o con una serie no válida, el perfil de la jornada. Altitudes de la curva, no la manual (como `effectiveSummitAlt`). Cabecera: el nombre del puerto como título y, en una línea justo debajo y fuera de las tarjetas, `honor` (p. ej. «Cima Coppi», en acento y seminegrita) o, sin él, «Categoría especial» (HC) o «Categoría N» (en gris); sin categoría no se escribe nada. La regla de km marca los límites de los tramos y termina con la longitud exacta, que se omite si el último tramo mide menos de medio tramo (salvo en un puerto de un solo tramo); los números de la regla van 2 unidades más abajo. Misma disposición en iOS y Android (acuerdo entre las tres sesiones); la segunda tarjeta se llama «Datos del puerto». En el perfil general el nombre propio nunca sustituye al del puerto: va tras el nombre y solo si el rótulo completo cabe. `featured` y `stars` no se muestran.
- Tramos: de 1 km, de 2 km en puertos de más de 12 km. El resto final es un tramo propio más estrecho, con el porcentaje en letra menor, o se une al último tramo completo si mide menos de 0,3 km. Siempre de kilómetro en kilómetro, aunque el perfil tenga menos puntos: la pendiente del tramo se lee de la curva (decisión de Dani del 2026-12-12). La clase de color sale de la pendiente exacta del tramo (menos del 3, 3 a 6, 6 a 9, 9 a 12, más del 12 %); el texto es la pendiente redondeada, dentro del tramo a 8 unidades de la base si la curva bajo su texto (unas 14 unidades) deja la altura del texto más 14 de aire; si no, sobre el perfil, a 6 unidades de la curva y en tinta (igual que iOS).
- Cifras: longitud, pendiente media, desnivel, cima, máxima en 1 km (mayor ventana de 1 km deslizada cada 100 m; en puertos de menos de 1 km, la del puerto entero) y km de carrera. La hora de paso (`timeUtc`) no se muestra, igual que en iOS y Android. La ficha lleva dos tarjetas como las del perfil de la jornada (`.stage-profile-panel`): Perfil (dibujo con la lectura del cursor en la cabecera y la leyenda de pendientes) y Datos (las seis cifras), sobre el fondo de la página. Leyenda y cifras se centran respecto al dibujo (variables `--cs-ml` y `--cs-mr`): una fila desde 560 unidades de ancho del dibujo; por debajo, dos bloques de tres columnas y la leyenda en dos líneas.
- Colores: `--slope-0` a `--slope-4` y `--slope-ink-0` a `--slope-ink-4` en `css/app.css` (claro y oscuro, texto a 4,5:1 o más). La cima usa `summitMarkerSVG` de `elevation-profile-pro.js` con el color del tema de la carrera.
- Accesibilidad: el dibujo es `role="slider"` (flechas de 100 m, Re Pág y Av Pág de 1 km, Inicio y Fin; `aria-valuetext` «km 3, 9,0 %, 1.538 m»; la pendiente de la lectura es la real en el punto, de una ventana de 100 m centrada en el cursor y desplazada para no salirse del puerto, no la del tramo, igual que iOS); foco inicial en el botón de cierre; Escape cierra y devuelve el foco; sin animación con `prefers-reduced-motion`. En móvil en horizontal (alto de pantalla de 520 px o menos) las dos tarjetas pasan a dos columnas, el perfil a la izquierda y las cifras en dos columnas a la derecha, y el alto del dibujo se acorta con la altura de pantalla. Un clic en el velo no cierra en los 300 ms siguientes a abrir.
- Mapa 3D (página del mapa, `js/stage/map.js`): al abrir, `selectRoute(startKm, km)`; el cursor de la ficha llama a `showRouteKm(km)` (al salir el ratón, vuelve a la cima); al cerrar se restaura la selección anterior de Puntos clave o el encuadre completo. `mountStageKeyPoints` recibe `onCursor`; `js/route-map.js` no cambia.
- iOS (`ClimbDetailView.swift`) y Android (850) llevan la misma ficha como pantalla propia; ver `docs/memory/apps.md`.

#### Sombreado + tooltip (web)

Para cada summit con `startKm`, dibuja `<path class="ep-climb-zone">` con fill `SUMMIT_COLOR` opacidad 0.22. `hoverData.climbs[]` expone `{startKm, endKm, lengthKm, avgGradient, gain, summitAlt, name, category}`. Cuando el cursor cae dentro del tramo, el tooltip muestra "Nombre · X km · ±Y % · desnivel Z m" (idioma según `lang`).

#### iOS (`ElevationProfileView.swift`)

`ProfileSummit.climbStats(points:)` devuelve `(lengthKm, avgGradient)`. El Canvas dibuja el área antes de la curva (`Color.summitRed.opacity(0.22)`). Tap dentro de la zona muestra `climbTooltip`. La fila `SummitRow` muestra `X km · ±Y%`.

#### Android (`ElevationProfileScreen.kt`)

`ProfileSummit.climbStats(points)` con misma firma. Canvas pinta `ColorSummit.copy(alpha = 0.22f)`. `detectTapGestures` detecta tap; muestra `Surface` tooltip alineado a `TopStart`. Fila de la sección de puertos muestra `X km · ±Y%`.

### Inicio del puerto (`startKm`)

`startKm` se persiste como propiedad opcional de cada item de `profileSummits`
(JSONB) y lo calcula `detectClimb` (`js/stage/climb-detection.js`) a partir del km
de la cima y del perfil. iOS (Swift Codable) y Android (kotlinx con
`ignoreUnknownKeys = true`) ignoran el campo sin romper. La carga va por SQL con
`cc-jornadas-perfiles`; el editor del panel que lo detectaba al subir el GPX se
retiró el 2026-12-12.

### Backfill masivo

Backfill ejecutado el 2026-05-06: 183 puertos rellenos de 215. 32 sin match (preferible `null` antes que datos malos). Era un one-shot: el tooling (`tools/backfill-climbs/index.mjs` + workflow `.github/workflows/backfill-climbs.yml`, que nunca llegó a ejecutarse en Actions) se retiró el 2026-07-13 tras cumplir su función. Si vuelve a hacer falta un backfill masivo de `startKm`, reconstruirlo importando `js/stage/climb-detection.js` (mismo módulo que el detector) y escribiendo por el pooler IPv4 con `SUPABASE_SERVICE_ROLE_KEY`; idempotente respetando `startKm` ya existente.

### Tests

`js/__tests__/climb-detection.test.js`. Añadir caso al cambiar la heurística. Constantes del detector en `js/stage/climb-detection.js` — el script de backfill importa el mismo módulo.

### Campos del perfil que leen las apps

`profileSummits[]` admite `honor` (nombre propio de la cima más alta, con `category` `HC`), `featured` (booleano) y `detail` (`{stepM: 100, alts: [...]}`, altitudes cada 100 m desde `startKm`); `profileWaypoints[]` admite `stars` (1 a 5 en pavé y sterrato). Todos son opcionales y las apps los leen con tolerancia. Contrato en `.agents/skills/cc-jornadas-perfiles/references/perfil-y-gpx.md`; presentación en `docs/memory/apps.md` (iOS) y `docs/plans/perfiles-estetica-puertos.md`.

### Página de perfil — Sprints vs Puntos intermedios en CRI/CRE

En la sección "Puntos clave" (`js/perfil-pub.js` y `js/perfil.js`):

- **Por defecto** → "Sprints (N)": waypoints `intermediate_sprint` y `bonus_sprint`. Sufijo `· Sprint Int.` / `· Bonificación`.
- **Si `rd.primaryType === 'itt' || 'ttt'`** → "Puntos intermedios (N)": waypoints `intermediate_split`. Sin sufijo. La descripción SEO usa "puntos intermedios".

`isTimeTrial` decide qué subconjunto mostrar y el título de la caja. La caja "Puertos" no cambia. Si se añade un tipo nuevo que no debe mostrar sprints, ampliar la condición.

## Guía simplificada de horarios de paso

Muestra los horarios medios de paso por los puntos destacados de una jornada
(salida, pie y cima de cada puerto, sprints, puntos intermedios, sectores de
pavé/sterrato, llegada), además de la salida neutralizada y la llegada
prevista ya existentes. Inspirado en la tabla de horarios del rutómetro.

### Modelo de datos (sin DDL nueva)

Las horas manuales del rutómetro se guardan **dentro de cada item** de los
JSONB ya existentes de `race_days`, como campo opcional:

- `profileSummits[i].timeUtc` — ISO 8601 UTC, hora de paso por la **cima**.
- `profileWaypoints[i].timeUtc` — ISO 8601 UTC, hora de paso por el waypoint.

Salida (km 0) y llegada (km = `distanceKm`/`elevationProfile.distance`) usan
`neutralStartTimeUtc` / `estimatedFinishTimeUtc` — no se duplican.

No requiere migración: Swift `Codable` y kotlinx (`ignoreUnknownKeys`) ignoran
campos extra (mismo mecanismo que `startKm`). El pie del puerto **no** lleva
hora propia: se estima.

### Algoritmo `buildSimplifiedGuide` (función pura, paridad 3 plataformas)

- Web: `js/simplified-guide.js` (`buildSimplifiedGuide`, `hasSimplifiedGuide`).
- iOS: `Services/SimplifiedGuide.swift` (`SimplifiedGuide.build`, `.hasGuide`).
- Android: `util/SimplifiedGuide.kt` (`SimplifiedGuide.build`, `.hasGuide`).

Devuelve una lista `GuideRow { km, kmToGo, type, label, category, timeUtc,
isEstimated }` ordenada por km. Lógica:

1. Reúne puntos: salida; por cada summit → pie (`climb_foot`, sin hora) + cima
   (`summit`, con `timeUtc` manual si la hubiera); cada waypoint visible; llegada.
2. Visibilidad de waypoints en paridad con `js/perfil-pub.js`: en CRI/CRE
   (`itt`/`ttt`) se muestran `intermediate_split`; en el resto, los sprints;
   pavé/sterrato/localidad siempre; `kom` nunca.
3. Ordena por km, deduplica mismo km+tipo (tol. 0.05).
4. **Opt-in por jornada:** la guía (`hasSimplifiedGuide`/`hasGuide`) solo se
   muestra si el editor ha introducido **al menos una hora real del rutómetro**
   en un punto intermedio (cima/waypoint). Las horas puramente interpoladas NO
   bastan — sin ninguna hora manual, no aparece el acceso en ninguna jornada.
5. **Interpola** las horas faltantes por km entre anclas con hora conocida
   (salida/llegada + horas manuales), redondeando al minuto, marcándolas
   `isEstimated`. **En CRI/CRE NO se interpola** (cada corredor pasa en un
   momento distinto): solo se muestran las horas manuales.

`js/__tests__/simplified-guide.test.js` cubre la interpolación por km, las
horas manuales de cima y pie y la ausencia de interpolación en CRI/CRE. La
heurística está implementada también en iOS y Android: cambiarla obliga a
actualizar las tres implementaciones.

### Render + interacción

- **Web → modal.** El bloque "Horario" de la rejilla (`js/jornada.js`) se
  vuelve pulsable cuando `hasSimplifiedGuide`. El disparador vive en la línea
  de título (chevron) para **no aumentar la altura** del bloque en la rejilla
  horizontal de escritorio; en stacked (≤480px) aparece el enlace de texto
  "Ver horarios de paso ›". CSS en `css/app.css` (`.route-grid__block--guide`,
  `.route-grid__guide-cue/link`, `.sg-overlay/.sg-modal/.sg-row/...`).
- **Apps → despliegue inline** con cierre. iOS `StageDetailView.timeSection`
  (botón + `guideExpanded`), Android `StageScreen.TimeSection` →
  `SimplifiedGuideSection` (`AnimatedVisibility`).

Cada fila: hora local (formatters existentes `formatTimeUser`/`formatTimeLocal`),
marcador circular por tipo (mismo código de color que el perfil/mini-perfil),
nombre, km restantes, y `*` si la hora es estimada (con nota al pie).

### Hora de paso (`timeUtc`)

Cima y waypoint admiten `timeUtc` (ISO UTC) opcional; se omite la clave si no hay
hora, como `startKm`/`lengthKm`. Se escribe por SQL con `cc-jornadas-perfiles`.

## Resultados: fuentes e importación manual

### Ex aequo y foto-finish

`race_uci_results."rankTie"` y `cx_results."rankTie"` (`ex_aequo` o
`photo_finish`) marcan cómo se lee un puesto repetido; sin marca, una pareja con
el mismo puesto es ex aequo (fetchers y fuentes automáticas). Más de dos filas
sin marca con el mismo puesto son una CRE. Web: `js/results/rank-tie.js`; iOS y
Android: `UciResultsLogic.rankTieKinds`. Últimos resultados pone los dos
ganadores en una línea («A / B» y rótulo gris «ex aequo» o «foto-finish»; en
carretera se deduce de las filas rank 1, en ciclocross `winnerTie` de
`cx_race_categories`). Panel: selector «Ex aeq. / FF» en filas con puesto
repetido; en ciclocross, el campo `rankTie` de las filas de
`cx_replace_results` (el panel de ciclocross está retirado). Los puntos los da la
fuente; no se recalculan. Plan: `docs/plans/ex-aequo-photo-finish.md`.

### Relegaciones

`race_result_relegations` guarda a mano el puesto con el que un corredor
relegado por el jurado cruzó la meta (`fromRank`); la clasificación conserva el
puesto final. La web (`js/results/relegations.js`) y las apps pintan una fila
de aviso en el hueco que dejó y el puesto en meta junto a su valor, solo si la
clasificación ya lo sitúa por detrás de `fromRank`. El código `REL` de
`race_uci_results.irm` no se usa para esto: los clientes vacían el valor de
toda fila con IRM. Carga: skill `cc-resultados-automaticos`, sección
«Relegaciones». Diseño: `docs/plans/relegaciones-clasificaciones.md`.

### Orden de los IRM

`private.order_uci_irm_results(raceId)` fija `race_uci_results."sortOrder"` y
`resolve_uci_results` lo ejecuta tras cada carga (cron, fetchers y editor de clasificaciones del panel). Orden
dentro de una clasificación:

1. Clasificados: sin IRM, o con `LAP`/`OVL`/`REL` y puesto.
2. `DF`, `NR` y `LAP`/`OVL`/`REL` sin puesto: la prueba terminó sin resultado;
   van antes que los expulsados.
3. `DSQ` (expulsados).
4. `OTL` (fuera de control).
5. `DNF`/`ABD` (no terminó).
6. `DNS` (no salió).
7. Cualquier otro código.

El grupo depende del IRM, no del puesto (una general puede dejar a los retirados
con un puesto de relleno). Dentro de un grupo, los corredores del mismo equipo
van juntos, con los equipos por orden de primera aparición. El equipo sale del
`teamId` de la fila, de la startlist por dorsal o por corredor, o del equipo de
la fuente. La copia del orden previo a la corrección de 2026,
`private.race_uci_results_irm_order_20261017_backup`, se retiró el 2026-12-08
(`20261208071100_drop_repair_backups_before_20261205`).

### Fuentes fuente externa y clasificaciones secundarias

Una página fuente externa de resultados no implica que estén publicadas todas las
clasificaciones de la carrera. Antes de cerrar una importación hay que comprobar
por separado las vistas de etapa, general, puntos, montaña, jóvenes y equipos.

Si fuente externa devuelve `No result available` en una clasificación secundaria, no se deben
copiar los datos de la etapa anterior ni reconstruir la clasificación con reglas
supuestas. Se conserva la clasificación individual disponible y se deja la
secundaria pendiente hasta disponer de una fuente publicada. El informe de
importación debe registrar la URL concreta y el estado de cada vista.

La verificación mínima posterior a un volcado es:

```sql
SELECT id, scope, "stageNumber", "classKind", "rowCount", "publicationStatus"
FROM public.race_uci_stages
WHERE "raceId" = :race_id
ORDER BY "raceDayId" NULLS LAST, id;
```

No se debe marcar una clasificación como oficial solo porque la etapa individual
esté completa. La fuente, el número de filas y el estado de publicación se
comprueban por clasificación.

### Contratos de `results-upsert` y siembra de inscritos

`results-upsert.mjs --input-contract manual` normaliza, valida y genera el SQL del
mismo documento en una sola ejecución. `--preflight-report` guarda el informe
compacto. Se elimina el archivo normalizado intermedio del recorrido ordinario.
Un error bloquea la generación; un destino declarado distinto se rechaza incluso
fuera del preflight integrado.

`--input-contract fetcher` admite identificadores oficiales y no inventa un
`expectedRowCount` cuando el adaptador no publica un total externo. Si lo aporta,
se comprueba. No usar este contrato para eludir errores de una extracción manual.
El cron conserva sus controles y cadencias existentes; no se modifica la frecuencia
de consulta. El resolutor nominal procesa solo identidades pendientes y conserva
los enlaces existentes. Un dorsal reutilizado entre pruebas se distingue también
por el nombre y los identificadores de clasificación de la fuente, incluso cuando
el resultado almacenado ya no conserva el nombre transitorio. Las altas requieren
país y fecha completa válida; las discrepancias
de nacimiento y los candidatos ambiguos no crean fichas adicionales.

La siembra automática de inscritos solo se ejecuta cuando no existe una lista y
todos los corredores tienen una ficha y nacionalidad. Los dorsales o identidades
repetidos y equipos ambiguos impiden la siembra sin perder los resultados. Las
listas de soporte conservan `startlistImportedAt=NULL`; la siembra no publica ni
sustituye listas editadas. Utiliza `ensure_startlist_team`, con autorización
explícita del rol operativo, para crear clubes o selecciones ausentes.

## Mercado de fichajes

Reglas de datos y operación: skill `cc-fichajes`. Esta sección describe cómo
presentan el mercado el panel y la web.

### Panel

- Código: `js/panel/fichajes.js` (vista Fichajes), `js/panel/team-situation.js`
  (editor de situación por equipo e individual, afiliaciones de mercado,
  `TSE_LIFETIME_YEAR` y el destino `'?'`) y `js/services/transfer-rider.js`
  (lógica compartida). `MARKET_SEASON` en `js/panel/constants.js`.
- Los rumores muestran el botón Confirmar. Las filas de la carga inicial del
  mercado (2026-07-20) confirmadas desde «Nueva incorporación» reciben la fecha
  del día (`isInitialTransferImport`).
- El panel limita `contractUntil` a 2026–2040 (la base solo exige ≥ 2026; 9999
  es vitalicio).
- Fichas ausentes: el mercado reutiliza el editor estándar de corredores; el
  género por defecto es el del equipo de origen, si no el del destino, y si no
  masculino.
- Editor de equipo, por estado:

| Estado | Fila `rider_transfers` | Afiliación de la temporada de mercado | Ficha |
| --- | --- | --- | --- |
| Continúa | `renewal` en rumor solo si está rumoreada | al equipo actual, con año | `contractUntil` sincronizado (también en rumor), salvo 9999 o NULL |
| En duda | `renewal` `doubt` | al equipo actual | no se toca |
| Cambia | `transfer` confirmado o rumor | borra la del equipo actual y, si está confirmado, crea la de destino | según contrato si confirmado |
| Termina | `retirement`, o `transfer` con destino `?` | borra la del equipo actual | no se toca |
| Sin decidir | ninguna | borra la del equipo actual | no se toca |

### Web pública (`js/fichajes.js`)

- Feed: `transfer` `confirmed` con `dateVisible` y destino conocido (teamId o
  nombre ≠ `?`), por `announcedAt` descendente. Renovaciones en su propio feed;
  retiradas y bajas `?` no aparecen. Los `midSeason` cierran el bloque de su día
  con el distintivo «M. Temporada» en lugar del año de contrato. Una fila sin
  ficha muestra el `riderId` sin bandera.
- Vista de equipo: «Llegan» (`transfer` con `toTeamId`, confirmados antes que
  rumores, con badge Rumor), «Se marchan» (`transfer`/`retirement` con
  `fromTeamId`), «Terminan contrato» (bajas `?`) y «Continúan» (afiliación
  `regular` de la temporada de mercado, `currentTeamId` = equipo, sin salida ni
  duda). El contrato mostrado sale del `dateTo` de la afiliación; en
  «Continúan» prevalece el de la renovación. Los `midSeason` no entran en
  Llegan ni Se marchan.
- Nombres de equipo: origen con `team_seasons` de la temporada en curso,
  destino con la de la temporada de mercado; un texto libre se muestra tal cual.
- Cuadrado de colores del equipo (lista y cabecera de la vista de equipo; iOS
  y Android con `TransfersLogic.badgeSeason`): colores de la temporada de
  mercado con `badgeVisible`; sin él, los de la temporada en curso del mismo
  `teamId`; sin cuadrado si el equipo no tiene fila en la temporada en curso o si la fila del
  mercado tiene `prevColorsHidden` (estructura con denominación sin confirmar,
  casilla «Sin colores hasta confirmar la denominación» del editor de
  temporada).
- Solo se cargan filas con `season = MARKET_SEASON`: un `midSeason` guardado
  con el año en curso no se muestra.

### Publicación web

No ejecutar `admin_trigger_web_pages_workflow()` para altas o correcciones de
fichajes. La pantalla consulta `rider_transfers` en vivo en cada carga y no
depende de una regeneración de páginas estáticas: el HTML generado en el build
(«Prerender de fichajes», `docs/runbooks/pages-build-selectivo.md`) es la
primera pintada y el navegador la sustituye si los datos cambiaron.

## Campos opcionales del perfil en Android

`profileSummits[].honor`, `featured`, `detail` y `profileWaypoints[].stars` se leen en Android 850 con decodificación tolerante. Las versiones anteriores los ignoran (`ignoreUnknownKeys` en supabase-kt 2.6.1 y en la caché). Detalle de la pantalla: `docs/memory/apps.md`, sección «Perfil de gran vuelta y ficha de puerto (Android)».
