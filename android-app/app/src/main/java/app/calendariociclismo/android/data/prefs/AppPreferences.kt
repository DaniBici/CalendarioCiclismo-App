package app.calendariociclismo.android.data.prefs

import android.content.Context
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.emptyPreferences
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.core.stringSetPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import app.calendariociclismo.android.BuildConfig
import app.calendariociclismo.android.util.CxRaceFilter
import app.calendariociclismo.android.util.ReviewPromptPolicy
import app.calendariociclismo.android.util.RoadRaceFilter
import app.calendariociclismo.android.util.TransfersLogic
import java.io.IOException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.retryWhen

/**
 * Wrapper tipado sobre DataStore Preferences.
 *
 * Almacena los toggles de la app:
 * - offline mode
 * - push notifications
 * - categoría seleccionada en "Hoy"
 * - onboarding completado
 * - última sincronización exitosa
 */
private val Context.dataStore by preferencesDataStore(name = "cc_prefs")

class AppPreferences(private val context: Context) {

    private object Keys {
        val OFFLINE_ENABLED = booleanPreferencesKey("offline_enabled")
        val PUSH_ENABLED = booleanPreferencesKey("push_enabled")
        val PUSH_TOKEN = stringPreferencesKey("push_token")
        val CATEGORY = stringPreferencesKey("category_filter")
        /** Chinchetas hasta la 5.2.3: se convierten al leer y se retiran al guardar. */
        val DEFAULT_FILTER = stringPreferencesKey("default_filter")
        val CX_DEFAULT_FILTER = stringPreferencesKey("cx_default_filter")
        val ROAD_RACE_FILTERS = stringPreferencesKey("road_race_filters")
        val CX_RACE_FILTERS = stringPreferencesKey("cx_race_filters")
        val TRANSFER_FILTERS = stringPreferencesKey("transfer_filters")
        /** Burbujas de la primera visita a Hoy (5.2.4): disciplinas ya vistas. */
        val TODAY_TIPS_DONE = stringSetPreferencesKey("today_tips_done")
        /** Orden recordado de Hoy, por disciplina: «road_sort_mode», «cx_sort_mode». */
        fun todaySort(discipline: String) = stringPreferencesKey("${discipline}_sort_mode")
        val ONBOARDING_DONE = booleanPreferencesKey("onboarding_done")
        val NOTIF_ONBOARDING_DONE = booleanPreferencesKey("notif_onboarding_done")
        val OFFLINE_ONBOARDING_DONE = booleanPreferencesKey("offline_onboarding_done")
        val LANGUAGE_ANNOUNCEMENT_DONE = booleanPreferencesKey("language_announcement_done")
        val LAST_SYNC_EPOCH = longPreferencesKey("last_sync_epoch")
        val LAST_SYNC_RESULT = stringPreferencesKey("last_sync_result")
        val LAST_OFFLINE_SYNC_ATTEMPT_EPOCH = longPreferencesKey("last_offline_sync_attempt_epoch")
        val OFFLINE_CACHE_SCHEMA_VERSION = intPreferencesKey("offline_cache_schema_version")
        val ANALYTICS_ENABLED = booleanPreferencesKey("analytics_enabled")
        val ANALYTICS_ONBOARDING_DONE = booleanPreferencesKey("analytics_onboarding_done")
        val THEME_PREFERENCE = stringPreferencesKey("theme_preference")
        val THEME_SYSTEM_ON_FIRST_ACCESS_DONE = booleanPreferencesKey("theme_system_on_first_access_done")
        val LAST_WIDGET_REFRESH_AT = longPreferencesKey("last_widget_refresh_at")
        val APP_LOCALE = stringPreferencesKey("app_locale")
        val NOTIFICATION_CATEGORIES = stringPreferencesKey("notification_categories")
        val PREMIUM_SUBSCRIBED = booleanPreferencesKey("premium_subscribed")
        val FRIEND_SUBSCRIBED = booleanPreferencesKey("friend_subscribed")
        val FOUNDER_RECOGNIZED = booleanPreferencesKey("founder_recognized")
        val SUPPORTER_ICON = stringPreferencesKey("supporter_icon")
        val PREVIOUS_SUPPORTER_ICON = stringPreferencesKey("supporter_icon_previous")
        val CONTRIBUTION_COUNT = intPreferencesKey("supporter_contribution_count")
        val ADS_INTRO_V4_DONE = booleanPreferencesKey("ads_intro_v4_done")
        val CONTRIBUTION_INTRO_V4_2_3_1_DONE = booleanPreferencesKey("contribution_intro_v4_2_3_1_done")
        val SUPPORT_INTRO_V4_3_DONE = booleanPreferencesKey("support_intro_v4_3_1_done")
        val CONTRIBUTION_FIRST_VIEW_AT = longPreferencesKey("contribution_prompt_v4_2_4_first_view_at")
        val CONTRIBUTION_VIEW_COUNT = intPreferencesKey("contribution_prompt_v4_2_4_view_count")
        val CONTRIBUTION_PROMPT_COUNT = intPreferencesKey("contribution_prompt_v4_2_4_prompt_count")
        val CONTRIBUTION_LAST_PROMPT_AT = longPreferencesKey("contribution_prompt_v4_2_4_last_prompt_at")
        val CONTRIBUTION_LAST_PROMPT_VIEWS = intPreferencesKey("contribution_prompt_v4_2_4_last_prompt_views")
        val CONTRIBUTION_MEANINGFUL_ACTION = booleanPreferencesKey("contribution_prompt_v4_2_4_meaningful_action")
        val REVIEW_FIRST_VIEW_AT = longPreferencesKey("review_prompt_first_view_at")
        val REVIEW_VIEW_COUNT = intPreferencesKey("review_prompt_view_count")
        val REVIEW_MEANINGFUL_ACTION = booleanPreferencesKey("review_prompt_meaningful_action")
        // Marca heredada (una única petición por instalación); se migra a
        // REVIEW_LAST_REQUEST_AT / REVIEW_LAST_REQUEST_VERSION.
        val REVIEW_REQUESTED = booleanPreferencesKey("review_prompt_requested")
        val REVIEW_LAST_REQUEST_AT = longPreferencesKey("review_prompt_last_request_at")
        val REVIEW_LAST_REQUEST_VERSION = stringPreferencesKey("review_prompt_last_request_version")
        val RACE_FOLLOW_MODE = stringPreferencesKey("race_follow_mode")
        val FOLLOWED_RACE_IDS = stringPreferencesKey("followed_race_ids")
        val FOLLOWED_CX_RACE_IDS = stringPreferencesKey("followed_cx_race_ids")
        val RACE_GROUP_FILTERS = stringPreferencesKey("race_group_filters")
        val FOLLOWED_STAGE_IDS = stringPreferencesKey("followed_stage_ids")
        val CALENDAR_SUBVIEW = stringPreferencesKey("calendar_subview")
        /** Disciplina predeterminada fijada con la chincheta de Ruta (`cc_default_discipline`). */
        val DEFAULT_DISCIPLINE = stringPreferencesKey("default_discipline")
    }

