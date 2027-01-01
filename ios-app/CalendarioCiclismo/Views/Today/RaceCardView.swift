import SwiftUI

/// Tarjeta de carrera en la agenda del día (`buildCard` de js/app.js).
///
/// Estructura común a todos los anchos: columna de logotipo (con la bandera
/// debajo) a la izquierda; a su derecha, el nombre (hasta dos líneas con
/// categoría, acceso a la competición y ♀ fluyendo en línea tras el texto) con
/// la hora o los accesos de jornada terminada arriba a la derecha, la línea de
/// cifras debajo y las etiquetas a todo el ancho a 5 pt de las cifras. El
/// miniperfil ocupa la banda inferior (40 pt en teléfono, 58 pt en pantallas
/// anchas).
///
/// Altura: las tarjetas con miniperfil comparten el alto mínimo de una tarjeta
/// completa (`heightTemplate` y `RaceCardMinHeightLayout`), anclando el perfil
/// al pie; las tarjetas sin perfil quedan compactas en una columna y, en dos
/// columnas, la fila iguala automáticamente el alto de cada pareja.
///
/// Superficie neutra: el color de la carrera solo marca el avance de una
/// jornada en directo (perfil recorrido o, sin perfil, relleno del 8 % hasta el
/// porcentaje de avance). Las destacadas no tienen diseño propio.
struct RaceCardView: View {
    let item: EnrichedRaceDay
    /// Fuerza la evaluación con datos nuevos conservando la identidad de la tarjeta.
    var refreshToken: Int = 0
    /// Filtro activo de Hoy; permite ocultar redundancias femeninas en Femenino/WWT.
    /// Solo Femenino marcado en los filtros: sin sufijo femenino ni ♀.
    var femaleOnly = false
    /// Llamada cuando el usuario pulsa el icono de resultados (trofeo).
    /// Nil = no mostrar botón de resultados.
    var onShowResults: (() -> Void)? = nil
    /// Llamada cuando el usuario pulsa el icono de Revive (TV).
    /// Nil = no mostrar botón de Revive.
    var onRevive: (() -> Void)? = nil
    /// Abre la jornada en su panel Vídeos. Con `onRevive`, el botón de TV es un
    /// menú «Vídeos» / «Completa». Nil = sin vídeos propios.
    var onShowVideos: (() -> Void)? = nil
    /// Llamada cuando el usuario pulsa la etiqueta de dorsales. Nil = sin
    /// etiqueta. Solo se renderiza además si `race.startlistImportedAt` no es nulo.
    var onShowStartlist: (() -> Void)? = nil
    /// Abre «Busca dorsal». El caller solo lo proporciona con la jornada en
    /// curso; la tarjeta comprueba además que haya dorsales definitivos.
    var onSearchBib: (() -> Void)? = nil
    /// Llamada cuando el usuario pulsa la etiqueta «Orden de salida» en CRI/CRE.
    /// Abre la vista nativa de orden de salida desde el caller.
    var onStartOrderTap: (() -> Void)? = nil
    /// Acceso directo a Competición para vueltas con más de una jornada.
    var onShowCompetition: (() -> Void)? = nil
    /// True si es la etapa final de la vuelta.
    var isFinalStage: Bool = false
    var showsFinishTimeOnly: Bool = false
    var isWaitingForResults: Bool = false

    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @Environment(\.accessibilityShowButtonShapes) private var showButtonShapes
    @State private var premium = PremiumService.shared

    private var race: Race? { item.race }
    private var rd: RaceDay { item.raceDay }
    private var isFemaleFilterActive: Bool { femaleOnly }
    private var displayRaceName: String {
        let fallback = LocaleService.t("Carrera", "Race")
        guard let race else { return fallback }
        return isFemaleFilterActive && race.isFemale
            ? RaceLogic.cleanFeminineDisplayName(race.localizedName)
            : race.localizedName
    }
    private var showFemaleIndicator: Bool {
        !isFemaleFilterActive && RaceLogic.shouldShowFemaleIndicator(race)
    }

    /// Teléfono: miniperfil de 40 pt. Pantallas anchas (iPad): 58 pt.
    private var isPhone: Bool { horizontalSizeClass != .regular }

    /// URL de live texto (asset tipo live_text).
    private var liveTextUrl: String? {
        item.assets.first(where: { $0.type == "live_text" })?.url
    }

    /// True si la jornada es CRI/CRE y tiene asset startOrder publicado.
    /// La etiqueta usa este flag para decidir si renderizarse; la navegación es nativa.
    private var hasStartOrder: Bool {
        guard !rd.isCancelledDay else { return false }
        guard isTimeTrial else { return false }
        return item.assets.contains(where: { $0.type == "startOrder" })
    }

    /// Cifras de la jornada: etapa · distancia · desnivel. Las partes ausentes
    /// se omiten; la etapa y la distancia van en el color de texto principal y
    /// seminegrita, como `.race-card__stage` y `.race-card__km` de la web.
    private var metricsText: Text? {
        let separator = MetaSeparator.text
        var result: Text? = nil
        func append(_ part: Text) {
            result = result.map { $0 + separator + part } ?? part
        }
        if !rd.stageLabel.isEmpty {
            let label = isFinalStage ? "\(rd.stageLabel) (Final)" : rd.stageLabel
            append(Text(label).fontWeight(.semibold).foregroundStyle(Color.primary))
        }
        // Tipo (CRI, CRE, cronoescalada) en texto de color tras la etapa.
        if showsStageType, let type = StageTypeText.text(
            primaryType: rd.primaryType, secondaryType: rd.secondaryType,
            countryCode: rd.countryCode ?? race?.countryCode, raceName: race?.localizedName, highContrast: showButtonShapes
        ) {
            append(type)
        }
        if let dist = rd.distanceFormatted, !dist.isEmpty {
            append(Text(dist).fontWeight(.semibold).foregroundStyle(Color.primary))
        }
        if let elev = rd.elevationGainFormatted {
            append(Text(elev))
        }
        return result
    }

