import CoreText
import SwiftUI

// Componentes de la pantalla de resultados — espejo de `ResultsComposables.kt`
// (Android), que a su vez replica `js/resultados.js` (web).

// ── Etiqueta de la pestaña de clasificación ────────────────────────

func resultsClassLabel(_ classKind: String) -> String {
    switch classKind {
    case "gc": return LocaleService.t("General", "GC")
    case "points": return LocaleService.t("Puntos", "Points")
    case "kom": return LocaleService.t("Montaña", "KOM")
    case "youth": return LocaleService.t("Jóvenes", "Youth")
    case "teams": return LocaleService.t("Equipos", "Teams")
    default: return LocaleService.t("Etapa", "Stage")   // "stage" y fallback
    }
}

/// Header simple para clasificación final / carrera de un día sin raceDay.
struct ResultsPlainHeader: View {
    let race: Race

    var body: some View {
        HStack(spacing: 8) {
            if let cc = race.countryCode, !cc.isEmpty {
                CountryFlag(countryCode: cc)
            }
            Text(race.localizedName)
                .ccFont(.s16, weight: .semibold)
                .lineLimit(2)
            Spacer()
            RaceLogo(race.logoUrl, size: 36)
        }
        .padding()
        .frame(maxWidth: .infinity, alignment: .leading)
        .ccCardSurface()
    }
}

/// Celda de la banda de etapas y de categorías: el fondo de banda de las demás
/// celdas y de las zonas de flecha; la activa lleva el acento al 15 % y el
/// texto de acento. En las Grandes Vueltas la activa lleva el color de la carrera.
private struct ResultsBandCell: View {
    let label: String
    let selected: Bool
    var accessibilityLabel: String? = nil
    let onTap: () -> Void
    @Environment(\.raceAccent) private var raceAccent

    var body: some View {
        Button(action: onTap) {
            // Sin recortar: una celda de texto largo («Contrarrelojistas» en el
            // orden de salida) toma su ancho y las demás se reparten el resto.
            Text(label)
                .ccFont(.s14, weight: selected ? .bold : .semibold)
                .foregroundStyle(selected ? raceAccent?.ink ?? AppTheme.accentText : AppTheme.textMuted)
                .lineLimit(1)
                .fixedSize()
                .padding(.horizontal, 8)
                .frame(minWidth: 44, maxWidth: .infinity, maxHeight: .infinity)
                .background {
                    ZStack {
                        AppTheme.railBackground
                        if selected { raceAccent?.fill ?? Color.accentColor.opacity(0.15) }
                    }
                }
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(accessibilityLabel ?? label)
        .accessibilityAddTraits(selected ? [.isSelected] : [])
    }
}

/// Selector de etapa (P · 1 · 2 · … · F) y de categoría de Ciclocross: banda
/// enmarcada como la tira de documentos. Si las celdas caben, la banda ocupa
/// el 100 % del ancho y cada una el 1/n (con cuatro categorías, el 25 %); si no
/// caben (21 etapas), es un carril con flechas que centra la celda activa.
struct ResultsStageSelector: View {
    let stageKeys: [String]
    let activeKey: String?
    let onSelect: (String) -> Void
    var labelForKey: ((String) -> String)? = nil
    var accessibilityLabelForKey: ((String) -> String)? = nil
    /// Con letra grande la banda crece con ella, como la tira de documentos.
    @ScaledMetric(relativeTo: .caption) private var textScale: CGFloat = 1

    private static let height: CGFloat = 48

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 0) { cells }
                .frame(maxWidth: .infinity)
                .frame(height: Self.height * textScale)
                .ccCardSurface()
            ResultsScrollRail(
                height: Self.height, spacing: 0, framed: true,
                scrollTarget: activeKey.map { AnyHashable($0) }
            ) { cells }
        }
    }

    @ViewBuilder private var cells: some View {
        ForEach(Array(stageKeys.enumerated()), id: \.element) { index, key in
            ResultsBandCell(
                label: label(for: key),
                selected: key == activeKey,
                accessibilityLabel: accessibilityLabel(for: key)
            ) { onSelect(key) }
                .id(key)
        }
    }

    /// "final"→F · "0"→P · "3"/"3A" → el número con su sufijo de sector.
    private func label(for key: String) -> String {
        if let labelForKey { return labelForKey(key) }
        if key == "final" { return LocaleService.t("F", "F") }
        let p = UciResultsLogic.parseResultStageKey(key)
        if p.stageNumber == 0 { return "P" }
        return "\(p.stageNumber.map(String.init) ?? "")\(p.suffix)"
    }

    private func accessibilityLabel(for key: String) -> String {
        if let accessibilityLabelForKey { return accessibilityLabelForKey(key) }
        if key == "final" {
            return LocaleService.t("Clasificación final", "Final classification")
        }
        let p = UciResultsLogic.parseResultStageKey(key)
        if p.stageNumber == 0 {
            return LocaleService.t("Prólogo", "Prologue")
        }
        return LocaleService.t(
            "Etapa \(p.stageNumber.map(String.init) ?? "")\(p.suffix)",
            "Stage \(p.stageNumber.map(String.init) ?? "")\(p.suffix)"
        )
    }
}

/// Deslizamiento lateral sobre una clasificación: pasa a la anterior o a la
/// siguiente de `options` con la transición de Hoy (el contenido sale por el
/// lado del gesto y el nuevo entra por el contrario). Ignora el borde
/// izquierdo (retroceso del sistema) y los gestos que empiezan en vertical.
private struct ClassificationSwipe: ViewModifier {
    let options: [String]
    let current: String?
    let onSelect: (String) -> Void

    @State private var offset: CGFloat = 0
    @State private var width: CGFloat = 0
    @State private var isAnimating = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        content
            .offset(x: offset)
            .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
            .gesture(HorizontalSwipeRecognizer(isEnabled: !isAnimating && options.count > 1) { h in
                guard abs(h) > 60, let current, let index = options.firstIndex(of: current) else { return }
                let target = index + (h < 0 ? 1 : -1)
                guard options.indices.contains(target) else { return }
                Haptics.play(.selection)
                select(options[target], forward: h < 0)
            })
    }

    private func select(_ key: String, forward: Bool) {
        guard !reduceMotion, width > 0 else { onSelect(key); return }
        isAnimating = true
        let outDirection: CGFloat = forward ? -1 : 1
        withAnimation(.easeOut(duration: 0.15)) { offset = outDirection * width }
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(150))
            onSelect(key)
            offset = -outDirection * width
            withAnimation(.easeOut(duration: 0.2)) { offset = 0 }
            try? await Task.sleep(for: .milliseconds(200))
            isAnimating = false
        }
    }
}

/// Arrastre horizontal resuelto en UIKit. El eje se decide al empezar: un
/// arrastre vertical hace fallar el reconocedor y el `ScrollView` que contiene
/// la clasificación se desplaza sin competencia; uno horizontal impide el
/// desplazamiento vertical mientras dura. Con un `DragGesture` simultáneo, la
/// lista se movía en vertical durante el deslizamiento y un desplazamiento
/// vertical con componente lateral cambiaba de clasificación.
private struct HorizontalSwipeRecognizer: UIGestureRecognizerRepresentable {
    let isEnabled: Bool
    let onEnded: (CGFloat) -> Void

    func makeCoordinator(converter: CoordinateSpaceConverter) -> Coordinator { Coordinator() }

    func makeUIGestureRecognizer(context: Context) -> UIPanGestureRecognizer {
        let recognizer = UIPanGestureRecognizer()
        recognizer.delegate = context.coordinator
        return recognizer
    }

    func updateUIGestureRecognizer(_ recognizer: UIPanGestureRecognizer, context: Context) {
        recognizer.isEnabled = isEnabled
    }

    func handleUIGestureRecognizerAction(_ recognizer: UIPanGestureRecognizer, context: Context) {
        guard recognizer.state == .ended else { return }
        onEnded(recognizer.translation(in: recognizer.view).x)
    }

    @MainActor
    final class Coordinator: NSObject, UIGestureRecognizerDelegate {
        func gestureRecognizerShouldBegin(_ recognizer: UIGestureRecognizer) -> Bool {
            guard let pan = recognizer as? UIPanGestureRecognizer else { return false }
            let translation = pan.translation(in: pan.view)
            let startX = pan.location(in: nil).x - translation.x
            return startX > 24 && abs(translation.x) > abs(translation.y) * 1.5
        }

        /// El desplazamiento vertical espera a que este reconocedor falle. Los
        /// carriles horizontales (selector de etapas, rondas) no esperan.
        func gestureRecognizer(
            _ recognizer: UIGestureRecognizer,
            shouldBeRequiredToFailBy other: UIGestureRecognizer
        ) -> Bool {
            guard let scrollView = other.view as? UIScrollView,
                  other === scrollView.panGestureRecognizer else { return false }
            return scrollView.contentSize.width <= scrollView.bounds.width + 1
        }
    }
}

extension View {
    func classificationSwipe(options: [String], current: String?, onSelect: @escaping (String) -> Void) -> some View {
        modifier(ClassificationSwipe(options: options, current: current, onSelect: onSelect))
    }
}