    /**
     * DataStore 1.1.1 lee sin bloqueo mientras otra corrutina escribe: si la
     * primera escritura crea `cc_prefs.preferences_pb` entre la apertura fallida
     * y su comprobación, la lectura lanza `FileNotFoundException` y cerraba la
     * app en el primer arranque. Un error de E/S repite la lectura (el archivo ya
     * existe); si persiste, valores por defecto en lugar de cerrar la app.
     */
    private val data: Flow<Preferences> = context.dataStore.data
        .retryWhen { cause, attempt -> cause is IOException && attempt < 3 }
        .catch { cause -> if (cause is IOException) emit(emptyPreferences()) else throw cause }

    // ─── Offline ───
    val offlineEnabled: Flow<Boolean> = data.map { it[Keys.OFFLINE_ENABLED] ?: false }
    suspend fun setOfflineEnabled(value: Boolean) {
        context.dataStore.edit { it[Keys.OFFLINE_ENABLED] = value }
    }

    // ─── Push ───
    val pushEnabled: Flow<Boolean> = data.map { it[Keys.PUSH_ENABLED] ?: false }
    suspend fun setPushEnabled(value: Boolean) {
        context.dataStore.edit { it[Keys.PUSH_ENABLED] = value }
    }

    val pushToken: Flow<String?> = data.map { it[Keys.PUSH_TOKEN] }
    suspend fun setPushToken(token: String?) {
        context.dataStore.edit {
            if (token == null) it.remove(Keys.PUSH_TOKEN) else it[Keys.PUSH_TOKEN] = token
        }
    }