    /// Use vertical layout for very large Dynamic Type.
    private var useVerticalLayout: Bool {
        dynamicTypeSize >= .accessibility1
    }

    /// True cuando estamos en modo terminado (mostrar iconos en lugar de horario).
    private var isFinishedMode: Bool { onShowResults != nil || onRevive != nil || onShowVideos != nil }
    private var isTimeTrial: Bool { rd.primaryType == "itt" || rd.primaryType == "ttt" }

    /// True si la jornada tiene perfil de elevación cargado. Feature liberada
    /// al plan gratuito: gateada por `premium.featuresUnlocked` (siempre
    /// visible), no por la suscripción.
    private var showsMiniProfile: Bool {
        guard premium.featuresUnlocked else { return false }
        guard !rd.isRestDay, !rd.isCancelledDay else { return false }
        guard let pts = rd.elevationProfile?.points, pts.count >= 2 else { return false }
        return true
    }

    /// True si la carrera tiene startlist publicada y el caller proporcionó
    /// el closure de acceso directo. Feature liberada al plan gratuito: gateada
    /// por `premium.featuresUnlocked` (siempre visible), no por la suscripción.
    private var showsStartlistBadge: Bool {
        guard premium.featuresUnlocked else { return false }
        guard !rd.isRestDay, !rd.isCancelledDay else { return false }
        guard onShowStartlist != nil, race?.startlistImportedAt != nil else { return false }
        // Paridad con web: clásicas siempre; vueltas por etapas solo el primer día.
        if race?.isStageRace == true, rd.dateKey != race?.startDate { return false }
        // Crono de etapa única: el orden de salida sustituye a los dorsales.
        if isTimeTrial, race?.isStageRace != true { return false }
        return true
    }

    /// «Busca dorsal»: jornada en curso con dorsales definitivos. En las
    /// cronos manda el orden de salida.
    private var showsBibSearch: Bool {
        guard premium.featuresUnlocked, showsLinkBadges, onSearchBib != nil else { return false }
        guard !rd.isRestDay, !rd.isCancelledDay, !isTimeTrial else { return false }
        return race?.startlistImportedAt != nil && race?.startlistProvisional != true
    }

    /// Las etiquetas de enlace (TV, dorsales, orden de salida) solo mientras la
    /// jornada no ha terminado ni espera resultados (paridad con la web).
    private var showsLinkBadges: Bool { !isFinishedMode && !isWaitingForResults }

    /// Tipo de etapa solo en contrarreloj (CRI, CRE y cronoescalada), como la
    /// web: el resto de tipos no se rotula, haya o no miniperfil.
    private var showsStageType: Bool {
        !rd.isCancelledDay && (isTimeTrial || rd.secondaryType == "chrono_climb")
    }

    /// Altura de la banda del miniperfil: 40 pt en teléfono y 58 pt en
    /// pantallas anchas, como `.race-card__profile` de la web.
    private var miniProfileBandHeight: CGFloat { isPhone ? 40 : 58 }

    /// Color de la carrera; sin color definido, el acento global.
    private var raceColor: Color {
        if let hex = race?.colorHex, !hex.isEmpty {
            return Color(hex: hex)
        }
        return .accentColor
    }

    /// Relleno de avance de la tarjeta: solo jornadas en directo sin miniperfil
    /// (con perfil, el avance lo marca la parte recorrida).
    private var showsLiveFill: Bool {
        !showsMiniProfile && !isFinishedMode && !isWaitingForResults
            && !rd.isRestDay && !rd.isCancelledDay && !isTimeTrial
    }

    /// Franja de perfil a sangre (edge-to-edge) al fondo de la tarjeta. Sin
    /// padding horizontal: la `CCCard` recorta las esquinas inferiores. El
    /// avance se recalcula cada minuto (`RaceLogic.profileProgress`).
    private func miniProfileBand(_ profile: ElevationProfile) -> some View {
        TimelineView(.everyMinute) { context in
            MiniElevationProfile(
                profile: profile,
                summits: rd.profileSummits ?? [],
                waypoints: rd.profileWaypoints ?? [],
                tint: raceColor,
                theme: .of(race: race, raceDay: rd),
                height: miniProfileBandHeight,
                primaryType: rd.primaryType,
                fixedProgress: RaceLogic.profileProgress(
                    rd: rd,
                    hasInhouseResults: isFinishedMode,
                    now: context.date
                ),
                timeHatch: RaceLogic.profileUsesTimeHatch(rd: rd, hasInhouseResults: isFinishedMode)
            )
        }
    }

    /// Relleno del 8 % del color de la carrera desde la izquierda hasta el
    /// porcentaje de avance; nada antes de la salida ni tras la meta.
    @ViewBuilder
    private var liveFill: some View {
        if showsLiveFill {
            TimelineView(.everyMinute) { context in
                let progress = RaceLogic.profileProgress(rd: rd, hasInhouseResults: false, now: context.date)
                GeometryReader { geo in
                    if progress > 0, progress < 1 {
                        Rectangle()
                            .fill(raceColor.opacity(0.08))
                            .frame(width: geo.size.width * progress)
                    }
                }
            }
            .allowsHitTesting(false)
            .accessibilityHidden(true)
        }
    }

    private var startlistLabel: String {
        race?.startlistProvisional == true
            ? LocaleService.t("Lista provisional", "Provisional startlist")
            : LocaleService.t("Dorsales", "Startlist")
    }

