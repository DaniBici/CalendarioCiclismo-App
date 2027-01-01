import SwiftUI

/// Ficha del corredor: cabecera compacta con su trayectoria plegada,
/// calendario previsto, victorias de la temporada y resultados por año.
struct RiderDetailView: View {
    let riderId: String
    /// Callback para conmutar a la ficha CX en corredores duales.
    var onSwitchToCx: ((String) -> Void)? = nil

    @State private var profile: TeamsRider?
    @State private var upcomingRaces: [TeamsRace] = []
    @State private var allResults: [TeamsRiderResult] = []
    @State private var wins: [TeamsWin] = []
    @State private var jerseys = RaceJerseys()
    @State private var loaded = false
    @State private var selectedYear: Int?
    @State private var showsAllUpcoming = false
    @State private var showsAllResults = false
    @State private var placeholderItem: PlaceholderModalItem?
    @State private var photoViewerItem: RiderPhotoViewerItem?
    @State private var loadingUpcomingRaceId: String?
    private var store: TeamsStore { TeamsStore.shared }
    private var cxStore: CxRiderStore { CxRiderStore.shared }
    @Environment(\.stackNavigate) private var stackNavigate
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    private var dualCxRiderId: String? {
        cxStore.directory?.cxRiderId(forRoadRiderId: riderId)
    }

    /// Máximo de carreras antes de «Ver todos», como la web.
    private static let resultsLimit = 12

    /// La fila de la plantilla, que trae todos los datos; la ficha propia solo
    /// para quien no está en ninguna: por delante, una copia en disco antigua
    /// quitaba el peso hasta que llegaba la nueva. Espera al directorio para
    /// que equipo, colores y trayectoria salgan a la vez.
    private var rider: TeamsRider? {
        guard store.directory != nil || loaded else { return nil }
        return store.directory?.entryByRiderId[riderId].map(TeamsRider.init(entry:)) ?? profile
    }

    private var career: [TeamsCareerTeam] { store.directory?.careers[riderId] ?? [] }

    private var team: TeamsTeam? { store.directory?.team(ofRider: riderId) }
    private var cleanFeminine: Bool {
        store.directory?.entryByRiderId[riderId]?.riderGender == "female" || team?.isFemale == true
    }

