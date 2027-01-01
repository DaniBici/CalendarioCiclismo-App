import SwiftUI

/// Tarjeta de etapa dentro del detalle de carrera (vista de competición).
///
/// Misma "tarjeta canónica" (`CCCard`) que el cintillo "Hoy": el mini-perfil de
/// elevación se renderiza como franja a sangre (edge-to-edge) al fondo, con
/// relleno temporal cuando hay horas de salida/llegada (paridad con la web).
struct StageRowView: View {
    let item: EnrichedRaceDay
    let race: Race
    /// Llamada cuando el usuario pulsa el icono de resultados (trofeo). Nil = no
    /// mostrar. Se pasa solo cuando la etapa ya terminó (paridad con "Hoy").
    var onShowResults: (() -> Void)? = nil
    /// Llamada cuando el usuario pulsa el icono de Revive (TV). Nil = no mostrar.
    var onRevive: (() -> Void)? = nil
    /// Abre la jornada en su panel Vídeos; con `onRevive`, menú «Vídeos» / «Completa».
    var onShowVideos: (() -> Void)? = nil

    @State private var premium = PremiumService.shared
    @Environment(\.accessibilityShowButtonShapes) private var showButtonShapes

    private var rd: RaceDay { item.raceDay }

    /// Modo terminado: hay resultados o revive disponibles. Igual que en "Hoy"
    /// (y que la web), cambia el accesorio derecho (chevron → iconos de
    /// resultados/revive) y completa el mini-perfil. Nunca en una jornada de
    /// descanso: no tiene clasificación, Revive ni vídeos.
    private var isFinishedMode: Bool {
        !rd.isRestDay && (onShowResults != nil || onRevive != nil || onShowVideos != nil)
    }

    /// Ciudad de la jornada de descanso, si la hay.
    private var restDayCity: String? {
        let city = LocaleService.isEnglish
            ? (rd.startLocationEn?.isEmpty == false ? rd.startLocationEn : rd.startLocation)
            : rd.startLocation
        return city?.isEmpty == false ? city : nil
    }

    private var showsMiniProfile: Bool {
        guard premium.featuresUnlocked else { return false }
        guard !rd.isRestDay, !rd.isCancelledDay else { return false }
        guard let pts = rd.elevationProfile?.points, pts.count >= 2 else { return false }
        return true
    }

    /// Altura de la franja del mini-perfil (a sangre, al fondo de la tarjeta).
    private var miniProfileBandHeight: CGFloat {
        switch rd.primaryType {
        case "high_mountain", "summit_finish", "chrono_climb": return 54
        case "medium_mountain": return 46
        case "cotas", "uphill_finish", "rolling", "cobbles", "sterrato": return 40
        default: return 34
        }
    }

    /// Tipo (texto de color; sin miniperfil, cualquier tipo; con él, solo
    /// CRI/CRE), distancia y desnivel, unidos por el filete.
    private var dataLine: Text? {
        var parts: [Text] = []
        if !showsMiniProfile || rd.primaryType == "itt" || rd.primaryType == "ttt",
           let type = StageTypeText.text(primaryType: rd.primaryType, secondaryType: rd.secondaryType,
                                         countryCode: rd.countryCode ?? race.countryCode, raceName: race.localizedName, highContrast: showButtonShapes) {
            parts.append(type)
        }
        if let dist = rd.distanceFormatted { parts.append(Text(dist)) }
        if let elev = rd.elevationGainFormatted { parts.append(Text(elev)) }
        return MetaSeparator.joined(parts)
    }

    private var miniProfileTint: Color {
        if let hex = race.colorHex, !hex.isEmpty { return Color(hex: hex) }
        return .accentColor
    }

    var body: some View {
        CCCard {
            VStack(spacing: 0) {
                contentRow
                    .padding(.horizontal, 12)
                    .padding(.top, 12)
                    .padding(.bottom, showsMiniProfile ? 8 : 12)

                // En una fila de dos tarjetas estiradas al alto de la más
                // alta, el miniperfil queda anclado al pie.
                Spacer(minLength: 0)

                if showsMiniProfile, let profile = rd.elevationProfile {
                    miniProfileBand(profile)
                }
            }
            .frame(maxHeight: .infinity, alignment: .top)
        }
        // La jornada cancelada NO se atenúa: su aviso ya lo dice y su ficha
        // (recorrido, perfil, documentación) sigue siendo accesible. Paridad
        // con Hoy, la web y Android.
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(AccessibilityRaceDescription.stageRowLabel(item: item))
        .accessibilityHint(rd.isRestDay ? "" : LocaleService.t("Muestra el detalle", "Shows the detail"))
        // La fila se lee entera: copa y vídeo quedan como acciones.
        .accessibilityActions {
            if let onShowResults {
                Button(LocaleService.t("Resultados", "Results"), action: onShowResults)
            }
            if let onShowVideos {
                Button(LocaleService.t("Vídeos", "Videos"), action: onShowVideos)
            }
            if let onRevive {
                Button(LocaleService.t("Revive la carrera", "Relive the race"), action: onRevive)
            }
        }
        .accessibilityIdentifier(AccessibilityID.stageRow(item.id))
    }