    /// Etiqueta «Dorsales». Solo se muestra cuando `showsStartlistBadge`.
    @ViewBuilder
    private var startlistBadge: some View {
        if let onShowStartlist {
            Button {
                Haptics.play(.primaryAction)
                onShowStartlist()
            } label: {
                RaceActionLabel(label: startlistLabel, icon: StartlistIcon.name)
            }
            .buttonStyle(.plain)
        }
    }

    private var bibSearchLabel: String { LocaleService.t("Busca dorsal", "Find bib") }

    /// «Busca dorsal», unida a «Dorsales» cuando la tarjeta también la lleva.
    /// Si la fila no da para el rótulo, queda solo la lupa.
    private var bibSearchGroup: some View {
        ViewThatFits(in: .horizontal) {
            bibSearchBadges(compact: false)
            bibSearchBadges(compact: true)
        }
    }

    private func bibSearchBadges(compact: Bool) -> some View {
        HStack(spacing: 1) {
            if showsStartlistBadge, let onShowStartlist {
                Button {
                    Haptics.play(.primaryAction)
                    onShowStartlist()
                } label: {
                    RaceActionLabel(label: startlistLabel, icon: StartlistIcon.name, corners: .leading)
                }
                .buttonStyle(.plain)
            }
            Button {
                Haptics.play(.primaryAction)
                onSearchBib?()
            } label: {
                RaceActionLabel(label: compact ? "" : bibSearchLabel, icon: BibSearchIcon.name,
                                corners: showsStartlistBadge ? .trailing : .all)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(bibSearchLabel)
        }
    }

    /// Etiqueta «Orden de salida» para CRI/CRE. Solo con asset startOrder.
    @ViewBuilder
    private var startOrderBadge: some View {
        if hasStartOrder {
            Button {
                Haptics.play(.primaryAction)
                onStartOrderTap?()
            } label: {
                RaceActionLabel(label: LocaleService.t("Orden de salida", "Start order"), icon: "timer")
            }
            .buttonStyle(.plain)
        }
    }

    /// Etiqueta de jornada cancelada, con el mismo tratamiento que la web.
    private var cancelledDayBadge: some View {
        Text(LocaleService.t("Cancelada", "Cancelled"))
            .ccFont(.s12, weight: .semibold)
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .foregroundStyle(AppTheme.red)
            .background(AppTheme.red.opacity(0.12))
            .clipShape(RoundedRectangle(cornerRadius: AppTheme.Radius.control))
            .accessibilityLabel(LocaleService.t("Jornada cancelada", "Cancelled stage"))
    }

    var body: some View {
        CCCard {
            Group {
                if showsMiniProfile {
                    // Las tarjetas con perfil comparten el alto mínimo de una
                    // tarjeta completa y anclan el miniperfil al pie.
                    RaceCardMinHeightLayout {
                        heightTemplate
                        cardContent
                    }
                } else {
                    // Sin perfil, la tarjeta queda compacta en una columna y
                    // se estira para igualar a su pareja en filas de dos columnas.
                    cardContent
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            .background(alignment: .leading) { liveFill }
        }
        // Solo se atenúa la CARRERA cancelada (no se corre en absoluto). Una
        // JORNADA cancelada no: la etiqueta «Cancelada» ya lo dice y su ficha
        // (recorrido, perfil, documentación) sigue siendo accesible.
        .opacity(race?.isCancelled == true ? 0.5 : 1)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(AccessibilityRaceDescription.raceCardLabel(
            item: item,
            isWaitingForResults: isWaitingForResults
        ))
        .accessibilityInputLabels(raceInputLabels)
        // La tarjeta se anuncia como una sola unidad para evitar repetir toda
        // su composición visual. Los accesos secundarios se mantienen
        // disponibles para VoiceOver mediante acciones personalizadas.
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
            if let onShowCompetition {
                Button(LocaleService.t("Ver competición", "View race"), action: onShowCompetition)
            }
            if showsStartlistBadge, showsLinkBadges, let onShowStartlist {
                Button(LocaleService.t("Ver inscritos", "View startlist"), action: onShowStartlist)
            }
            if showsBibSearch, let onSearchBib {
                Button(bibSearchLabel, action: onSearchBib)
            }
            if hasStartOrder, showsLinkBadges, let onStartOrderTap {
                Button(LocaleService.t("Ver orden de salida", "View start order"), action: onStartOrderTap)
            }
        }
    }

    private var raceInputLabels: [String] {
        race.map { [$0.localizedName] } ?? []
    }

    private var cardContent: some View {
        VStack(spacing: 0) {
            Group {
                if rd.isRestDay {
                    restDayLayout
                } else if useVerticalLayout {
                    verticalLayout
                } else {
                    standardLayout
                }
            }
            .padding(.horizontal, isPhone ? 16 : 20)
            .padding(.top, isPhone ? 12 : 16)
            // Con banda de perfil, 6 pt de aire en móvil (8 pt en iPad).
            .padding(.bottom, showsMiniProfile ? (isPhone ? 6 : 8) : (isPhone ? 12 : 16))

            // En tarjetas con perfil o estiradas por su pareja en 2 columnas,
            // el miniperfil queda anclado al pie.
            Spacer(minLength: 0)

            if showsMiniProfile, let profile = rd.elevationProfile {
                miniProfileBand(profile)
            }
        }
    }

    // MARK: - Altura mínima (tarjetas con perfil)

    /// Alto mínimo de la fila del nombre: el del botón de competición (20 pt),
    /// igual con y sin él, para que las cifras y las etiquetas queden a la misma
    /// altura en todas las tarjetas (`.race-card__name` de la web).
    private static let nameRowMinHeight: CGFloat = 20

    /// Plantilla invisible de una tarjeta completa con perfil: relleno superior,
    /// nombre (dos líneas en móvil, una en iPad, ambos a 16 pt medio), cifras,
    /// una fila de etiquetas, aire sobre la banda y banda del miniperfil.
    private var heightTemplate: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(verbatim: isPhone ? "Ag\nAg" : "Ag")
                .ccFont(.s16, weight: .semibold)
                .lineLimit(isPhone ? 2 : 1)
                .frame(minHeight: Self.nameRowMinHeight)
            Text(verbatim: "Ag")
                .ccFont(.s14)
                .lineLimit(1)
                .padding(.top, 2)
            RaceActionLabel(label: "Ag", icon: "tv")
                .padding(.top, isPhone ? 5 : 6)
            Color.clear.frame(height: (isPhone ? 6 : 8) + miniProfileBandHeight)
        }
        .padding(.top, isPhone ? 12 : 16)
        .hidden()
        .accessibilityHidden(true)
    }