    // ─── Filtros de carreras (RaceFilters.kt), recordados por disciplina ───
    // Carretera: compartidos por Hoy, Mes y Temporada. Sin valor propio, la
    // chincheta de la 5.2.3 convertida; al guardar se retira.
    val roadRaceFilter: Flow<RoadRaceFilter> = data.map { prefs ->
        RoadRaceFilter.decode(prefs[Keys.ROAD_RACE_FILTERS])
            ?: (if (prefs[Keys.ROAD_RACE_FILTERS] == null) RoadRaceFilter.fromLegacy(prefs[Keys.DEFAULT_FILTER]) else null)
            ?: RoadRaceFilter()
    }
    suspend fun setRoadRaceFilter(value: RoadRaceFilter) {
        context.dataStore.edit {
            it.remove(Keys.DEFAULT_FILTER)
            it.remove(Keys.CATEGORY)
            it[Keys.ROAD_RACE_FILTERS] = value.encoded
        }
    }
    suspend fun snapshotRoadRaceFilter(): RoadRaceFilter = roadRaceFilter.first()

    /** Ciclocross: la agenda (Big, UCI y Nacional). */
    val cxRaceFilter: Flow<CxRaceFilter> = data.map { prefs ->
        CxRaceFilter.decode(prefs[Keys.CX_RACE_FILTERS])
            ?: (if (prefs[Keys.CX_RACE_FILTERS] == null) CxRaceFilter.fromLegacy(prefs[Keys.CX_DEFAULT_FILTER]) else null)
            ?: CxRaceFilter()
    }
    suspend fun setCxRaceFilter(value: CxRaceFilter) {
        context.dataStore.edit {
            it.remove(Keys.CX_DEFAULT_FILTER)
            it[Keys.CX_RACE_FILTERS] = value.encoded
        }
    }
    suspend fun snapshotCxRaceFilter(): CxRaceFilter = cxRaceFilter.first()

    /** Fichajes y Renovaciones: género y división, como en la web. */
    val transferFilters: Flow<TransfersLogic.FeedFilters> = data.map { prefs ->
        TransfersLogic.FeedFilters.decode(prefs[Keys.TRANSFER_FILTERS])
    }
    suspend fun setTransferFilters(value: TransfersLogic.FeedFilters) {
        context.dataStore.edit { it[Keys.TRANSFER_FILTERS] = value.encoded }
    }

    // ─── Orden de Hoy, recordado por disciplina («road», «cx»): nombre del enum ───
    fun todaySort(discipline: String): Flow<String?> = data.map { it[Keys.todaySort(discipline)] }
    suspend fun snapshotTodaySort(discipline: String): String? = todaySort(discipline).first()
    suspend fun setTodaySort(discipline: String, value: String) {
        context.dataStore.edit { it[Keys.todaySort(discipline)] = value }
    }

    // ─── Disciplina predeterminada fijada (chincheta de Ruta, compartida entre Próximas y Hoy) ───
    val isRoadPinned: Flow<Boolean> = data.map { it[Keys.DEFAULT_DISCIPLINE] == "road" }
    suspend fun snapshotIsRoadPinned(): Boolean = isRoadPinned.first()
    suspend fun setRoadPinned(pinned: Boolean) {
        context.dataStore.edit {
            if (pinned) it[Keys.DEFAULT_DISCIPLINE] = "road"
            else it.remove(Keys.DEFAULT_DISCIPLINE)
        }
    }

    // ─── Burbujas de la primera visita a Hoy («road», «cyclocross») ───
    fun todayTipsDone(discipline: String): Flow<Boolean> =
        data.map { discipline in (it[Keys.TODAY_TIPS_DONE] ?: emptySet()) }
    suspend fun setTodayTipsDone(discipline: String) {
        context.dataStore.edit { it[Keys.TODAY_TIPS_DONE] = (it[Keys.TODAY_TIPS_DONE] ?: emptySet()) + discipline }
    }

    // ─── Onboarding ───
    val onboardingDone: Flow<Boolean> = data.map { it[Keys.ONBOARDING_DONE] ?: false }
    suspend fun setOnboardingDone(value: Boolean) {
        context.dataStore.edit { it[Keys.ONBOARDING_DONE] = value }
    }