/// Pestaña de la banda de clasificaciones: el color del maillot, si la
/// clasificación lo declara, va pegado al borde superior de la celda (Etapa y
/// Equipos no lo llevan); la activa, con texto principal en negrita y
/// subrayado de acento de 2 pt; las inactivas, en gris. En las Grandes Vueltas
/// la activa se rellena con el color de la carrera.
private struct ResultsBandTab: View {
    let label: String
    let selected: Bool
    let tint: Color?
    let onTap: () -> Void
    @Environment(\.raceAccent) private var raceAccent

    var body: some View {
        Button(action: onTap) {
            VStack(spacing: 0) {
                (tint ?? Color.clear).frame(height: 3)
                Text(label)
                    .ccFont(.s13, weight: selected ? .bold : .semibold)
                    .foregroundStyle(selected ? raceAccent?.ink ?? Color.primary : AppTheme.textMuted)
                    .lineLimit(1)
                    // Sin truncar: un rótulo más ancho que el 1/n («Montaña»)
                    // toma su ancho y las demás pestañas se reparten el resto;
                    // si no caben todas, la banda pasa a carril con flechas.
                    .fixedSize()
                    .padding(.horizontal, 8)
                    .frame(minWidth: 44, maxWidth: .infinity, minHeight: 39, maxHeight: .infinity)
                Rectangle()
                    .fill(selected ? raceAccent?.ink ?? Color.accentColor : Color.clear)
                    .frame(height: 2)
            }
            .background(selected ? raceAccent?.fill ?? AppTheme.railBackground : AppTheme.railBackground)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? [.isSelected] : [])
    }
}

/// Banda de pestañas de clasificación: mismo fondo y mismos separadores que la
/// de etapas. Si caben, cada pestaña ocupa su ancho natural más una parte igual
/// del sobrante; si no, carril con flechas que centra la activa.
struct ResultsClassTabsBar: View {
    let stages: [RaceUciStage]
    let classificationConfig: [RaceClassificationConfig]
    let activeClassKind: String
    let onSelectClass: (String) -> Void
    @ScaledMetric(relativeTo: .caption) private var textScale: CGFloat = 1

    private static let height: CGFloat = 44

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 0) { tabs }
                .frame(maxWidth: .infinity)
                .frame(height: Self.height * textScale)
                .ccCardSurface()
            ResultsScrollRail(
                height: Self.height, spacing: 0, framed: true,
                scrollTarget: AnyHashable(activeClassKind)
            ) { tabs }
        }
    }

    @ViewBuilder private var tabs: some View {
        ForEach(Array(stages.enumerated()), id: \.element.id) { index, st in
            let config = classificationConfig.first { $0.classKind == st.classKind }
            ResultsBandTab(
                label: config.map { UciResultsLogic.classificationLabel($0, isEn: LocaleService.shouldShowEnglishContent) }
                    ?? resultsClassLabel(st.classKind),
                selected: st.classKind == activeClassKind,
                tint: UciResultsLogic.classificationColor(config).map { Color(hex: $0) }
            ) { onSelectClass(st.classKind) }
                .id(st.classKind)
        }
    }
}

/// Línea de estado de la clasificación («General · Oficial») con el filtro de
/// equipos en el extremo derecho. En las carreras de un día no hay pestañas y
/// la línea solo lleva el estado. Reserva el alto del filtro desde el primer
/// pintado: la lista de equipos llega con la tabla.
struct ResultsStatusFilterRow: View {
    let stage: RaceUciStage
    let classificationLabel: String
    let showClassificationLabel: Bool
    let teamsAvailable: [String]
    let selectedTeam: String?
    let onSelectTeam: (String?) -> Void

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 8) { status; filter }
            VStack(alignment: .leading, spacing: 0) {
                status
                HStack { Spacer(minLength: 0); filter }
            }
        }
        .frame(minHeight: 44)
    }

    private var status: some View {
        ResultsPublicationStatus(
            stage: stage,
            classificationLabel: classificationLabel,
            showClassificationLabel: showClassificationLabel
        )
    }

    @ViewBuilder private var filter: some View {
        if teamsAvailable.count >= 2 {
            ResultsTeamFilter(teams: teamsAvailable, selected: selectedTeam, onSelect: onSelectTeam)
        }
    }
}

/// Filtro por equipo: «Equipo ▾» en reposo; con un equipo elegido, su nombre en
/// una etiqueta de acento con una x que lo quita. La lista conserva «Todos los
/// equipos» como primer elemento y marca el equipo elegido.
private struct ResultsTeamFilter: View {
    let teams: [String]
    let selected: String?
    let onSelect: (String?) -> Void

    var body: some View {
        let allLabel = LocaleService.t("Todos los equipos", "All teams")
        let title = LocaleService.t("Equipo", "Team")
        HStack(spacing: 0) {
            Menu {
                Picker(title, selection: Binding(get: { selected }, set: { onSelect($0) })) {
                    Text(allLabel).tag(String?.none)
                    ForEach(teams, id: \.self) { team in
                        Text(team).tag(String?.some(team))
                    }
                }
                .pickerStyle(.inline)
            } label: {
                HStack(spacing: 6) {
                    Text(selected ?? title)
                        .ccFont(.s14, weight: .semibold)
                        .lineLimit(1)
                        // Mide lo que ocupa su texto, con tope de 140 pt.
                        .frame(maxWidth: 140, alignment: .leading)
                        .fixedSize(horizontal: true, vertical: false)
                    if selected == nil {
                        Image(ccSymbol: "chevron.down")
                            // 10 pt que crecen con la letra.
                            .font(.custom(CCTypeface.postScriptName(.semibold), size: 10, relativeTo: .caption2))
                    }
                }
                .padding(.leading, 12)
                .padding(.trailing, selected == nil ? 12 : 4)
                .frame(minHeight: 32)
                .minimumHitArea(CGSize(width: 44, height: 32))
            }
            .accessibilityLabel(LocaleService.t("Filtrar por equipo", "Filter by team"))
            .accessibilityValue(selected ?? allLabel)

            if selected != nil {
                Button { onSelect(nil) } label: {
                    Image(ccSymbol: "xmark")
                        .font(.cc(11, weight: .bold))
                        .frame(width: 32, height: 32)
                        .minimumHitArea(CGSize(width: 32, height: 32))
                }
                .buttonStyle(.plain)
                .foregroundStyle(AppTheme.accentText)
                .accessibilityLabel(LocaleService.t("Quitar el filtro de equipo", "Clear team filter"))
            }
        }
        .tint(selected == nil ? Color.accentColor : AppTheme.accentText)
        .background(selected == nil ? AppTheme.cardBackground : Color.accentColor.opacity(0.15))
        .clipShape(RoundedRectangle(cornerRadius: AppTheme.Radius.surface, style: .continuous))
        .overlay {
            if selected == nil {
                RoundedRectangle(cornerRadius: AppTheme.Radius.surface, style: .continuous)
                    .stroke(AppTheme.border, lineWidth: 1)
            }
        }
        // Objetivo táctil de 44 pt sin ensanchar la etiqueta.
        .padding(.vertical, 6)
        .contentShape(Rectangle())
    }
}

/// Carril enmarcado: superficie de tarjeta, sin filete.
private struct ResultsRailSurface: ViewModifier {
    let framed: Bool

    @ViewBuilder
    func body(content: Content) -> some View {
        if framed {
            content.ccCardSurface()
        } else {
            content
        }
    }
}

private struct ActionStripStretchesKey: EnvironmentKey {
    static let defaultValue = false
}

extension EnvironmentValues {
    /// Las celdas de la tira de acciones se reparten el ancho disponible en
    /// lugar de conservar el ancho fijo (`ResultsFittingRail`).
    var actionStripStretches: Bool {
        get { self[ActionStripStretchesKey.self] }
        set { self[ActionStripStretchesKey.self] = newValue }
    }
}

private struct ResultsTeamColumnWidthKey: EnvironmentKey {
    static let defaultValue: CGFloat? = nil
}

extension EnvironmentValues {
    /// Ancho de la columna Equipo de `ResultsClassificationTable`; `nil`, el
    /// equipo va bajo el corredor. Lo fija la pantalla, que ya conoce su ancho:
    /// medirlo en la tabla la pintaría primero con dos líneas.
    var resultsTeamColumnWidth: CGFloat? {
        get { self[ResultsTeamColumnWidthKey.self] }
        set { self[ResultsTeamColumnWidthKey.self] = newValue }
    }
}

/// Tira de acciones enmarcada de los documentos (jornada, clasificaciones,
/// competición y ficha de ciclocross). Si cada celda conserva su ancho mínimo
/// (`ActionStripTile.minimumWidth`), las celdas se reparten a partes iguales
/// todo el ancho, sea cual sea el de la pantalla (tercios, mitades; una sola
/// celda la ocupa entera), sin hueco a la derecha; si no caben, la tira es el
/// carril con desplazamiento y flechas de siempre.
struct ResultsFittingRail<Content: View>: View {
    let height: CGFloat
    @ViewBuilder let content: () -> Content
    /// Con letra grande la tira crece con ella (las celdas, `ActionStripTile`, también).
    @ScaledMetric(relativeTo: .caption) private var textScale: CGFloat = 1

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 0) { content() }
                .environment(\.actionStripStretches, true)
                // El filete final de la última celda queda 1 pt fuera de la
                // banda, que lo recorta: sin él al repartir el ancho.
                .padding(.trailing, -1)
                .frame(maxWidth: .infinity)
                .frame(height: height * textScale)
                .ccCardSurface()
            ResultsScrollRail(height: height, spacing: 0, framed: true) { content() }
        }
    }
}