    // MARK: - Fila de contenido

    private var contentRow: some View {
        HStack(spacing: 10) {
            // Número de etapa / icono descanso / cancelada
            VStack {
                if rd.isRestDay {
                    Image(ccSymbol: "moon.zzz")
                        .font(.cc(.footnote))
                        .foregroundStyle(AppTheme.textMuted)
                        .accessibilityHidden(true)
                } else if rd.isCancelledDay {
                    Image(ccSymbol: "xmark.circle.fill")
                        .font(.cc(.footnote))
                        .foregroundStyle(AppTheme.red)
                        .accessibilityHidden(true)
                } else {
                    Text(rd.stageLabelShort.isEmpty ? "-" : rd.stageLabelShort)
                        .ccFont(.s12, weight: .semibold)
                        .foregroundStyle(AppTheme.textMuted)
                }
            }
            .frame(width: 36)

            // Info
            VStack(alignment: .leading, spacing: 3) {
                if rd.isRestDay {
                    // Como la web: fecha y, debajo, «Descanso | ciudad».
                    Text(DateFormatting.formatDateShort(rd.dateKey))
                        .ccFont(.s12)
                        .foregroundStyle(AppTheme.textMuted)
                    if let restLine = MetaSeparator.joined([Text(LocaleService.t("Descanso", "Rest day"))] + (restDayCity.map { [Text($0)] } ?? [])) {
                        restLine
                            .ccFont(.s14)
                            .foregroundStyle(AppTheme.textMuted)
                            .lineLimit(1)
                    }
                } else {
                    Text(DateFormatting.formatDateShort(rd.dateKey))
                        .ccFont(.s12)
                        .foregroundStyle(AppTheme.textMuted)

                    if let route = rd.routeDescription {
                        Text(route)
                            .ccFont(.s14, weight: .semibold)
                            .lineLimit(1)
                    }

                    if rd.isCancelledDay {
                        Text(LocaleService.t("Etapa cancelada", "Stage cancelled"))
                            .ccFont(.s12)
                            .foregroundStyle(AppTheme.red)
                    } else if let data = dataLine {
                        data
                            .ccFont(.s12)
                            .foregroundStyle(AppTheme.textMuted)
                            .lineLimit(1)
                    }
                }
            }

            Spacer(minLength: 0)

            if isFinishedMode {
                finishedIconsColumn
            } else if !rd.isRestDay && !rd.isCancelledDay {
                Image(ccSymbol: "chevron.right")
                    .font(.cc(.caption))
                    .foregroundStyle(.tertiary)
                    .accessibilityHidden(true)
            }
        }
    }

    // MARK: - Iconos de resultados/revive (modo terminado)

    private var finishedIconsColumn: some View {
        HStack(spacing: 4) {
            if let onShowResults {
                Button {
                    onShowResults()
                } label: {
                    Image(ccSymbol: "trophy")
                        .font(.cc(.body))
                        .foregroundStyle(AppTheme.textMuted)
                        .frame(width: 40, height: 40)
                        .minimumHitArea(CGSize(width: 40, height: 40))
                }
                .buttonStyle(.plain)
                .accessibilityLabel(LocaleService.t("Resultados", "Results"))
            }
            FinishedVideoAction(onShowVideos: onShowVideos, onRevive: onRevive,
                                font: .cc(.body), size: CGSize(width: 40, height: 40))
        }
    }

    // MARK: - Franja de perfil a sangre

    /// Franja de perfil a sangre (edge-to-edge) al fondo de la tarjeta. La
    /// `CCCard` recorta las esquinas inferiores. Lleva las horas de salida/
    /// llegada para el relleno temporal (gris → teñido según % transcurrido).
    @ViewBuilder
    private func miniProfileBand(_ profile: ElevationProfile) -> some View {
        MiniElevationProfile(
            profile: profile,
            summits: rd.profileSummits ?? [],
            waypoints: rd.profileWaypoints ?? [],
            tint: miniProfileTint,
            theme: .of(race: race, raceDay: rd),
            height: miniProfileBandHeight,
            primaryType: rd.primaryType
        )
    }
}
