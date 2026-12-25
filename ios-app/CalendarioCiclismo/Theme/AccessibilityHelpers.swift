import SwiftUI
import UIKit

// MARK: - Accessibility helpers for the cycling calendar app

/// Provides accessible country names from ISO 3166-1 alpha-2 codes.
enum AccessibilityCountryNames {
    static func name(for code: String?) -> String? {
        guard let code = code?.uppercased().prefix(2), code.count == 2 else { return nil }
        let locale = Locale(identifier: LocaleService.isEnglish ? "en_GB" : "es_ES")
        return locale.localizedString(forRegionCode: String(code))
    }
}

/// Provides accessible descriptions for stage types.
enum AccessibilityStageType {
    static func description(primary: String?, secondary: String?) -> String? {
        guard let primary, !primary.isEmpty else { return nil }
        let label = RaceLogic.resolveTypeLabel(primary: primary, secondary: secondary)
        return "\(LocaleService.t("Tipo de etapa", "Stage type")): \(label)"
    }
}

/// Provides accessible descriptions for TV status.
enum AccessibilityTVStatus {
    static func description(tvStatus: String?, broadcasts: [Broadcast]) -> String? {
        if let first = broadcasts.first(where: { $0.startTimeUtc != nil }),
           let time = first.startTimeLocal {
            return LocaleService.t("Televisión a las \(time)", "TV at \(time)")
        }
        if !broadcasts.isEmpty { return LocaleService.t("Televisada", "Televised") }

        switch tvStatus {
        case "confirmed": return LocaleService.t("Televisada", "Televised")
        case "pending": return LocaleService.t("Televisión por confirmar", "TV to be confirmed")
        case "none": return LocaleService.t("Sin televisión", "No TV")
        case "unavailable_es": return LocaleService.t("No disponible en España", "Not available in Spain")
        default: return nil
        }
    }
}

/// Provides accessible descriptions for UCI categories.
enum AccessibilityCategoryLabel {
    static func description(for category: String?) -> String? {
        guard let cat = category, !cat.isEmpty else { return nil }
        let descriptions: [String: String] = [
            "WC": LocaleService.t("Campeonato del Mundo", "World Championships"),
            "CC": LocaleService.t("Campeonato Continental", "Continental Championships"),
            "CN": LocaleService.t("Campeonato Nacional", "National Championships"),
            "JO": LocaleService.t("Juegos Olímpicos", "Olympic Games"),
            "JC": LocaleService.t("Juegos continentales", "Continental Games"),
            "JR": LocaleService.t("Juegos regionales", "Regional Games"),
            "1.UWT": "UCI WorldTour 1.UWT",
            "2.UWT": "UCI WorldTour 2.UWT",
            "1.WWT": LocaleService.t("UCI WorldTour femenino 1.WWT", "UCI Women's WorldTour 1.WWT"),
            "2.WWT": LocaleService.t("UCI WorldTour femenino 2.WWT", "UCI Women's WorldTour 2.WWT"),
            "1.Pro": "UCI ProSeries 1.Pro",
            "2.Pro": "UCI ProSeries 2.Pro",
            "1.2U": LocaleService.t("1.2 sub23", "1.2 U23"),
            "2.2U": LocaleService.t("2.2 sub23", "2.2 U23"),
        ]
        return "\(LocaleService.t("Categoría", "Category")) \(descriptions[cat] ?? cat)"
    }
}

// MARK: - Accessible race card description builder

