import SwiftUI

// Piezas comunes de Equipos y Corredores.

/// Colores de cabecera del equipo con contraste suficiente; nil → neutro.
extension TeamsTeam {
    var palette: (background: Color, text: Color)? {
        TeamHeaderPalette.colors(background: fondo, text: texto)
    }

    /// Equipo para el cuadrado de tres franjas de Resultados e inscritos
    /// (`TeamColorBands`); nil sin colores.
    var stripesTeam: Team? {
        guard let badgeTorsoCenter, let badgeTorsoSides, let badgeShorts else { return nil }
        return Team(id: id, name: nombre, badgeTorsoCenter: badgeTorsoCenter, badgeTorsoSides: badgeTorsoSides,
                    badgeShorts: badgeShorts, badgeInnerCircle: badgeInnerCircle,
                    headerBg: fondo ?? "", headerText: texto ?? "", nameAliases: nil)
    }
}

// MARK: - Maillot de equipo

/// Ilustración frontal del maillot de un equipo (transparente; se presenta
/// siempre sobre fondo neutro del tema, nunca sobre `headerBg`).
struct TeamJerseyImage: View {
    let urlString: String
    let height: CGFloat

    /// Proporción exacta del molde (797 × 1024).
    private var width: CGFloat { height * (797.0 / 1024.0) }

    var body: some View {
        if let url = URL(string: urlString) {
            CachedAsyncImage(url: url) { _ in
                Color.clear
            }
            .scaledToFit()
            .frame(width: width, height: height)
            .accessibilityHidden(true)
        }
    }
}

/// Lámina del maillot. Es `Animatable` para que la cara visible dependa del
/// ángulo de cada fotograma: con el ángulo final, SwiftUI cambia de cara al
/// empezar y funde las dos imágenes en vez de girarlas.
private struct JerseyCard: View, @MainActor Animatable {
    let front: UIImage
    let back: UIImage?
    var angle: Double
    let turns: Bool

    var animatableData: Double {
        get { angle }
        set { angle = newValue }
    }

    private var showsBack: Bool {
        let turn = (angle.truncatingRemainder(dividingBy: 360) + 360).truncatingRemainder(dividingBy: 360)
        return back != nil && turn > 90 && turn < 270
    }

    var body: some View {
        ZStack {
            Image(uiImage: front)
                .resizable()
                .scaledToFit()
                .opacity(showsBack ? 0 : 1)
            if let back {
                Image(uiImage: back)
                    .resizable()
                    .scaledToFit()
                    .rotation3DEffect(.degrees(turns ? 180 : 0), axis: (0, 1, 0))
                    .opacity(showsBack ? 1 : 0)
            }
        }
        .rotation3DEffect(.degrees(turns ? angle : 0), axis: (0, 1, 0), perspective: 0.45)
    }
}

/// Maillot giratorio (frente ↔ espalda) para la cabecera de la ficha de equipo.
/// Precarga la espalda sin retrasar el frente; si no existe o falla, queda
/// estático y sin señal de giro.
struct FlippableTeamJersey: View {
    let frontUrl: String
    let backUrl: String?
    let teamName: String
    let height: CGFloat

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var frontState = CachedImageState()
    @State private var backState = CachedImageState()
    @State private var showingBack = false
    @State private var angle: Double = 0

    private var width: CGFloat { height * (797.0 / 1024.0) }
    private var canFlip: Bool { backState.image != nil }

    var body: some View {
        let revision = ImageRefresh.shared.revision
        let frontRequest = ImageRequest(url: URL(string: frontUrl), revision: revision)
        let backRequest = ImageRequest(url: backUrl.flatMap(URL.init(string:)), revision: revision)

        ZStack {
            if let frontImage = frontState.image {
                JerseyCard(front: frontImage, back: backState.image, angle: angle, turns: !reduceMotion)
            } else {
                Color.clear
            }
        }
        .frame(width: width, height: height)
        .padding(.horizontal, 10)
        .padding(.vertical, 6)
        .frame(minWidth: 44, minHeight: 44)
        .frame(maxHeight: .infinity)
        .background(AppTheme.cardBackground)
        .overlay(alignment: .bottomTrailing) {
            if canFlip {
                Image(systemName: "arrow.clockwise")
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(AppTheme.textMuted)
                    .padding(4)
                    .accessibilityHidden(true)
            }
        }
        .contentShape(Rectangle())
        .onTapGesture {
            guard canFlip else { return }
            flip(direction: 1)
        }
        .simultaneousGesture(
            DragGesture(minimumDistance: 20)
                .onEnded { value in
                    guard canFlip else { return }
                    let dx = value.translation.width
                    let dy = value.translation.height
                    if abs(dx) >= 24, abs(dx) > abs(dy) * 1.4 {
                        flip(direction: dx >= 0 ? 1 : -1)
                    }
                }
        )
        .accessibilityElement(children: .ignore)
        .accessibilityHidden(!canFlip)
        .accessibilityAddTraits(canFlip ? .isButton : [])
        .accessibilityLabel(faceDescription)
        .accessibilityHint(
            showingBack
                ? LocaleService.t("Muestra el frente", "Shows the front")
                : LocaleService.t("Muestra la espalda", "Shows the back")
        )
        .accessibilityAction {
            guard canFlip else { return }
            flip(direction: 1)
            AccessibilityAnnouncement.announce(faceDescription)
        }
        .task(id: frontRequest) { await frontState.load(frontRequest) }
        .task(id: backRequest) {
            guard backRequest.url != nil else { return }
            await backState.load(backRequest)
        }
    }