    // MARK: - Identidad (logotipo y bandera)

    private var showsFlag: Bool { race?.hideFlag != true || rd.countryCode != nil }
    private var hasLogo: Bool { race?.logoUrl.map { !$0.isEmpty } == true }
    /// Sin logo, hueco de la marca salvo en los Campeonatos Nacionales.
    private var showsLogoSlot: Bool { hasLogo || (race != nil && race?.uciCategory != "CN") }

    /// True cuando la bandera sustituye al logotipo (Campeonatos Nacionales sin logo).
    private var flagIsLogo: Bool { !showsLogoSlot && showsFlag }

    /// Columna izquierda unificada (6.2): logotipo 36×36 (CN sin logo: bandera 28×21).
    @ViewBuilder
    private var identityColumn: some View {
        if showsLogoSlot || showsFlag {
            Group {
                if flagIsLogo {
                    CountryFlag(countryCode: rd.countryCode ?? race?.countryCode, width: 28, outlined: true)
                        .accessibilityHidden(true)
                } else if showsLogoSlot {
                    RaceLogo(race?.logoUrl, size: 36, placeholder: true)
                }
            }
            .frame(width: 36, height: 36)
        }
    }

    /// Nombre de la carrera en hasta dos líneas (16 pt SemiBold), con bandera
    /// en línea, categoría, botón de competición y ♀ fluyendo tras el texto.
    private var nameRow: some View {
        RaceNameInlineRow(
            title: displayRaceName,
            maxLines: dynamicTypeSize.isAccessibilitySize ? 3 : 2,
            minHeight: Self.nameRowMinHeight
        ) {
            HStack(spacing: 6) {
                if showsFlag && !flagIsLogo {
                    CountryFlag(countryCode: rd.countryCode ?? race?.countryCode, width: 16, outlined: true)
                        .fixedSize()
                        .accessibilityHidden(true)
                }
                // La categoría califica a la carrera: junto al nombre, antes del
                // acceso a la competición (paridad con la web).
                CategoryBadge(category: race?.uciCategory, height: 20)
                    .fixedSize()

                competitionButton

                if showFemaleIndicator {
                    FemaleBadge()
                }
            }
        }
    }

    // MARK: - Rest day layout