    // ─── Onboarding (per step) ───
    val notifOnboardingDone: Flow<Boolean> = data.map { it[Keys.NOTIF_ONBOARDING_DONE] ?: false }
    suspend fun setNotifOnboardingDone(value: Boolean) {
        context.dataStore.edit { it[Keys.NOTIF_ONBOARDING_DONE] = value }
    }

    val offlineOnboardingDone: Flow<Boolean> = data.map { it[Keys.OFFLINE_ONBOARDING_DONE] ?: false }
    suspend fun setOfflineOnboardingDone(value: Boolean) {
        context.dataStore.edit { it[Keys.OFFLINE_ONBOARDING_DONE] = value }
    }

    val languageAnnouncementDone: Flow<Boolean> = data.map { it[Keys.LANGUAGE_ANNOUNCEMENT_DONE] ?: false }
    suspend fun setLanguageAnnouncementDone(value: Boolean) {
        context.dataStore.edit { it[Keys.LANGUAGE_ANNOUNCEMENT_DONE] = value }
    }
    suspend fun snapshotLanguageAnnouncementDone(): Boolean = languageAnnouncementDone.first()

    // ─── Sync meta ───
    val lastSyncEpoch: Flow<Long?> = data.map { it[Keys.LAST_SYNC_EPOCH] }
    val lastSyncResult: Flow<String?> = data.map { it[Keys.LAST_SYNC_RESULT] }

    suspend fun recordSync(epochSeconds: Long, result: String) {
        context.dataStore.edit {
            it[Keys.LAST_SYNC_EPOCH] = epochSeconds
            it[Keys.LAST_SYNC_RESULT] = result
        }
    }

    val lastOfflineSyncAttemptEpoch: Flow<Long> = data.map {
        it[Keys.LAST_OFFLINE_SYNC_ATTEMPT_EPOCH] ?: 0L
    }
    suspend fun setLastOfflineSyncAttemptEpoch(value: Long) {
        context.dataStore.edit { it[Keys.LAST_OFFLINE_SYNC_ATTEMPT_EPOCH] = value }
    }

    val offlineCacheSchemaVersion: Flow<Int> = data.map {
        it[Keys.OFFLINE_CACHE_SCHEMA_VERSION] ?: 0
    }
    suspend fun setOfflineCacheSchemaVersion(value: Int) {
        context.dataStore.edit { it[Keys.OFFLINE_CACHE_SCHEMA_VERSION] = value }
    }

    // ─── Analytics ───
    val analyticsEnabled: Flow<Boolean> = data.map { it[Keys.ANALYTICS_ENABLED] ?: true }
    suspend fun setAnalyticsEnabled(value: Boolean) {
        context.dataStore.edit { it[Keys.ANALYTICS_ENABLED] = value }
    }

    val analyticsOnboardingDone: Flow<Boolean> = data.map { it[Keys.ANALYTICS_ONBOARDING_DONE] ?: false }
    suspend fun setAnalyticsOnboardingDone(value: Boolean) {
        context.dataStore.edit { it[Keys.ANALYTICS_ONBOARDING_DONE] = value }
    }

    // ─── Tema (claro / oscuro / automático) ───
    val themePreference: Flow<ThemePreference> = data.map { prefs ->
        ThemePreference.fromStorage(prefs[Keys.THEME_PREFERENCE])
    }
    suspend fun setThemePreference(value: ThemePreference) {
        context.dataStore.edit { it[Keys.THEME_PREFERENCE] = value.name }
    }

    /**
     * Migración 4.4.2: en el primer acceso de esta versión (instalación nueva
     * o actualización) el tema se rige por el ajuste del sistema. Descarta la
     * preferencia guardada una sola vez; después, la elección del usuario en
     * Ajustes → Apariencia persiste con normalidad porque el flag no se vuelve
     * a recorrer.
     */
    suspend fun applyThemeSystemOnFirstAccess() {
        context.dataStore.edit { prefs ->
            if (prefs[Keys.THEME_SYSTEM_ON_FIRST_ACCESS_DONE] != true) {
                prefs.remove(Keys.THEME_PREFERENCE)
                prefs[Keys.THEME_SYSTEM_ON_FIRST_ACCESS_DONE] = true
            }
        }
    }

