import SwiftUI

/// Cintillo "Hoy" — carrusel horizontal de carreras destacadas editado desde panel admin.
/// Aparece encima del selector de días en TodayView.
/// Cada slide puede apuntar a una jornada, startlist u orden de salida.
///
/// Diseño: tarjeta neutra con el radio de superficie (8 pt), márgenes
/// laterales y la sombra común; sin tinte ni filete. El color de marca solo
/// tiñe el icono de los destinos sin logotipo. Las flechas quedan contenidas
/// en los límites laterales y no se muestran indicadores de página.
struct TodayHighlightsBanner: View {
    /// Navegación a la pantalla de Campeonatos: la delega el PADRE (TodayView),
    /// que la empuja por VALOR (`ChampionshipsRoute`) sobre el `NavigationStack`.
    ///
    /// ⚠️ Antes este banner navegaba a Campeonatos con un `@State`
    /// (`championshipsDestination`) + `navigationDestination(item:)` propios. Pero
    /// el banner muta su estado cada 5 s (auto-advance del carrusel: `currentIndex`
    /// + `Timer`); con una pantalla empujada desde ese `item:`, el siguiente tick
    /// del timer re-resolvía el destino y RECREABA `ChampionshipsView` desde cero
    /// ("Cargando campeonatos…"), perdiendo la navegación a la prueba que el
    /// usuario acababa de tocar dentro de la rejilla → "te devuelve a la misma
    /// pantalla y solo al pulsar atrás aparece el campeonato". Sacar el destino
    /// del banner volátil y empujarlo por valor desde el root estable lo arregla.
    var onTapChampionships: (() -> Void)? = nil
    /// Entrega el destino al contenedor estable que posee el `NavigationStack`.
    /// Evita registrar destinos dentro del carrusel, que puede quedar alojado en
    /// un contenedor diferido y ser ignorado por SwiftUI 27.1.
    var onOpenTarget: ((TodayHighlightTarget) -> Void)? = nil

    /// Sección del cintillo: "road" en Hoy/carretera y "cx" en la agenda de
    /// Ciclocross. Independiza ambas fuentes editoriales.
    let scope: String

    init(
        scope: String = "road",
        includesRoad: Bool = false,
        onTapChampionships: (() -> Void)? = nil,
        onOpenTarget: ((TodayHighlightTarget) -> Void)? = nil
    ) {
        self.scope = scope
        self.onTapChampionships = onTapChampionships
        self.onOpenTarget = onOpenTarget
        _viewModel = State(initialValue: TodayHighlightsViewModel(scope: scope, includesRoad: includesRoad))
    }