enum AccessibilityRaceDescription {
    /// Builds a comprehensive VoiceOver description for a race card.
    static func raceCardLabel(item: EnrichedRaceDay, isWaitingForResults: Bool = false) -> String {
        var parts: [String] = []

        if let race = item.race {
            parts.append(race.name)

            if race.isCancelled {
                parts.append(LocaleService.t("cancelada", "cancelled"))
            }

            // El override de país de la jornada vence al hideFlag de la carrera:
            // si la jornada fija un país propio, ese nombre se lee en VoiceOver.
            let effectiveCountryCode = item.raceDay.countryCode ?? race.countryCode
            let showCountry = race.hideFlag != true || item.raceDay.countryCode != nil
            if showCountry, let country = AccessibilityCountryNames.name(for: effectiveCountryCode) {
                parts.append(country)
            }

            if let catDesc = AccessibilityCategoryLabel.description(for: race.uciCategory) {
                parts.append(catDesc)
            }
        }

        let rd = item.raceDay
        if !rd.stageLabel.isEmpty {
            parts.append(rd.stageLabel)
        }

        if let route = rd.routeDescription {
            parts.append("\(LocaleService.t("recorrido", "route")) \(route)")
        }

        if let dist = rd.distanceFormatted {
            parts.append(dist)
        }

        if let typeDesc = AccessibilityStageType.description(primary: rd.primaryType, secondary: rd.secondaryType) {
            parts.append(typeDesc)
        }

        if let tvDesc = AccessibilityTVStatus.description(tvStatus: rd.tvStatus, broadcasts: item.broadcasts) {
            parts.append(tvDesc)
        }

        // Día entre paréntesis cuando la hora cae en otra fecha que la jornada.
        let withDay = { (iso: String, time: String) -> String in
            DateFormatting.otherDayLabel(iso, dateKey: rd.dateKey).map { "\(time) (\($0))" } ?? time
        }
        if let startTime = rd.neutralStartTimeUtc,
           let startStr = DateFormatting.formatTimeLocal(startTime) {
            parts.append(LocaleService.t("salida a las", "start at") + " " + withDay(startTime, startStr))
            if let finishTime = rd.estimatedFinishTimeUtc,
               let finishStr = DateFormatting.formatTimeLocal(finishTime) {
                parts.append(LocaleService.t("meta estimada a las", "estimated finish at") + " " + withDay(finishTime, finishStr))
            }
        } else if let finishTime = rd.estimatedFinishTimeUtc,
                  let finishStr = DateFormatting.formatTimeLocal(finishTime) {
            parts.append(LocaleService.t("meta estimada a las", "estimated finish at") + " " + withDay(finishTime, finishStr))
        }

        if item.isPlaceholder {
            parts.append(LocaleService.t("sin información detallada", "no detailed information"))
        }

        if isWaitingForResults {
            parts.append(LocaleService.t("esperando resultados", "awaiting results"))
        }

        return parts.joined(separator: ", ")
    }

    /// Builds a VoiceOver description for a season race row.
    static func seasonRaceLabel(race: Race) -> String {
        var parts: [String] = []

        parts.append(race.name)

        if race.isCancelled {
            parts.append(LocaleService.t("cancelada", "cancelled"))
        }

        if let country = AccessibilityCountryNames.name(for: race.countryCode), race.hideFlag != true {
            parts.append(country)
        }

        if let catDesc = AccessibilityCategoryLabel.description(for: race.uciCategory) {
            parts.append(catDesc)
        }

        let dateRange = DateFormatting.formatDateRange(start: race.startDate, end: race.endDate)
        if !dateRange.isEmpty {
            parts.append(dateRange)
        }

        if race.isStageRace {
            parts.append(LocaleService.t("carrera por etapas", "stage race"))
        }

        return parts.joined(separator: ", ")
    }

    /// Builds a VoiceOver description for a stage row.
    static func stageRowLabel(item: EnrichedRaceDay) -> String {
        let rd = item.raceDay

        if rd.isRestDay {
            return "\(LocaleService.t("Jornada de descanso", "Rest day")), \(DateFormatting.formatDateShort(rd.dateKey))"
        }

        if rd.isCancelledDay {
            return "\(LocaleService.t("Etapa cancelada", "Stage cancelled")), \(rd.stageLabel), \(DateFormatting.formatDateShort(rd.dateKey))"
        }

        var parts: [String] = []

        if !rd.stageLabel.isEmpty {
            parts.append(rd.stageLabel)
        }

        parts.append(DateFormatting.formatDateShort(rd.dateKey))

        if let route = rd.routeDescription {
            parts.append(route)
        }

        if let typeDesc = AccessibilityStageType.description(primary: rd.primaryType, secondary: rd.secondaryType) {
            parts.append(typeDesc)
        }

        if let dist = rd.distanceFormatted {
            parts.append(dist)
        }

        if let tvDesc = AccessibilityTVStatus.description(tvStatus: rd.tvStatus, broadcasts: item.broadcasts) {
            parts.append(tvDesc)
        }

        return parts.joined(separator: ", ")
    }
}

// MARK: - Navegación para acciones de accesibilidad

private struct StackNavigateKey: EnvironmentKey {
    static let defaultValue: StackNavigate? = nil
}

/// Empuja un destino en la pila de navegación vigente. Las tarjetas con
/// enlaces anidados lo usan para ofrecerlos como acciones de VoiceOver.
struct StackNavigate: Sendable {
    let push: @MainActor @Sendable (any Hashable & Sendable) -> Void
}

extension EnvironmentValues {
    var stackNavigate: StackNavigate? {
        get { self[StackNavigateKey.self] }
        set { self[StackNavigateKey.self] = newValue }
    }
}

// MARK: - Recorte horizontal

/// Recorta solo a izquierda y derecha: la animación de cambio de día no
/// asoma por los lados y la lista sigue pasando por detrás de la barra de
/// pestañas flotante y de la cabecera.
struct HorizontalClipShape: Shape {
    func path(in rect: CGRect) -> Path {
        Path(rect.insetBy(dx: 0, dy: -10_000))
    }
}