    private var restDayLayout: some View {
        HStack(alignment: .top, spacing: 12) {
            identityColumn

            VStack(alignment: .leading, spacing: 2) {
                nameRow
                Label(LocaleService.t("Descanso", "Rest day"), ccSymbol: "moon.zzz")
                    .ccFont(.s14, weight: .semibold)
                    .foregroundStyle(AppTheme.textMuted)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    // MARK: - Standard layout

    private var hasAnyBadge: Bool {
        if rd.isCancelledDay { return true }
        guard showsLinkBadges else { return false }
        let regionBroadcasts = RaceLogic.filterBroadcastsByRegion(
            item.broadcasts,
            allowedGroups: RegionService.shared.allowedBroadcastGroups
        )
        let regionBlocked = !item.broadcasts.isEmpty && regionBroadcasts.isEmpty
        let status = rd.tvStatus ?? ""
        let showLiveText = !(liveTextUrl ?? "").isEmpty && (
            status == "none" || status == "unavailable_es" || status == "pending"
                || (status.isEmpty && regionBroadcasts.isEmpty)
        )
        let hasTV = !regionBroadcasts.isEmpty || showLiveText || (!regionBlocked && status == "confirmed")
        return hasTV || showsBibSearch || showsStartlistBadge || hasStartOrder
    }

    private var standardLayout: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .top, spacing: 12) {
                identityColumn

                RaceCardHeaderLayout(badgesTop: isPhone ? 5 : 6) {
                    nameRow
                        .layoutValue(key: RaceCardHeaderLayout.RoleKey.self, value: .title)

                    if let metrics = metricsText {
                        metrics
                            .ccFont(.s14)
                            .foregroundStyle(AppTheme.textMuted)
                            .lineLimit(1)
                            .layoutValue(key: RaceCardHeaderLayout.RoleKey.self, value: .subtitle)
                    }

                    trailingColumn
                        .layoutValue(key: RaceCardHeaderLayout.RoleKey.self, value: .trailing)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            if hasAnyBadge {
                badgesRow
            }
        }
    }

    /// Etiquetas a todo el ancho (disposición vertical de Dynamic Type grande).
    private var badgesRow: some View {
        FlowLayout(spacing: 6) {
            badges
        }
    }

    /// Etiquetas de estado en el orden de la web: Cancelada → TV → Dorsales →
    /// Orden de salida. La categoría va junto al nombre y el tipo, en la
    /// línea de datos.
    @ViewBuilder
    private var badges: some View {
        if rd.isCancelledDay {
            cancelledDayBadge
        }
        if showsLinkBadges {
            // Una jornada cancelada no se emite: ni TV ni Live texto
            // (no hay nada que seguir). Paridad con la web y Android.
            if !rd.isCancelledDay {
                TVBadge(tvStatus: rd.tvStatus, broadcasts: item.broadcasts, neutralStartTimeUtc: rd.neutralStartTimeUtc, liveTextUrl: liveTextUrl)
            }
            if showsBibSearch {
                bibSearchGroup
                    .layoutValue(key: RaceCardHeaderLayout.ShrinksKey.self, value: true)
            } else if showsStartlistBadge {
                startlistBadge
            }
            startOrderBadge
        }
    }

    /// Esquina superior derecha: accesos de jornada terminada, espera de
    /// resultados u horario.
    @ViewBuilder
    private var trailingColumn: some View {
        if isFinishedMode {
            finishedIcons
        } else if isWaitingForResults {
            WaitingResultsLabel()
        } else {
            scheduleColumn
        }
    }

    // MARK: - Horario

    /// Rótulo (Salida/Meta/Inicio/Final) apilado sobre la hora.
    @ViewBuilder
    private var scheduleColumn: some View {
        // Cancelada → sin horario: la etapa no se corre (paridad con la web).
        if !rd.isCancelledDay {
            if showsFinishTimeOnly,
               let finishTime = rd.estimatedFinishTimeUtc,
               let finishStr = DateFormatting.formatTimeLocal(finishTime) {
                scheduleStack(label: finishLabel, value: "~\(finishStr)", day: otherDay(finishTime))
            } else if let startTime = rd.neutralStartTimeUtc,
                      let startStr = DateFormatting.formatTimeLocal(startTime) {
                scheduleStack(label: startLabel, value: startStr, day: otherDay(startTime))
            } else if let finishTime = rd.estimatedFinishTimeUtc,
                      let finishStr = DateFormatting.formatTimeLocal(finishTime) {
                scheduleStack(label: finishLabel, value: "~\(finishStr)", day: otherDay(finishTime))
            }
        }
    }

    private var startLabel: String {
        isTimeTrial ? LocaleService.t("Inicio", "Start") : LocaleService.t("Salida", "Start")
    }

    private var finishLabel: String {
        isTimeTrial ? LocaleService.t("Final", "End") : LocaleService.t("Meta", "Finish")
    }

    /// Día de la hora cuando cae en otra fecha que la jornada ("sáb.").
    private func otherDay(_ isoString: String) -> String? {
        DateFormatting.otherDayLabel(isoString, dateKey: rd.dateKey)
    }

    private func scheduleStack(label: String, value: String, day: String?) -> some View {
        VStack(alignment: .trailing, spacing: 1) {
            Text(label)
                .ccFont(.s12)
                .foregroundStyle(AppTheme.textMuted)
            Text(value)
                .ccFont(isPhone ? .s14 : .s16, weight: .semibold)
                .monospacedDigit()
                .foregroundStyle(.primary)
            if let day {
                Text("(\(day))")
                    .ccFont(.s12)
                    .foregroundStyle(AppTheme.textMuted)
            }
        }
        .fixedSize()
    }

    @ViewBuilder
    private var competitionButton: some View {
        if let onShowCompetition {
            Button {
                Haptics.play(.navigation)
                onShowCompetition()
            } label: {
                RaceCompetitionLabel()
            }
            .buttonStyle(.plain)
            .accessibilityLabel(LocaleService.t("Ver competición", "View race"))
        }
    }

    // MARK: - Iconos de resultados/revive (modo terminado)

    /// Copa y TV juntas arriba a la derecha. El glifo queda alineado con la
    /// primera línea del nombre; el área táctil se extiende hacia abajo.
    private var finishedIcons: some View {
        HStack(spacing: 0) {
            if let onShowResults {
                finishedIcon("trophy", label: LocaleService.t("Resultados", "Results"), action: onShowResults)
            }
            FinishedVideoAction(onShowVideos: onShowVideos, onRevive: onRevive,
                                font: .system(size: isPhone ? 17 : 20), size: CGSize(width: 36, height: 40), alignment: .top)
        }
        .padding(.trailing, -6)
    }

    private func finishedIcon(_ symbol: String, label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Label(label, ccSymbol: symbol)
                .labelStyle(.iconOnly)
                .font(.cc(isPhone ? 17 : 20))
                .foregroundStyle(AppTheme.textMuted)
                .frame(width: 36, height: 40, alignment: .top)
                .minimumHitArea(CGSize(width: 36, height: 40))
        }
        .buttonStyle(.plain)
    }

    // MARK: - Vertical layout for large Dynamic Type

    private var verticalLayout: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .top, spacing: 12) {
                identityColumn
                nameRow
                    .frame(maxWidth: .infinity, alignment: .leading)
            }

            if let metrics = metricsText {
                metrics
                    .ccFont(.s12)
                    .foregroundStyle(AppTheme.textMuted)
            }

            trailingColumn

            badgesRow
        }
    }
}

/// Acceso a la competición junto al nombre (`.race-card__overview-btn` de la
/// web): glifo atenuado sobre la superficie neutra, radio 4.
struct RaceCompetitionLabel: View {
    var body: some View {
        // Lista de jornadas encadenadas, el mismo dibujo que la web.
        Image("CompetitionMilestones")
            .resizable()
            .frame(width: 12, height: 12)
            .foregroundStyle(AppTheme.textMuted)
            .frame(width: 20, height: 20)
            .background(AppTheme.neutralFill)
            .clipShape(RoundedRectangle(cornerRadius: AppTheme.Radius.control))
            .minimumHitArea(CGSize(width: 20, height: 20))
    }
}