    // ─── Idioma (es / en) ───
    val appLocale: Flow<LocalePreference> = data.map { prefs ->
        LocalePreference.fromStorage(prefs[Keys.APP_LOCALE])
    }
    suspend fun setAppLocale(value: LocalePreference) {
        context.dataStore.edit { it[Keys.APP_LOCALE] = value.tag }
    }
    suspend fun snapshotAppLocale(): LocalePreference = appLocale.first()

    val notificationCategories: Flow<Set<NotificationCategoryPreference>> = data.map { prefs ->
        NotificationCategoryPreference.fromStorage(prefs[Keys.NOTIFICATION_CATEGORIES])
    }
    suspend fun setNotificationCategories(value: Set<NotificationCategoryPreference>) {
        context.dataStore.edit {
            it[Keys.NOTIFICATION_CATEGORIES] = NotificationCategoryPreference.toStorage(value)
        }
    }
    suspend fun snapshotNotificationCategories(): Set<NotificationCategoryPreference> =
        notificationCategories.first()

    // ─── Premium heredado ───
    val premiumSubscribed: Flow<Boolean> = data.map { it[Keys.PREMIUM_SUBSCRIBED] ?: false }
    suspend fun setPremiumSubscribed(value: Boolean) {
        context.dataStore.edit { it[Keys.PREMIUM_SUBSCRIBED] = value }
    }
    suspend fun snapshotPremiumSubscribed(): Boolean = premiumSubscribed.first()

    // ─── Amigo de Calendario Ciclismo ───
    val friendSubscribed: Flow<Boolean> = data.map { it[Keys.FRIEND_SUBSCRIBED] ?: false }
    suspend fun setFriendSubscribed(value: Boolean) {
        context.dataStore.edit { it[Keys.FRIEND_SUBSCRIBED] = value }
    }
    suspend fun snapshotFriendSubscribed(): Boolean = friendSubscribed.first()

    val founderRecognized: Flow<Boolean> = data.map { it[Keys.FOUNDER_RECOGNIZED] ?: false }
    suspend fun setFounderRecognized(value: Boolean = true) {
        context.dataStore.edit { it[Keys.FOUNDER_RECOGNIZED] = value }
    }
    suspend fun snapshotFounderRecognized(): Boolean = founderRecognized.first()

    val supporterIcon: Flow<String> = data.map { it[Keys.SUPPORTER_ICON] ?: "default" }
    suspend fun setSupporterIcon(value: String) {
        context.dataStore.edit { it[Keys.SUPPORTER_ICON] = value }
    }
    suspend fun snapshotSupporterIcon(): String = supporterIcon.first()

    suspend fun setPreviousSupporterIcon(value: String) {
        context.dataStore.edit { it[Keys.PREVIOUS_SUPPORTER_ICON] = value }
    }
    suspend fun snapshotPreviousSupporterIcon(): String =
        data.map { it[Keys.PREVIOUS_SUPPORTER_ICON] ?: "default" }.first()

    val contributionCount: Flow<Int> = data.map { it[Keys.CONTRIBUTION_COUNT] ?: 0 }
    suspend fun recordContribution() {
        context.dataStore.edit { prefs ->
            prefs[Keys.CONTRIBUTION_COUNT] = (prefs[Keys.CONTRIBUTION_COUNT] ?: 0) + 1
        }
    }

    val adsIntroV4Done: Flow<Boolean> = data.map { it[Keys.ADS_INTRO_V4_DONE] ?: false }
    suspend fun setAdsIntroV4Done(value: Boolean) {
        context.dataStore.edit { it[Keys.ADS_INTRO_V4_DONE] = value }
    }

    val contributionIntroV4231Done: Flow<Boolean> = data.map { it[Keys.CONTRIBUTION_INTRO_V4_2_3_1_DONE] ?: false }
    suspend fun setContributionIntroV4231Done(value: Boolean) {
        context.dataStore.edit { it[Keys.CONTRIBUTION_INTRO_V4_2_3_1_DONE] = value }
    }

    // El nombre de la API se conserva por compatibilidad, pero desde 4.3.1 usa
    // una clave nueva para que quienes ya vieron 4.3.0 reciban una vez el flujo corregido.
    val supportIntroV43Done: Flow<Boolean> = data.map { it[Keys.SUPPORT_INTRO_V4_3_DONE] ?: false }
    suspend fun setSupportIntroV43Done(value: Boolean) {
        context.dataStore.edit { it[Keys.SUPPORT_INTRO_V4_3_DONE] = value }
    }

