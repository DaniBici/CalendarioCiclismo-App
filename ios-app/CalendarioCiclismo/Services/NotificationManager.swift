import Foundation
import UserNotifications
import UIKit

/// Gestiona el registro y estado de las notificaciones push.
@MainActor
@Observable
final class NotificationManager: NSObject {
    static let shared = NotificationManager()

    /// Estado actual del permiso de notificaciones.
    var authorizationStatus: UNAuthorizationStatus = .notDetermined

    /// Indica si el usuario ha completado el onboarding de notificaciones.
    var hasCompletedOnboarding: Bool {
        get { UserDefaults.standard.bool(forKey: "push_onboarding_completed") }
        set { UserDefaults.standard.set(newValue, forKey: "push_onboarding_completed") }
    }

    /// Indica si las notificaciones están activas (permiso concedido + suscrito).
    var isSubscribed: Bool {
        get { UserDefaults.standard.bool(forKey: "push_subscribed") }
        set { UserDefaults.standard.set(newValue, forKey: "push_subscribed") }
    }

    /// Token del dispositivo (hex string).
    private(set) var deviceToken: String? {
        get { UserDefaults.standard.string(forKey: "push_device_token") }
        set { UserDefaults.standard.set(newValue, forKey: "push_device_token") }
    }

    /// Deep link recibido de una notificación para navegación.
    var pendingDeepLink: DeepLink?

    /// Falso mientras está la pantalla de arranque: `ContentView` retiene el
    /// enlace hasta que se retira. Una ficha que entra en la pila mientras se
    /// retira el arranque (la ventana cambia de tema) se queda sin título en
    /// la barra.
    var deepLinksReady = false

    /// Temporada pedida por el cintillo; `SeasonView` la aplica y la limpia.
    var pendingSeasonYear: Int?

    /// Tipos de deep link que puede recibir la app.
    enum DeepLink: Equatable {
        case tab(Int)          // Hoy, Resultados, Fichajes, CX y Calendario
        case upcoming(HomeDiscipline?) // Próximas (disciplina opcional para enlaces y capturas)
        case race(String)      // raceId
        case stage(String)     // raceDayId
        case stageVideos(String) // raceDayId → jornada desplazada a su panel Vídeos (`#videos`)
        case startlist(String) // raceId → vista de inscritos
        case startOrder(String) // raceDayId → orden de salida
        case profile(String)    // raceDayId → perfil de elevación de la jornada
        case routeMap(String)   // raceDayId → mapa del recorrido de la jornada
        case team(String)       // teamId → ficha del equipo en Mercado de Fichajes
        case season(Int)        // año → Calendario en Temporada (cintillo)
        case cxRace(String, anchor: String?)
        case cxRaceSlug(String, anchor: String?)
        // Página de serie web: /ciclocross/torneos/<slug>/ y /en/cyclocross/series/<slug>.
        case cxTournamentSlug(String)
        // Enlace universal de carretera: /competicion/<slug>/ y /jornada/<slug>/ (`slug`)
        // o /en/race/<slug>/ y /en/stage/<slug>/ (`slugEn`).
        case raceSlug(String, english: Bool)
        case stageSlug(String, english: Bool, videos: Bool = false)
        /// Resultados nativos de una jornada (copa del widget): etapa nil = final
        /// o última clasificación; sufijo A/B de doble sector.
        case results(raceId: String, stageNumber: Int?, stageSuffix: String?)
        /// Equipos y corredores (6.0): portada, equipo por slug del mercado
        /// (`/equipos/<slug>/`) y ficha de corredor por id (`/corredores/<id>/`).
        case teams
        case teamSlug(String)
        case rider(String)
        case cxRider(String)

