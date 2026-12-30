import SwiftUI

/// Destinos de Equipos y Corredores. Se registran por valor en las pilas raíz
/// (cintillo, enlaces profundos y universales); dentro de las fichas y de las
/// vistas de detalle se empujan por destino (`TeamsLink`), que funciona en
/// cualquier pila sin tocar su ruta.
enum TeamsRoute: Hashable, Sendable {
    case teams
    case team(String)
    case rider(String)
    case cxRider(String)
}

/// Pantalla de cada destino.
struct TeamsRouteView: View {
    let route: TeamsRoute

    var body: some View {
        switch route {
        case .teams:
            TeamsHomeView()
        case .team(let id):
            TeamDetailView(teamId: id)
        case .rider(let id):
            DualRiderHostView(initial: .road(id))
        case .cxRider(let id):
            DualRiderHostView(initial: .cx(id))
        }
    }
}

/// Aloja la ficha de corredor permitiendo conmutar «Ruta | CX» sin apilar pantallas.
private struct DualRiderHostView: View {
    enum Mode: Equatable {
        case road(String)
        case cx(String)
    }

    @State private var mode: Mode

    init(initial: Mode) {
        _mode = State(initialValue: initial)
    }

    var body: some View {
        switch mode {
        case .road(let id):
            RiderDetailView(riderId: id) { cxId in
                mode = .cx(cxId)
            }
        case .cx(let id):
            CxRiderDetailView(riderId: id) { roadId in
                mode = .road(roadId)
            }
        }
    }
}

extension View {
    /// Destinos de Equipos y Corredores en una pila de navegación.
    func teamsDestinations() -> some View {
        navigationDestination(for: TeamsRoute.self) { TeamsRouteView(route: $0) }
    }
}

extension EnvironmentValues {
    /// Sin enlaces a fichas: el interior de una fila que ya abre el corredor
    /// entera (`riderRowLink`).
    @Entry var teamsLinksEnabled = true
}

/// Envoltorio que abre una ficha al tocar su contenido, sin cambiar su aspecto.
/// Sin destino, solo el contenido (texto sin enlace).
struct TeamsLink<Label: View>: View {
    let route: TeamsRoute?
    @ViewBuilder let label: () -> Label
    @Environment(\.teamsLinksEnabled) private var linksEnabled

    var body: some View {
        if let route, linksEnabled {
            NavigationLink {
                TeamsRouteView(route: route)
            } label: {
                label().contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .simultaneousGesture(TapGesture().onEnded { Haptics.play(.navigation) })
        } else {
            label()
        }
    }
}

/// Corredor que enlaza con su ficha si la tiene (regla de alcance única:
/// afiliación regular de la temporada en un equipo WT, PT, WWT o PRW). Sin id,
/// se busca por nombre completo; un nombre repetido no enlaza.
struct RiderLink<Label: View>: View {
    let riderId: String?
    var name: String? = nil
    @ViewBuilder let label: () -> Label

    var body: some View {
        let store = TeamsStore.shared
        let id = store.directory.flatMap { directory in
            directory.hasRider(riderId) ? riderId : directory.riderId(forName: name)
        }
        TeamsLink(route: id.map(TeamsRoute.rider), label: label)
            .onAppear { store.ensureLoaded() }
    }
}

/// Equipo que enlaza con su ficha si la tiene (WT, PT, WWT o PRW de la
/// temporada). Sin id, se busca por nombre.
struct TeamLink<Label: View>: View {
    let teamId: String?
    var name: String? = nil
    @ViewBuilder let label: () -> Label

    var body: some View {
        let store = TeamsStore.shared
        let id = store.directory.flatMap { directory in
            directory.hasTeam(teamId) ? teamId : directory.teamId(forName: name)
        }
        TeamsLink(route: id.map(TeamsRoute.team), label: label)
            .onAppear { store.ensureLoaded() }
    }
}

extension View {
    /// Abre la ficha del corredor al tocar la vista, si la tiene.
    func riderLink(_ riderId: String?, name: String? = nil) -> some View {
        RiderLink(riderId: riderId, name: name) { self }
    }

    /// Abre la ficha del equipo al tocar la vista, si la tiene.
    func teamLink(_ teamId: String?, name: String? = nil) -> some View {
        TeamLink(teamId: teamId, name: name) { self }
    }

    /// Fila de clasificación con corredor y equipo. En ancho compacto la fila
    /// entera abre el corredor y el equipo no es un destino aparte, para no
    /// confundir los toques; en ancho regular, cada nombre abre su ficha.
    func riderRowLink(_ riderId: String?, name: String? = nil) -> some View {
        modifier(RiderRowLink(riderId: riderId, name: name))
    }
}

private struct RiderRowLink: ViewModifier {
    let riderId: String?
    let name: String?
    @Environment(\.horizontalSizeClass) private var sizeClass

    func body(content: Content) -> some View {
        if sizeClass == .compact {
            RiderLink(riderId: riderId, name: name) {
                content.environment(\.teamsLinksEnabled, false)
            }
        } else {
            content
        }
    }
}