    var body: some View {
        Group {
            if let rider {
                content(rider)
            } else if loaded {
                ContentUnavailableView(LocaleService.t("Corredor no disponible", "Rider not available"), systemImage: "person.crop.square")
            } else {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .background(AppTheme.background.ignoresSafeArea())
        .navigationTitle(displayName)
        .navigationBarTitleDisplayMode(.inline)
        .ccBackButton()
        .toolbar {
            if let cxId = dualCxRiderId, let onSwitchToCx {
                CCToolbarItem(placement: .topBarTrailing) {
                    RiderDisciplineSwitch(active: .road) { discipline in
                        if discipline == .cx { onSwitchToCx(cxId) }
                    }
                }
            }
        }
        .placeholderModal(item: $placeholderItem)
        .fullScreenCover(item: $photoViewerItem) { item in
            RiderPhotoViewer(item: item)
        }
        .task(id: riderId) {
            cxStore.ensureLoaded()
            await load()
        }
        // Se registra con el nombre ya cargado, como Android.
        .task(id: rider != nil) {
            guard let rider else { return }
            AnalyticsService.shared.logScreenView("rider_profile", parameters: ["rider_id": riderId, "rider_name": rider.nombre])
        }
    }

    private var displayName: String { rider?.nombre ?? "" }

    private static let desktopMaxWidth: CGFloat = 1120

    private func content(_ rider: TeamsRider) -> some View {
        GeometryReader { proxy in
            let isDesktop = AdaptiveLayoutPolicy.usesLandscapeDesktopLayout(
                size: proxy.size,
                isRegular: sizeClass == .regular
            )
            if isDesktop {
                // Tarjeta lateral fija (como Android y la web de escritorio):
                // solo desplaza la columna derecha con calendario y resultados.
                HStack(alignment: .top, spacing: 24) {
                    ScrollView {
                        RiderDesktopCard(rider: rider, name: displayName, team: team, career: career, isFemale: cleanFeminine) {
                            photoViewerItem = RiderPhotoViewerItem(rider: rider, name: displayName, team: team)
                        }
                            .padding(.top, 12)
                            .padding(.bottom, 24)
                    }
                    .scrollBounceBehavior(.basedOnSize)
                    .scrollClipDisabled()
                    .frame(width: 320)
                    ScrollView {
                        VStack(alignment: .leading, spacing: 0) {
                            upcoming(topPadding: 0)
                            winsSection(topPadding: upcomingRaces.isEmpty ? 0 : 20)
                            if !allResults.isEmpty {
                                results(allResults, topPadding: upcomingRaces.isEmpty && wins.isEmpty ? 0 : 20)
                            } else if loaded {
                                emptyResults(topPadding: upcomingRaces.isEmpty && wins.isEmpty ? 0 : 20)
                            } else {
                                ProgressView().frame(maxWidth: .infinity).padding(.top, 24)
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.top, 12)
                        .padding(.bottom, 24)
                    }
                    .scrollBounceBehavior(.always)
                    .refreshable {
                        await Task { await load(refresh: true) }.value
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
                }
                .frame(maxWidth: Self.desktopMaxWidth)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
                .padding(.horizontal, AppTheme.Layout.pageSide)
            } else {
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        RiderCompactHeader(rider: rider, name: displayName, team: team, career: career, isFemale: cleanFeminine) {
                            photoViewerItem = RiderPhotoViewerItem(rider: rider, name: displayName, team: team)
                        }
                        upcoming(topPadding: 20)
                        winsSection(topPadding: 20)
                        if !allResults.isEmpty {
                            results(allResults, topPadding: 20)
                        } else if loaded {
                            emptyResults(topPadding: 20)
                        } else {
                            ProgressView().frame(maxWidth: .infinity).padding(.top, 24)
                        }
                    }
                    .frame(maxWidth: AdaptiveLayoutPolicy.headerStripMaxWidth)
                    .frame(maxWidth: .infinity)
                    .padding(.horizontal, AppTheme.Layout.pageSide)
                    .padding(.top, 12)
                    .padding(.bottom, 24)
                }
                .scrollBounceBehavior(.always)
                .refreshable {
                    await Task { await load(refresh: true) }.value
                }
            }
        }
    }

    // MARK: - Datos

    private func load(refresh: Bool = false) async {
        // La copia del corredor y su lectura no esperan a la de los equipos: la
        // cabecera sale de cualquiera de las dos y ya trae todos los datos.
        async let directory: Void = store.load(force: refresh)
        let key = CacheManager.riderDetailKey(riderId)
        if !refresh, let cached = await CacheManager.shared.load(RiderDetailSnapshot.self, forKey: key) {
            apply(cached)
        }
        let gender = store.directory?.entryByRiderId[riderId]?.riderGender
        if let fresh = try? await TeamsDetailLoader.riderSnapshot(riderId: riderId, gender: gender) {
            await directory
            apply(fresh)
            await CacheManager.shared.save(fresh, forKey: key)
        }
        await directory
        loaded = true
    }

    private func apply(_ snapshot: RiderDetailSnapshot) {
        if let row = TeamsDetailLoader.decodeList(TeamsRiderProfileRow.self, snapshot.profile).first {
            profile = TeamsRider(profile: row)
        }
        if let data = snapshot.wins { wins = TeamsDetailLoader.decodeList(TeamsWin.self, data) }
        let today = TeamsLogic.todayKey()
        upcomingRaces = TeamsDetailLoader.decodeList(TeamsRace.self, snapshot.upcoming)
            .filter { ($0.fin ?? $0.inicio) >= today }
            .sorted { $0.inicio < $1.inicio }
        let decoded = snapshot.results.flatMap { TeamsDetailLoader.decodeList(TeamsRiderResult.self, $0) }
            .sorted { $0.race.inicio > $1.race.inicio }
        allResults = decoded
        // Maillots de líder; los de campeón (nacional, mundial, europeo) no se repiten en cada fila.
        jerseys = RaceJerseys(rows: [], designs: [], gender: store.directory?.entryByRiderId[riderId]?.riderGender, classLabels: [:])
    }

    // MARK: - Calendario previsto

    @ViewBuilder private func upcoming(topPadding: CGFloat) -> some View {
        let races = upcomingRaces
        if !races.isEmpty {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(LocaleService.t("Calendario previsto", "Planned schedule"))
                    .ccFont(.s16, weight: .semibold)
                    .foregroundStyle(.primary)
                    .accessibilityAddTraits(.isHeader)
                Spacer(minLength: 8)
                if races.count > 3 {
                    TeamsMoreToggle(expanded: $showsAllUpcoming,
                                    more: LocaleService.t("Mostrar todas las carreras previstas", "Show all planned races"),
                                    less: LocaleService.t("Mostrar menos carreras previstas", "Show fewer planned races"))
                }
            }
            .padding(.top, topPadding)
            .padding(.bottom, 8)
            TeamsLinesCard(items: Array(races.prefix(showsAllUpcoming ? .max : 3)).map(RiderUpcomingItem.init)) { item in
                Button {
                    openUpcoming(item.race)
                } label: {
                    TeamsRaceLine(race: item.race, cleanFeminine: cleanFeminine, isLoading: loadingUpcomingRaceId == item.race.raceId)
                }
                .buttonStyle(.plain)
            }
        }
    }

    private func winsSection(topPadding: CGFloat) -> some View {
        TeamsWinsSection(wins: wins, showsRider: false, cleanFeminine: cleanFeminine, topPadding: topPadding, open: open)
    }

    // MARK: - Resultados

    /// Tarjeta `Temporada YYYY` ligada al año activo (mismo peso/tamaño 16 SemiBold
    /// que `Resultados YYYY`; cifras en neutro tabular, cero lima). Omite
    /// puntos UCI y victorias cuando están a cero.
    private func seasonSummaryCard(year: Int?, results: [TeamsRiderResult], topPadding: CGFloat) -> some View {
        let heading = year.map { LocaleService.t("Temporada \(String($0))", "\(String($0)) season") }
            ?? LocaleService.t("Temporada", "Season")
        let days = TeamsLogic.raceDays(results)
        let pointsInt = TeamsLogic.uciPoints(results)
        let winsCount = Self.seasonWinsCount(results)
        var metrics: [(value: String, label: String)] = [
            (String(days), LocaleService.t("Días de carrera", "Race days")),
        ]
        if pointsInt > 0 {
            metrics.append((TeamsLogic.grouped(pointsInt), LocaleService.t("Puntos UCI", "UCI points")))
        }
        if winsCount > 0 {
            metrics.append((
                String(winsCount),
                winsCount == 1 ? LocaleService.t("Victoria", "Win") : LocaleService.t("Victorias", "Wins")
            ))
        }
        return VStack(alignment: .leading, spacing: 0) {
            resultsTitle(heading, topPadding: topPadding)
                .padding(.bottom, 8)
            RiderSeasonKpiCard(metrics: metrics)
        }
    }

    private static func hasDisplayedUciPoints(_ result: TeamsRiderResult) -> Bool {
        !TeamsLogic.points(result.pts).isEmpty
            || result.filas.contains { !TeamsLogic.points($0.pts).isEmpty }
    }

    private static func seasonWinsCount(_ results: [TeamsRiderResult]) -> Int {
        var total = 0
        for r in results {
            if r.puesto == 1 && (r.irm ?? "").isEmpty { total += 1 }
            for sub in r.filas {
                if sub.tipo == "etapa" && sub.puesto == 1 && (sub.irm ?? "").isEmpty { total += 1 }
            }
        }
        return total
    }

    @ViewBuilder private func emptyResults(topPadding: CGFloat) -> some View {
        resultsTitle(LocaleService.t("Resultados", "Results"), topPadding: topPadding)
            .padding(.bottom, 8)
            .id("resultados")
        TeamsEmptyLine(LocaleService.t("Todavía sin resultados.", "No results yet."))
    }

    @ViewBuilder private func results(_ all: [TeamsRiderResult], topPadding: CGFloat) -> some View {
        let title = LocaleService.t("Resultados", "Results")
        switch TeamsLogic.yearsLayout(all) {
        case .single(let year):
            seasonSummaryCard(year: year, results: all, topPadding: topPadding)
            resultsTitle(year.map { "\(title) \(String($0))" } ?? title, topPadding: 20)
                .padding(.bottom, 8)
                .id("resultados")
            resultsTable(all, yearHeaders: false)
        case .stacked:
            let latestYear = all.map(\.anio).max()
            let latestRows = latestYear.map { y in all.filter { $0.anio == y } } ?? all
            seasonSummaryCard(year: latestYear, results: latestRows, topPadding: topPadding)
            resultsTitle(title, topPadding: 20)
                .padding(.bottom, 8)
                .id("resultados")
            resultsTable(all, yearHeaders: true)
        case .picker(let years):
            let year = selectedYear.flatMap { years.contains($0) ? $0 : nil } ?? years[0]
            let shown = all.filter { $0.anio == year }
            yearPicker(years, selection: year)
                .padding(.top, topPadding)
                .padding(.bottom, 12)
            seasonSummaryCard(year: year, results: shown, topPadding: 0)
            resultsTitle("\(title) \(String(year))", topPadding: 20)
                .padding(.bottom, 8)
                .id("resultados")
            resultsTable(shown, yearHeaders: false)
        }
    }

    private func resultsTitle(_ text: String, topPadding: CGFloat = 20) -> some View {
        Text(text)
            .ccFont(.s16, weight: .semibold)
            .padding(.top, topPadding)
            .accessibilityAddTraits(.isHeader)
            .fixedSize()
    }

    private func yearPicker(_ years: [Int], selection: Int) -> some View {
        CCSegmentedControl(
            title: LocaleService.t("Temporada", "Season"),
            options: years.map { CCSegmentOption(value: $0, label: String($0)) },
            selection: Binding(
                get: { selection },
                set: { newValue in
                    Haptics.play(.selection)
                    selectedYear = newValue
                    showsAllResults = false
                }
            ),
            fillWidth: true,
            hapticOnChange: false
        )
        .frame(width: dynamicTypeSize.isAccessibilitySize ? nil : CGFloat(years.count) * 66)
    }

    @ViewBuilder
    private func resultsTable(_ results: [TeamsRiderResult], yearHeaders: Bool) -> some View {
        let shown = showsAllResults ? results : Array(results.prefix(Self.resultsLimit))
        let showsPoints = results.contains(where: Self.hasDisplayedUciPoints)
        VStack(spacing: 0) {
            RiderResultsColumns(showsPoints: showsPoints)
            ForEach(Array(shown.enumerated()), id: \.element.id) { index, result in
                if yearHeaders, index == 0 || shown[index - 1].anio != result.anio {
                    Divider()
                    yearHeader(result.anio, results: results.filter { $0.anio == result.anio })
                }
                Divider()
                RiderResultBlock(result: result, jerseys: jerseys, cleanFeminine: cleanFeminine, showsPoints: showsPoints, open: open)
            }
        }
        .ccCardSurface()
        if !showsAllResults, results.count > Self.resultsLimit {
            TeamsMoreButton(LocaleService.t("Ver todos", "See all")) { showsAllResults = true }
        }
    }

    /// Rótulo de la temporada dentro de la tabla con su resumen.
    private func yearHeader(_ year: Int, results: [TeamsRiderResult]) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
            Text(String(year))
                .ccFont(.s14, weight: .bold)
                .accessibilityAddTraits(.isHeader)
            TeamsYearSummary(results: results)
            Spacer(minLength: 0)
        }
        .padding(.horizontal, TeamsLineMetrics.inset)
        .padding(.top, 12)
        .padding(.bottom, 8)
    }

    private func openUpcoming(_ race: TeamsRace) {
        guard loadingUpcomingRaceId == nil else { return }
        Haptics.play(.navigation)
        loadingUpcomingRaceId = race.raceId
        Task {
            let resolved = await TeamsUpcomingDestination.resolve(for: race)
            loadingUpcomingRaceId = nil
            if let destination = resolved.destination {
                stackNavigate?.push(destination)
            } else if let placeholder = resolved.placeholder {
                placeholderItem = placeholder
            }
        }
    }

    private func open(_ target: TeamsResultsTarget) {
        Haptics.play(.navigation)
        stackNavigate?.push(target)
    }
}