        /// Parsea un string de deep link recibido de la notificación.
        static func parse(_ value: String) -> DeepLink? {
            if value.hasPrefix("cxRace/") {
                let parts = value.dropFirst(7).split(separator: "#", omittingEmptySubsequences: false)
                guard parts.count <= 2, let id = parts.first, validCxId(String(id)),
                      parts.count == 1 || validCxAnchor(String(parts[1])) else { return nil }
                return .cxRace(String(id), anchor: parts.count == 2 ? String(parts[1]) : nil)
            }
            // "results/{raceId}/{etapa|final}{sufijo}" → resultados nativos.
            if value.hasPrefix("results/") {
                let parts = value.dropFirst(8).split(separator: "/", omittingEmptySubsequences: false).map(String.init)
                guard parts.count == 2, !parts[0].isEmpty else { return nil }
                if parts[1] == "final" { return .results(raceId: parts[0], stageNumber: nil, stageSuffix: nil) }
                guard let match = parts[1].wholeMatch(of: /(\d+)([A-Z]?)/), let number = Int(match.1) else { return nil }
                return .results(raceId: parts[0], stageNumber: number,
                                stageSuffix: match.2.isEmpty ? nil : String(match.2))
            }
            // Formato: "race/{id}", "stage/{id}", "startlist/{id}",
            // "startOrder/{id}", "perfil/{id}", "team/{id}" o nombre de pestaña.
            if value.hasPrefix("race/") {
                let id = String(value.dropFirst(5))
                return id.isEmpty ? nil : .race(id)
            }
            if value.hasPrefix("stage/") {
                let parts = value.dropFirst(6).split(separator: "#", maxSplits: 1, omittingEmptySubsequences: false)
                let id = String(parts.first ?? "")
                guard !id.isEmpty else { return nil }
                if parts.count == 2 { return parts[1] == "videos" ? .stageVideos(id) : nil }
                return .stage(id)
            }
            if value.hasPrefix("startlist/") {
                let id = String(value.dropFirst(10))
                return id.isEmpty ? nil : .startlist(id)
            }
            if value.hasPrefix("startOrder/") {
                let id = String(value.dropFirst(11))
                return id.isEmpty ? nil : .startOrder(id)
            }
            // "perfil/" apunta al perfil de elevación de una JORNADA (por
            // raceDayId), no a una ficha de corredor (esa solo existe en web).
            if value.hasPrefix("perfil/") {
                let id = String(value.dropFirst(7))
                return id.isEmpty ? nil : .profile(id)
            }
            // "mapa/" apunta al mapa del recorrido de una JORNADA (por raceDayId).
            if value.hasPrefix("mapa/") {
                let id = String(value.dropFirst(5))
                return id.isEmpty ? nil : .routeMap(id)
            }
            if value.hasPrefix("team/") {
                let id = String(value.dropFirst(5))
                return id.isEmpty ? nil : .team(id)
            }
            if value == "teams" { return .teams }
            if value.hasPrefix("teams/") {
                let slug = String(value.dropFirst(6))
                return validWebSlug(slug) ? .teamSlug(slug) : nil
            }
            if value.hasPrefix("rider/") {
                let id = String(value.dropFirst(6))
                return validWebSlug(id) ? .rider(id) : nil
            }
            if value.hasPrefix("cxRider/") {
                let id = String(value.dropFirst(8))
                return validCxId(id) ? .cxRider(id) : nil
            }
            if value == "upcoming" { return .upcoming(nil) }
            if value == "upcoming/cx" || value == "upcoming/cyclocross" { return .upcoming(.cyclocross) }
            if value == "upcoming/road" { return .upcoming(.road) }
            // Valores fijos de pestaña (`RoadTodayAvailability`): Hoy y
            // Ciclocross comparten la pestaña Hoy; Vídeos (5.2) es el 7.
            let tabMap: [String: Int] = [
                "today": 0, "results": 1, "transfers": 2, "cyclocross": 3,
                "month": 4, "season": 4, "calendar": 4, "search": 0,
                "subscribe": 5, "notifications": 6, "videos": 7
            ]
            if let tabIndex = tabMap[value] {
                return .tab(tabIndex)
            }
            return nil
        }