    @State private var viewModel: TodayHighlightsViewModel
    @State private var currentIndex: Int = 0
    /// Dirección del último cambio de slide (+1 adelante, -1 atrás). Gobierna
    /// la dirección de la transición de deslizamiento.
    @State private var slideForward: Bool = true
    @State private var advanceTimer: Timer?
    /// Ventana de menos de 380 pt: la entrada de Equipos lleva tres caras, que
    /// con cuatro el título no cabe en dos líneas (igual en web y Android).
    @State private var isNarrow = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.accessibilityVoiceOverEnabled) private var voiceOverEnabled

    // MARK: - Métricas de diseño

    private let cardCornerRadius: CGFloat = AppTheme.Radius.surface
    private let cardHorizontalMargin: CGFloat = 16
    private let logoSide: CGFloat = 32

    var body: some View {
        VStack(spacing: 0) {
            if viewModel.shouldShow {
                bannerCard
                    .transition(.asymmetric(insertion: .opacity, removal: .opacity))
            }
        }
        .task { await viewModel.load() }
    }

    // MARK: - Tarjeta

    private var bannerCard: some View {
        // La tarjeta toma la altura de la entrada más alta, para que no cambie
        // (ni mueva la lista) al pasar de una a otra.
        //
        // Un único slide visible: el auto-advance / swipe cambia el índice y la
        // transición `.move` desliza en la dirección del gesto. No se usa
        // TabView (infla con chrome interno y captura el gesto antes que el
        // DragGesture) ni ScrollView paging (binding Int? frágil).
        ZStack {
            ForEach(viewModel.items) { item in
                slideLabel(item: item)
            }
            .hidden()
            slideRow
            if viewModel.items.count > 1 {
                HStack(spacing: 0) {
                    Spacer(minLength: 0)
                    bannerArrow(forward: false)
                    bannerArrow(forward: true)
                }
                .padding(.trailing, 4)
            }
        }
        // Sin esto, `maxHeight: .infinity` ocuparía el alto que ofrezca el padre.
        .fixedSize(horizontal: false, vertical: true)
        .background(cardSurface)
        .clipShape(RoundedRectangle(cornerRadius: cardCornerRadius, style: .continuous))
        .ccCardShadow()
        // Medir el ancho real de la tarjeta (antes del margen lateral) para que
        // en iPhone (<= 400 pt) «Equipos y corredores 2027» use 3 caras y quepa
        // en 1 línea sin inflar el alto del resto de diapositivas.
        .onGeometryChange(for: Bool.self) { $0.size.width < 400 } action: { isNarrow = $0 }
        // En iPad/ventanas anchas queda centrado con el ancho del selector de
        // días (`headerStripMaxWidth`, 640 pt), como en web y Android.
        .frame(maxWidth: AdaptiveLayoutPolicy.headerStripMaxWidth)
        .padding(.horizontal, cardHorizontalMargin)
        .frame(maxWidth: .infinity)
        // Swipe horizontal manual para cambiar de slide. `highPriorityGesture`
        // garantiza que SwiftUI atienda primero el swipe antes que cualquier
        // tap interno o scroll vertical del padre.
        .highPriorityGesture(
            DragGesture(minimumDistance: 20)
                .onEnded { value in
                    guard viewModel.items.count > 1 else { return }
                    let dx = value.translation.width
                    let dy = value.translation.height
                    // Aceptar solo gestos predominantemente horizontales.
                    guard abs(dx) > 30, abs(dx) > abs(dy) * 1.5 else { return }
                    stopAdvance()
                    advance(forward: dx < 0)
                }
        )
        .onAppear { startAdvance() }
        .onDisappear { stopAdvance() }
        .onChange(of: viewModel.items.count) { _, _ in startAdvance() }
        .onChange(of: voiceOverEnabled) { _, enabled in
            if enabled {
                stopAdvance()
            } else {
                startAdvance()
            }
        }
    }

    /// Fila principal del slide actual (logo + textos), con su transición
    /// de deslizamiento horizontal direccional.
    @ViewBuilder
    private var slideRow: some View {
        if let item = viewModel.items[safe: currentIndex] {
            // Sustituido el Button por slideLabel + onTapGesture: el Button
            // capturaba el touch antes de que el DragGesture pudiera detectar
            // el swipe horizontal. Con tap+drag explícitos coexisten sin
            // conflicto.
            if item.isTeams {
                // Las caras son botones propios (nombre completo); el texto
                // abre la portada de Equipos.
                slideLabel(item: item)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                    .contentShape(Rectangle())
                    .onTapGesture { tapSlide(item) }
                    .accessibilityElement(children: .contain)
                    .id(currentIndex)
                    .transition(slideTransition)
            } else {
                slideLabel(item: item)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                    .contentShape(Rectangle())
                    .onTapGesture { tapSlide(item) }
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("\(item.title), \(item.detail)")
                    .accessibilityAddTraits(.isButton)
                    .accessibilityHint(LocaleService.t(
                        "Abre este destacado",
                        "Opens this highlight"
                    ))
                    .accessibilityAction { tapSlide(item) }
                    .id(currentIndex)
                    .transition(slideTransition)
            }
        }
    }

    /// Superficie de la tarjeta: fondo neutro de tarjeta, sin tinte de carrera.
    private var cardSurface: some View {
        Rectangle().fill(AppTheme.cardBackground)
    }

    private func bannerArrow(forward: Bool) -> some View {
        Button {
            stopAdvance()
            advance(forward: forward)
        } label: {
            Image(ccSymbol: forward ? "chevron.right" : "chevron.left")
                .font(.cc(12, weight: .semibold))
                .foregroundStyle(AppTheme.textMuted)
                .frame(width: 26, height: 44)
                .contentShape(Rectangle())
                // La flecha forma parte de la superficie del cintillo.
                .background(cardSurface)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(
            forward
                ? LocaleService.t("Destacado siguiente", "Next highlight")
                : LocaleService.t("Destacado anterior", "Previous highlight")
        )
    }

    @ViewBuilder
    private func slideLabel(item: TodayHighlightView) -> some View {
        if item.isTeams {
            // Cada cara abre la ficha de su corredor; el resto de la tarjeta,
            // la portada de Equipos (`tapSlide`).
            TeamsBannerSlide(
                stars: item.stars,
                maxFaces: isNarrow ? 3 : 4,
                title: item.title,
                detail: item.detail,
                onOpen: { tapSlide(item) },
                onTapRider: { riderId in
                    Haptics.play(.primaryAction)
                    stopAdvance()
                    onOpenTarget?(.rider(riderId: riderId))
                }
            )
                .padding(.leading, 12)
                .padding(.trailing, viewModel.items.count > 1 ? 58 : 12)
                .padding(.vertical, 10)
                .contentShape(Rectangle())
        } else {
            standardSlideLabel(item: item)
        }
    }

    private func standardSlideLabel(item: TodayHighlightView) -> some View {
        HStack(spacing: 8) {
            // Slot de logo de tamaño fijo: reserva el espacio aunque el
            // AsyncImage aún no haya cargado, evitando saltos de layout. Cuando
            // NO hay logo (ni icono de campeonatos), no se emite nada: el slot
            // no ocupa espacio y el texto se desplaza a la izquierda a ocuparlo
            // (el spacing del HStack solo se aplica entre vistas visibles).
            if item.isChampionships {
                // Mismo logo que la fila de Campeonatos de Mes/Temporada: el globo
                // terráqueo Europa/África (asset `GlobeEuropeAfrica`, Twemoji 1F30D
                // monocromo) teñido con el acento de la app, en lugar del antiguo
                // `flag.checkered` de sistema.
                Image("GlobeEuropeAfrica")
                    .renderingMode(.template)
                    .resizable()
                    .scaledToFit()
                    .padding(3)
                    .foregroundStyle(AppTheme.accent)
                    .frame(width: logoSide, height: logoSide)
            } else if item.isTransfers {
                // Mismo icono que la pestaña Fichajes (flechas de intercambio).
                Image(ccSymbol: "arrow.left.arrow.right")
                    .resizable()
                    .scaledToFit()
                    .padding(6)
                    .foregroundStyle(AppTheme.accent)
                    .frame(width: logoSide, height: logoSide)
            } else if item.isFeaturedTeams {
                FeaturedTeamsIcon()
                    .frame(width: 36, height: 36)
            } else if item.isSeason {
                // Mismo icono que la pestaña Calendario.
                Image(ccSymbol: "calendar")
                    .resizable()
                    .scaledToFit()
                    .padding(6)
                    .foregroundStyle(AppTheme.accent)
                    .frame(width: logoSide, height: logoSide)
            } else if item.isTeam, let team = item.team {
                ResultTeamMark(
                    jerseyThumbUrl: team.jerseyThumbUrl,
                    fallbackTeam: team.stripesTeam,
                    size: .custom(logoSide)
                )
                .frame(width: logoSide, height: logoSide)
            } else if item.isRider, let rider = item.rider {
                RiderFace(
                    photo: rider.photoThumbUrl,
                    initials: "\(rider.firstName?.first.map(String.init) ?? "")\(rider.lastName?.first.map(String.init) ?? "")".uppercased(),
                    colors: TeamHeaderPalette.colors(background: rider.headerBg, text: rider.headerText),
                    size: logoSide
                )
            } else if item.cxRace != nil || item.cxTournament != nil {
                RaceLogo(item.logoUrl, size: logoSide)
            } else if let logoUrl = item.logoUrl, let url = URL(string: logoUrl) {
                AsyncImage(url: url) { phase in
                    if let img = phase.image {
                        img.resizable().scaledToFit()
                    } else {
                        Color.clear
                    }
                }
                .frame(width: logoSide, height: logoSide)
            }

            VStack(alignment: .leading, spacing: 2) {
                // El título utiliza todo el ancho central disponible entre el
                // identificador y la flecha lateral del carrusel.
                Text(item.title)
                    .ccFont(.s14, weight: .semibold)
                    .foregroundStyle(.primary)
                    .lineLimit(typeSize.stacksTeamsRows ? nil : 1)
                // Subtítulo + chevron en la misma fila — el chevron no compite
                // por espacio con el título.
                HStack(spacing: 5) {
                    Text(item.detail)
                        .ccFont(.s12)
                        .foregroundStyle(AppTheme.textMuted)
                        .lineLimit(typeSize.stacksTeamsRows ? nil : 1)
                    Image(ccSymbol: "chevron.right")
                        .font(.cc(10, weight: .semibold))
                        .foregroundStyle(AppTheme.textMuted.opacity(0.55))
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        // Margen izquierdo limpio y hueco a la derecha para el par de flechas
        // (`‹ ›`), igual que en web y Android.
        .padding(.leading, 12)
        .padding(.trailing, viewModel.items.count > 1 ? 58 : 12)
        .padding(.vertical, 10)
        .contentShape(Rectangle())
    }

    /// Transición de deslizamiento direccional: el slide entrante llega desde
    /// el lado hacia el que avanza el carrusel y el saliente se va por el opuesto.
    private var slideTransition: AnyTransition {
        .asymmetric(
            insertion: .move(edge: slideForward ? .trailing : .leading).combined(with: .opacity),
            removal: .move(edge: slideForward ? .leading : .trailing).combined(with: .opacity)
        )
    }

    private func tapSlide(_ item: TodayHighlightView) {
        Haptics.play(.primaryAction)
        stopAdvance()
        guard let target = item.target else { return }
        switch target {
        case .stage, .race, .startlist, .startOrder, .teams, .team, .rider:
            onOpenTarget?(target)
        // El push a Campeonatos lo hace el padre por VALOR (ver `onTapChampionships`).
        case .championships:       onTapChampionships?()
        // Fichajes vive como TAB propio (4.0): se conmuta la pestaña vía el
        // mismo canal que los deep links en vez de empujar al stack de Hoy.
        case .transfers, .featuredTeams:
            NotificationManager.shared.pendingDeepLink = .tab(2)
        // Calendario también es pestaña propia: abre Temporada en el año indicado.
        case .season(let year):
            NotificationManager.shared.pendingDeepLink = .season(year)
        case .cxRace(let id):
            NotificationManager.shared.pendingDeepLink = .cxRace(id, anchor: nil)
        case .cxTournament:
            // La página de torneo se resuelve por slug; el destino reutiliza el
            // deep link nativo de series.
            if let slug = item.cxTournament?.slug {
                NotificationManager.shared.pendingDeepLink = .cxTournamentSlug(slug)
            }
        }
    }

    // MARK: - Auto-advance

    /// Avanza un slide en la dirección dada, fijando antes `slideForward` para
    /// que la transición deslice en el sentido correcto.
    private func advance(forward: Bool) {
        guard viewModel.items.count > 1 else { return }
        slideForward = forward
        withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.3)) {
            if forward {
                currentIndex = (currentIndex + 1) % viewModel.items.count
            } else {
                currentIndex = (currentIndex - 1 + viewModel.items.count) % viewModel.items.count
            }
        }
    }

    private func startAdvance() {
        stopAdvance()
        guard viewModel.items.count > 1, !reduceMotion, !voiceOverEnabled else { return }
        advanceTimer = Timer.scheduledTimer(withTimeInterval: 5.0, repeats: true) { _ in
            Task { @MainActor in
                advance(forward: true)
            }
        }
    }

    private func stopAdvance() {
        advanceTimer?.invalidate()
        advanceTimer = nil
    }
}

// MARK: - Equipos destacados

/// Logos de UAE, Lease a Bike, Movistar y Lidl-Trek en rejilla 2 × 2. UAE y
/// Lease a Bike llevan una variante para la vista oscura. La web y Android
/// llevan los mismos archivos (`flags/equipos-destacados/`).
private struct FeaturedTeamsIcon: View {
    @Environment(\.colorScheme) private var colorScheme

    private var logos: [String] {
        let dark = colorScheme == .dark
        return [dark ? "EquipoUAEOscuro" : "EquipoUAE", dark ? "EquipoLeaseABikeOscuro" : "EquipoLeaseABike", "EquipoMovistar", "EquipoLidlTrek"]
    }

    var body: some View {
        VStack(spacing: 4) {
            ForEach(0..<2, id: \.self) { row in
                HStack(spacing: 4) {
                    ForEach(0..<2, id: \.self) { column in
                        Image(logos[row * 2 + column])
                            .resizable()
                            .scaledToFit()
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                    }
                }
            }
        }
        .accessibilityHidden(true)
    }
}

// MARK: - Helpers

private extension Array {
    subscript(safe index: Int) -> Element? {
        indices.contains(index) ? self[index] : nil
    }
}