    suspend fun recordContributionContentView(
        isToday: Boolean,
        isSubscribed: Boolean,
        isMeaningfulAction: Boolean,
    ): Boolean {
        if (isSubscribed) return false
        var show = false
        val now = System.currentTimeMillis()
        context.dataStore.edit { prefs ->
            val first = prefs[Keys.CONTRIBUTION_FIRST_VIEW_AT] ?: now
            val views = (prefs[Keys.CONTRIBUTION_VIEW_COUNT] ?: 0) + 1
            val prompts = prefs[Keys.CONTRIBUTION_PROMPT_COUNT] ?: 0
            prefs[Keys.CONTRIBUTION_FIRST_VIEW_AT] = first
            prefs[Keys.CONTRIBUTION_VIEW_COUNT] = views
            if (isMeaningfulAction) prefs[Keys.CONTRIBUTION_MEANINGFUL_ACTION] = true
            show = isToday && prompts < 2 && now - first >= 7L * 24 * 60 * 60 * 1000 && when (prompts) {
                0 -> views >= 30 && (prefs[Keys.CONTRIBUTION_MEANINGFUL_ACTION] ?: false)
                else -> now - (prefs[Keys.CONTRIBUTION_LAST_PROMPT_AT] ?: now) >= 21L * 24 * 60 * 60 * 1000 &&
                    views - (prefs[Keys.CONTRIBUTION_LAST_PROMPT_VIEWS] ?: views) >= 60
            }
        }
        return show
    }

    suspend fun recordReviewContentView(isToday: Boolean, isMeaningfulAction: Boolean): Boolean {
        var show = false
        val now = System.currentTimeMillis()
        context.dataStore.edit { prefs ->
            // Quien ya recibió la petición única anterior empieza a contar el
            // intervalo desde esta actualización.
            if (prefs[Keys.REVIEW_REQUESTED] == true) {
                if (prefs[Keys.REVIEW_LAST_REQUEST_AT] == null) {
                    prefs[Keys.REVIEW_LAST_REQUEST_AT] = now
                    prefs[Keys.REVIEW_LAST_REQUEST_VERSION] = BuildConfig.VERSION_NAME
                }
                prefs.remove(Keys.REVIEW_REQUESTED)
            }
            val first = prefs[Keys.REVIEW_FIRST_VIEW_AT] ?: now
            val views = (prefs[Keys.REVIEW_VIEW_COUNT] ?: 0) + 1
            prefs[Keys.REVIEW_FIRST_VIEW_AT] = first
            prefs[Keys.REVIEW_VIEW_COUNT] = views
            if (isMeaningfulAction) prefs[Keys.REVIEW_MEANINGFUL_ACTION] = true
            show = ReviewPromptPolicy.shouldRequest(
                now = now,
                isToday = isToday,
                firstContentViewAt = first,
                contentViews = views,
                meaningfulAction = prefs[Keys.REVIEW_MEANINGFUL_ACTION] ?: false,
                lastRequestAt = prefs[Keys.REVIEW_LAST_REQUEST_AT],
                lastRequestVersion = prefs[Keys.REVIEW_LAST_REQUEST_VERSION],
                currentVersion = BuildConfig.VERSION_NAME,
            )
        }
        return show
    }

    /** Registra la petición y reinicia el uso acumulado para la siguiente. */
    suspend fun markReviewRequested() {
        context.dataStore.edit {
            it[Keys.REVIEW_LAST_REQUEST_AT] = System.currentTimeMillis()
            it[Keys.REVIEW_LAST_REQUEST_VERSION] = BuildConfig.VERSION_NAME
            it[Keys.REVIEW_VIEW_COUNT] = 0
            it[Keys.REVIEW_MEANINGFUL_ACTION] = false
        }
    }

    suspend fun recordContributionPromptDecision() {
        val now = System.currentTimeMillis()
        context.dataStore.edit { prefs ->
            prefs[Keys.CONTRIBUTION_PROMPT_COUNT] = (prefs[Keys.CONTRIBUTION_PROMPT_COUNT] ?: 0) + 1
            prefs[Keys.CONTRIBUTION_LAST_PROMPT_AT] = now
            prefs[Keys.CONTRIBUTION_LAST_PROMPT_VIEWS] = prefs[Keys.CONTRIBUTION_VIEW_COUNT] ?: 0
        }
    }