/// Carril horizontal con zonas de flecha independientes, como el componente
/// web `cc-scroll-arrow`. Las flechas aparecen únicamente cuando hay desborde y
/// permanecen en los extremos sin tapar el contenido.
struct ResultsScrollRail<Content: View>: View {
    let height: CGFloat
    let spacing: CGFloat
    var framed = false
    /// En la variante enmarcada (tira de acciones) el alto crece con la letra, como sus celdas.
    @ScaledMetric(relativeTo: .caption) private var textScale: CGFloat = 1
    private var railHeight: CGFloat { framed ? height * textScale : height }
    /// Elemento que debe quedar a la vista (p. ej. la pestaña activa tras
    /// cambiarla con un deslizamiento).
    var scrollTarget: AnyHashable? = nil
    let content: Content

    @State private var metrics = Metrics()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private enum Edge: Hashable { case leading, trailing }
    private struct Metrics: Equatable {
        var overflows = false
        var atStart = true
        var atEnd = true
    }

    init(
        height: CGFloat,
        spacing: CGFloat,
        framed: Bool = false,
        scrollTarget: AnyHashable? = nil,
        @ViewBuilder content: () -> Content
    ) {
        self.height = height
        self.spacing = spacing
        self.framed = framed
        self.scrollTarget = scrollTarget
        self.content = content()
    }

    var body: some View {
        ScrollViewReader { proxy in
            HStack(spacing: 0) {
                if metrics.overflows {
                    arrow(forward: false, enabled: !metrics.atStart) {
                        if reduceMotion {
                            proxy.scrollTo(Edge.leading, anchor: .leading)
                        } else {
                            withAnimation(.smooth) { proxy.scrollTo(Edge.leading, anchor: .leading) }
                        }
                    }
                }

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: spacing) {
                        Color.clear.frame(width: 1, height: railHeight).id(Edge.leading)
                        content
                        Color.clear.frame(width: 1, height: railHeight).id(Edge.trailing)
                    }
                }
                .onScrollGeometryChange(for: Metrics.self) { geometry in
                    let maximum = max(0, geometry.contentSize.width - geometry.containerSize.width)
                    return Metrics(
                        overflows: maximum > 2,
                        atStart: geometry.contentOffset.x <= 1,
                        atEnd: geometry.contentOffset.x >= maximum - 1
                    )
                } action: { _, value in
                    metrics = value
                }
                .onAppear {
                    if let target = scrollTarget { proxy.scrollTo(target, anchor: .center) }
                }
                .onChange(of: scrollTarget) { _, target in
                    guard let target else { return }
                    if reduceMotion {
                        proxy.scrollTo(target, anchor: .center)
                    } else {
                        withAnimation(.smooth) { proxy.scrollTo(target, anchor: .center) }
                    }
                }

                if metrics.overflows {
                    arrow(forward: true, enabled: !metrics.atEnd) {
                        if reduceMotion {
                            proxy.scrollTo(Edge.trailing, anchor: .trailing)
                        } else {
                            withAnimation(.smooth) { proxy.scrollTo(Edge.trailing, anchor: .trailing) }
                        }
                    }
                }
            }
            .frame(maxWidth: .infinity)
            .frame(height: railHeight)
            .modifier(ResultsRailSurface(framed: framed))
        }
    }

    private func arrow(forward: Bool, enabled: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            // Crece con la letra, como los rótulos de la banda.
            Image(ccSymbol: forward ? "chevron.right" : "chevron.left")
                .ccFont(.s14, weight: .semibold)
                .frame(width: 44)
                .frame(maxHeight: .infinity)
                .background(AppTheme.railBackground)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .foregroundStyle(AppTheme.textMuted.opacity(enabled ? 1 : 0.48))
        .disabled(!enabled)
        .accessibilityLabel(
            forward
                ? LocaleService.t("Más elementos", "More items")
                : LocaleService.t("Elementos anteriores", "Previous items")
        )
    }
}

/// Pestaña de clasificación (`.res-tab`): filete superior con el color del
/// maillot si la clasificación lo declara (Etapa permanece neutra); la activa,
/// como el menú principal, con texto principal y subrayado de acento de 2 pt,
/// sin fondo; las inactivas en gris. Compartida con Ciclocross.
struct ResultsClassificationTab: View {
    let label: String
    let selected: Bool
    let tint: Color?
    let onTap: () -> Void

    var body: some View {
        Button(action: onTap) {
            VStack(spacing: 0) {
                Group {
                    if let tint {
                        tint
                    } else {
                        Color.clear
                    }
                }
                .frame(height: 3)
                .padding(.horizontal, 10)

                Text(label)
                    .ccFont(.s13, weight: selected ? .bold : .semibold)
                    .foregroundStyle(selected ? Color.primary : AppTheme.textMuted)
                    .padding(.horizontal, 10)
                    .frame(minHeight: 39)

                Rectangle()
                    .fill(selected ? Color.accentColor : Color.clear)
                    .frame(height: 2)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? [.isSelected] : [])
    }
}

struct ResultsPublicationStatus: View {
    let stage: RaceUciStage
    let classificationLabel: String
    var showClassificationLabel = true

    private var isOfficial: Bool { stage.publicationStatus == "official" }

    var body: some View {
        HStack(spacing: 12) {
            if showClassificationLabel {
                Text(classificationLabel)
                    .ccFont(.s16, weight: .semibold)
                    .foregroundStyle(.primary)
            }
            Text(isOfficial
                 ? LocaleService.t("Oficial", "Official")
                 : LocaleService.t("Provisional", "Provisional"))
                .ccFont(.s13)
                .foregroundStyle(AppTheme.textMuted)
            if !isOfficial, UciResultsLogic.classificationIsUpdating(stage) {
                // Solo el indicador giratorio, sin texto, sobre el acento
                // atenuado con 6 de relleno y sin radio, como la web.
                ProgressView()
                    .controlSize(.mini)
                    .tint(.accentColor)
                    .padding(6)
                    .background(Color.accentColor.opacity(0.12))
                    .accessibilityElement(children: .ignore)
                .accessibilityLabel(LocaleService.t(
                    "Clasificación actualizándose",
                    "Classification updating"
                ))
            }
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
    }
}

/// «Última actualización» de una clasificación provisional, en línea propia
/// bajo el estado: en la fila del filtro de equipos o en la del título no
/// cabe completa.
struct ResultsLastUpdate: View {
    let stage: RaceUciStage