// MARK: - Zona táctil mínima

extension View {
    /// Amplía la zona táctil hasta 44 × 44 pt sin mover el diseño: el relleno
    /// se añade para la forma de toque y se descuenta después.
    func minimumHitArea(_ current: CGSize, minimum: CGFloat = 44) -> some View {
        let h = max(0, (minimum - current.width) / 2)
        let v = max(0, (minimum - current.height) / 2)
        return padding(.horizontal, h)
            .padding(.vertical, v)
            .contentShape(Rectangle())
            .padding(.horizontal, -h)
            .padding(.vertical, -v)
    }
}

// MARK: - VoiceOver announcements

enum AccessibilityAnnouncement {
    /// Posts a VoiceOver announcement after a brief delay to let the UI settle.
    static func announce(_ message: String) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
            UIAccessibility.post(notification: .announcement, argument: message)
        }
    }

    /// Notifies VoiceOver that the screen layout has changed significantly.
    static func screenChanged(focusElement: sending Any? = nil) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
            UIAccessibility.post(notification: .screenChanged, argument: focusElement)
        }
    }

    /// Notifies VoiceOver that the layout has changed (e.g. content loaded).
    static func layoutChanged(focusElement: sending Any? = nil) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
            UIAccessibility.post(notification: .layoutChanged, argument: focusElement)
        }
    }
}

// MARK: - High contrast badge helper

extension AppTheme {
    /// Returns badge colors adjusted for high contrast when the accessibility setting is enabled.
    static func highContrastBadgeColor(background: Color, foreground: Color, highContrast: Bool) -> BadgeColor {
        if highContrast {
            return BadgeColor(background: foreground.opacity(0.25), foreground: foreground)
        }
        return BadgeColor(background: background, foreground: foreground)
    }
}

// MARK: - Accessibility identifiers

enum AccessibilityID {
    // Tabs (apps 6.0: Hoy · Próximas · Resultados · Equipos · Vídeos)
    static let tabToday = "tab_today"
    static let tabUpcoming = "tab_upcoming"
    static let tabResults = "tab_results"
    static let tabCyclocross = "tab_cyclocross"
    static let tabTeams = "tab_teams"
    static let tabVideos = "tab_videos"
    static let videosDisciplinePicker = "videos_discipline_picker"
    /// Fecha de Hoy y de Próximas que abre Calendario (6.0: fuera de la barra).
    static let openCalendarButton = "open_calendar_button"

    // Settings
    static let settingsButton = "settings_button"
    static let searchButton = "search_button"
    static let searchField = "search_field"
    static let searchResults = "search_results"

    // TodayView
    static let dateBar = "date_bar"
    static let categoryFilters = "category_filters"
    static let sortMenu = "sort_menu"
    static let raceList = "race_list"
    static let previousDayButton = "previous_day"
    static let nextDayButton = "next_day"
    static let todayButton = "today_button"

    // MonthView
    static let monthNavPrevious = "month_nav_previous"
    static let monthNavNext = "month_nav_next"
    static let monthTitle = "month_title"
    static let monthScheduleList = "month_schedule_list"

    // SeasonView
    static let seasonTitle = "season_title"
    static let yearPicker = "year_picker"
    static let countryPicker = "country_picker"

    // StageDetailView
    static let stageHeader = "stage_header"
    static let timeSection = "time_section"
    static let timetableToggle = "timetable_toggle"
    static let broadcastSection = "broadcast_section"
    static let stageVideosSection = "stage_videos_section"
    static let assetSection = "asset_section"

    // SettingsView
    static func feedCard(_ id: String) -> String { "feed_card_\(id)" }
    static let notificationsHeader = "notifications_header"
    static let notificationsToggle = "notifications_toggle"
    static let notificationsDeniedWarning = "notifications_denied_warning"
    static func notificationsInfoCard(_ id: String) -> String { "notifications_info_\(id)" }

    // WelcomeOnboardingView — paso de notificaciones
    static let onboardingEnableButton = "onboarding_enable_notifications"
    static let onboardingSkipButton = "onboarding_skip_notifications"

    // SettingsView — Offline
    static let offlineToggle = "offline_toggle"
    static let offlineSyncButton = "offline_sync_button"

    // SettingsView — Experiencia
    static let hapticsToggle = "haptics_toggle"

    // Shared
    static func raceCard(_ id: String) -> String { "race_card_\(id)" }
    static func stageRow(_ id: String) -> String { "stage_row_\(id)" }
    static func monthDay(_ day: Int) -> String { "month_day_\(day)" }
    static func filterButton(_ filter: String) -> String { "filter_\(filter)" }
}