    // ─── Widget ───
    val lastWidgetRefreshAt: Flow<Long> = data.map { it[Keys.LAST_WIDGET_REFRESH_AT] ?: 0L }
    suspend fun setLastWidgetRefreshAt(value: Long) {
        context.dataStore.edit { it[Keys.LAST_WIDGET_REFRESH_AT] = value }
    }
    suspend fun snapshotLastWidgetRefreshAt(): Long = lastWidgetRefreshAt.first()

    val raceFollowMode: Flow<RaceFollowMode> = data.map { prefs ->
        RaceFollowMode.fromStorage(prefs[Keys.RACE_FOLLOW_MODE])
    }
    suspend fun setRaceFollowMode(value: RaceFollowMode) {
        context.dataStore.edit { it[Keys.RACE_FOLLOW_MODE] = value.storageValue }
    }
    suspend fun snapshotRaceFollowMode(): RaceFollowMode = raceFollowMode.first()

    val followedRaceIds: Flow<Set<String>> = data.map { prefs ->
        val raw = prefs[Keys.FOLLOWED_RACE_IDS] ?: ""
        if (raw.isEmpty()) emptySet() else raw.split(",").toSet()
    }
    suspend fun setFollowedRaceIds(value: Set<String>) {
        context.dataStore.edit { it[Keys.FOLLOWED_RACE_IDS] = value.joinToString(",") }
    }
    suspend fun snapshotFollowedRaceIds(): Set<String> = followedRaceIds.first()

    val followedCxRaceIds: Flow<Set<String>> = data.map { prefs ->
        prefs[Keys.FOLLOWED_CX_RACE_IDS].orEmpty().split(",").filter { it.isNotBlank() }.toSet()
    }
    suspend fun setFollowedCxRaceIds(value: Set<String>) {
        context.dataStore.edit { it[Keys.FOLLOWED_CX_RACE_IDS] = value.sorted().joinToString(",") }
    }
    suspend fun snapshotFollowedCxRaceIds(): Set<String> = followedCxRaceIds.first()

    val activeRaceFilters: Flow<Set<RaceGroupFilter>> = data.map { prefs ->
        RaceGroupFilter.fromStorage(prefs[Keys.RACE_GROUP_FILTERS])
    }
    suspend fun setActiveRaceFilters(value: Set<RaceGroupFilter>) {
        context.dataStore.edit { it[Keys.RACE_GROUP_FILTERS] = RaceGroupFilter.toStorage(value) }
    }
    suspend fun snapshotActiveRaceFilters(): Set<RaceGroupFilter> = activeRaceFilters.first()

    val followedStageIds: Flow<Set<String>> = data.map { prefs ->
        val raw = prefs[Keys.FOLLOWED_STAGE_IDS] ?: ""
        if (raw.isEmpty()) emptySet() else raw.split(",").toSet()
    }
    suspend fun setFollowedStageIds(value: Set<String>) {
        context.dataStore.edit { it[Keys.FOLLOWED_STAGE_IDS] = value.joinToString(",") }
    }
    suspend fun snapshotFollowedStageIds(): Set<String> = followedStageIds.first()

    // Sin subvista guardada, Calendario abre en Temporada.
    val calendarSubview: Flow<String> = data.map { prefs ->
        when (val stored = prefs[Keys.CALENDAR_SUBVIEW]) {
            "month", "season" -> stored
            else -> "season"
        }
    }
    suspend fun setCalendarSubview(value: String) {
        context.dataStore.edit { it[Keys.CALENDAR_SUBVIEW] = value }
    }
    suspend fun snapshotCalendarSubview(): String = calendarSubview.first()

    suspend fun snapshotOfflineEnabled(): Boolean = offlineEnabled.first()
    suspend fun snapshotPushEnabled(): Boolean = pushEnabled.first()
    suspend fun snapshotThemePreference(): ThemePreference = themePreference.first()
    suspend fun snapshotOfflineCacheSchemaVersion(): Int = offlineCacheSchemaVersion.first()
    suspend fun snapshotLastOfflineSyncAttemptEpoch(): Long = lastOfflineSyncAttemptEpoch.first()
}
