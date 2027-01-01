import SwiftUI

// Tabla de resultados del corredor: una fila por carrera; en vueltas, la
// general en la fila de la carrera y debajo las clasificaciones finales y las
// etapas, de la última a la primera. Cada puesto enlaza a su clasificación.

/// Columnas de la tabla.
enum RiderResultMetrics {
    static let compactDate: CGFloat = 38
    static let wideDate: CGFloat = 74
    static let position: CGFloat = 40
    /// Hueco del logo; en las etapas, el puesto de la general tras la etapa.
    static let slot: CGFloat = 24
    static let points: CGFloat = 30
    static let inset: CGFloat = 10

    static func dateWidth(isWide: Bool) -> CGFloat {
        isWide ? wideDate : compactDate
    }
}

/// Rótulos de las columnas.
struct RiderResultsColumns: View {
    var showsPoints = true
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.dynamicTypeSize) private var typeSize
    @ScaledMetric(relativeTo: .body) private var textScale: CGFloat = 1

    var body: some View {
        // Con letra muy grande las filas no van en columnas: sin rótulos.
        if !typeSize.stacksTeamsRows {
            let isWide = sizeClass == .regular
            let dateWidth = TeamsLineMetrics.column(
                RiderResultMetrics.dateWidth(isWide: isWide), scale: textScale)
            HStack(spacing: 8) {
                Text(LocaleService.t("Fecha", "Date"))
                    .frame(width: dateWidth, alignment: .leading)
                Text("Pos.")
                    .frame(width: TeamsLineMetrics.column(RiderResultMetrics.position, scale: textScale), alignment: .trailing)
                Text(LocaleService.t("Carrera", "Race"))
                    .padding(.leading, 6)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if isWide && showsPoints {
                    Text("UCI")
                        .frame(width: TeamsLineMetrics.column(RiderResultMetrics.points, scale: textScale), alignment: .trailing)
                }
            }
            .ccFont(.s12)
            .foregroundStyle(AppTheme.textMuted)
            .padding(.horizontal, RiderResultMetrics.inset)
            .frame(minHeight: 30)
            .accessibilityHidden(true)
        }
    }
}