struct RaceCompetitionIdentity: View {
    let name: String
    let logoUrl: String?
    let countryCode: String?
    var hideFlag = false
    /// Línea bajo el nombre, en la columna principal junto al logo: número de
    /// rondas de un torneo de ciclocross; categoría, etapas y fechas de una
    /// competición de carretera.
    var detail: AnyView? = nil
    var showFemale = false
    /// Sin logo, hueco de la marca (no en los Campeonatos Nacionales).
    var logoPlaceholder = false
    private var showsLogo: Bool { (logoUrl?.isEmpty == false) || logoPlaceholder }
    private var flagIsLogo: Bool { !showsLogo && !hideFlag }
    private var leadingColumnHeight: CGFloat {
        (showsLogo || flagIsLogo) ? 48 : 0
    }
    var body: some View {
        // Logo 48×48 a la izquierda (o bandera 28×21 si CN sin logo) y bandera
        // en línea junto al nombre (lámina 13).
        HStack(alignment: .top, spacing: 12) {
            if showsLogo || flagIsLogo {
                Group {
                    if flagIsLogo {
                        CountryFlag(countryCode: countryCode, width: 28, outlined: true)
                            .accessibilityHidden(true)
                    } else {
                        RaceLogo(logoUrl, size: 48, placeholder: logoPlaceholder)
                    }
                }
                .frame(width: 48, height: 48)
            }
            VStack(alignment: .leading, spacing: 4) {
                HStack(alignment: .center, spacing: 6) {
                    Text(name)
                        .ccFont(.s20, weight: .bold)
                        .lineLimit(3)
                        .truncationMode(.tail)
                    if !hideFlag && !flagIsLogo, !(countryCode ?? "").isEmpty {
                        CountryFlag(countryCode: countryCode, width: 18, outlined: true)
                            .fixedSize()
                            .accessibilityHidden(true)
                    }
                    if showFemale {
                        FemaleBadge()
                    }
                }
                .accessibilityLabel(showFemale ? "\(name), \(LocaleService.t("carrera femenina", "women's race"))" : name)
                .accessibilityAddTraits(.isHeader)
                if let detail { detail.font(.cc(.subheadline)).foregroundStyle(AppTheme.textMuted) }
            }
            .frame(minHeight: leadingColumnHeight, alignment: .leading)
            Spacer()
        }.accessibilityElement(children: .combine)
    }
}

/// Título de carrera en hasta `maxLines` líneas (16 pt medio) con sus badges
/// (categoría, botón de competición y ♀) fluyendo tras la última palabra, o
/// cayendo a la línea siguiente si no caben.
///
/// Coloca cada palabra y los badges desde el mismo `Layout` de SwiftUI para que
/// la medición y el pintado compartan exactamente los mismos saltos de línea
/// (sin el desfase entre CoreText y la regla anti-huérfanas de `SwiftUI.Text`).
private struct RaceNameInlineRow<Badges: View>: View {
    let title: String
    let maxLines: Int
    let minHeight: CGFloat
    @ViewBuilder let badges: () -> Badges

    @ScaledMetric(relativeTo: .callout) private var fontSize: CGFloat = AppTheme.TextSize.s16.rawValue
    @Environment(\.legibilityWeight) private var legibilityWeight

    private var words: [String] {
        title.split(whereSeparator: { $0.isWhitespace }).map(String.init)
    }

    private var uiFont: UIFont {
        CCTypeface.uiFont(fontSize, CCTypeface.legible(.semibold, legibilityWeight))
    }

    private var spaceWidth: CGFloat {
        ceil((" " as NSString).size(withAttributes: [.font: uiFont]).width)
    }

    var body: some View {
        let wordList = words
        RaceNameInlineLayout(
            wordCount: wordList.count,
            maxLines: maxLines,
            minHeight: minHeight,
            spaceWidth: spaceWidth
        ) {
            ForEach(Array(wordList.enumerated()), id: \.offset) { _, word in
                Text(verbatim: word)
                    .ccFont(.s16, weight: .semibold)
                    .foregroundStyle(.primary)
                    .lineLimit(1)
                    .truncationMode(.tail)
            }

            Text(verbatim: "…")
                .ccFont(.s16, weight: .semibold)
                .foregroundStyle(.primary)
                .lineLimit(1)

            HStack(spacing: 0) {
                badges()
            }
            .fixedSize()
        }
    }
}

private struct RaceNameInlineLayout: Layout {
    let wordCount: Int
    let maxLines: Int
    let minHeight: CGFloat
    let spaceWidth: CGFloat
    var lineSpacing: CGFloat = 0
    var badgeGap: CGFloat = 5
    var wrapGap: CGFloat = 2
    private static let hiddenOrigin = CGPoint(x: -10_000, y: -10_000)

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        arrange(width: proposal.width, subviews: subviews).size
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let result = arrange(width: bounds.width, subviews: subviews)
        for (index, frame) in result.frames.enumerated() {
            if frame.size == .zero {
                subviews[index].place(
                    at: Self.hiddenOrigin,
                    proposal: ProposedViewSize(width: 0, height: 0)
                )
            } else {
                subviews[index].place(
                    at: CGPoint(x: bounds.minX + frame.minX, y: bounds.minY + frame.minY),
                    proposal: ProposedViewSize(frame.size)
                )
            }
        }
    }