    var body: some View {
        let live = UciResultsLogic.classificationIsUpdating(stage)
        if stage.publicationStatus != "official", let raw = stage.lastSyncedAt,
           let time = DateFormatting.formatResultsSyncedAt(raw, timeOnly: live) {
            Text((live ? LocaleService.t("Act", "Upd") : LocaleService.t("Última actualización", "Last update")) + ": " + time)
                .ccFont(.s13)
                .foregroundStyle(AppTheme.textMuted)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

// ── Tabla de una clasificación ─────────────────────────────────────

/// Filas de una clasificación ya resueltas (corredores fuera de la startlist y
/// equipos con override). Compartidas entre la tabla visible y la precarga de
/// las clasificaciones contiguas, como los días vecinos de Hoy.
struct ResultsRowsBundle {
    let rows: [RaceUciResultRow]
    let byRider: [String: ResolvedRider]
    let byTeamOverride: [String: Team]
}

@MainActor
final class ResultsRowsCache {
    static let shared = ResultsRowsCache()
    private struct Entry { let bundle: ResultsRowsBundle; let token: Int; let savedAt: Date }
    private var entries: [String: Entry] = [:]
    private var inFlight: [String: Task<ResultsRowsBundle?, Never>] = [:]
    /// Una precarga reciente sirve sin volver a la red al entrar en la pestaña.
    private let freshness: TimeInterval = 120

    func cached(_ stageRef: String) -> ResultsRowsBundle? { entries[stageRef]?.bundle }

    /// Filas de la clasificación: de la caché si son recientes y del mismo
    /// token de recarga; si no, de la red (una sola petición por clasificación).
    func bundle(stageRef: String, token: Int, byDorsal: [Int: ResolvedRider], raceYear: Int?) async -> ResultsRowsBundle? {
        if let entry = entries[stageRef], entry.token == token, Date().timeIntervalSince(entry.savedAt) < freshness {
            return entry.bundle
        }
        if let task = inFlight[stageRef] { return await task.value }
        let task = Task { await Self.fetch(stageRef: stageRef, byDorsal: byDorsal, raceYear: raceYear) }
        inFlight[stageRef] = task
        let bundle = await task.value
        inFlight[stageRef] = nil
        if let bundle { entries[stageRef] = Entry(bundle: bundle, token: token, savedAt: Date()) }
        return bundle
    }

    private struct RelegationsEntry { let items: [RaceResultRelegation]; let token: Int; let savedAt: Date }
    private var relegationEntries: [String: RelegationsEntry] = [:]
    private var relegationsInFlight: [String: Task<[RaceResultRelegation]?, Never>] = [:]

    func cachedRelegations(_ raceId: String) -> [RaceResultRelegation]? { relegationEntries[raceId]?.items }

    /// Relegaciones de la carrera, una consulta por carrera con la misma
    /// caducidad y el mismo token que las filas. Si la consulta falla se
    /// devuelve lo último que hubo (o nada) y la tabla se pinta sin avisos.
    func relegations(raceId: String, token: Int) async -> [RaceResultRelegation] {
        if let entry = relegationEntries[raceId], entry.token == token, Date().timeIntervalSince(entry.savedAt) < freshness {
            return entry.items
        }
        let task: Task<[RaceResultRelegation]?, Never>
        if let running = relegationsInFlight[raceId] {
            task = running
        } else {
            task = Task { try? await SupabaseService.shared.raceResultRelegations(raceId: raceId) }
            relegationsInFlight[raceId] = task
        }
        let items = await task.value
        relegationsInFlight[raceId] = nil
        guard let items else { return relegationEntries[raceId]?.items ?? [] }
        relegationEntries[raceId] = RelegationsEntry(items: items, token: token, savedAt: Date())
        return items
    }

    private static func fetch(stageRef: String, byDorsal: [Int: ResolvedRider], raceYear: Int?) async -> ResultsRowsBundle? {
        guard let loaded = try? await SupabaseService.shared.loadResultRows(stageRef: stageRef) else { return nil }
        // Enriquecer por globalRiderId las filas que NO resuelven por dorsal
        // (no-op si todas casan → byRider queda vacío). Espejo de la llamada
        // a `enrichRiders` en `renderClassification` (web).
        let unmatchedIds = loaded
            .filter { $0.dorsalInt.flatMap { byDorsal[$0] } == nil }
            .compactMap(\.globalRiderId)
        var madridCalendar = Calendar(identifier: .gregorian)
        madridCalendar.timeZone = TimeZone(identifier: "Europe/Madrid") ?? .current
        let currentMadridYear = madridCalendar.component(.year, from: Date())
        let enriched = unmatchedIds.isEmpty
            ? [:]
            : await SupabaseService.shared.enrichRidersByGlobalId(
                unmatchedIds,
                includeCurrentTeam: raceYear == currentMadridYear,
                raceId: loaded.first?.raceId
            )
        // Override de equipo: resolver los teamId de override a su equipo canónico.
        let overrideIds = loaded.compactMap(\.teamId)
        let overrides = overrideIds.isEmpty
            ? [:]
            : await SupabaseService.shared.enrichTeamsByIds(overrideIds, year: raceYear)
        return ResultsRowsBundle(rows: loaded, byRider: enriched, byTeamOverride: overrides)
    }
}

/// Tabla de una clasificación. Carga las filas on-demand por stageRef, decide
/// individual vs CRE colapsada, y aplica el filtro por equipo (recalculando m.t.
/// sobre las filas visibles, como `applyTeamFilter` en la web).
struct ResultsTableView: View {
    let stage: RaceUciStage
    let byDorsal: [Int: ResolvedRider]
    let raceTeams: [Team]
    let raceDayPrimaryType: String?
    let raceYear: Int?
    let isOneDay: Bool
    /// Carrera femenina: la columna de corredores se titula «Corredora».
    let isFemale: Bool
    let isEn: Bool
    let selectedTeam: String?
    /// Se incrementa en cada pull-to-refresh del padre; entra en la clave del
    /// `.task` para re-pedir las filas (sin él, el swipe-down no recargaba la
    /// clasificación visible porque `stage.id` no cambia).
    var reloadToken: Int = 0
    /// Desplazamiento de la lista que contiene la tabla (aviso de relegación ↔
    /// fila del relegado). nil = sin desplazamiento.
    var scrollProxy: ScrollViewProxy? = nil
    let onTeamsResolved: ([String]) -> Void

    @State private var rows: [RaceUciResultRow]?
    /// Relegaciones anotadas de la carrera (todas las clasificaciones); la
    /// tabla solo pinta las de la suya.
    @State private var relegations: [RaceResultRelegation] = []
    /// Fallback por globalRiderId para filas que no casan por dorsal. Solo el año
    /// vigente puede completar además el equipo actual.
    @State private var byRider: [String: ResolvedRider] = [:]
    /// Override MANUAL de equipo (mig. 112): teamId de la fila → equipo canónico.
    @State private var byTeamOverride: [String: Team] = [:]

    init(stage: RaceUciStage, byDorsal: [Int: ResolvedRider], raceTeams: [Team], raceDayPrimaryType: String?,
         raceYear: Int?, isOneDay: Bool, isFemale: Bool = false, isEn: Bool, selectedTeam: String?, reloadToken: Int = 0,
         scrollProxy: ScrollViewProxy? = nil,
         onTeamsResolved: @escaping ([String]) -> Void) {
        self.stage = stage
        self.byDorsal = byDorsal
        self.raceTeams = raceTeams
        self.raceDayPrimaryType = raceDayPrimaryType
        self.raceYear = raceYear
        self.isOneDay = isOneDay
        self.isFemale = isFemale
        self.isEn = isEn
        self.selectedTeam = selectedTeam
        self.reloadToken = reloadToken
        self.scrollProxy = scrollProxy
        self.onTeamsResolved = onTeamsResolved
        // Clasificación precargada: la tabla entra ya pintada, sin cargador.
        if let cached = ResultsRowsCache.shared.cached(stage.id) {
            _rows = State(initialValue: cached.rows)
            _byRider = State(initialValue: cached.byRider)
            _byTeamOverride = State(initialValue: cached.byTeamOverride)
        }
        if let cachedRelegations = ResultsRowsCache.shared.cachedRelegations(stage.raceId) {
            _relegations = State(initialValue: cachedRelegations)
        }
    }

    var body: some View {
        Group {
            if stage.isCancelledStage {
                // Etapa CANCELADA: la pestaña "Etapa" no tiene clasificación que
                // mostrar (la carrera no llegó a meta). En vez de una tabla vacía
                // ("sin datos", que se lee como un volcado que falta), el aviso
                // explica QUÉ pasó. Marcador sintético: no hay filas que pedir.
                cancelledStageNotice
            } else if let loaded = rows {
                if loaded.isEmpty {
                    Text(LocaleService.t("No hay datos para esta clasificación.", "No data for this classification."))
                        .ccFont(.s14)
                        .foregroundStyle(AppTheme.textMuted)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(16)
                } else {
                    VStack(spacing: 0) {
                        carriedStandingsNotice
                        table(loaded)
                    }
                }
            } else {
                ProgressView()
                    .frame(maxWidth: .infinity)
                    .padding(24)
            }
        }
        // Clave = etapa + token de recarga: re-pide las filas al cambiar de
        // etapa Y en cada pull-to-refresh. `rows` NO se resetea a nil aquí →
        // la tabla anterior permanece visible mientras recarga (sin parpadeo).
        .task(id: "\(stage.id)#\(reloadToken)") {
            // Marcador sintético de etapa cancelada: no hay filas que pedir.
            if stage.isCancelledStage { onTeamsResolved([]); return }
            async let relegationsLoad = ResultsRowsCache.shared.relegations(raceId: stage.raceId, token: reloadToken)
            guard let bundle = await ResultsRowsCache.shared.bundle(
                stageRef: stage.id, token: reloadToken, byDorsal: byDorsal, raceYear: raceYear
            ), !Task.isCancelled else { return }
            let loadedRelegations = await relegationsLoad
            guard !Task.isCancelled else { return }
            let loaded = bundle.rows, enriched = bundle.byRider, overrides = bundle.byTeamOverride
            relegations = loadedRelegations
            byRider = enriched
            byTeamOverride = overrides
            rows = loaded
            // Equipos disponibles para el filtro (vacío en CRE / pestaña Equipos).
            let isTeams = stage.classKind == "teams"
            let isTtt = UciResultsLogic.isTttStage(
                rows: loaded, classKind: stage.classKind, isTeams: isTeams,
                raceDayPrimaryType: raceDayPrimaryType, stageNumber: stage.stageNumber, isOneDay: isOneDay,
                stageRaceType: stage.raceType
            )
            onTeamsResolved(
                (isTeams || isTtt) ? [] : UciResultsLogic.teamsInClass(rows: loaded, byDorsal: byDorsal, byRider: enriched, byTeamOverride: overrides, isEn: isEn)
            )
        }
    }

    /// Aviso de la pestaña "Etapa" de una jornada CANCELADA (no hay tabla: la
    /// carrera no llegó a meta). Mismo lenguaje que el banner de la ficha.
    /// Espejo de `.res-cancelled-note` (web) y de Android.
    private var cancelledStageNotice: some View {
        HStack(spacing: 6) {
            Image(ccSymbol: "xmark.circle")
                .font(.cc(.caption))
                .accessibilityHidden(true)
            Text(LocaleService.t("Etapa cancelada", "Stage cancelled"))
                .ccFont(.s13, weight: .bold)
        }
        .foregroundStyle(AppTheme.red)
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .background(
            AppTheme.red.opacity(0.10),
            in: RoundedRectangle(cornerRadius: AppTheme.Radius.surface)
        )
        .frame(maxWidth: .infinity)
        .padding(.vertical, 32)
        .accessibilityElement(children: .combine)
    }

    /// Aviso de general ARRASTRADA: en una etapa cancelada las generales que se
    /// ven son las de la etapa anterior (la carrera no se movió). Sin decirlo,
    /// una GC idéntica a la de ayer se lee como un volcado viejo o roto.
    @ViewBuilder
    private var carriedStandingsNotice: some View {
        if let fromNum = stage.carriedFromStage {
            let from = "\(fromNum)\(stage.carriedFromSuffix ?? "")"   // "3A" en dobles sectores
            HStack(spacing: 6) {
                Image(ccSymbol: "info.circle")
                    .font(.cc(.caption))
                    .foregroundStyle(AppTheme.textMuted)
                    .accessibilityHidden(true)
                Text(LocaleService.t(
                    "La clasificación no varía: la etapa se canceló. General tras la etapa \(from).",
                    "Standings unchanged: the stage was cancelled. Classification after stage \(from)."
                ))
                .ccFont(.s13)
                .foregroundStyle(AppTheme.textMuted)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .ccCardSurface()
            .padding(.bottom, 12)
            .accessibilityElement(children: .combine)
        }
    }

    @ViewBuilder
    private func table(_ loaded: [RaceUciResultRow]) -> some View {
        let isTeams = stage.classKind == "teams"
        let isTtt = UciResultsLogic.isTttStage(
            rows: loaded, classKind: stage.classKind, isTeams: isTeams,
            raceDayPrimaryType: raceDayPrimaryType, stageNumber: stage.stageNumber, isOneDay: isOneDay,
            stageRaceType: stage.raceType
        )

        if isTtt {
            ResultsTttTable(rows: loaded, byDorsal: byDorsal, isEn: isEn, byRider: byRider, byTeamOverride: byTeamOverride)
        } else {
            individualTable(loaded, isTeams: isTeams)
        }
    }

    @ViewBuilder
    private func individualTable(_ loaded: [RaceUciResultRow], isTeams: Bool) -> some View {
        // CRI: ganador con su tiempo oficial truncado en notación de prensa (20'52")
        // y el resto con su diferencia sobre los enteros, como una etapa en línea.
        // Señal doble: RaceTypeCode 'ITT' de la etapa o jornada 'itt' (las CRI de un
        // día llegan con el bloque final sin raceType).
        let isItt = UciResultsLogic.isIttStage(
            classKind: stage.classKind,
            isTeams: isTeams,
            stageRaceType: stage.raceType,
            raceDayPrimaryType: raceDayPrimaryType,
            stageNumber: stage.stageNumber,
            isOneDay: isOneDay
        )
        let vms = UciResultsLogic.buildIndividualRows(
            rows: loaded, classKind: stage.classKind, isTeams: isTeams, byDorsal: byDorsal,
            isEn: isEn, raceTeams: raceTeams, isItt: isItt, byRider: byRider, byTeamOverride: byTeamOverride
        )
        // Filtrado por equipo (si aplica) — la lista visible se deriva aquí.
        let visible = (!isTeams && selectedTeam != nil) ? vms.filter { $0.teamName == selectedTeam } : vms
        let isPts = UciResultsLogic.isPointsClass(stage.classKind)
        let valueHeader = isPts
            ? LocaleService.t("Pts", "Pts")
            : LocaleService.t("Tiempo", "Time")
        let display = displayRows(visible)
        // El slot UCI nace solo cuando haya al menos un dato y permanece estable
        // al filtrar por equipo porque pertenece a la clasificación completa.
        let showUciPoints = vms.contains { $0.uciPoints != nil }
        // Relegaciones: solo en la clasificación de etapa de una vuelta y en el
        // resultado de una clásica, sobre las filas visibles.
        let placements = (isTeams || isPts || relegations.isEmpty)
            ? []
            : UciResultsLogic.relegationPlacements(
                relegations, classKind: stage.classKind, stageNumber: stage.stageNumber, visible: visible
            )

        ResultsClassificationTable(
            rows: display, showTeam: !isTeams, showUciPoints: showUciPoints, valueHeader: valueHeader, isFemale: isFemale,
            relegations: placements, scrollProxy: scrollProxy
        )
    }

    /// m.t. dinámico: el 1º visible de cada grupo de gap muestra su gap real;
    /// los siguientes con el mismo gap → m.t. (igual que applyTeamFilter web).
    private func displayRows(
        _ visible: [UciResultsLogic.ResultRowVM]
    ) -> [(vm: UciResultsLogic.ResultRowVM, kind: UciResultsLogic.ValueKind, value: String)] {
        let sameTimeLabel = LocaleService.t("m.t.", "s.t.")
        var prevGap: String?
        return visible.map { vm in
            if vm.valueKind == .gap && !vm.rowGap.isEmpty {
                defer { prevGap = vm.rowGap }
                if let prev = prevGap, vm.rowGap == prev {
                    return (vm, .sameTime, sameTimeLabel)
                }
                return (vm, .gap, vm.rowGap)
            }
            let value = vm.valueKind == .sameTime ? sameTimeLabel : vm.valueText
            return (vm, vm.valueKind, value)
        }
    }
}

// ── Tabla de clasificación (`.res-table`) ──────────────────────────
//
// Presentación común de las clasificaciones, el ránking UCI por equipos y el
// orden de salida: superficie de tarjeta, cabecera de columnas en gris y filas
// separadas por un filete fino, sin franjas ni fondos por fila.

/// Superficie de una tabla de clasificación.
struct ResultsTableSurface<Content: View>: View {
    @ViewBuilder var content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 0) { content() }
            .frame(maxWidth: .infinity, alignment: .leading)
            .ccCardSurface()
    }
}

/// Filete fino bajo la cabecera y entre filas (`Divider` del sistema).
struct ResultsTableRule: View {
    var body: some View {
        Divider()
    }
}

/// Celda de la cabecera de columnas: 12 en negrita, gris.
struct ResultsHeaderCell: View {
    let text: String

    var body: some View {
        Text(text)
            .ccFont(.s12, weight: .bold)
            .foregroundStyle(AppTheme.textMuted)
            .lineLimit(1)
    }
}

/// Medidas comunes de fila y cabecera.
enum ResultsTableMetrics {
    static let horizontalPadding: CGFloat = 9
    static let rowVerticalPadding: CGFloat = 7
    /// Fila de una línea (equipo en su columna o sin equipo): 5 de relleno y
    /// 29 de alto mínimo, que con el filete dan los 30 px de `.res-table` en
    /// la web. Con el equipo en una segunda línea, 7 y 35 (49 px en la web).
    static let compactRowVerticalPadding: CGFloat = 5
    static let rowMinHeight: CGFloat = 35
    static let compactRowMinHeight: CGFloat = 29

    static func verticalPadding(twoLines: Bool) -> CGFloat {
        twoLines ? rowVerticalPadding : compactRowVerticalPadding
    }

    static func minHeight(twoLines: Bool) -> CGFloat {
        twoLines ? rowMinHeight : compactRowMinHeight
    }
    static let headerVerticalPadding: CGFloat = 7
    static let columnSpacing: CGFloat = 8
    static let rankWidth: CGFloat = 32
}

/// Columna de ancho fijo que crece con Dynamic Type hasta 1,6 veces; por
/// encima el texto se reduce (`minimumScaleFactor`) en vez de cortarse.
private struct ResultsColumnWidth: ViewModifier {
    @ScaledMetric(relativeTo: .subheadline) private var scale: CGFloat = 1
    let width: CGFloat
    let alignment: Alignment

    func body(content: Content) -> some View {
        content.frame(width: width * min(scale, 1.6), alignment: alignment)
    }
}

private extension View {
    func resultsColumn(_ width: CGFloat, alignment: Alignment) -> some View {
        modifier(ResultsColumnWidth(width: width, alignment: alignment))
    }
}

/// Columnas de una clasificación. UCI y el valor miden lo que su dato más
/// ancho (o su cabecera) con la letra actual, sin pasar de los anchos fijos de
/// antes. Si algún nombre no cabe entero en una línea junto a ellas, la tabla
/// entera pasa a `stacked`: el nombre ocupa su propia línea a todo el ancho y
/// debajo van equipo, UCI y valor. El equipo que no cabe junto a ellos acaba en
/// puntos suspensivos. Así la letra grande no corta nombres ni parte filas en
/// tres líneas.
struct ResultsColumns: Equatable {
    var rank: CGFloat
    var uci: CGFloat?
    var value: CGFloat
    /// Columna Equipo (iPad); nil si el equipo va bajo el corredor.
    var teamColumn: CGFloat?
    var stacked: Bool
}

struct ResultsClassificationTable: View {
    let rows: [(vm: UciResultsLogic.ResultRowVM, kind: UciResultsLogic.ValueKind, value: String)]
    let showTeam: Bool
    let showUciPoints: Bool
    let valueHeader: String
    /// Categoría o carrera femenina: cabecera «Corredora».
    var isFemale: Bool = false
    /// Relegaciones ya colocadas sobre `rows` (índices de esta lista).
    var relegations: [UciResultsLogic.RelegationPlacement] = []
    /// Lista que contiene la tabla, para ir del aviso a la fila y volver.
    var scrollProxy: ScrollViewProxy? = nil
    /// Enlaza filas y nombres a fichas de Equipos (desactivado en ciclocross).
    var linkEntities: Bool = true

    /// Destino resaltado tras un desplazamiento y su opacidad (fundido).
    @State private var highlightedId: String?
    @State private var highlightOn = false
    @State private var highlightTask: Task<Void, Never>?
    @State private var tableWidth: CGFloat = 0
    @Environment(\.resultsTeamColumnWidth) private var teamColumnWidth
    @Environment(\.legibilityWeight) private var legibilityWeight
    @ScaledMetric(relativeTo: .subheadline) private var scale: CGFloat = 1
    @ScaledMetric(relativeTo: .subheadline) private var size14: CGFloat = 14
    @ScaledMetric(relativeTo: .footnote) private var size13: CGFloat = 13
    @ScaledMetric(relativeTo: .caption) private var size12: CGFloat = 12
    @Environment(\.riderJerseys) private var jerseys

    /// Pila normal: la tabla vive dentro de una fila de un `LazyVStack` cuya
    /// cabecera fijada son las pestañas de clasificación o de categoría. Una
    /// pila perezosa anidada con su propia cabecera fijada se superpondría a
    /// ellas y obligaría a recomponer la tabla en cada fotograma del scroll.
    var body: some View {
        let mixedTeams = Team.mixesNationalSelections(rows.compactMap { $0.vm.team })
        let columns = columns(mixedTeams: mixedTeams)
        ResultsTableSurface {
            ResultsTableHeaderRow(
                showTeam: showTeam,
                valueHeader: valueHeader,
                isFemale: isFemale,
                columns: columns
            )
            ResultsTableRule()
            let noticesByIndex = Dictionary(grouping: relegations, by: \.noticeBeforeIndex)
            let relegationByRow = Dictionary(relegations.map { ($0.rowIndex, $0) }, uniquingKeysWith: { a, _ in a })
            ForEach(rows.indices, id: \.self) { i in
                let entry = rows[i]
                ForEach(noticesByIndex[i] ?? []) { placement in
                    let noticeId = Self.noticeScrollId(placement)
                    ResultsRelegationNotice(placement: placement, isFemale: isFemale) {
                        jump(to: Self.rowScrollId(placement))
                    }
                    .background(highlight(for: noticeId))
                    .id(noticeId)
                    // Encima de las filas vecinas: su zona táctil las invade.
                    .zIndex(1)
                    ResultsTableRule()
                }
                let relegation = relegationByRow[i]
                ResultsRowView(
                    vm: entry.vm, showTeam: showTeam, columns: columns, mixedTeams: mixedTeams,
                    displayKind: entry.kind,
                    displayValue: entry.value,
                    linkEntities: linkEntities,
                    relegatedFrom: relegation?.fromRank,
                    onRelegationTap: relegation.map { placement in
                        { jump(to: Self.noticeScrollId(placement)) }
                    }
                )
                .background(relegation.map { highlight(for: Self.rowScrollId($0)) })
                .id(relegation.map { Self.rowScrollId($0) } ?? "row-\(i)")
                if i < rows.count - 1 { ResultsTableRule() }
            }
        }
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { tableWidth = $0 }
    }

    private func columns(mixedTeams: Bool) -> ResultsColumns {
        let s = min(scale, 1.6)
        let rank = ResultsTableMetrics.rankWidth * s
        let header = font(size12, .bold)
        let valueFont = font(size14, .bold, tabular: true)
        let uciFont = font(size13, .semibold, tabular: true)
        let value = min(rows.reduce(Self.width(valueHeader, header)) { max($0, Self.width($1.value, valueFont)) }, 72 * s)
        let uci: CGFloat? = showUciPoints
            ? min(rows.reduce(Self.width("UCI", header)) { max($0, Self.width(ResultsUciPointsCell.text($1.vm.uciPoints), uciFont)) }, 44 * s)
            : nil
        let team = showTeam ? teamColumnWidth : nil
        // Clasificación por equipos: no hay equipo, corredor ni línea inferior
        // que ganar apilando. El nombre del equipo ocupa su columna y, si no
        // cabe, se parte por palabras solo en su fila.
        guard showTeam, tableWidth > 0 else {
            return ResultsColumns(rank: rank, uci: uci, value: value, teamColumn: team, stacked: false)
        }
        let gap = ResultsTableMetrics.columnSpacing
        let nameWidth = tableWidth - 2 * ResultsTableMetrics.horizontalPadding - rank - gap
            - (team.map { $0 + gap } ?? 0) - (uci.map { $0 + gap } ?? 0) - gap - value
        let nameFont = font(size14, .semibold)
        let fits = rows.allSatisfy { entry in
            var lead: CGFloat = entry.vm.countryCode.isEmpty ? 0 : 17.33 + 5
            if !showTeam, let t = entry.vm.team, t.hasResultBadge(mixed: mixedTeams) { lead += 14 + 5 }
            if !entry.vm.isOut, let id = entry.vm.globalRiderId, jerseys[id] != nil { lead += 16 + 5 }
            return lead + Self.width(entry.vm.riderName.isEmpty ? "-" : entry.vm.riderName, nameFont) <= nameWidth
        }
        if fits { return ResultsColumns(rank: rank, uci: uci, value: value, teamColumn: team, stacked: false) }
        return ResultsColumns(rank: rank, uci: uci, value: value, teamColumn: nil, stacked: true)
    }

    /// Cronometro Sans con el peso de `ccFont` (texto en negrita incluido) y,
    /// en las cifras, dígitos tabulares como `monospacedDigit()`.
    private func font(_ size: CGFloat, _ weight: Font.Weight, tabular: Bool = false) -> UIFont {
        let base = CCTypeface.uiFont(size, CCTypeface.legible(weight, legibilityWeight))
        guard tabular else { return base }
        let descriptor = base.fontDescriptor.addingAttributes([.featureSettings: [[
            UIFontDescriptor.FeatureKey.type: kNumberSpacingType,
            UIFontDescriptor.FeatureKey.selector: kMonospacedNumbersSelector,
        ]]])
        return UIFont(descriptor: descriptor, size: size)
    }

    private static func width(_ text: String, _ font: UIFont) -> CGFloat {
        ceil((text as NSString).size(withAttributes: [.font: font]).width) + 1
    }

    private static func rowScrollId(_ p: UciResultsLogic.RelegationPlacement) -> String { "relegation-row-\(p.id)" }
    private static func noticeScrollId(_ p: UciResultsLogic.RelegationPlacement) -> String { "relegation-notice-\(p.id)" }

    @ViewBuilder
    private func highlight(for id: String) -> some View {
        if highlightedId == id {
            Color.accentColor.opacity(highlightOn ? 0.14 : 0)
        }
    }

    /// Lleva la lista al destino, centrado, y lo tiñe con el acento: 1 s fijo
    /// y medio segundo de fundido, una sola vez.
    private func jump(to id: String) {
        highlightTask?.cancel()
        withAnimation(.smooth) { scrollProxy?.scrollTo(id, anchor: .center) }
        highlightedId = id
        highlightOn = true
        highlightTask = Task { @MainActor in
            try? await Task.sleep(for: .seconds(1))
            guard !Task.isCancelled else { return }
            withAnimation(.easeOut(duration: 0.5)) { highlightOn = false }
            try? await Task.sleep(for: .seconds(0.5))
            guard !Task.isCancelled else { return }
            highlightedId = nil
        }
    }
}

/// Fila de aviso de una relegación, en el hueco que dejó el corredor: flecha
/// roja en la columna # y «Nombre relegado al 144.º». Pulsarla lleva a la fila
/// del corredor.
private struct ResultsRelegationNotice: View {
    let placement: UciResultsLogic.RelegationPlacement
    let isFemale: Bool
    let action: () -> Void

    private static let height: CGFloat = 24
    /// Margen táctil por encima y por debajo hasta los 44 pt.
    private static let touchOutset: CGFloat = 10

    var body: some View {
        let ordinal = UciResultsLogic.ordinalRank(placement.currentRank, isEnglish: LocaleService.isEnglish)
        let suffix = LocaleService.t(
            " \(isFemale ? "relegada" : "relegado") al \(ordinal)",
            " relegated to \(ordinal)"
        )
        Button(action: action) {
            HStack(spacing: ResultsTableMetrics.columnSpacing) {
                Image(ccSymbol: "arrow.down")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(AppTheme.red)
                    .resultsColumn(ResultsTableMetrics.rankWidth, alignment: .center)
                HStack(spacing: 0) {
                    RiderNameText(name: placement.riderName, size: .s12)
                        .foregroundStyle(Color.primary)
                    Text(suffix)
                        .ccFont(.s12)
                        .foregroundStyle(AppTheme.textMuted)
                        .lineLimit(1)
                        .fixedSize()
                        .layoutPriority(1)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(.horizontal, ResultsTableMetrics.horizontalPadding)
            .frame(maxWidth: .infinity, minHeight: Self.height)
            .background(AppTheme.red.opacity(0.07))
            .contentShape(Rectangle().inset(by: -Self.touchOutset))
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(LocaleService.t(
            "\(placement.riderName), \(isFemale ? "relegada" : "relegado") al puesto \(placement.currentRank). Ir a su fila",
            "\(placement.riderName), relegated to \(UciResultsLogic.ordinalRank(placement.currentRank, isEnglish: true)). Go to \(isFemale ? "her" : "his") row"
        ))
        .accessibilityAddTraits(.isButton)
    }
}

private struct ResultsTableHeaderRow: View {
    let showTeam: Bool
    let valueHeader: String
    let isFemale: Bool
    let columns: ResultsColumns

    var body: some View {
        HStack(spacing: ResultsTableMetrics.columnSpacing) {
            ResultsHeaderCell(text: "#")
                .frame(width: columns.rank, alignment: .center)
            ResultsHeaderCell(text: showTeam
                ? LocaleService.t(isFemale ? "Corredora" : "Corredor", "Rider")
                : LocaleService.t("Equipo", "Team"))
                .frame(maxWidth: .infinity, alignment: .leading)
            if showTeam, let teamColumnWidth = columns.teamColumn {
                ResultsHeaderCell(text: LocaleService.t("Equipo", "Team"))
                    .frame(width: teamColumnWidth, alignment: .leading)
            }
            if let uci = columns.uci {
                ResultsHeaderCell(text: "UCI")
                    .frame(width: uci, alignment: .trailing)
            }
            ResultsHeaderCell(text: valueHeader)
                .frame(width: columns.value, alignment: .trailing)
        }
        .padding(.horizontal, ResultsTableMetrics.horizontalPadding)
        .padding(.vertical, ResultsTableMetrics.headerVerticalPadding)
    }
}

/// En clasificaciones WT/WWT se muestra el maillot del equipo en lugar de las
/// tres franjas (con fallback a franjas si el equipo no tiene maillot).
private struct UseResultTeamJerseysKey: EnvironmentKey {
    static let defaultValue = false
}

extension EnvironmentValues {
    var useResultTeamJerseys: Bool {
        get { self[UseResultTeamJerseysKey.self] }
        set { self[UseResultTeamJerseysKey.self] = newValue }
    }
}

/// Marca de equipo en clasificaciones: maillot en carreras WT/WWT si existe;
/// en caso contrario, las tres franjas cuando proceden.
private struct ResultTeamMark: View {
    let team: Team
    let mixed: Bool
    var height: CGFloat = 18
    @Environment(\.useResultTeamJerseys) private var useJerseys

    var body: some View {
        if useJerseys, let thumb = team.jerseyThumbUrl {
            TeamJerseyImage(urlString: thumb, height: height)
                .fixedSize()
        } else if team.hasResultBadge(mixed: mixed) {
            TeamColorBands(team: team)
        }
    }
}

private struct ResultsRowView: View {
    let vm: UciResultsLogic.ResultRowVM
    let showTeam: Bool
    let columns: ResultsColumns
    var mixedTeams: Bool = false
    let displayKind: UciResultsLogic.ValueKind
    let displayValue: String
    var linkEntities: Bool = true
    /// Puesto con el que cruzó la meta un corredor relegado; nil = sin relegación.
    var relegatedFrom: Int? = nil
    /// Vuelve a la fila de aviso de la relegación.
    var onRelegationTap: (() -> Void)? = nil
    @State private var showTie = false
    @Environment(\.riderJerseys) private var jerseys

    /// Maillot que lleva el corredor en esta tabla (líder o campeón).
    @ViewBuilder
    private var jersey: some View {
        if !vm.isOut, let id = vm.globalRiderId, let mark = jerseys[id] {
            JerseyIcon(mark: mark)
        }
    }

    private var teamColumnWidth: CGFloat? { columns.teamColumn }

    /// El equipo (o, apilada, la línea de valores) va en una segunda línea bajo el corredor.
    private var hasTeamLine: Bool { columns.stacked || (showTeam && teamColumnWidth == nil && !vm.teamName.isEmpty) }

    /// Colores y nombre del equipo: bajo el corredor o en su columna. Abre la
    /// ficha del equipo si la tiene.
    @ViewBuilder
    private var teamLabel: some View {
        let content = HStack(spacing: 5) {
            if let team = vm.team {
                ResultTeamMark(team: team, mixed: mixedTeams, height: 16)
            }
            Text(vm.teamName)
                .ccFont(.s12)
                .foregroundStyle(AppTheme.textMuted)
                .lineLimit(1)
        }
        if linkEntities {
            content.teamLink(vm.team?.id, name: vm.teamName)
        } else {
            content
        }
    }

    /// Nombre de la fila con su ficha: el corredor o, en la pestaña Equipos, el equipo.
    @ViewBuilder
    private func identityLink(_ name: some View) -> some View {
        if !linkEntities {
            name
        } else if showTeam {
            name.riderLink(vm.globalRiderId, name: vm.riderName)
        } else {
            name.teamLink(vm.team?.id, name: vm.riderName)
        }
    }

    /// Fila de corredor: en ancho compacto la fila entera abre su ficha
    /// (`riderRowLink`). Las filas de equipo abren el equipo desde el nombre.
    @ViewBuilder
    var body: some View {
        if showTeam && linkEntities {
            row.riderRowLink(vm.globalRiderId, name: vm.riderName)
        } else {
            row
        }
    }

    private var row: some View {
        HStack(spacing: ResultsTableMetrics.columnSpacing) {
            // # / IRM
            Group {
                if vm.tie == "photo_finish" {
                    // Foto-finish: el puesto se tapa con FF (PF en inglés).
                    Text(LocaleService.isEnglish ? "PF" : "FF")
                        .ccFont(.s12, weight: .semibold)
                } else if let rank = vm.rank {
                    Text(String(rank))
                        .ccFont(.s14, weight: .bold)
                        .monospacedDigit()
                        .overlay(alignment: .leading) {
                            // Ex aequo: el «=» queda fuera del eje del número.
                            if vm.tie != nil { Text("=").ccFont(.s12, weight: .semibold).offset(x: -9) }
                        }
                } else {
                    Text(vm.rankBadge ?? "–")
                        .ccFont(.s12, weight: .semibold)
                }
            }
            .foregroundStyle(AppTheme.textMuted)
            .frame(width: columns.rank, alignment: .center)
            .contentShape(Rectangle())
            .onTapGesture { showTie = true }
            // Sin empate, el toque pasa a la fila (abre el corredor en compacto).
            .allowsHitTesting(vm.tie != nil)
            .popover(isPresented: $showTie) {
                Text(UciResultsLogic.tieLabel(vm.tie, isEn: LocaleService.isEnglish))
                    .ccFont(.s13)
                    .padding(10)
                    .presentationCompactAdaptation(.popover)
            }
            .accessibilityLabel(vm.tie == nil ? Text(verbatim: vm.rank.map(String.init) ?? vm.rankBadge ?? "–")
                : Text(verbatim: "\(UciResultsLogic.tieLabel(vm.tie, isEn: LocaleService.isEnglish)), \(vm.rank ?? 0)"))

            if columns.stacked {
                stackedIdentity
            } else {
                lineIdentity
            }
        }
        .padding(.horizontal, ResultsTableMetrics.horizontalPadding)
        .padding(.vertical, ResultsTableMetrics.verticalPadding(twoLines: hasTeamLine))
        .frame(minHeight: ResultsTableMetrics.minHeight(twoLines: hasTeamLine))
        .accessibilityElement(children: .combine)
    }

    /// Apilada: nombre a todo el ancho; debajo, equipo, UCI y valor en sus columnas.
    private var stackedIdentity: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 5) {
                if !vm.countryCode.isEmpty {
                    CountryFlag(countryCode: vm.countryCode, width: 17.33)
                }
                if !showTeam, let team = vm.team {
                    ResultTeamMark(team: team, mixed: mixedTeams, height: 18)
                }
                if showTeam {
                    identityLink(RiderNameText(name: vm.riderName.isEmpty ? "-" : vm.riderName)
                        .foregroundStyle(vm.riderName.isEmpty ? AppTheme.textMuted : Color.primary))
                } else {
                    identityLink(Text(vm.riderName.isEmpty ? "-" : vm.riderName)
                        .ccFont(.s14, weight: .semibold)
                        .lineLimit(1))
                }
                jersey
            }
            HStack(spacing: ResultsTableMetrics.columnSpacing) {
                if showTeam, !vm.teamName.isEmpty { teamLabel }
                // Sin equipo en la línea, UCI y valor siguen a la derecha.
                Spacer(minLength: 0)
                valueColumns(twoLines: false)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    @ViewBuilder
    private func valueColumns(twoLines: Bool) -> some View {
        // Jerarquía compartida: puesto · identidad · [UCI] · resultado.
        if let uci = columns.uci {
            ResultsUciPointsCell(points: vm.uciPoints)
                .frame(width: uci, alignment: .trailing)
        }
        if let relegatedFrom {
            relegatedValueCell(fromRank: relegatedFrom, twoLines: twoLines)
        } else {
            ResultsValueCell(kind: displayKind, value: displayValue)
                .frame(width: columns.value, alignment: .trailing)
        }
    }

    @ViewBuilder
    private var lineIdentity: some View {
        // Corredor arriba; colores + equipo en el subtítulo, como en la
        // tabla móvil de la web. La marca cromática identifica al equipo,
        // no al corredor.
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 5) {
                if !vm.countryCode.isEmpty {
                    CountryFlag(countryCode: vm.countryCode, width: 17.33)
                }
                if !showTeam, let team = vm.team {
                    ResultTeamMark(team: team, mixed: mixedTeams, height: 18)
                }
                identityLink(Text(vm.riderName.isEmpty ? "-" : vm.riderName)
                    .ccFont(.s14, weight: .semibold)
                    .foregroundStyle(vm.riderName.isEmpty ? AppTheme.textMuted : Color.primary)
                    .lineLimit(showTeam ? 1 : 3)
                    .fixedSize(horizontal: false, vertical: !showTeam))
                jersey
            }
            // Equipo como subtítulo (en filas de corredor; oculto en pestaña Equipos).
            if showTeam, teamColumnWidth == nil, !vm.teamName.isEmpty {
                teamLabel
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)

        if showTeam, let teamColumnWidth {
            Group {
                if !vm.teamName.isEmpty { teamLabel }
            }
            .frame(width: teamColumnWidth, alignment: .leading)
        }

        valueColumns(twoLines: hasTeamLine)
    }

    /// Celda de valor del relegado: el valor de siempre y «↓ 17.º» en rojo,
    /// debajo si la fila tiene dos líneas o a su izquierda si tiene una. En
    /// una línea la celda puede crecer hacia la izquierda solo en esta fila.
    @ViewBuilder
    private func relegatedValueCell(fromRank: Int, twoLines: Bool) -> some View {
        let marker = Button { onRelegationTap?() } label: {
            HStack(spacing: 2) {
                Image(ccSymbol: "arrow.down")
                    .font(.system(size: 11, weight: .bold))
                Text(UciResultsLogic.ordinalRank(fromRank, isEnglish: LocaleService.isEnglish))
                    .ccFont(.s12, weight: .bold)
                    .monospacedDigit()
                    .lineLimit(1)
                    .fixedSize()
            }
            .foregroundStyle(AppTheme.red)
            .contentShape(Rectangle().inset(by: -8))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(LocaleService.t(
            "cruzó la meta en el puesto \(fromRank)",
            "crossed the line in \(UciResultsLogic.ordinalRank(fromRank, isEnglish: true))"
        ))
        let value = ResultsValueCell(kind: displayKind, value: displayValue)
        if twoLines {
            VStack(alignment: .trailing, spacing: 2) {
                value
                marker
            }
            .frame(width: columns.value, alignment: .trailing)
        } else {
            HStack(spacing: 6) {
                marker
                value.fixedSize()
            }
            .frame(minWidth: columns.value, alignment: .trailing)
            .fixedSize(horizontal: true, vertical: false)
        }
    }
}

private struct ResultsUciPointsCell: View {
    let points: Double?

    static func text(_ points: Double?) -> String {
        points?.formatted(.number.precision(.fractionLength(0...2))) ?? ""
    }

    var body: some View {
        Text(Self.text(points))
            .ccFont(.s13, weight: .semibold)
            .monospacedDigit()
            .foregroundStyle(AppTheme.textMuted)
            .lineLimit(1)
            .minimumScaleFactor(0.7)
    }
}

private struct ResultsValueCell: View {
    let kind: UciResultsLogic.ValueKind
    let value: String

    var body: some View {
        let (color, weight): (Color, Font.Weight) = {
            switch kind {
            case .winnerTime: return (Color.accentColor, .bold)
            case .points: return (Color.primary, .semibold)
            default: return (AppTheme.textMuted, .regular)
            }
        }()
        Text(value)
            .ccFont(.s14, weight: weight)
            .monospacedDigit()
            .foregroundStyle(color)
            .multilineTextAlignment(.trailing)
            .lineLimit(1)
            .minimumScaleFactor(0.7)
    }
}

// ── CRE (crono por equipos) colapsada ──────────────────────────────

private struct ResultsTttTable: View {
    let rows: [RaceUciResultRow]
    let byDorsal: [Int: ResolvedRider]
    let isEn: Bool
    var byRider: [String: ResolvedRider] = [:]
    var byTeamOverride: [String: Team] = [:]

    @State private var expanded: Set<Int> = []
    @Environment(\.riderJerseys) private var jerseys

    var body: some View {
        let teams = UciResultsLogic.collapseTtt(rows: rows, byDorsal: byDorsal, isEn: isEn, byRider: byRider, byTeamOverride: byTeamOverride)
        let winnerSecs = UciResultsLogic.tttWinnerSecs(teams)
        let showUciPoints = rows.contains { $0.uciPoints != nil }
        let mixedTeams = Team.mixesNationalSelections(teams.compactMap { $0.team })

        // Pila normal, como ResultsClassificationTable: las pestañas de
        // clasificación son la cabecera fijada de la pantalla.
        ResultsTableSurface {
            HStack(spacing: ResultsTableMetrics.columnSpacing) {
                ResultsHeaderCell(text: "#")
                    .resultsColumn(ResultsTableMetrics.rankWidth, alignment: .center)
                ResultsHeaderCell(text: LocaleService.t("Equipo", "Team"))
                    .frame(maxWidth: .infinity, alignment: .leading)
                if showUciPoints {
                    ResultsHeaderCell(text: "UCI")
                        .resultsColumn(44, alignment: .trailing)
                }
                ResultsHeaderCell(text: LocaleService.t("Tiempo", "Time"))
                    .resultsColumn(72, alignment: .trailing)
            }
            .padding(.horizontal, ResultsTableMetrics.horizontalPadding)
            .padding(.vertical, ResultsTableMetrics.headerVerticalPadding)
            ResultsTableRule()

            ForEach(teams.indices, id: \.self) { i in
                let team = teams[i]
                let isOpen = expanded.contains(i)

                // Fila de equipo (pulsable → despliega corredores).
                Button {
                    if isOpen { expanded.remove(i) } else { expanded.insert(i) }
                } label: {
                    HStack(spacing: ResultsTableMetrics.columnSpacing) {
                        Text(team.rank.map(String.init) ?? "–")
                            .ccFont(.s14, weight: .bold)
                            .monospacedDigit()
                            .foregroundStyle(AppTheme.textMuted)
                            .resultsColumn(ResultsTableMetrics.rankWidth, alignment: .center)

                        HStack(spacing: 5) {
                            if let t = team.team {
                                ResultTeamMark(team: t, mixed: mixedTeams, height: 18)
                            }
                            // Hasta dos líneas: con letra grande el nombre del equipo no cabe en una.
                            Text(team.teamName.isEmpty ? "-" : team.teamName)
                                .ccFont(.s14, weight: .semibold)
                                .foregroundStyle(.primary)
                                .lineLimit(2)
                            Image(ccSymbol: "chevron.down")
                                .font(.custom(CCTypeface.postScriptName(.semibold), size: 10, relativeTo: .caption2))
                                .rotationEffect(.degrees(isOpen ? 180 : 0))
                                .foregroundStyle(isOpen ? Color.accentColor : AppTheme.textMuted)
                                .accessibilityHidden(true)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)

                        if showUciPoints {
                            ResultsUciPointsCell(points: team.uciPoints)
                                .resultsColumn(44, alignment: .trailing)
                        }
                        let isWinner = team.rank == 1 && team.teamTimeText != nil
                        let value: String = {
                            if team.rank == nil { return "" }
                            if isWinner { return team.teamTimeText ?? "" }
                            return UciResultsLogic.tttGapBetween(teamSecs: team.teamSecs, winnerSecs: winnerSecs)
                                ?? (team.teamTimeText ?? "")
                        }()
                        ResultsValueCell(kind: isWinner ? .winnerTime : .gap, value: value)
                            .resultsColumn(72, alignment: .trailing)
                    }
                    .padding(.horizontal, ResultsTableMetrics.horizontalPadding)
                    .padding(.vertical, ResultsTableMetrics.compactRowVerticalPadding)
                    .frame(minHeight: ResultsTableMetrics.compactRowMinHeight)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityValue(isOpen ? LocaleService.t("Desplegado", "Expanded") : LocaleService.t("Plegado", "Collapsed"))

                // Sub-filas de corredores (al desplegar).
                if isOpen {
                    ForEach(Array(team.riders.enumerated()), id: \.offset) { _, rider in
                        tttRiderRow(rider, showUciPoints: showUciPoints)
                    }
                }
                if i < teams.count - 1 { ResultsTableRule() }
            }
        }
    }

    /// Sub-fila de un corredor de la CRE (bandera + nombre + tiempo/IRM).
    private func tttRiderRow(
        _ rider: UciResultsLogic.TttRiderRow,
        showUciPoints: Bool
    ) -> some View {
        HStack(spacing: 5) {
            if !rider.countryCode.isEmpty {
                CountryFlag(countryCode: rider.countryCode, width: 17.33)
            }
            HStack(spacing: 0) {
                RiderNameText(name: rider.name.isEmpty ? "-" : rider.name, weight: .regular)
                    .foregroundStyle(.primary)
                    .riderLink(rider.globalRiderId, name: rider.name)
                if !UciResultsLogic.isAbandonIrm(rider.irm), let id = rider.globalRiderId, let mark = jerseys[id] {
                    JerseyIcon(mark: mark).padding(.leading, 5)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            let indiv: String = {
                if let irm = rider.irm, !irm.isEmpty {
                    return UciResultsLogic.irmLabel(irm, isEn: isEn)
                }
                return rider.timeText ?? ""
            }()
            if showUciPoints {
                ResultsUciPointsCell(points: rider.uciPoints)
                    .resultsColumn(44, alignment: .trailing)
            }
            Text(indiv)
                .ccFont(.s13)
                .monospacedDigit()
                .foregroundStyle(AppTheme.textMuted)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .resultsColumn(72, alignment: .trailing)
        }
        .padding(.leading, ResultsTableMetrics.horizontalPadding + ResultsTableMetrics.rankWidth + ResultsTableMetrics.columnSpacing)
        .padding(.trailing, ResultsTableMetrics.horizontalPadding)
        .padding(.vertical, 5)
        .background(AppTheme.neutralFill.opacity(0.5))
        .accessibilityElement(children: .combine)
    }
}