        /// Parsea una URL con scheme `calendariociclismo://`.
        ///
        /// Formas aceptadas:
        ///   - `calendariociclismo://race/{id}`       → `.race(id)`
        ///   - `calendariociclismo://stage/{id}`      → `.stage(id)`
        ///   - `calendariociclismo://startlist/{id}`  → `.startlist(id)`
        ///   - `calendariociclismo://startOrder/{id}` → `.startOrder(id)`
        ///   - `calendariociclismo://perfil/{id}`     → `.profile(id)`
        ///   - `calendariociclismo://mapa/{id}`       → `.routeMap(id)`
        ///   - `calendariociclismo://team/{id}`       → `.team(id)`
        ///   - `calendariociclismo://teams[/{slug}]`  → `.teams` / `.teamSlug(slug)`
        ///   - `calendariociclismo://rider/{id}`      → `.rider(id)`
        ///   - `calendariociclismo://results/{raceId}/{etapa}` → `.results(...)`
        ///   - `calendariociclismo://tab/{name}`      → `.tab(index)`
        ///   - `calendariociclismo://{tabName}`       → `.tab(index)` (forma corta)
        ///   - `https://calendariociclismo.app/...` (y `www.`): enlaces universales,
        ///     con las rutas de `/.well-known/apple-app-site-association`.
        ///
        /// Se reconstruye la forma que espera `parse(_:)` para reutilizar el
        /// parser existente y mantener una única fuente de verdad.
        static func fromURL(_ url: URL) -> DeepLink? {
            if url.scheme == "https" { return fromWebURL(url) }
            guard url.scheme == "calendariociclismo" else { return nil }
            // `URL.host` es el primer segmento tras `://`; el resto va en
            // `pathComponents` (el primero es siempre "/").
            guard let host = url.host, !host.isEmpty else { return nil }
            let extraSegments = url.pathComponents.filter { $0 != "/" }

            if host == "cxRace" || host == "cxrace" {
                guard url.user == nil, url.password == nil, url.port == nil,
                      extraSegments.count == 1 else { return nil }
                return parse("cxRace/" + extraSegments[0] + (url.fragment.map { "#" + $0 } ?? ""))
            }
            if host == "race" || host == "stage" || host == "startlist"
                || host == "startOrder" || host == "perfil" || host == "mapa" || host == "team" || host == "rider" {
                guard let id = extraSegments.first, !id.isEmpty else { return nil }
                if host == "stage", url.fragment == "videos" { return parse("stage/\(id)#videos") }
                return parse("\(host)/\(id)")
            }
            if host == "teams" {
                guard extraSegments.count <= 1 else { return nil }
                return parse(extraSegments.first.map { "teams/\($0)" } ?? "teams")
            }
            if host == "results" {
                guard extraSegments.count == 2 else { return nil }
                return parse("results/" + extraSegments.joined(separator: "/"))
            }
            if host == "tab" {
                guard let name = extraSegments.first, !name.isEmpty else { return nil }
                if name == "upcoming", extraSegments.count >= 2 {
                    return parse("upcoming/\(extraSegments[1])")
                }
                return parse(name)
            }
            if host == "upcoming" {
                if let sub = extraSegments.first, !sub.isEmpty {
                    return parse("upcoming/\(sub)")
                }
                return parse("upcoming")
            }
            // Forma corta: calendariociclismo://today → "today"
            return parse(host)
        }
        private static func validCxId(_ value: String) -> Bool {
            value.range(of: "^[A-Za-z0-9_-]+$", options: .regularExpression) != nil
        }
        private static func validCxAnchor(_ value: String) -> Bool {
            ["general", "programme", "tv", "videos"].contains(value) || CyclocrossLogic.categories.contains(value) ||
                CyclocrossLogic.categories.contains { value == "general-" + $0 || value == "inscritos-" + $0 }
        }
        /// Anchor de la ficha CX para una sección de la web: `?view=programme|tv|
        /// videos|general` y las rutas `inscritos/` y `resultados/` (`startlist/`
        /// y `results/` en EN), con la categoría del fragmento.
        private static func cxWebAnchor(section: String?, fragment: String?) -> String? {
            let category = fragment.flatMap { CyclocrossLogic.categories.contains($0) ? $0 : nil }
            switch section {
            case "programme": return "programme"
            case "tv": return "tv"
            case "videos": return "videos"
            case "general": return category.map { "general-" + $0 } ?? "general"
            case "startlist": return "inscritos-" + (category ?? "ME")
            default: return fragment
            }
        }
        private static func validWebSlug(_ value: String) -> Bool {
            value.range(of: "^[a-z0-9]+(?:-[a-z0-9]+)*$", options: .regularExpression) != nil
        }
        /// Enlace universal: portada, Calendario (también las páginas antiguas de
        /// mes y temporada), competición y jornada por slug, y ciclocross. Las
        /// demás rutas no figuran en la asociación y las abre el navegador.
        private static func fromWebURL(_ url: URL) -> DeepLink? {
            guard let host = url.host?.lowercased(),
                  host == "calendariociclismo.app" || host == "www.calendariociclismo.app",
                  url.user == nil, url.password == nil, url.port == nil || url.port == 443 else { return nil }
            let segments = url.pathComponents.filter { $0 != "/" }
            let english = segments.first == "en"
            let path = english ? Array(segments.dropFirst()) : segments
            if path.isEmpty { return .upcoming(nil) }
            if path.count == 1 {
                if path[0] == (english ? "upcoming" : "proximas") { return .upcoming(nil) }
                if path[0] == (english ? "road" : "carretera") { return .upcoming(.road) }
                if path[0] == (english ? "today" : "hoy") { return parse("today") }
            }
            if path.count == 2, path[0] == (english ? "upcoming" : "proximas") {
                if path[1] == (english ? "cyclocross" : "ciclocross") { return .upcoming(.cyclocross) }
                if path[1] == (english ? "road" : "carretera") { return .upcoming(.road) }
            }
            if path.count == 2, path[0] == (english ? "today" : "hoy") {
                if path[1] == (english ? "cyclocross" : "ciclocross") { return parse("cyclocross") }
                if path[1] == (english ? "road" : "carretera") { return parse("today") }
            }
            if path.count == 1, path[0] == (english ? "calendar" : "calendario")
                || (!english && (path[0] == "mes.html" || path[0] == "temporada.html")) {
                return parse("calendar")
            }
            // Equipos y corredores: /equipos/, /equipos/<slug>/ y /corredores/<id>/
            // (/en/teams/ y /en/riders/ en inglés).
            if path.first == (english ? "teams" : "equipos") {
                if path.count == 1 { return .teams }
                if path.count == 2, validWebSlug(path[1]) { return .teamSlug(path[1]) }
                return nil
            }
            if path.count == 2, path[0] == (english ? "riders" : "corredores"), validWebSlug(path[1]) {
                return .rider(path[1])
            }
            if path.count == 2, validWebSlug(path[1]) {
                if path[0] == (english ? "race" : "competicion") { return .raceSlug(path[1], english: english) }
                if path[0] == (english ? "stage" : "jornada") { return .stageSlug(path[1], english: english, videos: url.fragment == "videos") }
            }
            return fromCxWebPath(path, english: english, url: url)
        }
        private static func fromCxWebPath(_ path: [String], english: Bool, url: URL) -> DeepLink? {
            guard path.first == (english ? "cyclocross" : "ciclocross") else { return nil }
            let rest = Array(path.dropFirst())
            if rest.isEmpty { return .tab(3) }
            // Ficha de corredor CX: /ciclocross/corredor/<id>/ y /en/cyclocross/rider/<id>/.
            if rest.count == 2, rest[0] == (english ? "rider" : "corredor"), validCxId(rest[1]) {
                return .cxRider(rest[1])
            }
            // Página de serie: torneos/ en ES, series/ en EN.
            if rest.count == 2, rest[0] == (english ? "series" : "torneos"), validWebSlug(rest[1]) {
                return .cxTournamentSlug(rest[1])
            }
            let section: String?
            switch rest.count {
            case 1: section = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "view" }?.value
            case 2 where rest[1] == (english ? "startlist" : "inscritos"): section = "startlist"
            case 2 where rest[1] == (english ? "results" : "resultados"): section = "results"
            default: return nil
            }
            let anchor = cxWebAnchor(section: section, fragment: url.fragment)
            guard validWebSlug(rest[0]), anchor == nil || validCxAnchor(anchor!) else { return nil }
            return .cxRaceSlug(rest[0], anchor: anchor)
        }
    }

    private override init() {
        super.init()
    }

    // MARK: - Public API

    /// Comprueba el estado actual del permiso sin pedirlo.
    func checkCurrentStatus() async {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        authorizationStatus = settings.authorizationStatus
    }

    /// Solicita permiso de notificaciones al usuario.
    @discardableResult
    func requestPermission() async -> Bool {
        do {
            let granted = try await UNUserNotificationCenter.current()
                .requestAuthorization(options: [.alert, .sound, .badge])
            await checkCurrentStatus()
            if granted {
                UIApplication.shared.registerForRemoteNotifications()
            }
            return granted
        } catch {
            await checkCurrentStatus()
            return false
        }
    }

    /// Registra el token del dispositivo en Supabase.
    func registerToken(_ tokenData: Data) async {
        let hex = tokenData.map { String(format: "%02x", $0) }.joined()
        deviceToken = hex
        guard isSubscribed else { return }
        await sendTokenToServer(hex, isActive: true)
    }

    /// Suscribirse a notificaciones: pide permiso y registra.
    func subscribe() async {
        let granted = await requestPermission()
        if granted {
            isSubscribed = true
            if let token = deviceToken {
                await sendTokenToServer(token, isActive: true)
            }
        }
    }

    /// Reenvía el token al servidor si el usuario está suscrito localmente.
    /// Cura suscripciones que pudieron fallar en releases previas (p. ej. el
    /// bug de RLS que rechazaba el upsert). Idempotente: si el token ya está
    /// registrado, el upsert no hace nada relevante.
    ///
    /// Doble camino para maximizar la recuperación:
    ///  1. Upsert directo con el token persistido en `UserDefaults` — cubre
    ///     el caso en el que APNs no reentregue el token en este arranque.
    ///  2. `registerForRemoteNotifications()` — fuerza a APNs a reentregar
    ///     el token vía el callback del AppDelegate, que vuelve a llamar a
    ///     `registerToken` y hace upsert. Cubre tokens rotados o perdidos.
    ///
    /// Si el permiso fue revocado en los ajustes del SO mientras la app
    /// estaba en segundo plano, sincroniza la baja con el servidor para
    /// evitar acumular tokens activos que nunca recibirán entregas.
    func healSubscriptionIfNeeded() async {
        guard isSubscribed else { return }
        await checkCurrentStatus()
        if authorizationStatus == .denied {
            await unsubscribe()
            return
        }
        if let token = deviceToken {
            await sendTokenToServer(token, isActive: true)
        }
        if authorizationStatus == .authorized || authorizationStatus == .provisional {
            UIApplication.shared.registerForRemoteNotifications()
        }
    }

    /// Desuscribirse: desactiva el token en el servidor.
    func unsubscribe() async {
        isSubscribed = false
        if let token = deviceToken {
            await sendTokenToServer(token, isActive: false)
        }
    }

    /// Elimina permanentemente todos los datos del usuario del servidor y del dispositivo.
    func deleteAllData() async -> Bool {
        var remoteOk = true
        if let token = deviceToken {
            do {
                try await SupabaseService.shared.deletePushToken(token)
            } catch {
                remoteOk = false
            }
        }
        isSubscribed = false
        deviceToken = nil
        hasCompletedOnboarding = false
        return remoteOk
    }

    /// Procesa una notificación recibida.
    func handleNotification(userInfo: [AnyHashable: Any]) {
        if let raw = userInfo["deepLink"] as? String,
           let link = DeepLink.parse(raw) {
            pendingDeepLink = link
        }
    }

    // MARK: - Private

    private func sendTokenToServer(_ token: String, isActive: Bool) async {
        do {
            let region = RegionService.shared.current.rawValue
            let countryGroup = RegionService.shared.effectiveCountryGroup()
            let language = LocaleService.shared.current.rawValue
            let categories = NotificationCategoryService.shared.enabledRaw
            let followedRaces  = RaceFollowService.shared.followedRacesForRpc
            let raceFilters    = RaceFollowService.shared.raceFiltersForRpc
            let followedStages = RaceFollowService.shared.followedStagesForRpc
            try await SupabaseService.shared.upsertPushToken(
                token,
                isActive: isActive,
                region: region,
                countryGroup: countryGroup,
                language: language,
                categories: categories,
                followedRaces: followedRaces,
                raceFilters: raceFilters,
                followedStages: followedStages,
                followedCxRaces: RaceFollowService.shared.followedCxRacesForRpc
            )
        } catch {
            #if DEBUG
            print("[NotificationManager] Error enviando token al servidor: \(error.localizedDescription)")
            #endif
        }
    }
}