    private func arrange(width: CGFloat?, subviews: Subviews) -> (size: CGSize, frames: [CGRect]) {
        let ellipsisIndex = wordCount
        let badgesIndex = wordCount + 1
        guard subviews.count == wordCount + 2 else { return (.zero, []) }

        var frames = Array(repeating: CGRect.zero, count: subviews.count)
        let badgesSize = subviews[badgesIndex].sizeThatFits(.unspecified)
        let hasBadges = badgesSize.width > 0 && badgesSize.height > 0
        let wordSizes = (0..<wordCount).map { subviews[$0].sizeThatFits(.unspecified) }
        let ellipsisSize = subviews[ellipsisIndex].sizeThatFits(.unspecified)
        let ellipsisW = ceil(ellipsisSize.width)
        let lineH = ceil(max(wordSizes.map(\.height).max() ?? 0, ellipsisSize.height))

        guard wordCount > 0 else {
            let h = max(minHeight, hasBadges ? badgesSize.height : 0)
            if hasBadges {
                frames[badgesIndex] = CGRect(
                    origin: CGPoint(x: 0, y: (h - badgesSize.height) / 2),
                    size: badgesSize
                )
            }
            return (CGSize(width: hasBadges ? badgesSize.width : 0, height: h), frames)
        }

        guard let width, width.isFinite else {
            let h = max(minHeight, lineH, hasBadges ? badgesSize.height : 0)
            let wordY = (h - lineH) / 2
            var x: CGFloat = 0
            for i in 0..<wordCount {
                let w = ceil(wordSizes[i].width)
                if i > 0 { x += spaceWidth }
                frames[i] = CGRect(x: x, y: wordY, width: w, height: lineH)
                x += w
            }
            var totalW = x
            if hasBadges {
                let bx = x + badgeGap
                frames[badgesIndex] = CGRect(
                    origin: CGPoint(x: bx, y: (h - badgesSize.height) / 2),
                    size: badgesSize
                )
                totalW = bx + badgesSize.width
            }
            return (CGSize(width: totalW, height: h), frames)
        }

        let proposedW = max(1, width)
        var line = 0
        var x: CGFloat = 0
        var lineIndices: [[Int]] = [[]]
        var overflowed = false

        for i in 0..<wordCount {
            let w = min(ceil(wordSizes[i].width), proposedW)
            let y = CGFloat(line) * (lineH + lineSpacing)
            if lineIndices[line].isEmpty {
                frames[i] = CGRect(x: 0, y: y, width: w, height: lineH)
                lineIndices[line].append(i)
                x = w
            } else if x + spaceWidth + w <= proposedW {
                frames[i] = CGRect(x: x + spaceWidth, y: y, width: w, height: lineH)
                lineIndices[line].append(i)
                x += spaceWidth + w
            } else if line + 1 < maxLines {
                line += 1
                lineIndices.append([])
                let nextY = CGFloat(line) * (lineH + lineSpacing)
                frames[i] = CGRect(x: 0, y: nextY, width: w, height: lineH)
                lineIndices[line].append(i)
                x = w
            } else {
                overflowed = true
                break
            }
        }

        if overflowed {
            while !lineIndices[line].isEmpty && x + ellipsisW > proposedW {
                if lineIndices[line].count == 1 {
                    let onlyIdx = lineIndices[line][0]
                    let clampedW = max(0, proposedW - ellipsisW)
                    frames[onlyIdx].size.width = clampedW
                    x = frames[onlyIdx].maxX
                    break
                } else {
                    let dropped = lineIndices[line].removeLast()
                    frames[dropped] = .zero
                    x = lineIndices[line].last.map { frames[$0].maxX } ?? 0
                }
            }
            let lastY = CGFloat(line) * (lineH + lineSpacing)
            frames[ellipsisIndex] = CGRect(x: x, y: lastY, width: ellipsisW, height: lineH)
            x += ellipsisW
        }

        let lineCount = lineIndices.count
        let textHeight = CGFloat(lineCount) * lineH + CGFloat(max(0, lineCount - 1)) * lineSpacing

        guard hasBadges else {
            let totalH = max(minHeight, textHeight)
            let yShift = (lineCount == 1 && totalH > textHeight) ? (totalH - textHeight) / 2 : 0
            if yShift > 0 {
                for i in 0...ellipsisIndex where frames[i].size != .zero {
                    frames[i].origin.y += yShift
                }
            }
            return (CGSize(width: proposedW, height: totalH), frames)
        }

        let fitsInline = !overflowed && (x + badgeGap + badgesSize.width) <= proposedW
        if fitsInline {
            let totalH = max(minHeight, textHeight)
            let yShift = (lineCount == 1 && totalH > textHeight) ? (totalH - textHeight) / 2 : 0
            if yShift > 0 {
                for i in 0...ellipsisIndex where frames[i].size != .zero {
                    frames[i].origin.y += yShift
                }
            }
            let lastLineTop = yShift + CGFloat(lineCount - 1) * (lineH + lineSpacing)
            let badgeY = max(0, lastLineTop + (lineH - badgesSize.height) / 2)
            frames[badgesIndex] = CGRect(origin: CGPoint(x: x + badgeGap, y: badgeY), size: badgesSize)
            let finalH = max(totalH, badgeY + badgesSize.height)
            return (CGSize(width: proposedW, height: finalH), frames)
        } else {
            // No caben al final de la línea: caen alineados al inicio de la siguiente.
            let badgeY = textHeight + wrapGap
            frames[badgesIndex] = CGRect(origin: CGPoint(x: 0, y: badgeY), size: badgesSize)
            let finalH = max(minHeight, badgeY + badgesSize.height)
            return (CGSize(width: proposedW, height: finalH), frames)
        }
    }
}

/// Cabecera de la tarjeta de Hoy: título (`.title`) arriba a la izquierda,
/// horario o accesos (`.trailing`) arriba a la derecha, cifras (`.subtitle`)
/// debajo (a todo el ancho si el título ya supera al horario) y etiquetas en una
/// sola línea debajo: la etiqueta que no cabe se omite. Mismo reparto que
/// `RaceCardHeader` en Android.
private struct RaceCardHeaderLayout: Layout {
    enum Role { case title, subtitle, trailing, badge }