    private var faceDescription: String {
        showingBack
            ? LocaleService.t("Maillot de \(teamName), vista trasera", "\(teamName) jersey, back view")
            : LocaleService.t("Maillot de \(teamName), vista delantera", "\(teamName) jersey, front view")
    }

    private func flip(direction: Double) {
        Haptics.play(.selection)
        showingBack.toggle()
        if reduceMotion {
            angle = showingBack ? 180 : 0
        } else {
            withAnimation(.easeInOut(duration: 0.38)) {
                angle += direction >= 0 ? 180 : -180
            }
        }
    }
}

// MARK: - Cara del corredor

/// Foto cuadrada del corredor o, sin foto (o si no carga), el mismo cuadro con
/// sus iniciales en los colores del equipo. Sin silueta genérica.
struct RiderFace: View {
    let photo: String?
    let initials: String
    let colors: (background: Color, text: Color)?
    var size: CGFloat = 56

    var body: some View {
        Group {
            if let photo, let url = URL(string: photo) {
                CachedAsyncImage(url: url) { failed in
                    if failed {
                        initialsSquare
                    } else {
                        AppTheme.neutralFill
                    }
                }
                .scaledToFill()
            } else {
                initialsSquare
            }
        }
        .frame(width: size, height: size)
        .clipShape(RoundedRectangle(cornerRadius: AppTheme.Radius.control, style: .continuous))
        .accessibilityHidden(true)
    }

    private var initialsSquare: some View {
        ZStack {
            colors?.background ?? AppTheme.neutralFill
            Text(initials)
                .font(.cc(size * 0.34, weight: .bold))
                .foregroundStyle(colors?.text ?? AppTheme.textMuted)
        }
    }
}

extension RiderFace {
    /// Cara de la plantilla: miniatura en tamaños pequeños, foto en grandes.
    init(rider: TeamsRider, team: TeamsTeam?, size: CGFloat) {
        self.init(
            photo: size > 32 ? (rider.foto ?? rider.miniatura) : (rider.miniatura ?? rider.foto),
            initials: TeamsLogic.initials(firstName: rider.nombreCorto, lastName: rider.apellido),
            colors: team?.palette,
            size: size
        )
    }
}

// MARK: - Títulos y botones

struct TeamsSectionTitle: View {
    let text: String

    init(_ text: String) { self.text = text }

    var body: some View {
        Text(text)
            .ccFont(.s16, weight: .semibold)
            .foregroundStyle(.primary)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, 24)
            .padding(.bottom, 8)
            .accessibilityAddTraits(.isHeader)
    }
}

/// Línea atenuada sin tarjeta para secciones sin datos (espejo de `.tr-empty` en web y `TeamsEmptyLine` en Android).
struct TeamsEmptyLine: View {
    let text: String

    init(_ text: String) { self.text = text }

