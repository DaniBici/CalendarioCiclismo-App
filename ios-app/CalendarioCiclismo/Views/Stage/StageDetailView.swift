import SwiftUI
import QuickLook
import UIKit
import WebKit

/// Clasificación del motivo por el que un enlace no puede abrirse sin red,
/// o por el que un pull-to-refresh no puede completarse.
enum OfflineAccessAlert: Identifiable {
    /// El usuario TIENE offline activo, pero el fichero no está cacheado.
    /// Solo botón "Cerrar".
    case outOfRange
    /// El enlace es externo (no propio) y no hay red. Solo botón "Cerrar".
    case externalLinkOffline
    /// El usuario tiene offline DESACTIVADO y accede a un asset propio sin red.
    /// Botón "Cerrar" + botón "Activar modo sin conexión".
    case offlineDisabled
    /// Pull-to-refresh invocado sin red. El texto cambia según tenga el modo
    /// sin conexión activo o no; la CTA de activarlo solo aparece si está OFF.
    case refreshOffline(offlineEnabled: Bool)
    /// Pull-to-refresh sin red + offline ON, pero la jornada cae FUERA de la
    /// ventana sincronizada (mes actual/mes siguiente). Los datos cacheados
    /// pueden estar desactualizados y el sync no los mantiene al día.
    case refreshOutOfRange

    var id: String {
        switch self {
        case .outOfRange: return "outOfRange"
        case .externalLinkOffline: return "externalLinkOffline"
        case .offlineDisabled: return "offlineDisabled"
        case .refreshOffline(let enabled): return "refreshOffline-\(enabled)"
        case .refreshOutOfRange: return "refreshOutOfRange"
        }
    }

    var title: String {
        switch self {
        case .outOfRange: return "Archivo fuera de rango"
        case .externalLinkOffline: return "Enlace externo"
        case .offlineDisabled, .refreshOffline: return "Sin conexión"
        case .refreshOutOfRange: return "Jornada fuera de rango"
        }
    }

    var message: String {
        switch self {
        case .outOfRange:
            return "Archivo fuera de rango del modo sin conexión. Podrás consultarlo cuando vuelvas a tener red."
        case .externalLinkOffline:
            return "Enlace externo. Solo disponible con conexión de red."
        case .offlineDisabled:
            return "Estás intentando acceder sin conexión de red. Te recomendamos activar el modo sin conexión para tener los archivos precargados."
        case .refreshOffline(let offlineEnabled):
            return offlineEnabled
                ? "No hay red para actualizar los datos. Estás viendo la última versión descargada en tu dispositivo."
                : "No hay red para actualizar los datos. Activa el modo sin conexión para tenerlos precargados."
        case .refreshOutOfRange:
            return "Esta jornada está fuera del rango del modo sin conexión, por lo que los datos descargados pueden no estar actualizados. Podrás refrescarlos cuando vuelvas a tener red."
        }
    }

    /// `true` si el modal debe ofrecer el botón "Activar modo sin conexión".
    var offersEnableOfflineCTA: Bool {
        switch self {
        case .offlineDisabled: return true
        case .refreshOffline(let enabled): return !enabled
        default: return false
        }
    }
}

extension View {
    /// Modal de `OfflineAccessAlert`, compartido por carretera y ciclocross.
    func offlineAccessAlert(_ alert: Binding<OfflineAccessAlert?>) -> some View {
        self.alert(item: alert) { alert in
            if alert.offersEnableOfflineCTA {
                return Alert(
                    title: Text(alert.title),
                    message: Text(alert.message),
                    primaryButton: .default(Text(LocaleService.t("Activar modo sin conexión", "Enable offline mode"))) {
                        Task { await OfflineManager.shared.enable() }
                    },
                    secondaryButton: .cancel(Text(LocaleService.t("Cerrar", "Close")))
                )
            }
            return Alert(
                title: Text(alert.title),
                message: Text(alert.message),
                dismissButton: .default(Text(LocaleService.t("Cerrar", "Close")))
            )
        }
    }
}

/// Identidad y fecha compartidas por las jornadas de carretera y ciclocross.
struct RaceDayHeading: View {
    let name: String?
    let logoUrl: String?
    let countryCode: String?
    var showFlag = true
    /// Categoría UCI o clase de ciclocross escrita completa («UCI 2.2»,
    /// «Campeonato continental», «Nacional»), como texto.
    var categoryName: String? = nil
    var stageLabel = ""
    let dateLabel: String
    /// Líneas máximas del nombre (3 en carretera, 1 en ciclocross).
    var nameLineLimit = 3
    /// Sin logo, hueco de la marca (no en los Campeonatos Nacionales).
    var logoPlaceholder = false
    private var showsLogo: Bool { (logoUrl?.isEmpty == false) || logoPlaceholder }
    private var flagIsLogo: Bool { !showsLogo && showFlag }
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            // Carrera (6.2): logo 36×36 (CN sin logo: bandera 28×21) + bandera en línea.
            if let name {
                HStack(alignment: .center, spacing: 12) {
                    if showsLogo || showFlag {
                        Group {
                            if flagIsLogo {
                                CountryFlag(countryCode: countryCode, width: 28, outlined: true)
                                    .accessibilityHidden(true)
                            } else {
                                RaceLogo(logoUrl, size: 36, placeholder: logoPlaceholder)
                            }
                        }
                        .frame(width: 36, height: 36)
                    }
                    VStack(alignment: .leading, spacing: 2) {
                        HStack(alignment: .center, spacing: 6) {
                            Text(name)
                                .ccFont(.s16, weight: .semibold)
                                .lineLimit(nameLineLimit)
                                .truncationMode(.tail)
                            if showFlag && !flagIsLogo, !(countryCode ?? "").isEmpty {
                                CountryFlag(countryCode: countryCode, width: 16, outlined: true)
                                    .fixedSize()
                                    .accessibilityHidden(true)
                            }
                        }
                        if let categoryName, !categoryName.isEmpty {
                            Text(categoryName)
                                .ccFont(.s12)
                                .foregroundStyle(AppTheme.textMuted)
                        }
                    }
                    Spacer()
                }
                .accessibilityElement(children: .combine)
            }

            Divider()

            // Etapa
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    if !stageLabel.isEmpty {
                        Text(stageLabel)
                            .ccFont(.s20, weight: .bold)
                            .accessibilityAddTraits(.isHeader)
                    }

                    // La fecha de la cabecera va en el idioma del CONTENIDO (igual
                    // que el nombre de carrera, la ruta y el km), no en el del
                    // chrome de la UI. Paridad con Android (StageInfoBlock).
                    Text(dateLabel)
                        .ccFont(.s14)
                        .foregroundStyle(AppTheme.textMuted)
                }
                Spacer()
            }

        }
    }
}

struct RaceDayLocation: View {
    let location: String
    var detail: String? = nil
    var category: String? = nil
    var body: some View {
        HStack(spacing: 8) {
            if let category { CategoryBadge(category: category) }
            if !location.isEmpty { Image(ccSymbol: "mappin.and.ellipse").foregroundStyle(AppTheme.textMuted).accessibilityHidden(true) }
            VStack(alignment: .leading, spacing: 2) {
                if !location.isEmpty { Text(location).ccFont(.s16) }
                if let detail { Text(detail).ccFont(.s12).foregroundStyle(AppTheme.textMuted) }
            }
        }.accessibilityElement(children: .combine)
    }
}

struct StageInfoHeader: View {
    let raceDay: RaceDay
    let race: Race?

    @ViewBuilder
    private var routeAndFigures: some View {
        VStack(alignment: .leading, spacing: 6) {
            if let route = raceDay.routeDescription {
                RaceDayLocation(location: route, detail: raceDay.isSingleCity ? LocaleService.t("Salida y meta", "Start and finish") : nil)
                .accessibilityLabel(LocaleService.t("Recorrido: \(route)\(raceDay.isSingleCity ? ", salida y meta en la misma ciudad" : "")", "Route: \(route)\(raceDay.isSingleCity ? ", start and finish in the same city" : "")"))
            }

            let figures = [raceDay.distanceFormatted, raceDay.elevationGainFormatted].compactMap { $0 }
            let hasType = raceDay.primaryType?.isEmpty == false
                && !StageTypeText.isRedundantTimeTrial(primaryType: raceDay.primaryType, secondaryType: raceDay.secondaryType, raceName: race?.localizedName)
            if hasType || !figures.isEmpty {
                HStack(alignment: .firstTextBaseline, spacing: 0) {
                    if hasType {
                        StageTypeText(primaryType: raceDay.primaryType, secondaryType: raceDay.secondaryType, countryCode: race?.countryCode, raceName: race?.localizedName)
                    }
                    if !figures.isEmpty {
                        ((hasType ? MetaSeparator.text : Text(verbatim: "")) + MetaSeparator.text(figures.joined(separator: " · ")))
                            .ccFont(.s12)
                            .monospacedDigit()
                            .foregroundStyle(AppTheme.textMuted)
                    }
                }
            }
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            RaceDayHeading(name: race?.localizedName, logoUrl: race?.logoUrl, countryCode: raceDay.countryCode ?? race?.countryCode,
                           showFlag: race?.hideFlag != true || raceDay.countryCode != nil,
                           categoryName: RaceLogic.uciCategoryName(race?.uciCategory),
                           stageLabel: raceDay.stageLabel, dateLabel: DateFormatting.formatDateLongContent(raceDay.dateKey),
                           logoPlaceholder: race != nil && race?.uciCategory != "CN")
            routeAndFigures

            // Aviso de jornada cancelada — espejo del `jornada-cancelled-banner`
            // de la web y del banner de Android: la ficha sigue siendo accesible
            // (recorrido, perfil, documentación), pero deja claro de entrada que
            // la etapa no se corrió.
            if raceDay.isCancelledDay {
                Label(race?.isOneDay == true
                      ? LocaleService.t("Carrera cancelada", "Race cancelled")
                      : LocaleService.t("Etapa cancelada", "Stage cancelled"),
                      ccSymbol: "xmark.circle")
                    .ccFont(.s12, weight: .bold)
                    .foregroundStyle(AppTheme.red)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 8)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(AppTheme.red.opacity(0.10), in: RoundedRectangle(cornerRadius: AppTheme.Radius.surface))
                    .accessibilityElement(children: .combine)
            }
        }
    }
}

// MARK: - Paneles de la jornada

/// Panel de la jornada (Perfil, Puntos clave, Televisión, Descripción):
/// superficie de tarjeta, cabecera de altura común con filete inferior y
/// contenido a sangre. Espejo de `.stage-profile-heading` (web).
struct StagePanel<Header: View, Content: View>: View {
    /// Sin superficie de tarjeta: dentro de una hoja del sistema, que ya es la
    /// superficie (Puntos clave del mapa en iPhone), para no apilar tarjetas.
    var surface = true
    @ViewBuilder var header: () -> Header
    @ViewBuilder var content: () -> Content

    var body: some View {
        let panel = VStack(alignment: .leading, spacing: 0) {
            header()
                .padding(.horizontal, 12)
                .padding(.vertical, 10)
                .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
            Divider()
            content()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        if surface {
            panel.ccCardSurface()
        } else {
            panel
        }
    }
}

/// Título de panel: 16 seminegrita.
struct StagePanelTitle: View {
    let text: String
    init(_ text: String) { self.text = text }

