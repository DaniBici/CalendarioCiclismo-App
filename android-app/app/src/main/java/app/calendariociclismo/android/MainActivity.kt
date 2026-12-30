package app.calendariociclismo.android

import androidx.navigation.NavGraph.Companion.findStartDestination
import android.content.Intent
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.view.Choreographer
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.appcompat.app.AppCompatDelegate
import androidx.core.os.LocaleListCompat
import androidx.core.view.WindowCompat
import androidx.lifecycle.lifecycleScope
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeOut
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Modifier
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.navigation.compose.rememberNavController
import app.calendariociclismo.android.data.prefs.LocalePreference
import app.calendariociclismo.android.data.prefs.ThemePreference
import app.calendariociclismo.android.data.prefs.applyAsApplicationNightMode
import app.calendariociclismo.android.data.repository.CalendarRepository
import app.calendariociclismo.android.notifications.DeepLink
import app.calendariociclismo.android.util.CyclocrossLogic
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.widget.today.TodayWidgetScheduler
import app.calendariociclismo.android.ui.navigation.AppNavHost
import app.calendariociclismo.android.ui.navigation.HomeDeepLink
import app.calendariociclismo.android.ui.navigation.Routes
import app.calendariociclismo.android.ui.onboarding.WelcomeOnboardingScreen
import app.calendariociclismo.android.ui.support.SupportSheet
import app.calendariociclismo.android.ui.splash.SplashOverlay
import app.calendariociclismo.android.ui.theme.CalendarioCiclismoTheme
import app.calendariociclismo.android.ui.transfers.TransfersDeepLink
import kotlin.math.roundToInt
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeoutOrNull
import java.util.Locale

/**
 * Única actividad de la app. Aloja el NavHost y procesa:
 *   - Deep links internos (`race/{id}`, `stage/{id}`, pestañas) provenientes
 *     de notificaciones (extra `EXTRA_DEEP_LINK`).
 *   - Android App Links (`https://calendariociclismo.app/competicion/{slug}`,
 *     `/jornada/{slug}`, etc.) desde la web.
 */
class MainActivity : ComponentActivity() {

    private val newIntentFlow = MutableSharedFlow<Intent>(extraBufferCapacity = 1)

    /** Lado en píxeles del icono que dibuja el splash del sistema; 0 sin medir. */
    private val splashIconPx = mutableIntStateOf(0)

    /** El splash del sistema ya se retiró y el overlay queda a la vista. */
    private val systemSplashRemoved = mutableStateOf(false)

    override fun onCreate(savedInstanceState: Bundle?) {
        // installSplashScreen() ANTES de super.onCreate().
        // En API 31+ delega al Splash Screen nativo; en <31 la compat library
        // genera la pantalla con el fondo y el icono del tema de arranque.
        val splashScreen = installSplashScreen()

        super.onCreate(savedInstanceState)
        WindowCompat.enableEdgeToEdge(window)

        // Lectura síncrona de la preferencia de tema para evitar que el primer
        // frame pinte con el tema del sistema y luego haga flip al del usuario.
        // DataStore cachea el valor en memoria, así que el runBlocking es ~1-2 ms
        // (mismo patrón que el consentimiento de analytics en CalendarioCiclismoApp).
        // Antes de leerla corre la migración 4.4.2: en el primer acceso de esta
        // versión la preferencia guardada cambia a Automático y el arranque
        // sigue el ajuste del dispositivo.
        val app = application as CalendarioCiclismoApp
        val initialTheme = runBlocking {
            app.preferences.applyThemeSystemOnFirstAccess()
            app.preferences.snapshotThemePreference()
        }

        // Idioma del usuario — antes de setContent para que getResources()
        // resuelva strings desde values/ o values-en/ en el primer frame.
        // setApplicationLocales además persiste el locale a nivel de app
        // (sobrevive a reinstalaciones del proceso) y cualquier cambio
        // posterior reinicia la activity automáticamente.
        var initialLocale = runBlocking { app.preferences.snapshotAppLocale() }
        // Capturar el locale del sistema ANTES de aplicar el override de la app.
        LocaleHolder.system = android.content.res.Resources.getSystem().configuration.locales.get(0)
            ?: java.util.Locale.getDefault()
        // Desde Android 13, `AppCompatDelegate.setApplicationLocales` no hace
        // nada sin una AppCompatActivity activa (esta es ComponentActivity): los
        // textos seguían el idioma del sistema y las fechas, `LocaleHolder`.
        // Se usa LocaleManager, como Ajustes y la bienvenida. Si el idioma de la
        // app ya está fijado (también desde los ajustes de Android), se adopta
        // como preferencia; si no, se fija el de la preferencia (al cambiarlo,
        // el sistema recrea la actividad con el idioma nuevo).
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val localeManager = getSystemService(android.app.LocaleManager::class.java)
            val applied = localeManager?.applicationLocales?.takeUnless { it.isEmpty }?.get(0)?.language
            if (applied != null) {
                val fromSystem = LocalePreference.fromStorage(applied)
                if (fromSystem != initialLocale) {
                    initialLocale = fromSystem
                    runBlocking { app.preferences.setAppLocale(fromSystem) }
                    // El idioma de las notificaciones va con el de la app.
                    lifecycleScope.launch { app.pushManager.syncCategories() }
                }
            } else {
                localeManager?.applicationLocales = android.os.LocaleList.forLanguageTags(initialLocale.tag)
            }
            LocaleHolder.current = Locale(initialLocale.tag)
        } else {
            LocaleHolder.current = Locale(initialLocale.tag)
            AppCompatDelegate.setApplicationLocales(
                LocaleListCompat.forLanguageTags(initialLocale.tag),
            )
        }