    struct RoleKey: LayoutValueKey {
        static let defaultValue = Role.badge
    }

    /// Etiqueta con una versión más corta (`ViewThatFits`): si no cabe, se
    /// mide de nuevo con el ancho que queda en la línea.
    struct ShrinksKey: LayoutValueKey {
        static let defaultValue = false
    }

    var columnSpacing: CGFloat = 12
    var subtitleTop: CGFloat = 2
    var badgesTop: CGFloat = 5
    var badgeSpacing: CGFloat = 6
    /// Posición de las etiquetas omitidas: lejos de cualquier tarjeta visible.
    private static let hiddenOrigin = CGPoint(x: -10_000, y: -10_000)

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        arrange(width: proposal.width, subviews: subviews).size
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let result = arrange(width: bounds.width, subviews: subviews)
        for (index, frame) in result.frames.enumerated() {
            subviews[index].place(
                at: CGPoint(x: bounds.minX + frame.minX, y: bounds.minY + frame.minY),
                proposal: ProposedViewSize(frame.size)
            )
        }
    }

    private func arrange(width: CGFloat?, subviews: Subviews) -> (size: CGSize, frames: [CGRect]) {
        var frames = Array(repeating: CGRect.zero, count: subviews.count)
        let titleIndex = subviews.firstIndex { $0[RoleKey.self] == .title }
        let subtitleIndex = subviews.firstIndex { $0[RoleKey.self] == .subtitle }
        let trailingIndex = subviews.firstIndex { $0[RoleKey.self] == .trailing }
        let trailingSize = trailingIndex.map { subviews[$0].sizeThatFits(.unspecified) } ?? .zero
        let reserved = trailingSize.width > 0 ? trailingSize.width + columnSpacing : 0
        let totalWidth: CGFloat
        if let width, width.isFinite {
            totalWidth = width
        } else {
            totalWidth = (titleIndex.map { subviews[$0].sizeThatFits(.unspecified).width } ?? 0) + reserved
        }
        let mainWidth = max(0, totalWidth - reserved)

        var contentBottom: CGFloat = 0
        if let titleIndex {
            let titleHeight = subviews[titleIndex].sizeThatFits(ProposedViewSize(width: mainWidth, height: nil)).height
            frames[titleIndex] = CGRect(x: 0, y: 0, width: mainWidth, height: titleHeight)
            contentBottom = titleHeight
        }
        if let trailingIndex {
            frames[trailingIndex] = CGRect(origin: CGPoint(x: totalWidth - trailingSize.width, y: 0), size: trailingSize)
        }
        if let subtitleIndex {
            let subY = contentBottom + subtitleTop
            let subWidth = subY >= trailingSize.height ? totalWidth : mainWidth
            let subHeight = subviews[subtitleIndex].sizeThatFits(ProposedViewSize(width: subWidth, height: nil)).height
            frames[subtitleIndex] = CGRect(x: 0, y: subY, width: subWidth, height: subHeight)
            contentBottom = subY + subHeight
        }

        // Etiquetas en una sola línea, centradas en vertical. Una línea que
        // empieza a la altura del horario dispone solo del ancho principal.
        // Las omitidas se colocan fuera de la tarjeta y no suman altura.
        var x: CGFloat = 0
        var y = contentBottom + badgesTop
        var rowHeight: CGFloat = 0
        var row: [Int] = []
        var overflowed = false
        func available() -> CGFloat { y < trailingSize.height ? mainWidth : totalWidth }
        for index in subviews.indices where subviews[index][RoleKey.self] == .badge {
            var size = subviews[index].sizeThatFits(.unspecified)
            guard size.width > 0 || size.height > 0 else { continue }
            if x + size.width > available(), subviews[index][ShrinksKey.self] {
                size = subviews[index].sizeThatFits(ProposedViewSize(width: max(0, available() - x), height: nil))
            }
            if x > 0 && x + size.width > available() { overflowed = true }
            if overflowed {
                frames[index] = CGRect(origin: Self.hiddenOrigin, size: size)
                continue
            }
            // Etiqueta que no cabe junto al horario: la línea empieza bajo él.
            if x == 0 && size.width > available() && y < trailingSize.height {
                y = trailingSize.height + badgeSpacing
            }
            frames[index] = CGRect(origin: CGPoint(x: x, y: y), size: size)
            row.append(index)
            rowHeight = max(rowHeight, size.height)
            x += size.width + badgeSpacing
        }
        for i in row { frames[i].origin.y = y + (rowHeight - frames[i].height) / 2 }

        let badgesBottom = row.isEmpty ? contentBottom : y + rowHeight
        let height = max(trailingSize.height, contentBottom, badgesBottom)
        return (CGSize(width: totalWidth, height: height), frames)
    }
}

/// Contenedor de la tarjeta de Hoy con el alto de una tarjeta completa como
/// mínimo. El primer subview es la plantilla invisible, que solo se mide; el
/// segundo, el contenido, que recibe el alto resultante para anclar el
/// miniperfil al pie.
private struct RaceCardMinHeightLayout: Layout {
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        guard subviews.count == 2 else { return .zero }
        let content = subviews[1].sizeThatFits(proposal)
        let template = subviews[0].sizeThatFits(ProposedViewSize(width: content.width, height: nil))
        return CGSize(width: content.width, height: max(content.height, template.height))
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        guard subviews.count == 2 else { return }
        subviews[0].place(at: bounds.origin, anchor: .topLeading, proposal: ProposedViewSize(width: bounds.width, height: nil))
        subviews[1].place(at: bounds.origin, anchor: .topLeading, proposal: ProposedViewSize(width: bounds.width, height: bounds.height))
    }
}