    var body: some View {
        Text(text)
            .ccFont(.s16, weight: .semibold)
            .accessibilityAddTraits(.isHeader)
    }
}

extension View {
    /// Acción de texto de un panel («Ver todos», «Todas», «Ver», «Quitar»):
    /// botón sin borde en el color de acento, a 13 seminegrita.
    func stagePanelAction() -> some View {
        self
            .buttonStyle(.borderless)
            .foregroundStyle(AppTheme.textPrimary)
            .tint(.primary)
            .ccFont(.s14, weight: .semibold)
    }
}

// MARK: - Cabecera de la jornada

/// Pantalla que muestra la cabecera de la jornada.
enum StageHeaderContext {
    /// La propia jornada.
    case stage
    /// Orden de salida: la tira omite su acceso y añade el de vuelta a la
    /// jornada («Ir a la carrera» o «Ir a la etapa»).
    case startOrder
    /// Inscritos de una prueba de un día: la tira omite su acceso y añade el
    /// de vuelta a la carrera.
    case startlist
    /// Perfil interactivo: la tira omite su acceso y añade el de vuelta a la
    /// jornada, como `perfil.html`.
    case profile
    /// Mapa interactivo: la tira omite su acceso y añade el de vuelta a la
    /// jornada, como `mapa.html`.
    case map
}

/// Apertura de un asset de la jornada (rutómetro, perfil, mapa…): con fichero
/// local, QuickLook; sin él, un asset propio (R2) aplica las reglas sin
/// conexión y el resto se abre como enlace externo.
@MainActor
enum StageAssetOpener {
    static func open(
        _ asset: Asset,
        remote: URL,
        safariURL: Binding<URL?>,
        quickLookURL: Binding<URL?>,
        offlineAlert: Binding<OfflineAccessAlert?>
    ) {
        Task {
            // 1. Si está descargado localmente, siempre abrir — no necesita red.
            if let localURL = await CacheManager.shared.localAssetURL(for: asset) {
                quickLookURL.wrappedValue = localURL
                return
            }
            // 2. Sin fichero local: si es R2 (propio) aplicar reglas de offline.
            //    Si no hay red y no hay caché, el modal depende de que el modo
            //    sin conexión esté activo o no.
            if asset.isDownloadableR2 {
                if NetworkMonitor.shared.isOnline {
                    safariURL.wrappedValue = remote
                } else if OfflineManager.shared.isEnabled {
                    offlineAlert.wrappedValue = .outOfRange
                } else {
                    offlineAlert.wrappedValue = .offlineDisabled
                }
            } else {
                // 3. Si la URL no es nuestra (live_text u otras externas), tratarla
                //    como enlace externo estándar.
                ExternalLinkOpener.open(remote, safariURL: safariURL, offlineAlert: offlineAlert)
            }
        }
    }
}

/// Primera tarjeta de la jornada: datos de la etapa (`StageInfoHeader`) y tira
/// de documentación. La comparten Jornada y Orden de salida con los datos de
/// `StageDetailViewModel`.
struct StageHeaderCard: View {
    let viewModel: StageDetailViewModel
    var context: StageHeaderContext = .stage
    /// Inscritos de un día: identidad grande, como la de Competición, en
    /// lugar de los datos de la etapa.
    var identity: AnyView? = nil
    @Binding var safariURL: URL?
    @Binding var quickLookURL: URL?
    @Binding var offlineAlert: OfflineAccessAlert?

    var body: some View {
        if let rd = viewModel.raceDay {
            VStack(alignment: .leading, spacing: 8) {
                if let identity {
                    identity
                } else {
                    StageInfoHeader(raceDay: rd, race: viewModel.race)
                }

                // Enlaces de documentación — integrados en la primera card para
                // exponerlos arriba del todo, como hace la web. Sin titular.
                documentationChips(rd)
            }
            .padding()
            .ccCardSurface()
            .accessibilityIdentifier(AccessibilityID.stageHeader)
        }
    }

    /// Chips de documentación (web oficial, inscritos, assets R2). Viven dentro
    /// de la primera card, debajo de los badges, para replicar la disposición
    /// de la web, donde estos enlaces aparecen en la parte superior de la
    /// jornada. No llevan titular propio ni filete encima.
    private var icalSubscribeURL: URL? {
        guard RaceLogic.hasCalendarForYear(viewModel.race?.year),
              let slug = viewModel.raceDay?.slug,
              !slug.isEmpty,
              viewModel.raceDay?.isRestDay != true,
              viewModel.raceDay?.isCancelledDay != true else { return nil }
        return URL(string: "webcal://calendariociclismo.app/feed/event/\(slug).ics")
    }

    @ViewBuilder
    private func documentationChips(_ rd: RaceDay) -> some View {
        let hasGPXProfile = rd.hasElevationProfile
        let hasRouteMap = rd.routeGpxUrl?.isEmpty == false
        // Cuando existen AMBOS (perfil interactivo GPX + asset estático) se
        // ofrecen los dos chips: "Perfil interactivo" (nativo) + "Perfil oficial"
        // (asset). Con uno solo, la etiqueta es simplemente "Perfil".
        let hasStaticProfile = !rd.profileNotViewable
            && viewModel.assets.contains(where: { $0.type == "profile" && !($0.url ?? "").isEmpty })
        let bothProfiles = hasGPXProfile && hasStaticProfile
        let hasStaticMap = viewModel.assets.contains(where: { $0.type == "map" && !($0.url ?? "").isEmpty })
        let bothMaps = hasRouteMap && hasStaticMap
        let isStartOrder = context == .startOrder
        let isStartlist = context == .startlist
        let linksStage = context != .stage
        // Documentos de la jornada por tipo, en el orden común de las tres
        // plataformas (docs/plans/web-tableta.md, «Tira de botones»).
        let allAssets = viewModel.sortedAssets.filter {
            $0.type != "live_text" && !(rd.profileNotViewable && $0.type == "profile")
                && !($0.url ?? "").isEmpty
        }
        let asset: (String) -> Asset? = { type in allAssets.first { $0.type == type } }
        let technicalGuideAsset = asset("technicalGuide")
        let startOrderAsset = isStartOrder ? nil : asset("startOrder")
        let roadbookAsset = asset("roadbook")
        let profileAsset = asset("profile")
        let mapAsset = asset("map")
        let portsAsset = asset("ports")
        // Puertos: «Sterrato» (o «Ribinou» en Francia) en las jornadas de
        // sterrato, haya o no perfil estático.
        let portsType = rd.primaryType == "sterrato"
            ? (viewModel.race?.countryCode?.uppercased() == "FR" ? "ribinou" : "sterrato")
            : "ports"
        // Clasificaciones propias (in-house): de esta jornada si ya están
        // volcadas; en su defecto, la GENERAL de la etapa anterior (vueltas por
        // etapas). Se ofrece como PRIMER chip de la tira; sin clasificaciones
        // propias no hay chip. Espejo de jornada.js (web) y StageScreen (Android).
        let showCurrentResults = viewModel.areInhouseGatesResolved && viewModel.hasInhouseResults
        let showPrevResults = viewModel.areInhouseGatesResolved
            && viewModel.prevHasInhouse && !viewModel.hasInhouseResults
        let hasResultsChip = (showCurrentResults || showPrevResults) && viewModel.race != nil
        let hasNotificationsChip = !rd.isRestDay && !rd.isCancelledDay
        if linksStage || !allAssets.isEmpty || viewModel.hasStartlist || viewModel.race?.websiteUrl != nil || icalSubscribeURL != nil || hasNotificationsChip || hasGPXProfile || hasRouteMap || hasResultsChip {
            // Barra de utilidades integrada con separador fino (sin caja flotante anidada).
            Divider()
                .padding(.horizontal, -16)
                .padding(.top, 4)
            ResultsFittingRail(height: 56) {
                // Orden común: acceso a la jornada · Clasificaciones · Web
                // oficial · Libro de Ruta · Dorsales · Orden de salida ·
                // Rutómetro · Perfil oficial · Perfil interactivo · Mapa ·
                // Mapa 3D · Puertos · Notificaciones · Añadir al calendario.
                // El de la vista actual no se muestra.
                if linksStage {
                    NavigationLink(destination: StageDetailView(
                        raceDayId: rd.id,
                        raceIdHint: rd.raceId,
                        titleHint: StageDetailView.title(raceName: viewModel.race?.localizedName, raceDay: rd)
                    )) {
                        ActionStripTile(icon: "cc.cursor", label: goToStageLabel)
                    }
                    .accessibilityLabel(goToStageLabel)
                }

                // Clasificaciones propias: las de la jornada, destacadas; si no,
                // la general de la etapa anterior, sin destacar.
                if let race = viewModel.race {
                    if showCurrentResults {
                        NavigationLink(destination: ResultsView(
                            raceId: race.id,
                            initialStageNumber: viewModel.resultsStageNumber,
                            initialStageSuffix: rd.stageSuffix,
                            initialClassKind: nil
                        )) {
                            ActionStripTile(
                                icon: "trophy",
                                label: LocaleService.t("Clasificaciones", "Classifications"),
                                highlighted: true
                            )
                        }
                        .accessibilityLabel(LocaleService.t("Clasificaciones", "Classifications"))
                    } else if showPrevResults, let prevRd = viewModel.previousStage {
                        NavigationLink(destination: ResultsView(
                            raceId: race.id,
                            initialStageNumber: viewModel.prevResultsStageNumber,
                            initialStageSuffix: prevRd.stageSuffix,
                            initialClassKind: "gc"
                        )) {
                            ActionStripTile(
                                icon: "trophy",
                                label: LocaleService.t("Clasificaciones", "Classifications")
                            )
                        }
                        .accessibilityLabel(LocaleService.t("Clasificaciones", "Classifications"))
                    }
                }

                if let websiteStr = viewModel.race?.websiteUrl,
                   let websiteURL = URL(string: websiteStr) {
                    Button { tapExternal(url: websiteURL) } label: {
                        ActionStripTile(icon: "globe", label: LocaleService.t("Web oficial", "Official website"))
                    }
                    .accessibilityLabel(LocaleService.t("Web oficial", "Official website"))
                    .accessibilityHint(LocaleService.t("Se abrirá en el navegador", "Will open in browser"))
                }

                if let technicalGuideAsset {
                    documentTile(technicalGuideAsset, type: "technicalGuide")
                }

                if viewModel.hasStartlist, !isStartlist, let race = viewModel.race {
                    let provisional = race.startlistProvisional == true
                    let startlistLabel = provisional
                        ? LocaleService.t("Lista provisional", "Provisional Startlist")
                        : LocaleService.t("Dorsales", "Startlist")
                    NavigationLink(destination: StartlistView(raceId: race.id)) {
                        ActionStripTile(icon: StartlistIcon.name, label: startlistLabel)
                    }
                    .accessibilityLabel(provisional ? LocaleService.t("Ver lista provisional", "View Provisional Startlist") : LocaleService.t("Ver dorsales", "View Startlist"))
                }

                // Orden de salida: abre la vista nativa.
                if startOrderAsset != nil {
                    NavigationLink(destination: StartOrderView(raceDayId: rd.id)) {
                        ActionStripTile(icon: "asset.startOrder", label: LocaleService.t("Orden de salida", "Start order"))
                    }
                    .accessibilityLabel(LocaleService.t("Ver orden de salida", "View start order"))
                }

                if let roadbookAsset {
                    documentTile(roadbookAsset, type: "roadbook")
                }

                // Perfil oficial (documento): «Perfil oficial» si también hay
                // perfil interactivo; si no, «Perfil».
                if let profileAsset {
                    documentTile(profileAsset, type: "profile",
                                 label: bothProfiles ? LocaleService.t("Perfil oficial", "Official profile") : LocaleService.t("Perfil", "Profile"),
                                 icon: "mountain.2")
                }

                if hasGPXProfile, context != .profile {
                    NavigationLink(destination: ElevationProfileView(raceDay: rd, race: viewModel.race)) {
                        ActionStripTile(icon: "mountain.2", label: bothProfiles
                                        ? LocaleService.t("Perfil interactivo", "Interactive profile")
                                        : LocaleService.t("Perfil", "Profile"))
                    }
                    .accessibilityLabel(LocaleService.t("Ver perfil de altimetría", "View elevation profile"))
                    .accessibilityHint(LocaleService.t("Abre el perfil interactivo de la etapa", "Opens the interactive stage profile"))
                }

                // Mapa oficial (documento): siempre «Mapa».
                if let mapAsset {
                    documentTile(mapAsset, type: "map", label: LocaleService.t("Mapa", "Map"), icon: "map")
                }

                if hasRouteMap, context != .map {
                    NavigationLink(destination: RouteMapView(raceDay: rd, race: viewModel.race)) {
                        ActionStripTile(icon: "map", label: bothMaps
                                        ? LocaleService.t("Mapa 3D", "3D Map")
                                        : LocaleService.t("Mapa", "Map"))
                    }
                    .accessibilityLabel(LocaleService.t("Ver mapa del recorrido", "View route map"))
                    .accessibilityHint(LocaleService.t("Abre el mapa interactivo de la etapa", "Opens the interactive stage map"))
                }

                if let portsAsset {
                    documentTile(portsAsset, type: portsType)
                }

                // La acción también sirve de entrada a las notificaciones: no
                // se oculta antes de que el usuario conceda los permisos.
                if hasNotificationsChip {
                    StageNotificationChip(raceDayId: rd.id)
                }


                // iCal — suscripción individual a esta jornada (último),
                // como enlace neutro en gris.
                if let icalURL = icalSubscribeURL {
                    Button {
                        UIApplication.shared.open(icalURL)
                        Haptics.play(.primaryAction)
                    } label: {
                        ActionStripTile(
                            icon: "calendar",
                            label: LocaleService.t("Añadir al calendario", "Add to calendar"),
                            tint: AppTheme.textMuted
                        )
                    }
                    .accessibilityLabel(LocaleService.t("Añadir al calendario", "Add to calendar"))
                    .accessibilityHint(LocaleService.t("Añade esta jornada a tu aplicación de calendario", "Adds this day to your calendar app"))
                }
            }
            .padding(.horizontal, -12)
            .padding(.bottom, -10)
            .accessibilityIdentifier(AccessibilityID.assetSection)
        }
    }