        // Aplicar la apariencia de la status bar AQUÍ, sobre window.decorView,
        // y no desde un DisposableEffect en Compose. Razón:
        // WindowCompat.getInsetsController necesita una View attached al
        // Window — si pasamos LocalView.current desde Compose, la View aún
        // puede no estar attached al primer pase y la llamada queda en noop.
        // (El log "CCTheme" decía lightIcons=true pero dumpsys mostraba
        // mAppearance=0; esa discrepancia es exactamente este síntoma.)
        val systemDark =
            (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) ==
                Configuration.UI_MODE_NIGHT_YES
        val initialDark = when (initialTheme) {
            ThemePreference.SYSTEM -> systemDark
            ThemePreference.LIGHT -> false
            ThemePreference.DARK -> true
        }
        // Aplicamos el flag dos veces: inmediatamente (cubre el primer frame)
        // y vía decorView.post (cubre el caso en que el splash screen u otra
        // capa del sistema sobrescriba el flag tras nuestro setup inicial).
        fun applyBarsAppearance(dark: Boolean) {
            WindowCompat.getInsetsController(window, window.decorView).apply {
                isAppearanceLightStatusBars = !dark
                isAppearanceLightNavigationBars = !dark
            }
        }
        applyBarsAppearance(initialDark)
        window.decorView.post { applyBarsAppearance(initialDark) }