private struct RiderUpcomingItem: Identifiable {
    let race: TeamsRace
    var id: String { race.raceId }
}

// MARK: - Cabecera

/// Cabecera compacta de corredor (móvil y tableta en vertical): foto cuadrada
/// y máximo 3 líneas (bandera + nombre; equipo con elipsis | fecha; altura |
/// peso | lugar con elipsis). Una cuarta despliega su trayectoria; su
/// hueco cabe en el alto de la foto y está desde el principio, así que la
/// cabecera no cambia de tamaño al cargar.
struct RiderCompactHeader: View {
    let rider: TeamsRider
    let name: String
    /// Equipo de la temporada; sin él, no hay línea de equipo. Abre su ficha.
    let team: TeamsTeam?
    let career: [TeamsCareerTeam]
    let isFemale: Bool
    var onPhotoTap: (() -> Void)? = nil
    @State private var showsCareer = false
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var colors: (background: Color, text: Color)? { team?.palette }
    private var primaryColor: Color { colors?.text ?? .primary }
    private var mutedColor: Color { colors?.text ?? AppTheme.textMuted }
    private var separatorColor: Color { colors.map { $0.text.opacity(0.65) } ?? AppTheme.textDim }

    var body: some View {
        // Letra muy grande: la foto arriba y un dato por línea, sin cortes.
        let large = typeSize.stacksTeamsRows
        let layout = large
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12))
            : AnyLayout(HStackLayout(alignment: .top, spacing: 12))
        VStack(alignment: .leading, spacing: 0) {
            layout {
                RiderFace(
                    rider: rider,
                    team: team,
                    size: 88,
                    accessibilityLabel: LocaleService.t("Ampliar foto de \(name)", "Enlarge photo of \(name)"),
                    onTap: onPhotoTap
                )
                    .overlay {
                        RoundedRectangle(cornerRadius: AppTheme.Radius.control, style: .continuous)
                            .strokeBorder(colors?.text.opacity(0.22) ?? AppTheme.border, lineWidth: 1)
                    }
                VStack(alignment: .leading, spacing: large ? 6 : 2) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        if let code = rider.pais {
                            CountryFlag(countryCode: code, width: 20, outlined: true)
                                .alignmentGuide(.firstTextBaseline) { $0[.bottom] - 1 }
                                .fixedSize()
                                .accessibilityHidden(true)
                        }
                        Text(name)
                            .ccFont(.s20, weight: .bold)
                            .foregroundStyle(primaryColor)
                            .lineLimit(large ? nil : 1)
                            .truncationMode(.tail)
                            .accessibilityAddTraits(.isHeader)
                            .accessibilityLabel(
                                rider.pais.flatMap(TeamsLogic.countryName).map { "\(name), \($0)" } ?? name
                            )
                    }
                    if large { stackedDetails } else { compactDetails }
                    if !career.isEmpty { careerButton }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(12)
            .background(colors?.background ?? AppTheme.cardBackground)
            // El color del equipo se queda en la cabecera: la lista, como las demás filas.
            if showsCareer, !career.isEmpty {
                VStack(spacing: 0) {
                    if colors == nil { Divider() }
                    TeamsCareerList(teams: career, isFemale: isFemale)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 8)
                }
                .transition(.opacity)
            }
        }
        .ccCardSurface()
    }

    /// Botón «Trayectoria ⌄» con contraste sobre el color del equipo (o neutro sin colores).
    private var careerButton: some View {
        Button {
            Haptics.play(.selection)
            withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.2)) { showsCareer.toggle() }
        } label: {
            HStack(spacing: 3) {
                Text(LocaleService.t("Trayectoria", "Team history"))
                    .ccFont(.s12, weight: .semibold)
                Image(systemName: "chevron.down")
                    .font(.system(size: 12, weight: .semibold))
                    .rotationEffect(.degrees(showsCareer ? 180 : 0))
                    .accessibilityHidden(true)
            }
            .foregroundStyle(colors?.text ?? AppTheme.textMuted)
            .frame(minHeight: 20)
            .minimumHitArea(CGSize(width: 120, height: 20))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(.isButton)
        .accessibilityValue(showsCareer ? LocaleService.t("Desplegado", "Expanded") : LocaleService.t("Plegado", "Collapsed"))
        .accessibilityHint(LocaleService.t("Muestra u oculta los equipos anteriores", "Shows or hides previous teams"))
    }

    @ViewBuilder
    private var stackedDetails: some View {
        if let team {
            RiderHeaderParts.teamChip(team, textColor: primaryColor, multiline: true)
        }
        if rider.nacimiento != nil { birth }
        let physique = TeamsLogic.body(height: rider.altura, weight: rider.peso) ?? []
        Group {
            if !physique.isEmpty {
                HStack(spacing: 8) {
                    ForEach(Array(physique.enumerated()), id: \.offset) { index, value in
                        if index > 0 { MetaSeparatorView(color: separatorColor).fixedSize() }
                        Text(verbatim: value)
                            .fontWeight(.bold)
                            .foregroundStyle(primaryColor)
                    }
                }
            }
            if let lugar = rider.lugar {
                RiderHeaderParts.place(lugar, rider: rider, multiline: true)
            }
        }
        .ccFont(.s12)
        .foregroundStyle(mutedColor)
    }

    @ViewBuilder
    private var compactDetails: some View {
        // Línea 2: maillot/franjas + equipo | nacimiento/edad en una sola línea,
        // truncando el equipo al final para no saltar nunca a una 4.ª línea.
        if team != nil || rider.nacimiento != nil {
            HStack(spacing: 8) {
                if let team {
                    RiderHeaderParts.teamChip(
                        team,
                        textColor: primaryColor,
                        compact: true
                    )
                }
                if team != nil, rider.nacimiento != nil {
                    MetaSeparatorView(color: separatorColor)
                        .fixedSize()
                }
                if rider.nacimiento != nil {
                    birth
                        .lineLimit(1)
                        .layoutPriority(1)
                }
            }
            .frame(minHeight: 20)
        }
        // Línea 3: altura | peso en negrita | lugar en una sola línea.
        // Todos los separadores son `MetaSeparatorView()` con el mismo margen.
        let physique = TeamsLogic.body(height: rider.altura, weight: rider.peso) ?? []
        if !physique.isEmpty || rider.lugar != nil {
            HStack(spacing: 8) {
                ForEach(Array(physique.enumerated()), id: \.offset) { index, value in
                    if index > 0 { MetaSeparatorView(color: separatorColor).fixedSize() }
                    Text(verbatim: value)
                        .fontWeight(.bold)
                        .foregroundStyle(primaryColor)
                        .lineLimit(1)
                        .layoutPriority(1)
                }
                if !physique.isEmpty, rider.lugar != nil { MetaSeparatorView(color: separatorColor).fixedSize() }
                if let lugar = rider.lugar {
                    RiderHeaderParts.place(lugar, rider: rider)
                }
            }
            .frame(minHeight: 20)
            .ccFont(.s12)
            .foregroundStyle(mutedColor)
        }
    }

    /// Fecha en números «5.8.1998 (28)»; VoiceOver lee la etiqueta completa.
    @ViewBuilder private var birth: some View {
        if let date = rider.nacimiento {
            Text(TeamsLogic.shortDate(date) + (rider.edad.map { " (\($0))" } ?? ""))
                .ccFont(.s12)
                .foregroundStyle(mutedColor)
                .accessibilityLabel(Text(TeamsLogic.birthSpoken(date, age: rider.edad)))
        }
    }
}