/// Una carrera con sus filas.
struct RiderResultBlock: View {
    let result: TeamsRiderResult
    /// Diseños de los maillots de campeón; los de líder no los necesitan.
    var jerseys = RaceJerseys()
    var cleanFeminine = false
    var showsPoints = true
    let open: (TeamsResultsTarget) -> Void
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.dynamicTypeSize) private var typeSize
    @ScaledMetric(relativeTo: .body) private var textScale: CGFloat = 1

    private var isWide: Bool { sizeClass == .regular }
    private var stacked: Bool { typeSize.stacksTeamsRows }

    var body: some View {
        let dateWidth = stacked
            ? -8 : TeamsLineMetrics.column(RiderResultMetrics.dateWidth(isWide: isWide), scale: textScale)
        VStack(spacing: 0) {
            raceRow
            ForEach(result.filas) { row in
                Divider().padding(.leading, RiderResultMetrics.inset + dateWidth + 8)
                if row.isStage {
                    stageRow(row)
                } else {
                    classificationRow(row)
                }
            }
        }
    }

    private var race: TeamsRace { result.race }

    // MARK: - Filas

    /// Carrera: rango de fechas (en iPad siempre en una línea; en móvil
    /// «17-22/1» y dos líneas compactas si cruza de mes), puesto final (la
    /// general en vueltas), logo, bandera, nombre, contrarreloj, maillot y
    /// categoría. El IRM de una etapa no se repite en la fila de la carrera
    /// (en clásicas sí).
    private var raceRow: some View {
        let target = TeamsLogic.finalTarget(race)
        let displayName = race.displayName(cleanFeminine: cleanFeminine)
        let displayedIrm = race.isStageRace ? nil : result.irm
        let dateText = TeamsLogic.dateRange(start: result.race.inicio, end: result.race.fin, splitCrossMonth: !isWide && !stacked)
        return RiderResultRow(
            date: dateText,
            position: result.puesto, irm: displayedIrm, emphasized: true, feminine: cleanFeminine,
            points: result.pts, pointsDetail: nil,
            showsPoints: showsPoints,
            minHeight: 42,
            showsSlot: race.showsLogo,
            background: race.isStageRace ? AppTheme.surfaceTint : .clear,
            open: { open(target) }
        ) {
            if race.showsLogo {
                RaceLogo(result.race.logo, size: 22, placeholder: true)
            }
        } content: {
            if stacked {
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 6) {
                        raceName(displayName)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    HStack(spacing: 6) { raceMarks }
                }
            } else {
                HStack(spacing: 6) {
                    raceName(displayName)
                        .lineLimit(2)
                        .layoutPriority(1)
                    raceMarks
                }
            }
        }
        .accessibilityLabel(accessibilityText(
            displayName, position: result.puesto, irm: displayedIrm, points: result.pts,
            jersey: jerseyLabel(result.maillot, irm: result.irm)
        ))
    }

    @ViewBuilder private func raceName(_ displayName: String) -> some View {
        if let pais = result.race.pais {
            CountryFlag(countryCode: pais, width: TeamsLineMetrics.flag, outlined: true)
        }
        Text(displayName)
            .ccFont(.s14, weight: .semibold)
    }

    /// Contrarreloj, maillot y categoría (la categoría solo en iPad o en modo apilado,
    /// como la web móvil, para ceder ancho al nombre de la carrera en iPhone).
    @ViewBuilder private var raceMarks: some View {
        if let type = TeamsLogic.chronoType(result.crono),
           !StageTypeText.isRedundantTimeTrial(primaryType: type.primary, secondaryType: type.secondary, raceName: result.race.nombre) {
            StageTypeText(primaryType: type.primary, secondaryType: type.secondary)
                .fixedSize()
        }
        jersey(result.maillot, irm: result.irm)
        if !stacked { Spacer(minLength: 0) }
        if isWide || stacked {
            CategoryBadge(category: result.race.cat)
                .fixedSize()
        }
    }

    /// Clasificación final complementaria (Puntos, Montaña, Jóvenes) con su maillot.
    private func classificationRow(_ row: TeamsResultSubrow) -> some View {
        let target = TeamsLogic.classificationTarget(race, kind: row.clase)
        let name = row.nombre ?? ""
        return RiderResultRow(
            date: "",
            position: row.puesto, irm: row.irm, emphasized: false, feminine: cleanFeminine,
            points: row.pts, pointsDetail: nil,
            showsPoints: showsPoints,
            minHeight: 34,
            showsSlot: false,
            open: { open(target) }
        ) {
            Color.clear
        } content: {
            HStack(spacing: 6) {
                Text(name)
                    .ccFont(.s12)
                    .lineLimit(1)
                jersey(row.maillot, irm: row.irm)
                Spacer(minLength: 0)
            }
        }
        .accessibilityLabel(accessibilityText(
            name, position: row.puesto, irm: row.irm, points: row.pts,
            jersey: jerseyLabel(row.maillot, irm: row.irm)
        ))
    }

    /// Etapa (6.2): columna única `Pos.` a la izquierda, `Et. N` / `St. N` en
    /// 1.ª línea, y recorrido + `CG N.º`/`GC Nth` + maillot de líder en el borde
    /// derecho de la 2.ª línea.
    private func stageRow(_ row: TeamsResultSubrow) -> some View {
        let n = row.n ?? 0
        let title = n == 0 ? LocaleService.t("Prólogo", "Prologue") : LocaleService.t("Et. \(n)", "St. \(n)")
        let spokenTitle = n == 0 ? LocaleService.t("Prólogo", "Prologue") : LocaleService.t("Etapa \(n)", "Stage \(n)")
        let target = TeamsLogic.stageTarget(race, stage: n)
        let route = row.ruta?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        let hasSecondLine = !route.isEmpty || row.general != nil || ((row.irm ?? "").isEmpty && row.maillot != nil && row.maillot?.jerseyKind != "champion")
        return RiderResultRow(
            date: row.fecha.map(TeamsLogic.dayMonth) ?? "",
            position: row.puesto, irm: row.irm, emphasized: false, feminine: cleanFeminine,
            points: row.pts, pointsDetail: TeamsLogic.stagePointsDetail(row),
            showsPoints: showsPoints,
            minHeight: 44,
            showsSlot: false,
            open: { open(target) }
        ) {
            Color.clear
        } content: {
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(title)
                        .ccFont(.s14, weight: row.puesto == 1 && (row.irm ?? "").isEmpty ? .bold : .medium)
                        .lineLimit(1)
                    if let type = TeamsLogic.chronoType(row.crono) {
                        StageTypeText(primaryType: type.primary, secondaryType: type.secondary)
                            .fixedSize()
                    }
                }
                if hasSecondLine {
                    HStack(spacing: 6) {
                        if !route.isEmpty {
                            Text(route)
                                .ccFont(.s12)
                                .foregroundStyle(AppTheme.textMuted)
                                .lineLimit(stacked ? nil : 1)
                                .fixedSize(horizontal: false, vertical: stacked)
                        }
                        Spacer(minLength: 4)
                        if let general = row.general {
                            GeneralAfterStage(position: general, feminine: cleanFeminine) {
                                open(TeamsLogic.stageTarget(race, stage: n, general: true))
                            }
                        }
                        jersey(row.maillot, irm: row.irm)
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .accessibilityLabel(accessibilityText(
            [spokenTitle, route.isEmpty ? nil : route].compactMap { $0 }.joined(separator: ", "),
            position: row.puesto, irm: row.irm, points: row.pts,
            general: row.general,
            jersey: jerseyLabel(row.maillot, irm: row.irm)
        ))
        .modifier(StageGeneralAccessibilityAction(hasGeneral: row.general != nil) {
            open(TeamsLogic.stageTarget(race, stage: n, general: true))
        })
    }

    @ViewBuilder
    private func jersey(_ row: RaceJerseyRow?, irm: String?) -> some View {
        // Sin maillot en filas con IRM (abandono, DNS, OTL, DSQ) ni de campeón
        // (nacional, mundial, europeo), que no se repiten en cada resultado.
        if (irm ?? "").isEmpty, let row, row.jerseyKind != "champion", let mark = jerseys.mark(row) {
            JerseyIcon(mark: mark)
        }
    }

    private func jerseyLabel(_ row: RaceJerseyRow?, irm: String?) -> String? {
        guard (irm ?? "").isEmpty, let row, row.jerseyKind != "champion", let mark = jerseys.mark(row), !mark.label.isEmpty else {
            return nil
        }
        return mark.label
    }

    private func accessibilityText(_ name: String, position: Int?, irm: String?, points: Double?, general: Int? = nil, jersey: String? = nil) -> String {
        let posText: String
        if let irm, !irm.isEmpty {
            posText = UciResultsLogic.irmLabel(irm, isEn: LocaleService.isEnglish)
        } else if let position {
            posText = LocaleService.t("puesto \(TeamsLogic.ordinal(position, feminine: cleanFeminine))", "\(TeamsLogic.ordinal(position, feminine: cleanFeminine)) place")
        } else {
            posText = LocaleService.t("sin puesto", "no position")
        }
        var parts = [name, posText]
        if let general { parts.append(LocaleService.t("general tras la etapa: \(TeamsLogic.ordinal(general, feminine: cleanFeminine))", "GC after the stage: \(TeamsLogic.ordinal(general, feminine: cleanFeminine))")) }
        if let jersey { parts.append(jersey) }
        let pts = TeamsLogic.points(points)
        if !pts.isEmpty { parts.append(LocaleService.t("\(pts) puntos UCI", "\(pts) UCI points")) }
        return parts.joined(separator: ", ")
    }
}

private struct StageGeneralAccessibilityAction: ViewModifier {
    let hasGeneral: Bool
    let action: () -> Void

    func body(content: Content) -> some View {
        if hasGeneral {
            content.accessibilityAction(named: Text(LocaleService.t("Ver general tras la etapa", "See GC after stage")), action)
        } else {
            content
        }
    }
}

/// Fila de la tabla con columnas fijas: fecha, puesto, hueco del logo,
/// contenido y puntos UCI. Toda la fila abre su clasificación.
private struct RiderResultRow<Slot: View, Content: View>: View {
    let date: String
    let position: Int?
    let irm: String?
    /// Fila de la carrera (puesto a 14 pt); las de debajo, a 13 pt.
    let emphasized: Bool
    let feminine: Bool
    let points: Double?
    let pointsDetail: String?
    var showsPoints = true
    let minHeight: CGFloat
    var showsSlot = true
    var background: Color = .clear
    let open: () -> Void
    @ViewBuilder let slot: () -> Slot
    @ViewBuilder let content: () -> Content
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.dynamicTypeSize) private var typeSize
    @ScaledMetric(relativeTo: .body) private var textScale: CGFloat = 1

    var body: some View {
        Group {
            if typeSize.stacksTeamsRows { stackedRow } else { columnsRow }
        }
        .padding(.horizontal, RiderResultMetrics.inset)
        .padding(.vertical, 4)
        .frame(minHeight: minHeight)
        .background(background)
        .contentShape(Rectangle())
        .onTapGesture(perform: open)
        .accessibilityElement(children: .ignore)
        .accessibilityAddTraits(.isButton)
        .accessibilityAction(.default, open)
    }

    private var isMultilineDate: Bool { date.contains("\n") }

    private var dateText: some View {
        Text(date)
            .ccFont(isMultilineDate ? .s12 : .s12)
            .monospacedDigit()
            .foregroundStyle(AppTheme.textMuted)
            .lineLimit(isMultilineDate ? 2 : 1)
            .minimumScaleFactor(0.85)
            .multilineTextAlignment(.leading)
    }

    private var positionText: some View {
        RiderPositionText(position: position, irm: irm, emphasized: emphasized, feminine: feminine)
    }

    private var columnsRow: some View {
        let isWide = sizeClass == .regular
        return HStack(spacing: 8) {
            dateText
                .frame(width: TeamsLineMetrics.column(
                    RiderResultMetrics.dateWidth(isWide: isWide), scale: textScale), alignment: .leading)
            positionText
                .frame(width: TeamsLineMetrics.column(RiderResultMetrics.position, scale: textScale), alignment: .trailing)
            HStack(spacing: 6) {
                if showsSlot {
                    slot()
                        .frame(width: RiderResultMetrics.slot)
                }
                content()
            }
            .padding(.leading, 6)
            .frame(maxWidth: .infinity, alignment: .leading)
            if isWide && showsPoints {
                RiderPointsCell(points: points, detail: pointsDetail)
                    .frame(width: TeamsLineMetrics.column(RiderResultMetrics.points, scale: textScale), alignment: .trailing)
            }
        }
    }

    /// Letra muy grande: fecha, puesto y puntos en una línea (con «UCI», que
    /// ya no hay rótulos) y la carrera debajo, a todo el ancho.
    private var stackedRow: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                positionText
                if !date.isEmpty { dateText }
                Spacer(minLength: 0)
                if !TeamsLogic.points(points).isEmpty {
                    HStack(alignment: .firstTextBaseline, spacing: 4) {
                        RiderPointsCell(points: points, detail: pointsDetail)
                        Text("UCI")
                            .ccFont(.s12)
                            .foregroundStyle(AppTheme.textMuted)
                    }
                    .fixedSize()
                }
            }
            HStack(alignment: .top, spacing: 8) {
                if showsSlot {
                    slot()
                        .frame(minWidth: RiderResultMetrics.slot, maxHeight: 28)
                        .fixedSize()
                }
                content()
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.vertical, 6)
    }
}