    /// Botón de un documento de la jornada (Libro de Ruta, rutómetro,
    /// perfil y mapa oficiales, puertos). `type` decide el rótulo y el icono
    /// salvo que se indiquen.
    private func documentTile(_ asset: Asset, type: String, label: String? = nil, icon: String? = nil) -> some View {
        let displayLabel = label ?? Constants.assetTexts[type] ?? asset.typeLabel
        return Button {
            if let urlStr = asset.url, let url = URL(string: urlStr) { tapAsset(asset, remote: url) }
        } label: {
            ActionStripTile(icon: icon ?? assetIcon(for: type), label: displayLabel)
        }
        .accessibilityLabel(displayLabel)
        .accessibilityHint(asset.isDownloadableR2
                           ? LocaleService.t("Se abre en la app", "Opens in the app")
                           : LocaleService.t("Se abre en el navegador", "Opens in the browser"))
    }

    /// Acceso de vuelta a la jornada desde el orden de salida, rotulado como
    /// en Clasificaciones.
    private var goToStageLabel: String {
        viewModel.race?.isOneDay == true
            ? LocaleService.t("Ir a la carrera", "Go to the race")
            : LocaleService.t("Ir a la etapa", "Go to the stage")
    }

    private func tapAsset(_ asset: Asset, remote: URL) {
        StageAssetOpener.open(asset, remote: remote, safariURL: $safariURL,
                              quickLookURL: $quickLookURL, offlineAlert: $offlineAlert)
    }

    /// Enlace externo (web oficial): sin red, modal "Enlace externo"; con red,
    /// app nativa si la hay y, si no, navegador interno.
    private func tapExternal(url: URL) {
        ExternalLinkOpener.open(url, safariURL: $safariURL, offlineAlert: $offlineAlert)
    }

    private func assetIcon(for type: String?) -> String {
        switch type {
        // Los iconos de la tira de la web (`_ACT_SVGS` de js/shared.js).
        case "startOrder": return "asset.startOrder"
        case "profile": return "mountain.2"
        case "map": return "map"
        case "roadbook": return "asset.roadbook"
        case "technicalGuide": return "asset.technicalGuide"
        case "ports": return "asset.ports"
        case "live_text": return "text.bubble"
        case "pave": return "square.grid.3x3.fill"
        case "sterrato", "ribinou": return "asset.sterrato"
        default: return "doc"
        }
    }
}

/// Vista de detalle de etapa/jornada — equivalente a `jornada.html` + `jornada.js`.
struct StageDetailView: View {
    let raceDayId: String
    /// Carrera de la jornada si el llamador la conoce: permite lanzar todas
    /// las consultas de la ficha a la vez.
    var raceIdHint: String? = nil
    /// Carrera y etapa («Nombre · Etapa 3») si el llamador los conoce: rotulan
    /// la pantalla de carga mientras la ficha no está en caché.
    var titleHint: String? = nil
    /// «videos»: la jornada se desplaza una vez a su panel Vídeos (tarjeta
    /// terminada, sección Vídeos, enlace `#videos`).
    var initialSection: String? = nil

    @State private var viewModel = StageDetailViewModel()
    @State private var didScrollToSection = false
    @State private var localeService = LocaleService.shared
    @State private var safariURL: URL?
    /// Si el asset está descargado en local (R2), se muestra con QuickLook
    /// para que funcione sin conexión. Si no, fallback a Safari con la URL remota.
    @State private var quickLookURL: URL?
    @State private var offlineAlert: OfflineAccessAlert?
    @State private var showAllCriticalPoints = false
    @State private var showAllBroadcasts = false
    /// Selección del perfil compartida con Puntos clave.
    @State private var profileSelection = ProfileSelection()
    /// Ficha de puerto abierta desde el perfil o desde Puntos clave.
    @State private var climbRoute: ClimbRoute?
    @AppStorage("cc_profile_mode") private var preferredProfileMode = StageProfileMode.interactive.rawValue
    /// Formato elegido en esta visita al pulsar un punto clave con el perfil
    /// oficial a la vista; no cambia la preferencia guardada.
    @State private var profileModeOverride: StageProfileMode?
    /// Alto del panel de perfil: Puntos clave, a su lado, no lo supera.
    @State private var profilePanelHeight: CGFloat = 0
    @State private var keyListHeight: CGFloat = 0
    private let network  = NetworkMonitor.shared
    private let offline  = OfflineManager.shared
    private let manager  = NotificationManager.shared
    private let raceFollow = RaceFollowService.shared
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    /// Carrera y etapa de la jornada que se abre: de la caché si ya hay datos,
    /// si no de la pista del llamador y, en último caso, «Jornada».
    private var loadingTitle: String {
        Self.title(raceName: viewModel.race?.localizedName, raceDay: viewModel.raceDay)
            ?? titleHint
            ?? LocaleService.t("Jornada", "Stage")
    }

    /// «Nombre de la carrera · Etapa 3»; sin etapa, solo el nombre.
    static func title(raceName: String?, raceDay: RaceDay?) -> String? {
        let parts = [raceName, raceDay?.stageLabel].compactMap { $0 }.filter { !$0.isEmpty }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }

    var body: some View {
        Group {
            if viewModel.isLoading || (viewModel.raceDay == nil && viewModel.error == nil) {
                LoadingView(branded: true, title: loadingTitle)
            } else if let error = viewModel.error {
                ErrorView(message: error) {
                    Task { await viewModel.load(raceDayId: raceDayId, raceIdHint: raceIdHint) }
                }
            } else if let rd = viewModel.raceDay {
                GeometryReader { proxy in
                    ScrollViewReader { reader in
                        ScrollView {
                            stageContent(rd, proxy: proxy)
                                // La revisión cambia solo después de una respuesta
                                // remota completa.
                                .id(viewModel.refreshToken)
                                .padding([.horizontal, .bottom], AppTheme.Layout.pageSide)
                                .padding(.top, AppTheme.Layout.pageTop)
                        }
                        .background(AppTheme.background)
                        .onAppear { scrollToSection(reader) }
                        .onChange(of: viewModel.refreshToken) { _, _ in scrollToSection(reader) }
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(AppTheme.background.ignoresSafeArea())
        // Pull-to-refresh aplicado al contenedor completo, no al ScrollView
        // interno: el gesto queda registrado en la raíz de la jornada con
        // independencia del punto de entrada (Hoy, Mes, Temporada, Competición,
        // Campeonatos, Resultados…) y del estado (carga/error/contenido). Antes
        // colgaba del ScrollView de la rama `else if`, de modo que solo se
        // activaba cuando un ancestro del NavigationStack ya exponía su propio
        // gesto (Hoy y agenda CX) y se perdía al llegar desde el resto.
        .refreshable {
            // Sin red no tiene sentido pegar a Supabase — el spinner
            // colgaría hasta el timeout. Reutilizamos el mismo patrón de
            // modales que usamos al tocar un asset sin conexión: si el
            // modo sin conexión está OFF, ofrecemos activarlo; si está
            // ON pero la jornada cae fuera de la ventana sincronizada,
            // avisamos específicamente de que los datos pueden no estar
            // al día.
            guard let rd = viewModel.raceDay else { return }
            guard network.isOnline else {
                if offline.isEnabled,
                   !offline.isInOfflineRange(dateKey: rd.dateKey) {
                    offlineAlert = .refreshOutOfRange
                } else {
                    offlineAlert = .refreshOffline(offlineEnabled: offline.isEnabled)
                }
                Haptics.play(.warning)
                return
            }
            // Pull-to-refresh: re-fetch desde Supabase. `refresh` no toca
            // `isLoading`, así que el contenido actual permanece visible
            // mientras el spinner del sistema hace su trabajo.
            await viewModel.refresh(raceDayId: raceDayId)
            Haptics.play(.success)
        }
        .ccNavigationTitle(viewModel.title)
        .navigationBarTitleDisplayMode(.inline)
        .ccBackButton()
        .toolbar {
            if let race = viewModel.race, race.isStageRace {
                CCToolbarItem(placement: .topBarTrailing) {
                    raceToolbarLink(race)
                }
            }
        }
        .safariSheet(url: $safariURL)
        .quickLookSheet(url: $quickLookURL)
        .offlineAccessAlert($offlineAlert)
        .climbDetailDestination($climbRoute)
        .task { await viewModel.load(raceDayId: raceDayId, raceIdHint: raceIdHint) }
        .onChange(of: viewModel.raceDay) { _, newRaceDay in
            guard let raceDay = newRaceDay, let race = viewModel.race else { return }
            AnalyticsService.shared.logScreenView("stage_detail", parameters: [
                "race_day_id": raceDay.id,
                "stage_name": raceDay.stageLabel,
                "race_name": race.name,
            ])
        }
        .onChange(of: viewModel.isLoading) { _, newValue in
            if !newValue, let rd = viewModel.raceDay {
                let title = viewModel.title
                let route = rd.routeDescription ?? ""
                AccessibilityAnnouncement.announce("\(title)\(route.isEmpty ? "" : ", \(route)")")
            }
        }
    }

    private func raceToolbarLink(_ race: Race) -> some View {
        // Icono de la vuelta completa (lista de etapas), no el logo, que ya
        // está en la cabecera.
        NavigationLink(destination: RaceDetailView(raceId: race.id)) {
            CompetitionLinkIcon()
        }
        .accessibilityLabel(LocaleService.t("Ver todas las etapas de \(race.localizedName)", "View all stages of \(race.localizedName)"))
    }

    // MARK: - Secciones

    /// Ancho del panel lateral de Puntos clave en pantalla ancha (web: 330 px).
    private static let sideColumnWidth: CGFloat = 330

    @ViewBuilder
    private func stageContent(_ rd: RaceDay, proxy: GeometryProxy) -> some View {
        let wide = AdaptiveLayoutPolicy.usesWideDetail(
            width: proxy.size.width,
            isRegular: horizontalSizeClass == .regular
        )
        let gap = detailColumnSpacing(in: proxy)
        let contentWidth = max(0, proxy.size.width - 32)
        let points = keyPoints(rd)
        // Sin Puntos clave, la columna lateral lleva los datos del perfil y la
        // jornada conserva las dos columnas (`js/stage/profile.js`).
        let summary = wide && points.all.isEmpty ? profileSummaryRows(rd) : []
        let hasSide = wide && (!points.all.isEmpty || !summary.isEmpty)
        // Con la columna lateral, Televisión (una emisión) y Descripción toman
        // el ancho del panel de perfil.
        let mainWidth = hasSide ? contentWidth - Self.sideColumnWidth - gap : contentWidth
        let readoutInline = proxy.size.width > 600
        let media = mediaState(rd)
        // Terminada (Revive), la Información va antes que la TV.
        let infoFirst = media.hasRevive
        VStack(spacing: 16) {
            StageHeaderCard(viewModel: viewModel, safariURL: $safariURL,
                            quickLookURL: $quickLookURL, offlineAlert: $offlineAlert)
            if wide && !media.entries.isEmpty {
                // Jornada con vídeos (docs/plans/videos-5-2.md, D9): dos
                // columnas que crecen por separado. Principal: Perfil,
                // Información y Revive; lateral: Puntos clave (o Datos del
                // perfil) y Vídeos.
                if hasTimes(rd) && hasMetrics(rd) {
                    HStack(alignment: .top, spacing: gap) {
                        timeSection(rd).frame(maxWidth: .infinity)
                        metricsSection(rd).frame(maxWidth: .infinity)
                    }
                } else {
                    timeSection(rd)
                    metricsSection(rd)
                }
                HStack(alignment: .top, spacing: gap) {
                    VStack(spacing: 16) {
                        profileSection(rd, readoutInline: readoutInline)
                            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { profilePanelHeight = $0 }
                        if infoFirst {
                            if hasDescription(rd) { descriptionSection(rd) }
                            broadcastSection(rd, media: media)
                        } else {
                            broadcastSection(rd, media: media)
                            if hasDescription(rd) { descriptionSection(rd) }
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .top)
                    VStack(spacing: 16) {
                        if !points.all.isEmpty {
                            keyPointsSection(rd, points: points, maxHeight: max(160, profilePanelHeight))
                        } else if !summary.isEmpty {
                            profileSummarySection(summary)
                        }
                        videosSection(media: media)
                    }
                    .frame(width: Self.sideColumnWidth, alignment: .top)
                }
            } else if wide {
                if hasTimes(rd) && hasMetrics(rd) {
                    HStack(alignment: .top, spacing: gap) {
                        timeSection(rd).frame(maxWidth: .infinity)
                        metricsSection(rd).frame(maxWidth: .infinity)
                    }
                } else {
                    timeSection(rd)
                    metricsSection(rd)
                }
                if hasSide {
                    HStack(alignment: .top, spacing: gap) {
                        profileSection(rd, readoutInline: readoutInline)
                            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { profilePanelHeight = $0 }
                            .frame(maxWidth: .infinity, alignment: .top)
                        Group {
                            if summary.isEmpty {
                                keyPointsSection(rd, points: points, maxHeight: max(160, profilePanelHeight))
                            } else {
                                profileSummarySection(summary)
                            }
                        }
                        .frame(width: Self.sideColumnWidth, alignment: .top)
                    }
                } else {
                    profileSection(rd, readoutInline: readoutInline)
                    keyPointsSection(rd, points: points, maxHeight: nil)
                }
                if !infoFirst {
                    broadcastSection(rd, media: media, columns: 2, singleWidth: hasSide ? mainWidth : (contentWidth - gap) / 2)
                }
                if hasDescription(rd) {
                    descriptionSection(rd)
                        .frame(width: mainWidth)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                if infoFirst {
                    broadcastSection(rd, media: media, columns: 2, singleWidth: hasSide ? mainWidth : (contentWidth - gap) / 2)
                }
            } else {
                // Una columna: Perfil, Puntos clave, Información, Revive y Vídeos
                // (sin terminar, la TV va encima de la Información).
                timeSection(rd)
                profileSection(rd, readoutInline: readoutInline)
                keyPointsSection(rd, points: points, maxHeight: nil)
                metricsSection(rd)
                if infoFirst {
                    descriptionSection(rd)
                    broadcastSection(rd, media: media)
                } else {
                    broadcastSection(rd, media: media)
                    descriptionSection(rd)
                }
                videosSection(media: media)
            }
        }
    }

    private func hasTimes(_ rd: RaceDay) -> Bool {
        !rd.isCancelledDay && (rd.neutralStartTimeUtc != nil || rd.estimatedFinishTimeUtc != nil || weatherDisplay(rd) != nil)
    }

    /// Columna «Tiempo»: previsión vigente de la jornada, o nil.
    private func weatherDisplay(_ rd: RaceDay) -> RaceWeatherDisplay? {
        rd.isCancelledDay ? nil : RaceWeatherLogic.display(viewModel.weather, dateKey: rd.dateKey)
    }

    private func hasMetrics(_ rd: RaceDay) -> Bool {
        rd.competitiveDistanceKm != nil || rd.hasValidTimeLimit
    }

    private func hasDescription(_ rd: RaceDay) -> Bool {
        let text = (rd.localizedDescription ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        return !text.isEmpty || rd.localizedBonuses?.isEmpty == false || rd.localizedNotes?.isEmpty == false
    }

    private func detailColumnSpacing(in proxy: GeometryProxy) -> CGFloat {
        AdaptiveLayoutPolicy.divisionSpacing(in: proxy)
    }

    // Una CRI/CRE no tiene "salida neutralizada"/"meta estimada" (cada
    // corredor/equipo sale y llega en un momento distinto) — se sustituye por
    // "salida 1º corredor/equipo" y "meta último corredor/equipo".
    private func startLabel(_ rd: RaceDay) -> String {
        let fem = viewModel.race?.isFemale == true
        switch rd.primaryType {
        case "itt": return localeService.t(fem ? "Salida 1ª corredora" : "Salida 1º corredor", "First rider start")
        case "ttt": return localeService.t("Salida 1º equipo", "First team start")
        default: return localeService.t("Salida neutralizada", "Neutralised start")
        }
    }

    private func finishLabel(_ rd: RaceDay) -> String {
        let fem = viewModel.race?.isFemale == true
        switch rd.primaryType {
        case "itt": return localeService.t(fem ? "Meta última corredora" : "Meta último corredor", "Last rider finish")
        case "ttt": return localeService.t("Meta último equipo", "Last team finish")
        default: return localeService.t("Llegada prevista", "Estimated finish")
        }
    }

    @ViewBuilder
    private func timeSection(_ rd: RaceDay) -> some View {
        // Jornada cancelada → sin horario: la etapa no se corre, la salida/meta
        // ya no describen nada (el aviso del header es quien lo cuenta).
        // Paridad con la web y con Android.
        let hasStart = !rd.isCancelledDay && rd.neutralStartTimeUtc != nil
        let hasFinish = !rd.isCancelledDay && rd.estimatedFinishTimeUtc != nil
        let startTitle = startLabel(rd)
        let finishTitle = finishLabel(rd)

        let weather = weatherDisplay(rd)
        if hasStart || hasFinish || weather != nil {
            let times = HStack(spacing: 8) {
                    if hasStart, let start = rd.neutralStartTimeUtc,
                       let formatted = DateFormatting.formatTimeLocal(start) {
                        let day = DateFormatting.otherDayLabel(start, dateKey: rd.dateKey)
                        VStack(spacing: 2) {
                            Text(formatted)
                                .ccFont(.s16, weight: .semibold)
                                .monospacedDigit()
                            otherDayText(day)
                            Text(startTitle)
                                .ccFont(.s14)
                                .multilineTextAlignment(.center)
                                .foregroundStyle(AppTheme.textMuted)
                        }
                        .frame(maxWidth: .infinity)
                        .accessibilityElement(children: .combine)
                        .accessibilityLabel(localeService.t("\(startTitle) a las \(formatted)", "\(startTitle) at \(formatted)") + (day.map { " (\($0))" } ?? ""))
                    }

                    if hasStart && hasFinish {
                        Image(ccSymbol: "arrow.right")
                            .foregroundStyle(AppTheme.textMuted)
                            .accessibilityHidden(true)
                    }

                    if hasFinish, let finish = rd.estimatedFinishTimeUtc,
                       let formatted = DateFormatting.formatTimeLocal(finish) {
                        let day = DateFormatting.otherDayLabel(finish, dateKey: rd.dateKey)
                        VStack(spacing: 2) {
                            Text(formatted)
                                .ccFont(.s16, weight: .semibold)
                                .monospacedDigit()
                            otherDayText(day)
                            Text(finishTitle)
                                .ccFont(.s14)
                                .multilineTextAlignment(.center)
                                .foregroundStyle(AppTheme.textMuted)
                        }
                        .frame(maxWidth: .infinity)
                        .accessibilityElement(children: .combine)
                        .accessibilityLabel(localeService.t("\(finishTitle) a las \(formatted)", "\(finishTitle) at \(formatted)") + (day.map { " (\($0))" } ?? ""))
                    }
                if !hasStart && !hasFinish {
                    Text(localeService.t("Sin horarios", "No schedule"))
                        .ccFont(.s14)
                        .italic()
                        .foregroundStyle(.primary)
                        .frame(maxWidth: .infinity)
                }
            }
            .frame(maxWidth: .infinity)
            .padding(16)
            if let weather {
                weatherPanel(rd, times: times, weather: weather)
            } else {
                // Mismo panel y titular que Perfil, Puntos clave y Televisión.
                StagePanel {
                    StagePanelTitle(localeService.t("Horario", "Schedule"))
                        .frame(maxWidth: .infinity)
                } content: {
                    times
                }
                .accessibilityIdentifier(AccessibilityID.timeSection)
            }
        }
    }

    /// Horario y Tiempo en dos columnas dentro de un mismo panel, también en el
    /// móvil. Los dos titulares comparten altura para que el divisor alinee y
    /// el contenido de cada columna queda centrado en vertical bajo el suyo.
    private func weatherPanel(_ rd: RaceDay, times: some View, weather: RaceWeatherDisplay) -> some View {
        let place = LocaleService.isEnglish
            ? (rd.startLocationEn?.isEmpty == false ? rd.startLocationEn : rd.startLocation)
            : rd.startLocation
        return HStack(alignment: .top, spacing: 0) {
            VStack(alignment: .leading, spacing: 0) {
                StagePanelTitle(localeService.t("Horario", "Schedule"))
                    .padding(.horizontal, 12)
                    .frame(maxWidth: .infinity, minHeight: 48)
                Divider()
                times
                    .frame(maxHeight: .infinity)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            Divider()
            VStack(spacing: 0) {
                StagePanelTitle(localeService.t("Tiempo", "Weather"))
                    .padding(.horizontal, 12)
                    .frame(maxWidth: .infinity, minHeight: 48)
                Divider()
                VStack(spacing: 6) {
                    HStack(spacing: 8) {
                        Image(ccSymbol: weather.symbolName)
                            .font(.system(size: 28))
                            .symbolRenderingMode(.monochrome)
                        Text("\(weather.approx ? "≈" : "")\(weather.temp)°")
                            .ccFont(.s20, weight: .semibold)
                            .monospacedDigit()
                    }
                    Text("\(weather.windFromLetters) \(weather.windKmh) km/h")
                        .ccFont(.s12)
                        .monospacedDigit()
                        .foregroundStyle(AppTheme.textMuted)
                    if hasRouteMapForWeather(rd), !weather.approx {
                        NavigationLink(destination: RouteMapView(raceDay: rd, race: viewModel.race)) {
                            HStack(spacing: 6) {
                                Image(ccSymbol: "map").font(.system(size: 12))
                                Text(localeService.t("Mapa del tiempo", "Weather map"))
                                    .ccFont(.s12)
                                    .multilineTextAlignment(.center)
                            }
                        }
                        .buttonStyle(.plain)
                        .foregroundStyle(AppTheme.accentText)
                        .padding(.top, 2)
                    }
                }
                .padding(.horizontal, 8)
                .padding(.vertical, 16)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .accessibilityElement(children: .combine)
                .accessibilityLabel(RaceWeatherLogic.accessibilityLabel(weather, place: place, english: LocaleService.isEnglish))
            }
            .frame(width: 148)
            .frame(maxHeight: .infinity, alignment: .top)
        }
        // Las dos columnas toman la altura de la más alta.
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
        .ccCardSurface()
        .accessibilityIdentifier(AccessibilityID.timeSection)
    }

    /// «Mapa del tiempo» solo con GPX (el mismo mapa 3D que «Mapa 3D»).
    private func hasRouteMapForWeather(_ rd: RaceDay) -> Bool {
        rd.routeGpxUrl?.isEmpty == false
    }

    /// Día de la hora cuando cae en otra fecha que la jornada: "(sáb.)" bajo la hora.
    @ViewBuilder
    private func otherDayText(_ day: String?) -> some View {
        if let day {
            Text("(\(day))")
                .ccFont(.s12)
                .foregroundStyle(AppTheme.textMuted)
        }
    }

    // MARK: - Puntos clave del recorrido

    /// Filas de Puntos clave: la lista completa (sin la salida) y la resumida.
    /// Espejo de `keyRows`/`initial` (`js/stage/profile.js`).
    private func keyPoints(_ rd: RaceDay) -> (all: [GuideRow], initial: [GuideRow], passageTimes: Bool) {
        let hasProfile = rd.hasElevationProfile || officialProfileAsset(rd) != nil
        guard !rd.isCancelledDay, hasProfile,
              !(rd.profileSummits ?? []).isEmpty || !(rd.profileWaypoints ?? []).isEmpty else { return ([], [], false) }
        return KeyPoints.rows(rd)
    }

    /// Filas de «Datos del perfil»: perfil interactivo y jornada no cancelada,
    /// sin las cifras ausentes. Espejo de `summaryRows` (`js/stage/profile.js`);
    /// una altitud bajo el nivel del mar conserva el signo.
    private func profileSummaryRows(_ rd: RaceDay) -> [(label: String, value: String)] {
        KeyPoints.profileSummaryRows(rd)
    }

    private func profileSummarySection(_ rows: [(label: String, value: String)]) -> some View {
        StagePanel {
            StagePanelTitle(localeService.t("Datos del perfil", "Profile data"))
        } content: {
            VStack(spacing: 0) {
                ForEach(Array(rows.enumerated()), id: \.offset) { index, row in
                    if index > 0 { Divider() }
                    HStack(alignment: .firstTextBaseline, spacing: 12) {
                        Text(row.label)
                            .ccFont(.s14)
                            .foregroundStyle(AppTheme.textMuted)
                        Spacer(minLength: 8)
                        Text(row.value)
                            .ccFont(.s14, weight: .semibold)
                            .monospacedDigit()
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 10)
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }

    @ViewBuilder
    private func keyPointsSection(_ rd: RaceDay, points: (all: [GuideRow], initial: [GuideRow], passageTimes: Bool), maxHeight: CGFloat?) -> some View {
        if !points.all.isEmpty {
            let rows = showAllCriticalPoints ? points.all : points.initial
            let feet = KeyPoints.feet(rd)
            let list = VStack(spacing: 0) {
                ForEach(Array(rows.enumerated()), id: \.element.id) { index, row in
                    if index > 0 { Divider() }
                    keyPointRow(row, rd: rd, feet: feet, passageTimes: points.passageTimes)
                }
            }
            StagePanel {
                HStack(spacing: 12) {
                    StagePanelTitle(localeService.t("Puntos clave", "Key points"))
                    Spacer(minLength: 8)
                    if points.all.count > points.initial.count {
                        Button(showAllCriticalPoints
                               ? localeService.t("Ver menos", "Show less")
                               : localeService.t("Ver todos", "Show all")) {
                            showAllCriticalPoints.toggle()
                        }
                        .stagePanelAction()
                    }
                }
            } content: {
                if let maxHeight {
                    // Pantalla ancha: lista con desplazamiento nativo; el
                    // panel no supera el alto del perfil.
                    ScrollView { list }
                        .scrollBounceBehavior(.basedOnSize)
                        .onScrollGeometryChange(for: CGFloat.self) { $0.contentSize.height } action: { _, height in
                            keyListHeight = height
                        }
                        .frame(height: min(keyListHeight, max(120, maxHeight - 49)))
                } else {
                    list
                }
            }
        }
    }

    private func isKeyRowSelected(_ row: GuideRow) -> Bool {
        if let pressed = profileSelection.pressedRowID { return pressed == row.id }
        guard profileSelection.range == nil, let km = profileSelection.pointKm else { return false }
        // El punto del perfil marca las filas a ±1 km.
        return abs(row.km - km) <= 1
    }

    /// Pulsar un punto clave marca su tramo en el perfil (el puerto entero si
    /// es una cima) o fija el punto; pulsarlo de nuevo lo retira.
    private func tapKeyRow(_ row: GuideRow, label: String, rd: RaceDay) {
        // Un puerto abre su ficha; el resto de puntos marca el perfil.
        if let route = ClimbRoute.make(row: row, raceDay: rd, race: viewModel.race) {
            Haptics.play(.selection)
            climbRoute = route
            return
        }
        let wasSelected = isKeyRowSelected(row)
        profileSelection = ProfileSelection()
        guard !wasSelected else { return }
        if activeProfileMode(rd) != .interactive { profileModeOverride = .interactive }
        if let foot = KeyPoints.feet(rd)[row.km] {
            profileSelection.range = ProfileRange(a: foot, b: row.km, label: label)
        } else {
            profileSelection.pinnedKm = row.km
            profileSelection.pointKm = row.km
        }
        profileSelection.pressedRowID = row.id
        Haptics.play(.selection)
    }

    private func keyPointRow(_ row: GuideRow, rd: RaceDay, feet: [Double: Double], passageTimes: Bool) -> some View {
        let label = row.type == "climb_foot" ? (row.label ?? localeService.t("Puerto", "Climb")) : KeyPoints.label(row, rd: rd)
        return KeyPointRowView(row: row, rd: rd, feet: feet, passageTimes: passageTimes, selected: isKeyRowSelected(row),
                               onTap: rd.hasElevationProfile ? { tapKeyRow(row, label: label, rd: rd) } : nil)
    }

    @ViewBuilder
    private func metricsSection(_ rd: RaceDay) -> some View {
        let timeLimit = rd.hasValidTimeLimit ? RaceDay.formatDuration(seconds: rd.timeLimitSeconds) : nil
        if rd.competitiveDistanceKm != nil || timeLimit != nil {
            StagePanel {
                StagePanelTitle(localeService.t("Datos de carrera", "Race data"))
            } content: {
                Grid(alignment: .leading, horizontalSpacing: 20, verticalSpacing: 8) {
                    if let distance = rd.competitiveDistanceKm {
                        metricRow(localeService.t("Distancia competitiva", "Competitive distance"), "\(ProfileFormat.km(distance)) km")
                    }
                    if let timeLimit { metricRow(localeService.t("Fuera de control", "Time limit"), timeLimit) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(12)
            }
        }
    }

    private func metricRow(_ label: String, _ value: String) -> some View {
        GridRow {
            Text(label).ccFont(.s12).foregroundStyle(AppTheme.textMuted)
            Text(value).ccFont(.s14, weight: .semibold).monospacedDigit()
        }
        .accessibilityElement(children: .combine)
    }

    // MARK: - Perfil

    private func officialProfileAsset(_ rd: RaceDay) -> Asset? {
        rd.profileNotViewable ? nil : viewModel.sortedAssets.first {
            $0.type == "profile" && !($0.url ?? "").isEmpty
        }
    }

    private func activeProfileMode(_ rd: RaceDay) -> StageProfileMode {
        if !rd.hasElevationProfile { return .official }
        if officialProfileAsset(rd) == nil { return .interactive }
        return profileModeOverride ?? StageProfileMode(rawValue: preferredProfileMode) ?? .interactive
    }

    @ViewBuilder
    private func profileSection(_ rd: RaceDay, readoutInline: Bool) -> some View {
        let officialProfile = officialProfileAsset(rd)
        if rd.hasElevationProfile || officialProfile != nil {
            StageProfileSection(
                raceDay: rd,
                race: viewModel.race,
                officialProfile: officialProfile,
                mode: activeProfileMode(rd),
                readoutInline: readoutInline,
                selection: $profileSelection,
                onOpenClimb: { index in
                    if let route = ClimbRoute.make(raceDay: rd, race: viewModel.race, summitIndex: index) {
                        climbRoute = route
                    }
                },
                onSelectMode: { mode in
                    profileModeOverride = nil
                    preferredProfileMode = mode.rawValue
                },
                onOpenOfficial: { asset in
                    guard let raw = asset.url, let url = URL(string: raw) else { return }
                    tapAsset(asset, remote: url)
                }
            )
        }
    }

    // MARK: - Descripción

    @ViewBuilder
    private func descriptionSection(_ rd: RaceDay) -> some View {
        let desc = rd.localizedDescription ?? ""
        let paragraphs = desc.components(separatedBy: "\n")
            .filter {
                !$0.trimmingCharacters(in: .whitespacesAndNewlines)
                    .replacingOccurrences(of: "\u{00A0}", with: "")
                    .isEmpty
            }
        let bonuses = rd.localizedBonuses ?? ""
        let notes = rd.localizedNotes ?? ""
        let infoRows = [
            (localeService.t("Bonificaciones", "Bonuses"), bonuses),
            (localeService.t("Notas", "Notes"), notes),
        ].filter { !$0.1.isEmpty }

        if !paragraphs.isEmpty || !infoRows.isEmpty {
            StagePanel {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    StagePanelTitle(viewModel.race?.isOneDay == true
                                    ? localeService.t("Descripción de la carrera", "Race description")
                                    : localeService.t("Info de la etapa", "Stage info"))
                    if rd.isDescriptionAutoTranslated && !paragraphs.isEmpty {
                        Text("AI translated from Spanish, might contain errors")
                            .ccFont(.s12)
                            .foregroundStyle(AppTheme.textMuted)
                    }
                }
            } content: {
                if !paragraphs.isEmpty {
                    VStack(alignment: .leading, spacing: 12) {
                        ForEach(paragraphs.indices, id: \.self) { i in
                            MarkdownText(paragraphs[i])
                                .ccFont(.s14)
                                .foregroundStyle(.primary)
                                .lineSpacing(4)
                        }
                    }
                    .padding(12)
                }
                // Sin doble filete: la primera fila tras la cabecera no lleva
                // el suyo.
                ForEach(Array(infoRows.enumerated()), id: \.offset) { index, row in
                    if index > 0 || !paragraphs.isEmpty { Divider() }
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text(row.0)
                            .ccFont(.s12)
                            .foregroundStyle(AppTheme.textMuted)
                            .frame(width: 160, alignment: .leading)
                            .accessibilityAddTraits(.isHeader)
                        Text(row.1)
                            .ccFont(.s14)
                            .foregroundStyle(AppTheme.textMuted)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 10)
                }
            }
        }
    }

    // MARK: - Vídeos

    /// Desplaza una vez la jornada al panel pedido («tv», «videos») si se abrió
    /// con esa sección desde Próximas.
    private func scrollToSection(_ reader: ScrollViewProxy) {
        guard let initialSection, !didScrollToSection, let rd = viewModel.raceDay else { return }
        let target: String?
        switch initialSection {
        case "videos":
            target = mediaState(rd).entries.isEmpty ? nil : "videos"
        case "tv":
            target = "tv"
        default:
            target = nil
        }
        guard let target else { return }
        didScrollToSection = true
        Task { @MainActor in
            // El panel se coloca tras la primera pasada de maquetación.
            try? await Task.sleep(for: .milliseconds(200))
            withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.3)) { reader.scrollTo(target, anchor: .top) }
        }
    }

    /// Vídeos y Revive de la jornada en la región del usuario
    /// (`StageVideoLogic`, espejo de `js/services/stage-videos.js`).
    private func mediaState(_ rd: RaceDay) -> StageVideoLogic.MediaState {
        StageVideoLogic.mediaState(broadcasts: viewModel.broadcasts, videos: viewModel.videos,
                                   hasResults: viewModel.hasActualResults, isCancelled: rd.isCancelledDay)
    }

    @ViewBuilder
    private func videosSection(media: StageVideoLogic.MediaState) -> some View {
        if !media.entries.isEmpty {
            StageVideosPanel(entries: media.entries, oneDay: viewModel.race?.isOneDay == true) { url in
                tapBroadcast(url: url)
            }
        }
    }

    // MARK: - Televisión

    @ViewBuilder
    private func broadcastSection(_ rd: RaceDay, media: StageVideoLogic.MediaState, columns: Int = 1, singleWidth: CGFloat? = nil) -> some View {
        // Una jornada cancelada solo ofrece Revive si tiene clasificaciones
        // propias y una emisión seleccionada para su reproducción. Revive no
        // repite lo que ya está en Vídeos (la emisión de YouTube convertida).
        let cancelledReviveBroadcasts = rd.isCancelledDay ? media.revive : []
        let isRevive = media.hasRevive
        let videoKeys = Set(media.entries.map { StageVideoLogic.videoKey($0.url) })
        let regionalBroadcasts = rd.isCancelledDay ? []
            : viewModel.broadcasts.filter { !viewModel.hasActualResults || !videoKeys.contains(StageVideoLogic.videoKey($0.url)) }
        let completeBroadcasts = rd.isCancelledDay ? []
            : viewModel.allBroadcasts.filter { !viewModel.hasActualResults || !videoKeys.contains(StageVideoLogic.videoKey($0.url)) }
        let regionalIds = Set(regionalBroadcasts.map(\.id))
        let hiddenBroadcasts = completeBroadcasts.filter { !regionalIds.contains($0.id) }
        let hasHiddenBroadcasts = !hiddenBroadcasts.isEmpty
        // Con «Todas», las emisiones de otras regiones siguen a las propias.
        let selectedBroadcasts = showAllBroadcasts ? regionalBroadcasts + hiddenBroadcasts : regionalBroadcasts
        let visibleBroadcasts = isRevive
            ? (rd.isCancelledDay ? cancelledReviveBroadcasts : media.revive)
            : selectedBroadcasts
        // En web, Live texto pertenece a la cabecera de Televisión. No forma
        // parte del carril documental de la cabecera y desaparece en
        // descansos, cancelaciones y jornadas cerradas.
        let liveTextAsset = (!rd.isCancelledDay && !rd.isRestDay &&
            !viewModel.hasActualResults && rd.raceStatus != "finished")
            ? viewModel.sortedAssets.first { $0.type == "live_text" && !($0.url ?? "").isEmpty }
            : nil
        let race = viewModel.race
        let sectionTitle: String = {
            if isRevive {
                return race?.isOneDay == true
                    ? LocaleService.t("Revive la carrera", "Relive the race")
                    : LocaleService.t("Revive la etapa", "Relive the stage")
            }
            return LocaleService.t("Televisión", "TV")
        }()
        // Solo Live texto: sin emisiones ni estado de TV pendiente o confirmado,
        // el panel indica que no hay televisión en lugar de quedarse vacío.
        let noTelevisionText: String? = {
            guard liveTextAsset != nil, !isRevive, visibleBroadcasts.isEmpty, !hasHiddenBroadcasts else { return nil }
            let status = rd.tvStatus
            if status == nil || status == "none" {
                return LocaleService.t("No hay televisión", "No TV coverage")
            }
            if status == "unavailable_es" {
                return LocaleService.t("No TV España", "No TV in Spain")
            }
            return nil
        }()
        let single = visibleBroadcasts.count <= 1
        let columnCount = single ? 1 : columns

        if liveTextAsset != nil || !visibleBroadcasts.isEmpty || hasHiddenBroadcasts || (!isRevive && rd.tvStatus == "pending") {
            StagePanel {
                HStack(spacing: 8) {
                    StagePanelTitle(sectionTitle)
                    if !isRevive && rd.tvStatus == "pending" {
                        TVBadge(tvStatus: "pending", broadcasts: [])
                    }
                    Spacer(minLength: 8)
                    if let asset = liveTextAsset,
                       let urlString = asset.url,
                       let url = URL(string: urlString) {
                        Button(localeService.t("Live texto", "Live text")) {
                            tapBroadcast(url: url)
                        }
                        .stagePanelAction()
                        .accessibilityHint(localeService.t("Se abrirá en el navegador", "Will open in browser"))
                    }
                    if hasHiddenBroadcasts && !isRevive {
                        Button(showAllBroadcasts
                               ? localeService.t("Mi región", "My region")
                               : localeService.t("Todas", "All")) {
                            showAllBroadcasts.toggle()
                        }
                        .stagePanelAction()
                    }
                }
            } content: {
                if visibleBroadcasts.isEmpty && hasHiddenBroadcasts && !showAllBroadcasts {
                    Text(localeService.t("No hay TV en tu región", "No TV in your region"))
                        .ccFont(.s14)
                        .foregroundStyle(AppTheme.textMuted)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 10)
                }
                if let noTelevisionText {
                    Text(noTelevisionText)
                        .ccFont(.s14)
                        .foregroundStyle(AppTheme.textMuted)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 10)
                }
                let rows = stride(from: 0, to: visibleBroadcasts.count, by: columnCount).map {
                    Array(visibleBroadcasts[$0..<min($0 + columnCount, visibleBroadcasts.count)])
                }
                // Filas separadas por filete; en dos columnas, con un filete
                // central.
                VStack(spacing: 0) {
                    ForEach(Array(rows.enumerated()), id: \.offset) { index, row in
                        if index > 0 { Divider() }
                        HStack(spacing: 0) {
                            ForEach(Array(row.enumerated()), id: \.element.id) { column, broadcast in
                                if column > 0 { Divider() }
                                BroadcastRowView(
                                    broadcast: broadcast,
                                    isRevive: isRevive,
                                    hasResults: viewModel.hasActualResults,
                                    showsRegion: showAllBroadcasts && !isRevive && !regionalIds.contains(broadcast.id),
                                    horizontalPadding: 12
                                ) { url in
                                    tapBroadcast(url: url)
                                }
                                .frame(maxWidth: .infinity, maxHeight: .infinity)
                            }
                            if row.count < columnCount {
                                Divider()
                                Color.clear.frame(maxWidth: .infinity)
                            }
                        }
                        .fixedSize(horizontal: false, vertical: true)
                    }
                }
            }
            // Con una sola emisión, en pantalla ancha, el panel no ocupa todo
            // el ancho.
            .frame(width: single ? singleWidth : nil)
            .frame(maxWidth: .infinity, alignment: .leading)
            .id("tv")
            .accessibilityIdentifier(AccessibilityID.broadcastSection)
        }
    }

    // MARK: - Lógica de apertura de enlaces (online / offline)

    /// Tap en un asset R2 (roadbook, perfil, mapa, etc.). Abre con QuickLook si
    /// hay fichero local descargado; si no, intenta red y muestra modal si falta.
    private func tapAsset(_ asset: Asset, remote: URL) {
        StageAssetOpener.open(asset, remote: remote, safariURL: $safariURL,
                              quickLookURL: $quickLookURL, offlineAlert: $offlineAlert)
    }

    /// Abre una URL externa que no es una emisión ni live texto (web oficial,
    /// inscritos web).
    /// Sin red, siempre modal "Enlace externo". Si el host tiene app nativa
    /// preferida (X, YouTube, HBO Max…) intenta su enlace universal. Si la app
    /// correspondiente no está instalada, permanece en el navegador interno.
    private func tapExternal(url: URL) {
        ExternalLinkOpener.open(url, safariURL: $safariURL, offlineAlert: $offlineAlert)
    }

    /// Tap en el chip "Perfil" cuando la jornada tiene perfil SVG web. Con red,
    /// abre la página de perfil en el navegador (comportamiento original). Sin
    /// red y con modo sin conexión activo, si existe un asset estático de tipo
    /// "profile" descargado en local lo muestra con QuickLook en vez de
    /// caer en el modal de "Enlace externo".
    private func tapWebProfile(url: URL) {
        if network.isOnline {
            tapExternal(url: url)
            return
        }
        if offline.isEnabled,
           let profileAsset = viewModel.assets.first(where: { $0.type == "profile" }) {
            Task {
                if let localURL = await CacheManager.shared.localAssetURL(for: profileAsset) {
                    quickLookURL = localURL
                    return
                }
                tapExternal(url: url)
            }
            return
        }
        tapExternal(url: url)
    }

    /// Abre una retransmisión o el live texto en su app o en el navegador del
    /// sistema.
    private func tapBroadcast(url: URL) {
        BroadcastLinkOpener.open(url, offlineAlert: $offlineAlert)
    }
}

enum StageProfileMode: String {
    case interactive
    case official
}

/// Panel de perfil integrado en Jornada, con la misma conmutación entre el
/// perfil interactivo y el documento oficial que ofrece la web. La lectura del
/// punto o del tramo vive en la cabecera, en una línea de altura fija: entre
/// el título y el selector en pantallas anchas y bajo el título en las
/// estrechas.
private struct StageProfileSection: View {
    let raceDay: RaceDay
    let race: Race?
    let officialProfile: Asset?
    let mode: StageProfileMode
    let readoutInline: Bool
    @Binding var selection: ProfileSelection
    let onOpenClimb: (Int) -> Void
    let onSelectMode: (StageProfileMode) -> Void
    let onOpenOfficial: (Asset) -> Void

    /// Localidades de salida y meta que rotula el perfil, en el idioma de la interfaz.
    private var stageLocations: (start: String, finish: String) {
        let en = LocaleService.isEnglish
        func pick(_ es: String?, _ english: String?) -> String {
            (en && english?.isEmpty == false ? english : es) ?? ""
        }
        return (pick(raceDay.startLocation, raceDay.startLocationEn), pick(raceDay.finishLocation, raceDay.finishLocationEn))
    }

    private var hasInteractive: Bool { raceDay.hasElevationProfile }
    private var points: [ElevationPoint] { raceDay.elevationProfile?.points ?? [] }

    var body: some View {
        StagePanel {
            if readoutInline {
                HStack(spacing: 12) {
                    StagePanelTitle(LocaleService.t("Perfil", "Profile"))
                    readout(alignment: .trailing)
                    profileModePicker
                }
            } else {
                VStack(alignment: .leading, spacing: 8) {
                    HStack(spacing: 12) {
                        StagePanelTitle(LocaleService.t("Perfil", "Profile"))
                        Spacer(minLength: 8)
                        profileModePicker
                    }
                    if hasInteractive { readout(alignment: .leading) }
                }
            }
        } content: {
            ProfileGraphicLayout {
                switch mode {
                case .interactive:
                    if let profile = raceDay.elevationProfile {
                        ElevationChartCard(
                            profile: profile,
                            summits: raceDay.profileSummits ?? [],
                            waypoints: raceDay.profileWaypoints ?? [],
                            colorHex: race?.colorHex,
                            theme: .of(race: race, raceDay: raceDay),
                            startLocation: stageLocations.start,
                            finishLocation: stageLocations.finish,
                            selection: $selection,
                            onOpenClimb: onOpenClimb
                        )
                    }
                case .official:
                    if let asset = officialProfile {
                        OfficialStageProfilePreview(asset: asset) {
                            onOpenOfficial(asset)
                        }
                    }
                }
            }
            .padding(.vertical, 8)
        }
    }

    @ViewBuilder
    private func readout(alignment: Alignment) -> some View {
        if mode == .interactive {
            ProfileReadout(points: points, selection: $selection, alignment: alignment)
        } else {
            Color.clear.frame(maxWidth: .infinity).frame(height: 24)
        }
    }

    @ViewBuilder
    private var profileModePicker: some View {
        if hasInteractive, officialProfile != nil {
            CCSegmentedControl(
                title: LocaleService.t("Tipo de perfil", "Profile format"),
                options: [
                    CCSegmentOption(value: StageProfileMode.interactive, label: LocaleService.t("Interactivo", "Interactive")),
                    CCSegmentOption(value: StageProfileMode.official, label: LocaleService.t("Oficial", "Official")),
                ],
                selection: Binding(
                    get: { mode },
                    set: { onSelectMode($0) }
                ),
                fillWidth: false,
                fontScale: .s12
            )
        }
    }
}

/// Perfil oficial (imagen o PDF) encajado en el hueco del interactivo.
private struct OfficialStageProfilePreview: View {
    let asset: Asset
    let onOpen: () -> Void

    @State private var sourceURL: URL?

    var body: some View {
        ZStack {
            Color.white
            if let sourceURL {
                OfficialStageProfileWebView(
                    url: sourceURL,
                    isPDF: asset.fileExtension == "pdf"
                )
            } else {
                ProgressView()
            }
            Color.clear
                .contentShape(Rectangle())
                .onTapGesture(perform: onOpen)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(LocaleService.t("Perfil oficial", "Official profile"))
        .accessibilityHint(LocaleService.t("Abre el perfil a tamaño completo", "Opens the profile full size"))
        .accessibilityAddTraits(.isButton)
        .accessibilityAction { onOpen() }
        .task(id: asset.id) {
            if let localURL = await CacheManager.shared.localAssetURL(for: asset) {
                sourceURL = localURL
            } else if let raw = asset.url {
                sourceURL = URL(string: raw)
            }
        }
    }
}

private struct OfficialStageProfileWebView: UIViewRepresentable {
    let url: URL
    let isPDF: Bool

    func makeUIView(context: Context) -> WKWebView {
        let view = WKWebView(frame: .zero)
        view.isOpaque = false
        view.backgroundColor = .white
        view.scrollView.backgroundColor = .white
        view.scrollView.isScrollEnabled = false
        view.scrollView.bounces = false
        view.allowsLinkPreview = false
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {
        guard context.coordinator.loadedURL != url else { return }
        context.coordinator.loadedURL = url
        if isPDF {
            if url.isFileURL {
                view.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
            } else {
                view.load(URLRequest(url: url))
            }
            return
        }

        let source = (url.isFileURL ? url.lastPathComponent : url.absoluteString)
            .replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "\"", with: "&quot;")
            .replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
        let html = """
        <!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
        <style>html,body{margin:0;width:100%;height:100%;background:#fff}body{display:flex;align-items:center;justify-content:center}img{display:block;max-width:100%;max-height:100%;width:100%;height:auto;object-fit:contain}</style>
        </head><body><img src="\(source)" alt=""></body></html>
        """
        view.loadHTMLString(html, baseURL: url.isFileURL ? url.deletingLastPathComponent() : nil)
    }

    func makeCoordinator() -> Coordinator { Coordinator() }

    final class Coordinator {
        var loadedURL: URL?
    }
}

/// Fila de emisión: emisora a la izquierda (hasta dos líneas, con la nota tras
/// un botón de información y la región con «Todas»); a la derecha, en una
/// línea, la hora y «Ver ↗». Todas las filas tienen la misma altura.
struct BroadcastRowView: View {
    let broadcast: Broadcast
    var isRevive: Bool = false
    var hasResults: Bool = false
    var showsRegion: Bool = false
    /// Margen lateral de la fila: 12 dentro de un panel a sangre.
    var horizontalPadding: CGFloat = 0
    /// Callback para abrir la URL externa. Delegado al padre para centralizar
    /// la lógica de red/offline y mostrar modales cuando corresponda.
    let onTap: (URL) -> Void

    @State private var showsNote = false

    private var note: String? {
        guard RaceLogic.shouldShowBroadcastNote(
            hasResults: hasResults,
            isRevive: isRevive,
            showInRevive: broadcast.showInRevive == true
        ), let note = broadcast.note, !note.isEmpty else { return nil }
        return note
    }

    private var rowAccessibilityLabel: String {
        let channel = broadcast.channel ?? LocaleService.t("Canal", "Channel")
        var parts: [String] = []
        if !isRevive, let time = broadcast.startTimeLocal {
            parts.append(LocaleService.t("\(channel), a las \(time)", "\(channel), at \(time)"))
        } else {
            parts.append(channel)
        }
        if let regionLabel { parts.append(regionLabel) }
        if let note { parts.append(note) }
        return parts.joined(separator: ". ")
    }

    private var regionLabel: String? {
        guard showsRegion, let country = broadcast.country, country != "ALL" else { return nil }
        if LocaleService.isEnglish {
            return [
                "EUROPA": "EUROPE",
                "UK_IE": "UK / IRL",
                "NORTEAM": "NORTH AM.",
            ][country] ?? country
        }
        return [
            "UK_IE": "GB / IRL",
            "SCANDI": "ESCANDI",
        ][country] ?? country
    }

    var body: some View {
        let url = broadcast.url.flatMap { URL(string: $0) }

        HStack(spacing: 12) {
            HStack(spacing: 6) {
                Text(broadcast.channel ?? LocaleService.t("Canal", "Channel"))
                    .ccFont(.s14)
                    .lineLimit(2)

                if let note {
                    Button {
                        showsNote = true
                    } label: {
                        Image(ccSymbol: "info.circle")
                            .frame(width: 24, height: 24)
                            .minimumHitArea(CGSize(width: 24, height: 24))
                    }
                    .buttonStyle(.borderless)
                    .tint(.secondary)
                    .accessibilityLabel(note)
                    .popover(isPresented: $showsNote) {
                        Text(note)
                            .ccFont(.s14)
                            .padding()
                            .frame(idealWidth: 280)
                            .fixedSize(horizontal: false, vertical: true)
                            .presentationCompactAdaptation(.popover)
                    }
                }

                if let regionLabel {
                    Text(regionLabel)
                        .ccFont(.s12, weight: .semibold)
                        .foregroundStyle(AppTheme.neutralBadgeColor().foreground)
                        .padding(.horizontal, 6)
                        .padding(.vertical, 2)
                        .background(AppTheme.neutralFill, in: RoundedRectangle(cornerRadius: AppTheme.Radius.control))
                }
            }

            Spacer(minLength: 0)

            HStack(spacing: 12) {
                if !isRevive, let time = broadcast.startTimeLocal {
                    Text(time)
                        .ccFont(.s14)
                        .monospacedDigit()
                        .foregroundStyle(AppTheme.textMuted)
                }
                if let url {
                    Button("\(LocaleService.t("Ver", "Watch")) ↗") {
                        onTap(url)
                    }
                    .stagePanelAction()
                }
            }
            .fixedSize()
        }
        .padding(.horizontal, horizontalPadding)
        .padding(.vertical, 10)
        .frame(minHeight: 48)
        .contentShape(Rectangle())
        .onTapGesture {
            if let url { onTap(url) }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(rowAccessibilityLabel)
        .accessibilityAddTraits(.isButton)
        .accessibilityAction {
            if let url { onTap(url) }
        }
    }
}

/// Wrapper de QLPreviewController para mostrar PDFs / imágenes descargados
/// del CDN R2 sin necesidad de conexión.
private struct QuickLookPreview: UIViewControllerRepresentable {
    let url: URL

    func makeUIViewController(context: Context) -> QLPreviewController {
        let controller = QLPreviewController()
        controller.dataSource = context.coordinator
        return controller
    }

    func updateUIViewController(_ controller: QLPreviewController, context: Context) {
        context.coordinator.url = url
        controller.reloadData()
    }

    func makeCoordinator() -> Coordinator { Coordinator(url: url) }

    final class Coordinator: NSObject, QLPreviewControllerDataSource {
        var url: URL
        init(url: URL) { self.url = url }

        func numberOfPreviewItems(in controller: QLPreviewController) -> Int { 1 }
        func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> any QLPreviewItem {
            url as NSURL
        }
    }
}

private struct QuickLookSheet: ViewModifier {
    @Binding var url: URL?

    func body(content: Content) -> some View {
        content.sheet(isPresented: Binding(
            get: { url != nil },
            set: { if !$0 { url = nil } }
        )) {
            if let url {
                QuickLookPreview(url: url)
                    .ignoresSafeArea()
                    // iPad: el documento a tamaño de página, no de formulario.
                    .presentationSizing(.page)
            }
        }
    }
}

extension View {
    /// Vista previa QuickLook de un asset descargado, compartida por Jornada y
    /// Orden de salida.
    func quickLookSheet(url: Binding<URL?>) -> some View {
        modifier(QuickLookSheet(url: url))
    }
}

/// Layout de flujo simple para badges/botones.
struct FlowLayout: Layout {
    var spacing: CGFloat = 8

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let result = arrange(proposal: proposal, subviews: subviews)
        return result.size
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let result = arrange(proposal: proposal, subviews: subviews)
        for (index, position) in result.positions.enumerated() {
            subviews[index].place(at: CGPoint(x: bounds.minX + position.x, y: bounds.minY + position.y), proposal: .unspecified)
        }
    }

    private func arrange(proposal: ProposedViewSize, subviews: Subviews) -> (size: CGSize, positions: [CGPoint]) {
        let maxWidth = proposal.width ?? .infinity
        var positions: [CGPoint] = []
        var x: CGFloat = 0
        var y: CGFloat = 0
        var rowHeight: CGFloat = 0
        // Índice del primer elemento de la fila en curso: al cerrarla se
        // recentran sus elementos sobre la altura definitiva de la fila.
        var rowStart = 0

        // Los elementos de una misma fila se centran verticalmente entre sí. Sin
        // esto quedaban pegados al BORDE SUPERIOR de la fila: un badge con fondo
        // + padding propio (CategoryBadge) junto a un texto pelado ("Cancelada")
        // desalineaba las dos líneas de texto. Espejo del centrado de Android.
        func centerRow(upTo end: Int) {
            for i in rowStart..<end {
                let h = subviews[i].sizeThatFits(.unspecified).height
                positions[i].y += (rowHeight - h) / 2
            }
        }

        for (index, subview) in subviews.enumerated() {
            let size = subview.sizeThatFits(.unspecified)
            if x + size.width > maxWidth && x > 0 {
                centerRow(upTo: index)
                x = 0
                y += rowHeight + spacing
                rowHeight = 0
                rowStart = index
            }
            positions.append(CGPoint(x: x, y: y))
            rowHeight = max(rowHeight, size.height)
            x += size.width + spacing
        }
        centerRow(upTo: subviews.count)

        return (CGSize(width: maxWidth, height: y + rowHeight), positions)
    }
}

// MARK: - Action strip

/// Celda de documentación agrupada de la barra de recursos: enlace neutro,
/// símbolo gris arriba y título en el color del texto, truncado en una línea.
/// «Clasificaciones» se distingue con el título en acento y negrita.
struct ActionStripTile: View {
    let icon: String
    let label: String
    /// Color del contenido; por defecto, neutro.
    var tint: Color? = nil
    /// Destaca la celda («Clasificaciones») con el texto en acento y negrita.
    var highlighted = false

    /// Ancho fijo de la celda en el carril con desplazamiento y mínimo de la que
    /// reparte el ancho.
    static let minimumWidth: CGFloat = 84

    @Environment(\.actionStripStretches) private var stretches
    /// Con letra grande la celda crece con ella (las tiras que la alojan, también).
    @ScaledMetric(relativeTo: .caption) private var textScale: CGFloat = 1

    /// Al repartir, la celda llena su parte; en el carril, mide lo que pida
    /// su rótulo (al menos `minimumWidth`).
    private var maximumWidth: CGFloat? { stretches ? .infinity : nil }

    var body: some View {
        VStack(spacing: 4) {
            Group {
                // Los iconos dibujados crecen con la letra, como los símbolos.
                if icon == "cc.cursor" {
                    Image("ActionCursor")
                        .renderingMode(.template)
                        .resizable()
                        .scaledToFit()
                        .frame(width: 14 * textScale, height: 14 * textScale)
                } else if icon == StartlistIcon.name {
                    StartlistIcon(size: 14 * textScale)
                } else {
                    Image(ccSymbol: icon)
                        .font(.cc(.caption))
                }
            }
            // Icono de 14 y en el color del texto; destacado en AppTheme.accentText.
            .foregroundStyle(highlighted ? AppTheme.accentText : (tint ?? AppTheme.textPrimary))
            Text(label)
                .ccFont(.s12, weight: highlighted ? .bold : .semibold)
                .foregroundStyle(highlighted ? AppTheme.accentText : (tint ?? AppTheme.textPrimary))
                .lineLimit(1)
                // El rótulo nunca se corta con puntos suspensivos: la celda
                // crece con él.
                .fixedSize(horizontal: true, vertical: false)
        }
        .padding(.horizontal, 6)
        // Ancho ideal = el del rótulo (al menos `minimumWidth`): en una tira
        // que reparte el ancho (`ResultsFittingRail`), `ViewThatFits` solo
        // reparte si caben todos los rótulos enteros; si no, carril con
        // desplazamiento.
        .frame(minWidth: Self.minimumWidth,
               maxWidth: maximumWidth,
               minHeight: 56 * textScale, maxHeight: 56 * textScale)
        .background(Color.clear)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
    }
}

// MARK: - StageNotificationChip

/// Chip de notificaciones por jornada. Visible a todos los usuarios: toggle
/// inmediato (sin cambio de modo, las jornadas son independientes).
private struct StageNotificationChip: View {
    let raceDayId: String

    @State private var raceFollow = RaceFollowService.shared

    private var isFollowing: Bool { raceFollow.isFollowingStage(raceDayId) }

    var body: some View {
        Button {
            handleTap()
        } label: {
            ActionStripTile(
                icon: isFollowing ? "bell.fill" : "bell",
                label: LocaleService.t("Notificaciones", "Notifications")
            )
        }
        .accessibilityLabel(LocaleService.t("Notificaciones de esta jornada", "Stage notifications"))
        .accessibilityValue(isFollowing
            ? LocaleService.t("Activas", "Active")
            : LocaleService.t("Inactivas", "Inactive"))
    }

    private func handleTap() {
        Haptics.play(.selection)
        raceFollow.setFollowingStage(raceDayId, following: !isFollowing)
    }
}

/// Marcador circular de una fila de la guía simplificada. Dibuja el glifo con
/// formas vectoriales (Canvas) bien centradas y dimensionadas dentro del
/// círculo, salvo las categorías de puerto / letras de sprint, que van como
/// texto. Espejo del `guideMarkerSVG` de la web (js/elevation-profile.js) y del
/// `GuideMarker` de Android.
struct GuideMarkerView: View {
    let type: String
    let category: String?
    /// Colores de cima, sprint y bonificación de la carrera (los mismos que el
    /// perfil, `ProfileTheme`).
    var theme: ProfileTheme = .tour

    private var circleColor: Color {
        switch type {
        case "start":               return Color(red: 0.24, green: 0.73, blue: 0.44)
        case "finish":              return Color(red: 0.90, green: 0.24, blue: 0.24)
        case "climb_foot", "summit": return theme.colors.cima
        case "intermediate_sprint": return theme.colors.sprint
        case "bonus_sprint":        return theme.colors.bonus
        case "intermediate_split":  return Color(red: 0.10, green: 0.36, blue: 0.66)
        case "cobblestone":         return Color(white: 0.55)
        case "sterrato":            return Color(red: 0.77, green: 0.59, blue: 0.35)
        default:                    return Color(white: 0.55)
        }
    }

    /// Texto centrado para categorías de puerto y letras de sprint/bonif.
    private var letter: String? {
        switch type {
        case "summit":
            let value = category?.trimmingCharacters(in: .whitespacesAndNewlines)
            return value.flatMap { $0.isEmpty ? nil : $0 } ?? "M"
        case "intermediate_sprint": return "S"
        case "bonus_sprint":        return "B"
        default:                    return nil
        }
    }

    var body: some View {
        ZStack {
            Circle().fill(circleColor)
            if let letter {
                Text(letter)
                    .font(.cc(letter.count >= 2 ? 9 : 11, weight: .bold))
                    .foregroundStyle(type == "bonus_sprint" ? theme.colors.bonusText : type == "intermediate_sprint" ? theme.colors.sprintText : .white)
            } else {
                Canvas { ctx, size in
                    let w = size.width
                    let cx = w / 2, cy = size.height / 2
                    let u = w / 20   // 1 unidad de diseño = 1/20 del diámetro
                    func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: cx + x * u, y: cy + y * u) }
                    let white = GraphicsContext.Shading.color(.white)
                    switch type {
                    case "start":
                        var path = Path()
                        path.move(to: p(-3.3, -5)); path.addLine(to: p(5, 0)); path.addLine(to: p(-3.3, 5)); path.closeSubpath()
                        ctx.fill(path, with: white)
                    case "finish":
                        let t = 4 * u
                        let x0 = cx - 4 * u, y0 = cy - 4 * u
                        ctx.fill(Path(CGRect(x: x0, y: y0, width: t * 2, height: t * 2)),
                                 with: .color(.white.opacity(0.3)))
                        ctx.fill(Path(CGRect(x: x0, y: y0, width: t, height: t)), with: white)
                        ctx.fill(Path(CGRect(x: x0 + t, y: y0 + t, width: t, height: t)), with: white)
                    case "climb_foot":
                        var a = Path(); a.move(to: p(-4, 4)); a.addLine(to: p(4, -4))
                        var b = Path(); b.move(to: p(0.5, -4)); b.addLine(to: p(4, -4)); b.addLine(to: p(4, -0.5))
                        let st = StrokeStyle(lineWidth: 1.7 * u, lineCap: .round, lineJoin: .round)
                        ctx.stroke(a, with: white, style: st); ctx.stroke(b, with: white, style: st)
                    case "intermediate_split":
                        let st = StrokeStyle(lineWidth: 1.6 * u, lineCap: .round)
                        var v = Path(); v.move(to: p(0, -4)); v.addLine(to: p(0, -0.6))
                        var h = Path(); h.move(to: p(0, 0)); h.addLine(to: p(2.6, 0))
                        var crown = Path(); crown.move(to: p(-2, -7)); crown.addLine(to: p(2, -7))
                        ctx.stroke(v, with: white, style: st); ctx.stroke(h, with: white, style: st)
                        ctx.stroke(crown, with: white, style: StrokeStyle(lineWidth: 1.5 * u, lineCap: .round))
                    case "cobblestone", "sterrato":
                        drawSurfaceGlyph(type: type, context: ctx, center: CGPoint(x: cx, y: cy), diameter: w)
                    default:
                        // Localidad / town: punto sólido.
                        ctx.fill(Path(ellipseIn: CGRect(x: cx - 2.6 * u, y: cy - 2.6 * u, width: 5.2 * u, height: 5.2 * u)), with: white)
                    }
                }
            }
        }
    }
}

/// Glifo compartido por la guía, el perfil y sus etiquetas.
func drawSurfaceGlyph(type: String, context ctx: GraphicsContext, center: CGPoint, diameter: CGFloat) {
    let cx = center.x, cy = center.y
    let u = diameter / 20
    func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: cx + x * u, y: cy + y * u) }
    let white = GraphicsContext.Shading.color(.white)
    switch type {
    case "cobblestone":
        // Rejilla 3 × 3 (Lucide `grid-3x3`), la misma del mapa y del perfil.
        let grid = paveGridPath(half: 4.4 * u).applying(CGAffineTransform(translationX: cx, y: cy))
        ctx.stroke(grid, with: white, style: StrokeStyle(lineWidth: 1.2 * u, lineCap: .round, lineJoin: .round))
    case "sterrato":
        let st = StrokeStyle(lineWidth: 1.2 * u)
        func ellipse(_ ecx: CGFloat, _ ecy: CGFloat, _ rx: CGFloat, _ ry: CGFloat) {
            ctx.stroke(Path(ellipseIn: CGRect(x: cx + (ecx - rx) * u, y: cy + (ecy - ry) * u, width: rx * 2 * u, height: ry * 2 * u)), with: white, style: st)
        }
        ellipse(-3, 2.5, 2.5, 1.65); ellipse(2.5, 2.5, 2.2, 1.55); ellipse(0, -1.7, 2.5, 1.65)
    default: break
    }
}


// MARK: - Puntos clave (jornada y mapa del recorrido)

/// Filas y textos de Puntos clave, comunes a la ficha de jornada y al mapa del
/// recorrido (`RouteMapView`). Espejo de `js/stage/profile.js`.
enum KeyPoints {
    /// Lista completa (sin la salida), resumida y si hay horas de paso.
    static func rows(_ rd: RaceDay) -> (all: [GuideRow], initial: [GuideRow], passageTimes: Bool) {
        let guide = SimplifiedGuide.build(
            distanceKm: rd.distanceKm ?? rd.elevationProfile?.distance,
            neutralStartTimeUtc: rd.neutralStartTimeUtc,
            estimatedFinishTimeUtc: rd.estimatedFinishTimeUtc,
            summits: rd.profileSummits ?? [],
            waypoints: rd.profileWaypoints ?? [],
            primaryType: rd.primaryType
        )
        let rows = SimplifiedGuide.keyPointRows(guide)
        return (rows.all, rows.initial, SimplifiedGuide.hasGuide(guide))
    }

    /// Todos los puntos reales para los cuadros de la vista Perfil (sin salida
    /// ni cuadros sueltos de pie de puerto; localidades solo si no hay otros
    /// puntos). Espejo de `wideRows` en `js/stage/profile.js`.
    static func wideRows(_ rd: RaceDay) -> (rows: [GuideRow], passageTimes: Bool) {
        let guide = SimplifiedGuide.build(
            distanceKm: rd.distanceKm ?? rd.elevationProfile?.distance,
            neutralStartTimeUtc: rd.neutralStartTimeUtc,
            estimatedFinishTimeUtc: rd.estimatedFinishTimeUtc,
            summits: rd.profileSummits ?? [],
            waypoints: rd.profileWaypoints ?? [],
            primaryType: rd.primaryType
        )
        let all = guide.filter { $0.type != "start" }
        let onlyTowns = all.contains { $0.type == "town" }
            && all.allSatisfy { $0.type == "town" || $0.type == "finish" }
        let rows = onlyTowns
            ? all.filter { $0.type != "climb_foot" }
            : all.filter { $0.type != "climb_foot" && $0.type != "town" }
        return (rows, SimplifiedGuide.hasGuide(guide))
    }

    /// Filas de «Datos del perfil» para etapas llanas sin puntos clave.
    static func profileSummaryRows(_ rd: RaceDay) -> [(label: String, value: String)] {
        guard !rd.isCancelledDay, rd.hasElevationProfile, let profile = rd.elevationProfile else { return [] }
        let rows: [(String, String?)] = [
            (LocaleService.t("Desnivel positivo", "Elevation gain"), profile.elevationGain.map { "+\(ProfileFormat.meters(Double(abs($0))))" }),
            (LocaleService.t("Punto más alto", "Highest point"), profile.maxElevation.map { ProfileFormat.meters(Double($0)) }),
            (LocaleService.t("Punto más bajo", "Lowest point"), profile.minElevation.map { ProfileFormat.meters(Double($0)) }),
        ]
        return rows.compactMap { label, value in value.map { (label, "\($0) m") } }
    }

    /// Pie de cada puerto, por el km de su cima.
    static func feet(_ rd: RaceDay) -> [Double: Double] {
        var result: [Double: Double] = [:]
        for summit in rd.profileSummits ?? [] {
            if let km = summit.km, let start = summit.startKm, start < km { result[km] = start }
        }
        return result
    }

    /// Longitud de cada sector de pavé o sterrato, por su km.
    static func sectorLengths(_ rd: RaceDay) -> [Double: Double] {
        var result: [Double: Double] = [:]
        for wp in rd.profileWaypoints ?? [] {
            if let km = wp.km,
               (wp.type == "cobblestone" || wp.type == "sterrato"),
               let len = wp.lengthKm, len > 0 {
                result[km] = len
            }
        }
        return result
    }

    /// Distancia a meta en la columna de Puntos clave de Jornada y Mapa (`-X km`, `0 km` en meta).
    static func kmToGoColumnText(_ kmToGo: Double?) -> String {
        guard let km = kmToGo else { return "" }
        return km <= 0.05 ? "0 km" : "-\(ProfileFormat.km(max(0, km))) km"
    }

    /// Distancia a meta en los cuadros de la vista Perfil (`-X km`, `Meta`/`Finish` en la llegada).
    static func kmToGoCardText(row: GuideRow) -> String? {
        guard let km = row.kmToGo else { return nil }
        return (row.type == "finish" || km <= 0.05)
            ? LocaleService.t("Meta", "Finish")
            : "-\(ProfileFormat.km(max(0, km))) km"
    }

    static func label(_ row: GuideRow, rd: RaceDay, omitSecondaryFinish: Bool = false) -> String {
        let label: String
        if let own = row.label, !own.isEmpty {
            label = own
        } else if row.type == "finish" {
            label = finishPlace(rd) ?? typeLabel("finish")
        } else {
            label = typeLabel(row.type)
        }
        guard let secondaryType = row.secondaryType,
              !(omitSecondaryFinish && secondaryType == "finish") else { return label }
        let secondary = row.secondaryLabel.flatMap { $0.isEmpty ? nil : $0 } ?? typeLabel(secondaryType)
        return secondary == label ? label : "\(label) · \(secondary)"
    }

    /// Localidad de meta (o de salida, si es la misma) en el idioma de la interfaz.
    static func finishPlace(_ rd: RaceDay) -> String? {
        let en = LocaleService.isEnglish
        let finish = en && rd.finishLocationEn?.isEmpty == false ? rd.finishLocationEn : rd.finishLocation
        let start = en && rd.startLocationEn?.isEmpty == false ? rd.startLocationEn : rd.startLocation
        if let finish, !finish.isEmpty { return finish }
        if let start, !start.isEmpty { return start }
        return nil
    }

    /// Longitud y pendiente media del puerto, del pie a la cima
    /// («8,3 km al 7,1 %»).
    static func climbSummary(_ row: GuideRow, rd: RaceDay, feet: [Double: Double]) -> String? {
        guard row.type == "summit", let foot = feet[row.km] else { return nil }
        let length = "\(ProfileFormat.km(row.km - foot)) km"
        guard rd.hasElevationProfile, let points = rd.elevationProfile?.points,
              let gradient = ProfileSegment.climbGradient(points: points, footKm: foot, summitKm: row.km) else { return length }
        return "\(length) \(LocaleService.t("al", "at")) \(ProfileFormat.gradient(gradient)) %"
    }

    static func typeLabel(_ type: String, label: String? = nil) -> String {
        switch type {
        case "start":  return LocaleService.t("Salida", "Start")
        case "finish": return LocaleService.t("Llegada", "Finish")
        case "climb_foot":
            return label.map { LocaleService.t("Pie de \($0)", "Foot of \($0)") }
                ?? LocaleService.t("Pie de puerto", "Foot of climb")
        case "summit": return label ?? LocaleService.t("Cima", "Summit")
        case "intermediate_sprint": return label ?? LocaleService.t("Sprint intermedio", "Intermediate sprint")
        case "bonus_sprint":        return label ?? LocaleService.t("Sprint bonificación", "Bonus sprint")
        case "intermediate_split":  return label ?? LocaleService.t("Punto intermedio", "Intermediate point")
        case "cobblestone":         return label ?? LocaleService.t("Pavé", "Cobbles")
        case "sterrato":            return label ?? LocaleService.t("Sterrato", "Gravel")
        case "town":                return label ?? LocaleService.t("Localidad", "Town")
        default:                    return label ?? type
        }
    }
}

/// Fila de Puntos clave: distancia a meta, marcador, nombre y, debajo, hora de
/// paso y ficha del puerto. Los pies de puerto, más bajos y en gris. Con
/// `onTap`, la fila es un botón.
struct KeyPointRowView: View {
    let row: GuideRow
    let rd: RaceDay
    let feet: [Double: Double]
    let passageTimes: Bool
    let selected: Bool
    let onTap: (() -> Void)?
    /// Columna de km: crece con la letra hasta 1,6 veces.
    @ScaledMetric(relativeTo: .subheadline) private var kmScale: CGFloat = 1
    private var kmWidth: CGFloat { 72 * min(kmScale, 1.6) }

    var body: some View {
        if let onTap {
            Button(action: onTap) { content.contentShape(Rectangle()) }
                .buttonStyle(.plain)
                .accessibilityAddTraits(selected ? .isSelected : [])
        } else {
            content.accessibilityElement(children: .combine)
        }
    }

    private var content: some View {
        let time = passageTimes ? row.timeUtc.flatMap { DateFormatting.formatTimeLocal($0) } : nil
        let timeText = time.map { (row.isEstimated ? "≈ " : "") + $0 }
        let kmText = KeyPoints.kmToGoColumnText(row.kmToGo)
        let isFoot = row.type == "climb_foot"
        let label = isFoot ? "" : KeyPoints.label(row, rd: rd)
        return HStack(alignment: .center, spacing: 8) {
            Text(kmText)
                .ccFont(isFoot ? .s12 : .s14)
                .monospacedDigit()
                .foregroundStyle(isFoot ? AppTheme.textDim : AppTheme.textMuted)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .frame(width: kmWidth, alignment: .leading)
            if isFoot {
                // Pie de puerto: fila secundaria, más baja y en gris, sin
                // icono; un hueco ocupa el lugar del marcador.
                Color.clear.frame(width: 20, height: 1)
                MetaSeparator.text(LocaleService.t("Pie de \(row.label ?? "puerto")", "Foot of \(row.label ?? "climb")") + (timeText.map { " · \($0)" } ?? ""))
                    .ccFont(.s12)
                    .foregroundStyle(AppTheme.textDim)
            } else {
                HStack(spacing: -3) {
                    GuideMarkerView(type: row.type, category: row.category, theme: .of(race: nil, raceDay: rd))
                        .frame(width: 20, height: 20)
                    if let secondaryType = row.secondaryType {
                        GuideMarkerView(type: secondaryType, category: nil, theme: .of(race: nil, raceDay: rd))
                            .frame(width: 20, height: 20)
                    }
                }
                .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    MetaSeparator.text(label)
                        .ccFont(.s14)
                        .foregroundStyle(.primary)
                    let small = [timeText, KeyPoints.climbSummary(row, rd: rd, feet: feet)].compactMap { $0 }.joined(separator: " · ")
                    if !small.isEmpty {
                        MetaSeparator.text(small)
                            .ccFont(.s12)
                            .monospacedDigit()
                            .foregroundStyle(AppTheme.textMuted)
                    }
                }
            }
            Spacer(minLength: 0)
        }
        .multilineTextAlignment(.leading)
        .padding(.horizontal, 12)
        .padding(.vertical, isFoot ? 4 : 10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(selected ? AppTheme.brandSoft : Color.clear)
    }
}