    var body: some View {
        Text(text)
            .ccFont(.s14)
            .foregroundStyle(AppTheme.textMuted)
            .padding(.vertical, 4)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// «Ver todas», «Más»…: el botón de «Cargar más» de Últimos resultados.
struct TeamsMoreButton: View {
    let title: String
    let action: () -> Void

    init(_ title: String, action: @escaping () -> Void) {
        self.title = title
        self.action = action
    }

    var body: some View {
        Button {
            Haptics.play(.primaryAction)
            action()
        } label: {
            Text(title)
                .ccFont(.s14, weight: .semibold)
                .foregroundStyle(AppTheme.textPrimary)
                .padding(.horizontal, 16)
                .frame(height: 36)
                .background(AppTheme.cardBackground, in: RoundedRectangle(cornerRadius: AppTheme.Radius.control))
                .overlay(
                    RoundedRectangle(cornerRadius: AppTheme.Radius.control)
                        .strokeBorder(AppTheme.border, lineWidth: 1)
                )
        }
        .buttonStyle(.plain)
        .frame(maxWidth: .infinity)
        .padding(.top, 12)
    }
}

/// «64 días de carrera | 2.811 puntos UCI», en negrita y gris, como Android.
struct TeamsYearSummary: View {
    let results: [TeamsRiderResult]
    var strong = true
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        let parts = TeamsLogic.summary(results)
        Group {
            if typeSize.isAccessibilitySize {
                // En una línea ensancharía la página entera.
                VStack(alignment: .leading, spacing: 2) {
                    Text(parts.days)
                    Text(parts.points)
                }
            } else {
                HStack(spacing: 8) {
                    Text(parts.days)
                    MetaSeparatorView()
                    Text(parts.points)
                }
                .lineLimit(1)
                .fixedSize()
            }
        }
        .ccFont(.s12, weight: strong ? .bold : .regular)
        .foregroundStyle(AppTheme.textMuted)
    }
}

// MARK: - Listas compactas

/// Medidas comunes de las listas de una línea por carrera.
enum TeamsLineMetrics {
    static let dateWidth: CGFloat = 38
    /// Un rango entero en una línea («29/8-13/9»).
    static let dateRangeWidth: CGFloat = 60
    static let logo: CGFloat = 22
    static let flag: CGFloat = 16
    static let positionWidth: CGFloat = 40
    static let rowHeight: CGFloat = 40
    static let inset: CGFloat = 10

    /// Ancho de una columna de texto: crece con la letra, nunca por debajo del normal.
    static func column(_ width: CGFloat, scale: CGFloat) -> CGFloat {
        width * max(1, scale)
    }
}

extension DynamicTypeSize {
    /// Con letra muy grande las columnas no caben: las filas de Equipos y
    /// Corredores pasan los datos arriba y el nombre debajo, sin cortes.
    var stacksTeamsRows: Bool { self >= .xxLarge }
}

/// Tarjeta con filas separadas por filete.
struct TeamsLinesCard<Item: Identifiable, Row: View>: View {
    let items: [Item]
    /// Año de cada fila: con años mezclados, rótulo de temporada encima.
    var year: ((Item) -> Int)? = nil
    @ViewBuilder let row: (Item) -> Row

    var body: some View {
        let showsYears = year.map { y in Set(items.map(y)).count > 1 } ?? false
        VStack(spacing: 0) {
            ForEach(Array(items.enumerated()), id: \.element.id) { index, item in
                let newYear = showsYears && (index == 0 || year?(items[index - 1]) != year?(item))
                if newYear, let y = year?(item) {
                    if index > 0 { Divider() }
                    Text(String(y))
                        .ccFont(.s12, weight: .bold)
                        .foregroundStyle(AppTheme.textMuted)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, TeamsLineMetrics.inset)
                        .padding(.top, 10)
                        .padding(.bottom, 2)
                        .accessibilityAddTraits(.isHeader)
                } else if index > 0 {
                    Divider()
                }
                row(item)
            }
        }
        .ccCardSurface()
    }
}

/// Logo de la carrera y su bandera. Sin logo ni hueco de logo en los
/// Campeonatos Nacionales, como en Calendario.
struct TeamsRaceMark: View {
    let race: TeamsRace
    var showsFlag = true

    var body: some View {
        HStack(spacing: 6) {
            if race.showsLogo {
                RaceLogo(race.logo, size: TeamsLineMetrics.logo, placeholder: true)
            }
            if showsFlag, let pais = race.pais {
                CountryFlag(countryCode: pais, width: TeamsLineMetrics.flag, outlined: true)
            }
        }
    }
}

/// Carrera prevista: fecha, logo, bandera, nombre y categoría.
struct TeamsRaceLine: View {
    let race: TeamsRace
    var cleanFeminine = false
    var isLoading = false
    @Environment(\.dynamicTypeSize) private var typeSize
    @ScaledMetric(relativeTo: .body) private var textScale: CGFloat = 1