/// Puesto ordinal; IRM localizado con abandono; el acento para la victoria
/// (tanto final como de etapa, con el mismo destaque).
private struct RiderPositionText: View {
    let position: Int?
    let irm: String?
    let emphasized: Bool
    let feminine: Bool

    var body: some View {
        let hasIrm = !(irm ?? "").isEmpty
        let isWin = !hasIrm && position == 1
        Text(TeamsLogic.positionText(position, irm: irm, feminine: feminine))
            .ccFont(hasIrm ? .s12 : (emphasized || isWin ? .s14 : .s12), weight: hasIrm ? .semibold : .bold)
            .monospacedDigit()
            .foregroundStyle(hasIrm ? AnyShapeStyle(AppTheme.textMuted) : AnyShapeStyle(.primary))
            .lineLimit(1)
    }
}

/// Puesto en la general tras la etapa, en el acento y más pequeño; más
/// marcado si es líder. Abre la general de esa etapa.
private struct GeneralAfterStage: View {
    let position: Int
    let feminine: Bool
    let open: () -> Void
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        Button(action: open) {
            Text(LocaleService.t("CG ", "GC ") + TeamsLogic.ordinal(position, feminine: feminine))
                .ccFont(.s12, weight: position == 1 ? .bold : .semibold)
                .monospacedDigit()
                .foregroundStyle(position == 1 ? AppTheme.textPrimary : AppTheme.textMuted)
                .lineLimit(1)
                .fixedSize()
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .help(LocaleService.t("General tras la etapa: \(TeamsLogic.ordinal(position, feminine: feminine))", "GC after the stage: \(TeamsLogic.ordinal(position, feminine: feminine))"))
    }
}

