package app.calendariociclismo.android.util

import app.calendariociclismo.android.R
import app.calendariociclismo.android.data.model.Race
import app.calendariociclismo.android.data.model.RaceDay

/**
 * Modo Campeonatos — configuración (Campeonatos Nacionales).
 * Port nativo de `js/campeonatos-config.js`: único punto con los literales
 * anuales (fechas, orden de países, slots y clasificación de slot). Cada año
 * añade una [Edition] a [EDITIONS]; la activa es la del año actual en Madrid
 * (o la última configurada si aún no hay una del año). Las etiquetas de slot
 * viven en strings.xml (resueltas con `stringResource` en la pantalla).
 */
object ChampionshipsConfig {
    /**
     * Fechas de una edición.
     *
     * - [rangeStart]/[rangeEnd]: semana grande de Campeonatos (lunes a domingo).
     *   Gobierna el cintillo, el selector de días, el filtro "Hoy" forzado y el
     *   takeover de la vista Hoy. NO ampliar: define la "semana de campeonatos"
     *   visible.
     * - [queryStart]/[queryEnd]: ventana de CARGA de la pantalla de Campeonatos:
     *   qué carreras CN entran en la rejilla. Más ancha que la semana grande para
     *   recoger campeonatos fuera de ella (Ecuador, EEUU, los sub23 reunidos en
     *   Luxemburgo). Solo la usa la query de datos; todo lo demás usa
     *   [rangeStart]/[rangeEnd]. Espejo de `js/campeonatos-config.js`.
     * - [todayFilterStart]: filtro "Hoy" de la rejilla, desde ese día hasta
     *   [rangeEnd] (ambos inclusive). Los dos primeros días apenas hay pruebas →
     *   es superfluo; a mitad de semana se solapan y filtrar por la jornada del
     *   día facilita la tarea del usuario.
     */
    data class Edition(
        val year: Int,
        val rangeStart: String,
        val rangeEnd: String,
        val queryStart: String,
        val queryEnd: String,
        val todayFilterStart: String,
    ) {
        /** Los siete días de la semana grande, en `yyyy-MM-dd`. */
        val dates: Set<String> by lazy {
            val start = java.time.LocalDate.parse(rangeStart)
            val end = java.time.LocalDate.parse(rangeEnd)
            generateSequence(start) { it.plusDays(1) }
                .takeWhile { !it.isAfter(end) }
                .map { it.toString() }
                .toSet()
        }
    }

    /** Ediciones configuradas, de la más antigua a la más reciente. */
    val EDITIONS: List<Edition> = listOf(
        Edition(2026, "2026-06-22", "2026-06-28", "2026-06-01", "2026-07-15", "2026-06-24"),
        Edition(2027, "2027-06-21", "2027-06-27", "2027-06-01", "2027-07-15", "2027-06-23"),
    )

    private val MADRID = java.time.ZoneId.of("Europe/Madrid")

    /** Edición vigente: la del año actual en Madrid; si ese año aún no tiene
     *  edición configurada, la más reciente anterior. */
    fun activeEdition(now: java.time.Instant = java.time.Instant.now()): Edition {
        val year = now.atZone(MADRID).year
        return EDITIONS.lastOrNull { it.year <= year } ?: EDITIONS.first()
    }

    val YEAR: Int get() = activeEdition().year
    val RANGE_START: String get() = activeEdition().rangeStart
    val RANGE_END: String get() = activeEdition().rangeEnd
    val DATES: Set<String> get() = activeEdition().dates
    val QUERY_START: String get() = activeEdition().queryStart
    val QUERY_END: String get() = activeEdition().queryEnd
    val TODAY_FILTER_START: String get() = activeEdition().todayFilterStart

    /** `true` si hoy (fecha real del dispositivo) cae en el rango del filtro "Hoy". */
    fun isTodayFilterActive(today: String = DateFormatting.todayKey()): Boolean =
        today >= TODAY_FILTER_START && today <= RANGE_END

    /** Filtros visibles en la rejilla: `TODAY` solo se ofrece en su rango. */
    fun visibleFilters(): List<Filter> =
        if (isTodayFilterActive()) Filter.values().toList()
        else Filter.values().filter { it != Filter.TODAY }

    /** Filtro predeterminado: `TODAY` cuando está activo (primero), si no `ALL`. */
    fun defaultFilter(): Filter = if (isTodayFilterActive()) Filter.TODAY else Filter.ALL