        // Elimina la animación de salida del splash nativo para que la
        // transición al overlay Compose sea instantánea y sin parpadeo.
        // En API 31-34, core-splashscreen aplica antes de este listener los
        // colores de barra y la apariencia del tema y setDecorFitsSystemWindows:
        // la barra de estado quedaba con el colorPrimaryDark lavanda de
        // Material 3 y el contenido dejaba de dibujarse detrás. Se restablecen
        // el edge-to-edge y la apariencia de la preferencia.
        //
        // El overlay dibuja el logotipo al tamaño con que lo pinta el sistema:
        // se mide aquí y el splash del sistema se retira en el fotograma
        // siguiente, con el overlay ya a ese tamaño, para que la placa no
        // cambie de tamaño. Hasta API 30, core-splashscreen dibuja el icono al
        // tamaño de su vista (240 o 288 dp); desde API 31, el sistema lo
        // dibuja a 1,5 veces la vista (288 dp sobre 192), como el primer
        // plano de un icono adaptable.
        splashScreen.setOnExitAnimationListener { provider ->
            val drawnScale = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) 1.5f else 1f
            runCatching { provider.iconView.width }.getOrNull()
                ?.takeIf { it > 0 }
                ?.let { splashIconPx.intValue = (it * drawnScale).roundToInt() }
            Choreographer.getInstance().postFrameCallback {
                provider.remove()
                systemSplashRemoved.value = true
                WindowCompat.enableEdgeToEdge(window)
                applyBarsAppearance(initialDark)
            }
        }

        setContent {
            val themePref by app.preferences.themePreference
                .collectAsState(initial = initialTheme)
            val systemDark = isSystemInDarkTheme()
            val darkTheme = when (themePref) {
                ThemePreference.SYSTEM -> systemDark
                ThemePreference.LIGHT  -> false
                ThemePreference.DARK   -> true
            }
            // Modo noche de la app (API 31+): el próximo splash del sistema
            // nace con el tema elegido. El cambio llega como configChanges
            // uiMode (manifiesto), sin recrear la actividad ni repetir el splash.
            LaunchedEffect(themePref) { themePref.applyAsApplicationNightMode(applicationContext) }
            CalendarioCiclismoTheme(darkTheme = darkTheme) {
                val navController = rememberNavController()
                val pendingDeepLink = remember { mutableStateOf<DeepLink?>(null) }
                val scope = rememberCoroutineScope()

                // ── Splash state (replica el patrón iOS de SplashView) ──
                // Se conserva al recrearse la actividad: elegir inglés en la
                // bienvenida la recrea y el arranque no debe repetirse.
                var showSplash by rememberSaveable { mutableStateOf(true) }
                var splashDismissing by remember { mutableStateOf(false) }

                // 0,6 s de splash a la vista (igual que iOS), contados desde que
                // se retira el splash del sistema, y luego el cierre. Si el
                // sistema no muestra su splash (actividad recreada, arranque
                // sin él), el listener no llega y la espera acaba a los 3 s.
                LaunchedEffect(Unit) {
                    withTimeoutOrNull(3_000) {
                        snapshotFlow { systemSplashRemoved.value }.first { it }
                    }
                    delay(600)
                    splashDismissing = true
                }

                // Deep link inicial (desde notificación o App Link). La
                // actividad se recrea (rotación, tema, pliegue) con el mismo
                // intent y la pila de navegación restaurada: sin la marca
                // guardada, el destino se volvía a abrir encima.
                var initialIntentHandled by rememberSaveable { mutableStateOf(false) }
                LaunchedEffect(Unit) {
                    if (initialIntentHandled) return@LaunchedEffect
                    initialIntentHandled = true
                    parseIntent(intent)?.let { pendingDeepLink.value = it }
                }

                // Warm-start: onNewIntent no re-dispara LaunchedEffect(Unit).
                // El flow recibe el intent nuevo y lo procesa igual.
                LaunchedEffect(Unit) {
                    newIntentFlow.collect { i ->
                        parseIntent(i)?.let { pendingDeepLink.value = it }
                    }
                }

                // Consumir deep link cuando esté listo
                LaunchedEffect(pendingDeepLink.value) {
                    val link = pendingDeepLink.value ?: return@LaunchedEffect
                    handleDeepLink(navController, link)
                    pendingDeepLink.value = null
                }

                // Bienvenida única (idioma, notificaciones y apoyo): se
                // muestra mientras quede algún paso sin responder. Se conserva
                // al recrearse la actividad para que el cambio de idioma no
                // deje ver la pestaña inicial un instante.
                var welcomeVisible by rememberSaveable { mutableStateOf(false) }
                var welcomeChecked by rememberSaveable { mutableStateOf(false) }
                val supportVisible by app.premium.supportVisible.collectAsState()

                LaunchedEffect(Unit) {
                    // Migración: si el usuario ya tiene push activado, marcar su
                    // onboarding como completado (compatibilidad 1.x). El paso de
                    // offline se retiró en 4.0 (vive solo en Ajustes).
                    val pushEnabled = app.preferences.pushEnabled.first()
                    if (pushEnabled) app.preferences.setNotifOnboardingDone(true)

                    // Migración 2.1: usuarios que ya tenían inglés activado en
                    // 2.0 (Premium) no necesitan ver el anuncio one-shot — su
                    // elección está clara. Marcamos el flag silenciosamente.
                    val currentLocale = app.preferences.snapshotAppLocale()
                    val languageDone = app.preferences.snapshotLanguageAnnouncementDone()
                    if (!languageDone && currentLocale == LocalePreference.ENGLISH) {
                        app.preferences.setLanguageAnnouncementDone(true)
                    }

                    welcomeVisible = welcomePending(app)
                    welcomeChecked = true
                }

                Box(modifier = Modifier.fillMaxSize()) {
                    // El fondo ocupa toda la ventana. Solo el contenido interactivo
                    // consume barras, cámara y teclado, una vez para todas las rutas
                    // y el onboarding. Los diálogos tienen su propia ventana.
                    Surface(
                        modifier = Modifier.fillMaxSize(),
                        color = MaterialTheme.colorScheme.background,
                    ) {
                        Box(modifier = Modifier.fillMaxSize().safeDrawingPadding()) {
                            AppNavHost(navController = navController)

                            AnimatedVisibility(
                                visible = welcomeVisible,
                                enter = EnterTransition.None,
                                exit = fadeOut(tween(600)),
                            ) {
                                WelcomeOnboardingScreen(
                                    active = !showSplash,
                                    onFinish = { welcomeVisible = false },
                                )
                            }
                        }
                    }

                    if (showSplash) {
                        SplashOverlay(
                            iconSizePx = splashIconPx.intValue,
                            dismissing = splashDismissing,
                            onDismissed = {
                                showSplash = false
                                splashDismissing = false
                            },
                        )
                    }

                    if (supportVisible) {
                        SupportSheet(onDismiss = { app.premium.dismissSupport() })
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        newIntentFlow.tryEmit(intent)
    }

    /**
     * Llamado por el sistema cuando cambia la configuración (incluido el locale).
     * Actualiza `LocaleHolder.current` para que `DateFormatting` y `RaceDay`
     * emitan los textos correctos sin necesidad de reiniciar el proceso.
     */
    override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
        super.onConfigurationChanged(newConfig)
        val newLocale = newConfig.locales.get(0) ?: java.util.Locale.getDefault()
        LocaleHolder.current = newLocale
    }

    override fun onStart() {
        super.onStart()
        val app = application as CalendarioCiclismoApp
        lifecycleScope.launch {
            // Sincronizar baja si el permiso fue revocado en ajustes del SO
            app.pushManager.syncPermissionState(this@MainActivity)

            // Refrescar el widget si lleva más de 30 min sin actualizarse
            val lastRefreshMs = app.preferences.snapshotLastWidgetRefreshAt()
            if (System.currentTimeMillis() - lastRefreshMs > 30 * 60 * 1000L) {
                TodayWidgetScheduler.refreshNow(this@MainActivity)
            }
        }
    }

    /**
     * Parsea el Intent para extraer un DeepLink. Soporta:
     *   - Extra `EXTRA_DEEP_LINK` (enviado por FCM service)
     *   - Scheme custom `calendariociclismo://` (widget "Hoy en el ciclismo")
     *   - Android App Links HTTPS de la web (portada, Calendario, competición y
     *     jornada por slug, ciclocross). Rutas en `DeepLink.fromUri`.
     */
    private fun parseIntent(intent: Intent?): DeepLink? {
        if (intent == null) return null
        intent.getStringExtra(EXTRA_DEEP_LINK)?.let { raw ->
            return DeepLink.parse(raw)
        }
        return DeepLink.fromUri(intent.data)
    }

    private suspend fun handleDeepLink(
        navController: androidx.navigation.NavController,
        link: DeepLink,
    ) {
        when (link) {
            is DeepLink.Race -> navController.navigate(Routes.race(link.id))
            is DeepLink.Stage -> navController.navigate(Routes.stage(link.id, section = link.anchor))
            is DeepLink.CxRace -> navController.navigate(Routes.cxRace(link.id, link.anchor))
            is DeepLink.CxRaceSlug -> {
                val app = application as CalendarioCiclismoApp
                lifecycleScope.launch {
                    val id = runCatching { app.cxRepository.raceIdForSlug(link.slug) }.getOrNull()
                    navController.navigate(id?.let { Routes.cxRace(it, link.anchor) } ?: Routes.CYCLOCROSS) {
                        launchSingleTop = true
                    }
                }
            }
            // Página de serie web (/ciclocross/torneos/<slug>/): el slug se
            // resuelve a torneo en Supabase. Sin resolución, caer a la pestaña CX.
            is DeepLink.CxTournamentSlug -> {
                val app = application as CalendarioCiclismoApp
                lifecycleScope.launch {
                    val tournament = runCatching { app.cxRepository.tournamentForSlug(link.slug) }.getOrNull()
                    val route = tournament?.let {
                        Routes.cxTournament(it.id, it.seasonKey ?: CyclocrossLogic.season(java.time.LocalDate.now()),
                            LocaleHolder.t(it.name, it.nameEn ?: it.name), it.logoUrl)
                    } ?: Routes.CYCLOCROSS
                    navController.navigate(route) { launchSingleTop = true }
                }
            }
            // App Link HTTPS (`/competicion/<slug>/`, `/jornada/<slug>/` y sus
            // equivalentes `/en/race/`, `/en/stage/` con `slugEn`): el segmento
            // es un SLUG, no un id de Room. La resolución slug → id va
            // a Supabase (suspende), así que se ejecuta en `lifecycleScope` —NO
            // en el LaunchedEffect que invoca esto, porque ese se cancela en
            // cuanto se limpia `pendingDeepLink` y abortaría la query a medias.
            // Si el slug no existe, caer a la pestaña inicial.
            is DeepLink.RaceSlug -> resolveSlugAndNavigate(navController) {
                raceIdForSlug(link.slug, link.english)?.let { Routes.race(it) }
            }
            is DeepLink.StageSlug -> resolveSlugAndNavigate(navController) {
                raceDayIdForSlug(link.slug, link.english)?.let { Routes.stage(it, section = link.anchor) }
            }
            is DeepLink.Startlist -> navController.navigate(Routes.startlist(link.id))
            is DeepLink.StartOrder -> navController.navigate(Routes.startOrder(link.id))
            is DeepLink.Profile -> navController.navigate(Routes.elevationProfile(link.id))
            // Como iOS: Fichajes (fuera de la barra desde la 5.6, sobre Hoy) y,
            // en él, el equipo, que Fichajes empuja como ruta.
            is DeepLink.Team -> {
                TransfersDeepLink.open(link.id)
                openTransfers(navController)
            }
            is DeepLink.Results -> navController.navigate(Routes.results(link.raceId, link.stage, suffix = link.suffix))
            // Equipos y Corredores (6.0): en la pestaña Equipos. El slug web se
            // resuelve con el directorio guardado (o recién leído); sin
            // resolución, la portada Equipos.
            is DeepLink.Teams -> openTeams(navController, null)
            is DeepLink.TeamPage -> {
                val app = application as CalendarioCiclismoApp
                lifecycleScope.launch {
                    val directory = runCatching { app.teamsRepository.loadDirectory() }.getOrNull()
                    val resolved = when {
                        directory == null -> link.id
                        directory.teams.any { it.teamId == link.id } -> link.id
                        else -> app.teamsRepository.teamIdForSlug(directory, link.id) ?: link.id
                    }
                    openTeams(navController, Routes.team(resolved))
                }
            }
            is DeepLink.Rider -> openTeams(navController, Routes.rider(link.id))
            is DeepLink.CxRider -> navController.navigate(Routes.cxRider(link.id))
            is DeepLink.TeamSlug -> {
                val app = application as CalendarioCiclismoApp
                lifecycleScope.launch {
                    val directory = runCatching { app.teamsRepository.loadDirectory() }.getOrNull()
                    val teamId = directory?.let { app.teamsRepository.teamIdForSlug(it, link.slug) }
                    openTeams(navController, teamId?.let(Routes::team))
                }
            }
            is DeepLink.Upcoming -> {
                HomeDeepLink.open(
                    road = when (link.discipline) {
                        "road" -> true
                        "cx" -> false
                        else -> null
                    },
                )
                navController.navigate(Routes.UPCOMING) {
                    launchSingleTop = true
                    popUpTo(navController.graph.findStartDestination().id)
                }
            }
            is DeepLink.Tab -> {
                // Las antiguas pestañas Mes/Temporada viven ahora dentro de
                // Calendario: el link fija primero la subvista (DataStore) y
                // navega después, para que CalendarScreen ya la lea actualizada.
                // Calendario ya no es pestaña (6.0): se abre sobre Hoy, con retorno.
                val app = application as CalendarioCiclismoApp
                val route = when (link.name) {
                    "today" -> {
                        HomeDeepLink.open(road = true)
                        homeRoute()
                    }
                    "results" -> Routes.RESULTS_FEED
                    "videos" -> Routes.VIDEOS
                    "calendar" -> {
                        openCalendar(navController)
                        return
                    }
                    "cyclocross" -> {
                        HomeDeepLink.open(road = false)
                        Routes.CYCLOCROSS
                    }
                    "month" -> {
                        app.preferences.setCalendarSubview("month")
                        openCalendar(navController)
                        return
                    }
                    "season" -> {
                        app.preferences.setCalendarSubview("season")
                        openCalendar(navController)
                        return
                    }
                    // Mercado de fichajes (4.0), fuera de la barra desde la 5.6.
                    // "search" ya no existe: pushes/links antiguos caen a Hoy.
                    "transfers" -> {
                        openTransfers(navController)
                        return
                    }
                    "search" -> homeRoute()
                    "notifications", "subscribe" -> Routes.SETTINGS
                    else -> return
                }
                navController.navigate(route) {
                    launchSingleTop = true
                    popUpTo(navController.graph.findStartDestination().id)
                }
            }
        }
    }

    /**
     * Resuelve un deep-link por slug (App Link HTTPS) a una ruta de navegación
     * y navega. Corre en `lifecycleScope` (ligado a la Activity, no a la
     * composición) para que la query a Supabase no se cancele cuando el
     * `LaunchedEffect` que originó el deep-link se recompone/olvida. Si el slug
     * no resuelve a una ruta, cae a la pestaña inicial en vez de un error muerto.
     */
    private fun resolveSlugAndNavigate(
        navController: androidx.navigation.NavController,
        resolve: suspend CalendarRepository.() -> String?,
    ) {
        val app = application as CalendarioCiclismoApp
        lifecycleScope.launch {
            val route = runCatching { app.repository.resolve() }.getOrNull()
            if (route != null) {
                navController.navigate(route)
            } else {
                navController.navigate(homeRoute()) {
                    launchSingleTop = true
                    popUpTo(navController.graph.findStartDestination().id)
                }
            }
        }
    }

    /** Pestaña Hoy (agenda de Ciclocross y Hoy de carretera). */
    private fun homeRoute(): String = Routes.HOME

    /** Fichajes sobre la pestaña Hoy, con retorno: ya no es una pestaña. */
    private fun openTransfers(navController: androidx.navigation.NavController) {
        navController.navigate(Routes.HOME) {
            launchSingleTop = true
            popUpTo(navController.graph.findStartDestination().id)
        }
        navController.navigate(Routes.TRANSFERS_HIGHLIGHT) { launchSingleTop = true }
    }

    /** Calendario sobre la pestaña Hoy, con retorno: ya no es una pestaña (6.0). */
    private fun openCalendar(navController: androidx.navigation.NavController) {
        navController.navigate(Routes.HOME) {
            launchSingleTop = true
            popUpTo(navController.graph.findStartDestination().id)
        }
        navController.navigate(Routes.calendar()) { launchSingleTop = true }
    }

    /** Pestaña Equipos (6.0) y, encima, [detail] (ficha de equipo o de corredor). */
    private fun openTeams(navController: androidx.navigation.NavController, detail: String?) {
        navController.navigate(Routes.TEAMS) {
            launchSingleTop = true
            popUpTo(navController.graph.findStartDestination().id)
        }
        if (detail != null) navController.navigate(detail)
    }

    companion object {
        const val EXTRA_DEEP_LINK = "cc_deep_link"
    }
}

/**
 * `true` si queda algún paso de la bienvenida sin responder: idioma,
 * notificaciones o apoyo. El paso de modo sin conexión se retiró en 4.0; la
 * función sigue en Ajustes.
 */
private suspend fun welcomePending(app: CalendarioCiclismoApp): Boolean =
    !app.preferences.languageAnnouncementDone.first() ||
        !app.preferences.notifOnboardingDone.first() ||
        !app.preferences.supportIntroV43Done.first()