    var body: some View {
        Group {
            if typeSize.stacksTeamsRows {
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 8) {
                        date
                        Spacer(minLength: 0)
                        trailing
                    }
                    HStack(spacing: 8) {
                        TeamsRaceMark(race: race)
                        name.fixedSize(horizontal: false, vertical: true)
                    }
                }
                .padding(.vertical, 8)
            } else {
                HStack(spacing: 8) {
                    date
                        .frame(width: TeamsLineMetrics.column(TeamsLineMetrics.dateRangeWidth, scale: textScale), alignment: .leading)
                    TeamsRaceMark(race: race)
                    name.lineLimit(1)
                    trailing
                }
            }
        }
        .padding(.horizontal, TeamsLineMetrics.inset)
        .frame(minHeight: TeamsLineMetrics.rowHeight)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    private var date: some View {
        Text(TeamsLogic.dateRange(start: race.inicio, end: race.fin))
            .ccFont(.s12)
            .monospacedDigit()
            .foregroundStyle(AppTheme.textMuted)
    }

    private var name: some View {
        Text(race.displayName(cleanFeminine: cleanFeminine))
            .ccFont(.s14, weight: .medium)
            .frame(maxWidth: .infinity, alignment: .leading)
    }

    @ViewBuilder private var trailing: some View {
        if isLoading {
            ProgressView()
                .controlSize(.small)
        } else {
            CategoryBadge(category: race.cat)
        }
    }
}

/// Carrera prevista en la ficha de equipo: la carrera abre directo y el botón
/// de cabecitas despliega los corredores del equipo sin contador numérico.
struct TeamUpcomingRaceRow: View {
    let race: TeamsRace
    let team: TeamsTeam
    var cleanFeminine = false
    var isLoading = false
    let hasAnyLineup: Bool
    let isExpanded: Bool
    let isDesktop: Bool
    let onOpenRace: () -> Void
    let onToggleLineup: () -> Void
    let onOpenStartlist: () -> Void
    @Environment(\.dynamicTypeSize) private var typeSize
    @ScaledMetric(relativeTo: .body) private var textScale: CGFloat = 1