    /** Orden de filas (ISO-3166-1 alpha-2, mayúscula). UCI Nation Ranking con los
     *  seis primeros forzados (ES, FR, IT, BE, NL, PT). Países presentes en datos
     *  pero ausentes de esta lista se añaden al final, ordenados por código. */
    val COUNTRY_ORDER: List<String> = listOf(
        "ES", "FR", "IT", "BE", "NL", "PT",
        "DK", "SI", "GB", "AU", "US", "NO", "CH", "DE", "CO", "MX",
        "AT", "NZ", "ER", "IE", "CZ", "EC", "PL", "KZ", "UY", "CA",
        "LV", "SK", "EE", "VE", "ZA", "SE", "CR", "LU", "GR", "IL",
        "DZ", "PA", "MN", "RS", "CN", "MU", "UZ", "JP", "UA", "GT",
        "BR", "AE", "AR", "BZ", "TH", "RO", "RW", "HU", "BM", "ID",
        "MT", "HN", "JM", "ET", "TR", "CL", "DO", "HK", "LT", "CY",
        "KR", "BO", "BG", "MA", "FI", "VN", "MC", "XK", "TT", "PR",
        "PE", "PH", "TW", "BJ", "SV", "MY", "ZW", "JO", "IR", "NA",
        "EG", "BA", "SG", "CM", "MK", "UG", "CU", "ME", "HR", "IN",
        "MD", "AG", "AL", "CV", "IS", "TN", "LA", "AO", "VG", "MO",
        "GD", "KY", "GU", "SZ", "VC", "DM", "BF", "KG", "AZ", "PY",
        "KE", "CI", "SX", "CW", "GY", "TZ", "BH", "SY", "CD", "IQ", "SA",
    )

    /** Orden de países para Campeonatos Nacionales de ciclocross: España
     *  primero y el resto según el Men Elite Nation Cyclo-cross UCI Ranking
     *  vigente (22-dic-2026). Espejo de `CAMP.CX_COUNTRY_ORDER`. */
    val CX_COUNTRY_ORDER: List<String> = listOf(
        "ES",
        "BE", "NL", "FR", "IT", "GB", "CZ", "CH", "US", "PL", "CA",
        "DK", "HU", "SK", "DE", "JP", "SE", "LU", "PT", "ET", "NZ",
        "IE", "LT", "NO", "RO", "AU", "AT", "EE", "SI", "LV", "AL",
        "FI", "GR", "CL", "IS", "HR", "CR", "UA",
    )

    /** 8 eventos en orden fijo de columna. `labelRes` se resuelve con stringResource. */
    enum class Slot(val key: String, val labelRes: Int) {
        LINEA_MASC("linea_masc", R.string.champ_slot_linea_masc),
        CRI_MASC("cri_masc", R.string.champ_slot_cri_masc),
        LINEA_FEM("linea_fem", R.string.champ_slot_linea_fem),
        CRI_FEM("cri_fem", R.string.champ_slot_cri_fem),
        LINEA_SUB23_M("linea_sub23_m", R.string.champ_slot_linea_sub23_m),
        CRI_SUB23_M("cri_sub23_m", R.string.champ_slot_cri_sub23_m),
        LINEA_SUB23_F("linea_sub23_f", R.string.champ_slot_linea_sub23_f),
        CRI_SUB23_F("cri_sub23_f", R.string.champ_slot_cri_sub23_f);

        val isFemale: Boolean
            get() = this == LINEA_FEM || this == CRI_FEM || this == LINEA_SUB23_F || this == CRI_SUB23_F
    }

    /** Filtros (Hoy/Todas/Pro/Masc/Fem) → qué slots se muestran. `TODAY` no
     *  restringe por slot (filtra por fecha en `ChampionshipCountry.visibleSlots`). */
    enum class Filter(val id: String, val labelRes: Int, val slots: List<Slot>) {
        TODAY("today", R.string.filter_today, Slot.values().toList()),
        ALL("all", R.string.filter_all, Slot.values().toList()),
        PRO("pro", R.string.filter_pro, listOf(Slot.LINEA_MASC, Slot.CRI_MASC, Slot.LINEA_FEM, Slot.CRI_FEM)),
        MALE("male", R.string.filter_male, listOf(Slot.LINEA_MASC, Slot.CRI_MASC)),
        FEMALE("female", R.string.filter_female, listOf(Slot.LINEA_FEM, Slot.CRI_FEM)),
    }

    private val SUB23_REGEX = Regex("""\bsub-?23\b|\bu-?23\b""", RegexOption.IGNORE_CASE)
    private val CRI_REGEX = Regex("""\bcri\b|contrarreloj""", RegexOption.IGNORE_CASE)
    private val LINEA_REGEX = Regex("""\bl[ií]nea\b""", RegexOption.IGNORE_CASE)
    private val FEMENIN_REGEX = Regex("""\bfemenin""", RegexOption.IGNORE_CASE)
    private val MASCULIN_REGEX = Regex("""\bmasculin""", RegexOption.IGNORE_CASE)