/// Puntos UCI; con liderato, al tocarlos, el desglose
/// («5 por la etapa + 20 por el liderato»).
private struct RiderPointsCell: View {
    let points: Double?
    let detail: String?
    @State private var showsDetail = false
    @Environment(\.dynamicTypeSize) private var typeSize
    @ScaledMetric(relativeTo: .body) private var textScale: CGFloat = 1

    var body: some View {
        let text = TeamsLogic.points(points)
        if let detail, !text.isEmpty {
            Button {
                showsDetail = true
            } label: {
                Text(text)
                    .ccFont(.s12, weight: .medium)
                    .monospacedDigit()
                    .foregroundStyle(AppTheme.textMuted)
                    .frame(
                        width: typeSize.stacksTeamsRows ? nil : TeamsLineMetrics.column(RiderResultMetrics.points, scale: textScale),
                        height: typeSize.stacksTeamsRows ? nil : 28, alignment: .trailing)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .help(detail)
            .popover(isPresented: $showsDetail) {
                Text(detail)
                    .ccFont(.s12)
                    .padding(12)
                    .presentationCompactAdaptation(.popover)
            }
        } else {
            Text(text)
                .ccFont(.s12)
                .monospacedDigit()
                .foregroundStyle(AppTheme.textMuted)
        }
    }
}