    private var hasRiders: Bool { !race.riders.isEmpty }
    private var hasDorsals: Bool { race.riders.contains { ($0.dorsal ?? 0) > 0 } }
    private var hasPhotos: Bool { race.riders.contains { !($0.photoThumbUrl ?? "").isEmpty } }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            mainRow
            if isExpanded, hasRiders {
                Divider().opacity(0.6)
                lineupPanel
            }
        }
        .background(isExpanded && hasRiders ? Color.primary.opacity(0.025) : Color.clear)
    }

    @ViewBuilder private var mainRow: some View {
        let raceButton = Button(action: onOpenRace) {
            Group {
                if typeSize.stacksTeamsRows {
                    VStack(alignment: .leading, spacing: 4) {
                        HStack(spacing: 8) {
                            date
                            Spacer(minLength: 0)
                        }
                        HStack(spacing: 8) {
                            TeamsRaceMark(race: race)
                            name.fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    .padding(.vertical, 8)
                } else {
                    HStack(spacing: 8) {
                        date
                            .frame(width: TeamsLineMetrics.column(TeamsLineMetrics.dateRangeWidth, scale: textScale), alignment: .leading)
                        TeamsRaceMark(race: race)
                        name.lineLimit(1)
                    }
                }
            }
            .frame(maxWidth: .infinity, minHeight: TeamsLineMetrics.rowHeight, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)

        HStack(spacing: 6) {
            raceButton
            if race.isLineupConfirmed {
                confirmedTick
            }
            if isLoading {
                ProgressView()
                    .controlSize(.small)
            } else {
                CategoryBadge(category: race.cat)
            }
            if hasAnyLineup {
                if hasRiders {
                    lineupButton
                } else {
                    Color.clear.frame(width: 28, height: 28)
                }
            }
        }
        .padding(.leading, TeamsLineMetrics.inset)
        .padding(.trailing, hasAnyLineup ? 8 : TeamsLineMetrics.inset)
    }

    private var date: some View {
        Text(TeamsLogic.dateRange(start: race.inicio, end: race.fin))
            .ccFont(.s12)
            .monospacedDigit()
            .foregroundStyle(AppTheme.textMuted)
    }

    private var name: some View {
        Text(race.displayName(cleanFeminine: cleanFeminine))
            .ccFont(.s14, weight: .medium)
            .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var confirmedTick: some View {
        ZStack {
            RoundedRectangle(cornerRadius: AppTheme.Radius.control, style: .continuous)
                .fill(Color.accentColor)
            Image(ccSymbol: "checkmark")
                .font(.cc(9.5, weight: .bold))
                .foregroundStyle(AppTheme.onAccent)
        }
        .frame(width: 16, height: 16)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(LocaleService.t("Alineación confirmada", "Confirmed lineup"))
    }

    private var lineupButton: some View {
        let raceLabel = race.displayName(cleanFeminine: cleanFeminine)
        let label = isExpanded
            ? LocaleService.t("Ocultar corredores de \(raceLabel)", "Hide riders for \(raceLabel)")
            : LocaleService.t("Ver corredores de \(raceLabel)", "Show riders for \(raceLabel)")
        return Button(action: onToggleLineup) {
            Image(ccSymbol: "person.2")
                .font(.cc(13.5, weight: .medium))
                .foregroundStyle(isExpanded ? AppTheme.accentText : AppTheme.textMuted)
                .frame(width: 28, height: 28)
                .background(
                    RoundedRectangle(cornerRadius: AppTheme.Radius.control, style: .continuous)
                        .fill(isExpanded ? AppTheme.accent.opacity(0.16) : Color.clear)
                )
                .minimumHitArea(CGSize(width: 40, height: 40))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
    }

    private var lineupPanel: some View {
        let leadingPad: CGFloat = isDesktop && !typeSize.stacksTeamsRows
            ? TeamsLineMetrics.inset + TeamsLineMetrics.column(TeamsLineMetrics.dateRangeWidth, scale: textScale) + 8
            : TeamsLineMetrics.inset
        let colSpacing: CGFloat = isDesktop ? 14 : 10
        return VStack(alignment: .leading, spacing: 8) {
            if !typeSize.stacksTeamsRows {
                LazyVGrid(columns: [GridItem(.flexible(), spacing: colSpacing), GridItem(.flexible(), spacing: colSpacing)], alignment: .leading, spacing: 6) {
                    ForEach(race.riders) { rider in
                        lineupRiderRow(rider)
                    }
                }
            } else {
                VStack(alignment: .leading, spacing: 6) {
                    ForEach(race.riders) { rider in
                        lineupRiderRow(rider)
                    }
                }
            }
            Divider().opacity(0.5)
            HStack(spacing: 8) {
                Text(race.isLineupConfirmed
                     ? LocaleService.t("Alineación confirmada", "Confirmed lineup")
                     : LocaleService.t("Previsión provisional", "Provisional lineup"))
                    .ccFont(.s12)
                    .foregroundStyle(AppTheme.textMuted)
                Spacer(minLength: 0)
                Button(action: onOpenStartlist) {
                    HStack(spacing: 4) {
                        Text(LocaleService.t("Ver inscritos", "Startlist"))
                        Image(ccSymbol: "arrow.right")
                            .font(.cc(11, weight: .semibold))
                    }
                    .ccFont(.s12, weight: .semibold)
                    .foregroundStyle(AppTheme.accentText)
                    .minimumHitArea(CGSize(width: 44, height: 32))
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.leading, leadingPad)
        .padding(.trailing, TeamsLineMetrics.inset)
        .padding(.top, 8)
        .padding(.bottom, 10)
    }

    private func lineupRiderRow(_ rider: TeamsUpcomingRider) -> some View {
        RiderLink(riderId: rider.riderId, name: rider.nombre) {
            HStack(spacing: isDesktop ? 7 : 5) {
                if hasDorsals {
                    Text(rider.dorsal.map(String.init) ?? "")
                        .ccFont(.s12, weight: .semibold)
                        .monospacedDigit()
                        .foregroundStyle(AppTheme.textMuted)
                        .frame(width: isDesktop ? 24 : 20, alignment: .trailing)
                }
                if hasPhotos {
                    RiderFace(
                        photo: rider.photoThumbUrl,
                        initials: TeamsLogic.initials(firstName: rider.firstName, lastName: rider.lastName),
                        colors: team.palette,
                        size: 22
                    )
                }
                if let code = rider.pais {
                    CountryFlag(countryCode: code, width: 15, outlined: true)
                }
                Text(rider.nombre)
                    .ccFont(.s12, weight: .medium)
                    .foregroundStyle(.primary)
                    .lineLimit(1)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            .frame(minHeight: 26)
        }
    }
}

/// Victoria de la temporada: fecha, logo, bandera, carrera, qué ganó (etapa o
/// general) y, en la ficha del equipo, el apellido; en la del corredor, la categoría.
struct TeamsWinLine: View {
    let win: TeamsWin
    let showsRider: Bool
    var cleanFeminine = false
    @Environment(\.dynamicTypeSize) private var typeSize
    @ScaledMetric(relativeTo: .body) private var textScale: CGFloat = 1

    var body: some View {
        Group {
            if typeSize.stacksTeamsRows {
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 8) {
                        date
                        detail
                        Spacer(minLength: 0)
                        if !showsRider { CategoryBadge(category: win.race.cat) }
                    }
                    HStack(spacing: 8) {
                        TeamsRaceMark(race: win.race)
                        name.fixedSize(horizontal: false, vertical: true)
                    }
                    if showsRider { rider }
                }
                .padding(.vertical, 8)
            } else {
                HStack(spacing: 8) {
                    date
                        .frame(width: TeamsLineMetrics.column(TeamsLineMetrics.dateWidth, scale: textScale), alignment: .leading)
                    TeamsRaceMark(race: win.race)
                    HStack(spacing: 6) {
                        name.lineLimit(1)
                        detail.fixedSize()
                        Spacer(minLength: 0)
                    }
                    if showsRider { rider.layoutPriority(1) } else { CategoryBadge(category: win.race.cat) }
                }
            }
        }
        .padding(.horizontal, TeamsLineMetrics.inset)
        .frame(minHeight: TeamsLineMetrics.rowHeight)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    private var date: some View {
        Text(TeamsLogic.dayMonth(win.fecha))
            .ccFont(.s12)
            .monospacedDigit()
            .foregroundStyle(AppTheme.textMuted)
    }

    private var name: some View {
        Text(win.race.displayName(cleanFeminine: cleanFeminine))
            .ccFont(.s14, weight: .medium)
    }

    @ViewBuilder private var detail: some View {
        if let text = TeamsLogic.winDetail(win) {
            HStack(spacing: 4) {
                Text(text)
                    .ccFont(.s12)
                    .foregroundStyle(AppTheme.textMuted)
                if win.kind == "stage", let type = TeamsLogic.chronoType(win.crono) {
                    StageTypeText(primaryType: type.primary, secondaryType: type.secondary)
                }
            }
        }
    }

    @ViewBuilder private var rider: some View {
        if let lastName = win.lastName {
            Text(lastName)
                .ccFont(.s12)
                .foregroundStyle(AppTheme.textMuted)
                .lineLimit(1)
                .accessibilityLabel(win.corredor)
        }
    }
}

/// «Victorias 2027 | 5» y sus filas, cinco a la vista. Sin victorias, nada.
struct TeamsWinsSection: View {
    let wins: [TeamsWin]
    let showsRider: Bool
    var cleanFeminine = false
    var topPadding: CGFloat = 24
    let open: (TeamsResultsTarget) -> Void
    @State private var showsAll = false

    private static let limit = 5

    var body: some View {
        if !wins.isEmpty {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                HStack(spacing: 8) {
                    Text(LocaleService.t("Victorias \(String(TeamsLogic.season))", "\(String(TeamsLogic.season)) wins"))
                        .ccFont(.s16, weight: .semibold)
                    MetaSeparatorView()
                    Text(String(wins.count))
                        .ccFont(.s16, weight: .medium)
                        .foregroundStyle(AppTheme.textMuted)
                }
                .accessibilityElement(children: .combine)
                .accessibilityAddTraits(.isHeader)
                Spacer(minLength: 8)
                if wins.count > Self.limit {
                    TeamsMoreToggle(expanded: $showsAll,
                                    more: LocaleService.t("Mostrar todas las victorias", "Show all wins"),
                                    less: LocaleService.t("Mostrar menos victorias", "Show fewer wins"))
                }
            }
            .padding(.top, topPadding)
            .padding(.bottom, 8)
            TeamsLinesCard(items: Array(wins.prefix(showsAll ? .max : Self.limit))) { win in
                Button {
                    open(TeamsLogic.winTarget(win))
                } label: {
                    TeamsWinLine(win: win, showsRider: showsRider, cleanFeminine: cleanFeminine)
                }
                .buttonStyle(.plain)
            }
        }
    }
}

/// «Más» / «Menos» junto al titular de un bloque.
struct TeamsMoreToggle: View {
    @Binding var expanded: Bool
    let more: String
    let less: String

    var body: some View {
        Button {
            Haptics.play(.selection)
            expanded.toggle()
        } label: {
            Text(expanded ? LocaleService.t("Menos", "Less") : LocaleService.t("Más", "More"))
                .ccFont(.s12, weight: .semibold)
                .foregroundStyle(AppTheme.accentText)
                .padding(.vertical, 4)
                .padding(.leading, 8)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .padding(.vertical, -4)
        .accessibilityLabel(expanded ? less : more)
    }
}

/// Equipos del corredor, con el actual delante: años y nombre, con la S de stagiaire de las
/// listas de inscritos en los periodos a prueba. Un equipo con ficha la abre.
struct TeamsCareerList: View {
    let teams: [TeamsCareerTeam]
    let isFemale: Bool
    @ScaledMetric(relativeTo: .body) private var textScale: CGFloat = 1

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(teams, id: \.self) { team in
                HStack(spacing: 8) {
                    TeamsLink(route: team.teamId.map(TeamsRoute.team)) {
                        HStack(spacing: 8) {
                            Text(team.years)
                                .monospacedDigit()
                                .foregroundStyle(AppTheme.textMuted)
                                .frame(width: TeamsLineMetrics.column(48, scale: textScale), alignment: .leading)
                                .accessibilityLabel(team.spokenYears)
                            Text(team.teamName)
                                .fontWeight(.medium)
                                .foregroundStyle(.primary)
                                .lineLimit(1)
                        }
                    }
                    .accessibilityElement(children: .combine)
                    if team.isTrainee == true {
                        RiderMarkView(kind: .trainee, isFemale: isFemale)
                    }
                }
                .ccFont(.s12)
                .frame(minHeight: 28)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Destino nativo de una carrera del Calendario previsto (jornada en clásicas,
/// competición en vueltas o lista de inscritos directa cuando es placeholder con lista).
enum TeamsUpcomingDestination: Hashable, Identifiable {
    case race(String)
    case stage(raceDayId: String, raceId: String, title: String)
    case startlist(String)

    var id: String {
        switch self {
        case .race(let id): "race-\(id)"
        case .stage(let dayId, _, _): "stage-\(dayId)"
        case .startlist(let id): "startlist-\(id)"
        }
    }
}

struct TeamsUpcomingDestinationView: View {
    let destination: TeamsUpcomingDestination

    var body: some View {
        switch destination {
        case .race(let raceId):
            RaceDetailView(raceId: raceId)
        case .stage(let raceDayId, let raceId, let title):
            StageDetailView(raceDayId: raceDayId, raceIdHint: raceId, titleHint: title)
        case .startlist(let raceId):
            StartlistView(raceId: raceId)
        }
    }
}

extension TeamsUpcomingDestination {
    /// Resuelve el toque en una carrera del Calendario previsto: las carreras
    /// sin ficha publicada y con lista importada abren directamente la lista
    /// de inscritos; las de un día con ficha abren Jornada y las vueltas, Competición.
    @MainActor
    static func resolve(for teamRace: TeamsRace) async -> (destination: TeamsUpcomingDestination?, placeholder: PlaceholderModalItem?) {
        do {
            async let raceReq = SupabaseService.shared.race(byId: teamRace.raceId)
            async let daysReq = SupabaseService.shared.raceDayIds(byRaceId: teamRace.raceId)
            let race = try await raceReq
            let dayIds = try await daysReq
            let hasDays = !dayIds.isEmpty
            if race.isCancelled {
                return (nil, PlaceholderModalItem(race: race, raceDay: nil, websiteUrl: race.websiteUrl, hasPublishedDays: hasDays))
            }
            if RaceLogic.opensStartlistDirectly(race, hasPublishedDays: hasDays) {
                return (.startlist(race.id), nil)
            }
            if race.raceFormat == "one_day", let firstDayId = dayIds.first {
                return (.stage(raceDayId: firstDayId, raceId: race.id, title: race.localizedName), nil)
            }
            if hasDays {
                return (.race(race.id), nil)
            }
            return (nil, PlaceholderModalItem(race: race, raceDay: nil, websiteUrl: race.websiteUrl, hasPublishedDays: false))
        } catch {
            // Sin red o error puntual: la ficha de carrera muestra su propio aviso y reintento.
            return (.race(teamRace.raceId), nil)
        }
    }
}

/// Puesto final con «.º» («.ª» en femenino); el acento para la victoria.
/// Tarjeta de 3 cifras tabulares de temporada (Ruta: Días | Puntos UCI | Victorias;
/// CX: Carreras | Podios | Victorias) en neutro tabular (cero lima).
struct RiderSeasonKpiCard: View {
    let metrics: [(value: String, label: String)]
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        Group {
            if typeSize.isAccessibilitySize {
                VStack(spacing: 0) {
                    ForEach(Array(metrics.enumerated()), id: \.offset) { index, item in
                        if index > 0 { Divider() }
                        HStack(alignment: .firstTextBaseline, spacing: 10) {
                            Text(item.label)
                                .ccFont(.s14)
                                .foregroundStyle(AppTheme.textMuted)
                                .fixedSize(horizontal: false, vertical: true)
                            Spacer(minLength: 8)
                            Text(item.value)
                                .ccFont(.s20, weight: .bold)
                                .monospacedDigit()
                                .foregroundStyle(.primary)
                                .fixedSize()
                        }
                        .padding(.horizontal, 12)
                        .padding(.vertical, 10)
                        .accessibilityElement(children: .combine)
                    }
                }
            } else {
                HStack(spacing: 0) {
                    ForEach(Array(metrics.enumerated()), id: \.offset) { index, item in
                        if index > 0 {
                            Rectangle()
                                .fill(AppTheme.border)
                                .frame(width: 1, height: 32)
                                .accessibilityHidden(true)
                        }
                        VStack(spacing: 2) {
                            Text(item.value)
                                .ccFont(.s20, weight: .bold)
                                .monospacedDigit()
                                .foregroundStyle(.primary)
                                .lineLimit(1)
                                .minimumScaleFactor(0.8)
                            Text(item.label)
                                .ccFont(.s12)
                                .foregroundStyle(AppTheme.textMuted)
                                .lineLimit(1)
                                .minimumScaleFactor(0.8)
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                        .padding(.horizontal, 6)
                        .accessibilityElement(children: .combine)
                    }
                }
            }
        }
        .ccCardSurface()
    }
}

struct TeamsPositionText: View {
    let position: Int?
    var irm: String? = nil
    let feminine: Bool

    var body: some View {
        let hasIrm = !(irm ?? "").isEmpty
        let text = TeamsLogic.positionText(position, irm: irm, feminine: feminine)
        Text(text)
            .ccFont(hasIrm ? .s12 : .s14, weight: hasIrm ? .semibold : .bold)
            .monospacedDigit()
            .foregroundStyle(hasIrm ? AnyShapeStyle(AppTheme.textMuted) : AnyShapeStyle(.primary))
            .lineLimit(1)
            .accessibilityLabel(text)
    }
}

/// Prueba disputada por el equipo: su mejor corredor (apellido) y su puesto.
/// El apellido abre la ficha del corredor; el resto de la fila, la clasificación.
struct TeamsTeamResultLine: View {
    let result: TeamsTeamResult
    var cleanFeminine = false
    @Environment(\.dynamicTypeSize) private var typeSize
    @ScaledMetric(relativeTo: .body) private var textScale: CGFloat = 1

    var body: some View {
        Group {
            if typeSize.stacksTeamsRows {
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 8) {
                        date
                        Spacer(minLength: 0)
                        TeamsPositionText(position: result.puesto, feminine: cleanFeminine)
                    }
                    HStack(spacing: 8) {
                        TeamsRaceMark(race: result.race)
                        name.fixedSize(horizontal: false, vertical: true)
                    }
                    rider
                }
                .padding(.vertical, 8)
            } else {
                HStack(spacing: 8) {
                    date
                        .frame(width: TeamsLineMetrics.column(TeamsLineMetrics.dateRangeWidth, scale: textScale), alignment: .leading)
                    TeamsRaceMark(race: result.race)
                    name.lineLimit(1)
                    rider
                        .layoutPriority(1)
                    TeamsPositionText(position: result.puesto, feminine: cleanFeminine)
                        .frame(width: TeamsLineMetrics.column(TeamsLineMetrics.positionWidth, scale: textScale), alignment: .trailing)
                }
            }
        }
        .padding(.horizontal, TeamsLineMetrics.inset)
        .frame(minHeight: TeamsLineMetrics.rowHeight)
        .contentShape(Rectangle())
    }

    private var date: some View {
        Text(TeamsLogic.dateRange(start: result.race.inicio, end: result.race.fin))
            .ccFont(.s12)
            .monospacedDigit()
            .foregroundStyle(AppTheme.textMuted)
    }

    private var name: some View {
        Text(result.race.displayName(cleanFeminine: cleanFeminine))
            .ccFont(.s14, weight: .medium)
            .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var rider: some View {
        RiderLink(riderId: result.corredorId) {
            Text(result.corredorApellido)
                .ccFont(.s12)
                .foregroundStyle(AppTheme.textMuted)
                .lineLimit(1)
                .frame(minHeight: TeamsLineMetrics.rowHeight)
        }
        .accessibilityLabel(result.corredor)
    }
}

/// Sin datos ni copia en disco (sin conexión): aviso y reintento.
struct TeamsUnavailableView: View {
    let retry: () async -> Void

    var body: some View {
        ContentUnavailableView {
            Label(LocaleService.t("Sin conexión", "No connection"), systemImage: "wifi.slash")
        } description: {
            Text(LocaleService.t("No se han podido cargar los datos.", "The data could not be loaded."))
        } actions: {
            Button(LocaleService.t("Reintentar", "Retry")) { Task { await retry() } }
                .buttonStyle(.bordered)
                .tint(.primary)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}