/// Tarjeta lateral de corredor para vistas de escritorio (iPad horizontal),
/// espejo de `.eq-card` en la web: foto grande + bandera y nombre arriba;
/// filas de datos clave-valor (Equipo, Fecha, Lugar, Altura, Peso) y trayectoria
/// debajo.
private struct RiderDesktopCard: View {
    let rider: TeamsRider
    let name: String
    let team: TeamsTeam?
    let career: [TeamsCareerTeam]
    let isFemale: Bool
    var onPhotoTap: (() -> Void)? = nil

    var body: some View {
        VStack(spacing: 0) {
            HStack(alignment: .center, spacing: 14) {
                RiderFace(
                    rider: rider,
                    team: team,
                    size: 96,
                    accessibilityLabel: LocaleService.t("Ampliar foto de \(name)", "Enlarge photo of \(name)"),
                    onTap: onPhotoTap
                )
                    .overlay {
                        RoundedRectangle(cornerRadius: AppTheme.Radius.control, style: .continuous)
                            .strokeBorder(AppTheme.border, lineWidth: 1)
                    }
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    if let code = rider.pais {
                        CountryFlag(countryCode: code, width: 20, outlined: true)
                            .alignmentGuide(.firstTextBaseline) { $0[.bottom] - 1 }
                            .fixedSize()
                            .accessibilityHidden(true)
                    }
                    Text(name)
                        .ccFont(.s20, weight: .bold)
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityAddTraits(.isHeader)
                        .accessibilityLabel(
                            rider.pais.flatMap(TeamsLogic.countryName).map { "\(name), \($0)" } ?? name
                        )
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(14)

            if let team {
                Divider()
                factRow(LocaleService.t("Equipo", "Team")) {
                    RiderHeaderParts.teamChip(team)
                }
            }
            if let date = rider.nacimiento {
                Divider()
                factRow(LocaleService.t("Fecha", "Date")) {
                    let age = rider.edad.map { LocaleService.t(" (\($0) años)", " (age \($0))") } ?? ""
                    Text(TeamsLogic.shortDate(date) + age)
                        .ccFont(.s12, weight: .medium)
                        .foregroundStyle(.primary)
                        .accessibilityLabel(Text(TeamsLogic.birthSpoken(date, age: rider.edad)))
                }
            }
            if let lugar = rider.lugar {
                Divider()
                factRow(LocaleService.t("Lugar", "Place")) {
                    RiderHeaderParts.place(lugar, rider: rider)
                        .ccFont(.s12, weight: .medium)
                        .foregroundStyle(.primary)
                }
            }
            if let height = TeamsLogic.height(rider.altura) {
                Divider()
                factRow(LocaleService.t("Altura", "Height")) {
                    Text(verbatim: height)
                        .ccFont(.s12, weight: .bold)
                        .foregroundStyle(.primary)
                }
            }
            if let weight = TeamsLogic.weight(rider.peso) {
                Divider()
                factRow(LocaleService.t("Peso", "Weight")) {
                    Text(verbatim: weight)
                        .ccFont(.s12, weight: .bold)
                        .foregroundStyle(.primary)
                }
            }
            if !career.isEmpty {
                Divider()
                VStack(alignment: .leading, spacing: 4) {
                    Text(LocaleService.t("Trayectoria", "Team history"))
                        .ccFont(.s12)
                        .foregroundStyle(AppTheme.textMuted)
                        .accessibilityAddTraits(.isHeader)
                    TeamsCareerList(teams: career, isFemale: isFemale)
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
            }
        }
        .ccCardSurface()
    }

    private func factRow<Value: View>(_ label: String, @ViewBuilder value: () -> Value) -> some View {
        HStack(alignment: .center, spacing: 12) {
            Text(label)
                .ccFont(.s12)
                .foregroundStyle(AppTheme.textMuted)
                .fixedSize()
            Spacer(minLength: 8)
            value()
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 9)
    }
}

@MainActor
private enum RiderHeaderParts {
    /// Maillot del equipo (si existe) o cuadrado de tres franjas y nombre del
    /// equipo en negrita; abre su ficha.
    static func teamChip(
        _ team: TeamsTeam,
        textColor: Color = .primary,
        compact: Bool = false,
        multiline: Bool = false
    ) -> some View {
        TeamsLink(route: .team(team.id)) {
            HStack(spacing: 6) {
                ResultTeamMark(
                    jerseyThumbUrl: team.jerseyThumbUrl,
                    fallbackTeam: team.stripesTeam,
                    size: .regular
                )
                Text(team.nombre)
                    .ccFont(.s12, weight: .bold)
                    .foregroundStyle(textColor)
                    .lineLimit(multiline ? nil : 1)
                    .multilineTextAlignment(.leading)
                    .truncationMode(.tail)
            }
            .frame(minHeight: compact ? 20 : 22)
        }
    }

    /// Ciudad de nacimiento; con la bandera solo si es otro país que el de la
    /// nacionalidad, sin repetir el país entre paréntesis.
    static func place(_ city: String, rider: TeamsRider, multiline: Bool = false) -> some View {
        let abroad = TeamsLogic.bornAbroad(nationality: rider.pais, birthCountry: rider.lugarPais)
        return HStack(spacing: 6) {
            if abroad, let code = rider.lugarPais {
                CountryFlag(countryCode: code, width: TeamsLineMetrics.flag, outlined: true)
                    .fixedSize()
            }
            Text(city)
                .lineLimit(multiline ? nil : 1)
                .truncationMode(.tail)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(TeamsLogic.placeSpoken(city, country: rider.lugarPais))
    }
}