    /** Deduce el slot de una carrera país-evento. Port 1:1 de `championshipSlot` web. */
    fun slot(race: Race, rd: RaceDay): Slot {
        val n = race.name
        val u23 = SUB23_REGEX.containsMatchIn(n)
        val itt = CRI_REGEX.containsMatchIn(n) ||
            ((rd.primaryType == "itt" || rd.primaryType == "ttt") && !LINEA_REGEX.containsMatchIn(n))
        val fem = FEMENIN_REGEX.containsMatchIn(n) ||
            (race.gender == "female" && !MASCULIN_REGEX.containsMatchIn(n))

        return if (u23) {
            if (fem) (if (itt) Slot.CRI_SUB23_F else Slot.LINEA_SUB23_F)
            else (if (itt) Slot.CRI_SUB23_M else Slot.LINEA_SUB23_M)
        } else {
            if (fem) (if (itt) Slot.CRI_FEM else Slot.LINEA_FEM)
            else (if (itt) Slot.CRI_MASC else Slot.LINEA_MASC)
        }
    }

    // ── Orden interno de la categoría CN en Hoy/Mes ───────────────────
    // Cuando dos jornadas son Campeonatos Nacionales (uciCategory == "CN") se
    // ordenan entre sí por: (1) país según COUNTRY_ORDER, (2) LÍNEA antes que
    // CRI (toda la línea por delante de toda la CRI), (3) elite masc, elite fem,
    // sub23 masc, sub23 fem. Distinto del orden de columnas de la página (que
    // intercala línea/CRI por categoría). Espejo de `js/campeonatos-config.js`.

    private val COUNTRY_INDEX: Map<String, Int> =
        COUNTRY_ORDER.withIndex().associate { (i, cc) -> cc to i }

    /** Índice de país; los ausentes van al final (mismo criterio que la rejilla). */
    fun countryIndex(countryCode: String?): Int =
        COUNTRY_INDEX[(countryCode ?: "").uppercase()] ?: COUNTRY_ORDER.size

    private val CX_COUNTRY_INDEX: Map<String, Int> =
        CX_COUNTRY_ORDER.withIndex().associate { (i, cc) -> cc to i }

    /** Índice de país en ciclocross (España + ránking UCI CX); los ausentes van al final. */
    fun cxCountryIndex(countryCode: String?): Int {
        val base = (countryCode ?: "").substringBefore('-').uppercase()
        return CX_COUNTRY_INDEX[base] ?: CX_COUNTRY_ORDER.size
    }

    /** Prioridad de slot dentro de un país: línea primero (todas), luego CRI;
     *  dentro de cada bloque elite masc → elite fem → sub23 masc → sub23 fem. */
    private val CN_SLOT_RANK: Map<Slot, Int> = mapOf(
        Slot.LINEA_MASC to 0, Slot.LINEA_FEM to 1, Slot.LINEA_SUB23_M to 2, Slot.LINEA_SUB23_F to 3,
        Slot.CRI_MASC to 4, Slot.CRI_FEM to 5, Slot.CRI_SUB23_M to 6, Slot.CRI_SUB23_F to 7,
    )

    fun isChampionship(race: Race?): Boolean = race?.uciCategory == "CN"

    /** ¿Entra una CN en la pantalla de Campeonatos? Solo las de la edición
     *  vigente ([YEAR]), comparando su fecha con la ventana de carga sin el año:
     *  las CN de fuera de la ventana (Australia en enero, Nueva Zelanda en
     *  febrero) se listan en Temporada y las de dentro quedan para la fila
     *  sintética y la pantalla. Las CN de otros años se listan como el resto de
     *  carreras. Espejo de `isOnChampionshipsPage` en `js/campeonatos-config.js`. */
    fun isOnChampionshipsScreen(race: Race?): Boolean {
        if (!isChampionship(race)) return false
        // Solo la edición vigente tiene pantalla: las CN de otros años se listan
        // como cualquier otra carrera.
        val raceYear = race?.year ?: race?.startDate?.take(4)?.toIntOrNull()
        if (raceYear != null && raceYear != YEAR) return false
        val monthDay = race?.startDate?.drop(5) ?: return true
        return monthDay >= QUERY_START.drop(5) && monthDay <= QUERY_END.drop(5)
    }

    /**
     * Comparador parcial para dos CN: país → línea/CRI → categoría. Devuelve un
     * número (≠0 ⇒ orden decidido; 0 ⇒ desempate al comparador genérico) o `null`
     * si alguna no es CN (no aplica este orden).
     */
    fun compare(rA: Race?, rdA: RaceDay, rB: Race?, rdB: RaceDay): Int? {
        if (!isChampionship(rA) || !isChampionship(rB)) return null
        val ci = countryIndex(rA?.countryCode).compareTo(countryIndex(rB?.countryCode))
        if (ci != 0) return ci
        val sA = CN_SLOT_RANK[slot(rA!!, rdA)] ?: 8
        val sB = CN_SLOT_RANK[slot(rB!!, rdB)] ?: 8
        return sA.compareTo(sB)
    }
}
