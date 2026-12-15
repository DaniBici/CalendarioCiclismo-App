import SwiftUI
import SafariServices

/// Wrapper de SFSafariViewController para abrir enlaces dentro de la app.
struct SafariView: UIViewControllerRepresentable {
    let url: URL

    func makeUIViewController(context: Context) -> SFSafariViewController {
        SFSafariViewController(url: url)
    }

    func updateUIViewController(_ uiViewController: SFSafariViewController, context: Context) {}
}

/// Modifier para presentar SafariView como sheet.
struct SafariSheet: ViewModifier {
    @Binding var url: URL?

    func body(content: Content) -> some View {
        content
            .sheet(isPresented: Binding(
                get: { url != nil },
                set: { if !$0 { url = nil } }
            )) {
                if let url {
                    SafariView(url: url)
                        .ignoresSafeArea()
                        // iPad: la web a tamaño de página, no de formulario.
                        .presentationSizing(.page)
                }
            }
    }
}

extension View {
    func safariSheet(url: Binding<URL?>) -> some View {
        modifier(SafariSheet(url: url))
    }
}

/// Intenta una app nativa solo mediante enlace universal. Al no existir una app
/// capaz de resolverlo, ejecuta el fallback proporcionado por la vista llamante.
@MainActor
enum NativeAppLinkOpener {
    static func openIfInstalled(_ url: URL, fallback: @escaping () -> Void) {
        guard RaceLogic.prefersNativeApp(url) else {
            fallback()
            return
        }
        UIApplication.shared.open(
            url,
            options: [.universalLinksOnly: true]
        ) { opened in
            if !opened { fallback() }
        }
    }
}

/// Apertura de enlaces externos que no son emisiones ni live texto (web
/// oficial). Sin red, aviso de
/// enlace externo; con red, app nativa si está instalada y, si no,
/// `SFSafariViewController` dentro de la app.
@MainActor
enum ExternalLinkOpener {
    static func open(_ url: URL, safariURL: Binding<URL?>, offlineAlert: Binding<OfflineAccessAlert?>) {
        guard NetworkMonitor.shared.isOnline else {
            offlineAlert.wrappedValue = .externalLinkOffline
            return
        }
        NativeAppLinkOpener.openIfInstalled(url) { safariURL.wrappedValue = url }
    }
}

/// Emisiones (TV en directo, Revive y vídeos con enlace) y live texto: nunca en
/// el navegador interno. Los abre el sistema, en la app que resuelva el enlace universal o,
/// si no hay ninguna, en el navegador del usuario.
@MainActor
enum BroadcastLinkOpener {
    /// Enlace web de un tercero. Los de calendariociclismo.app quedan fuera:
    /// devolverlos al sistema los traería de vuelta a la app.
    static func isExternal(_ url: URL) -> Bool {
        guard let scheme = url.scheme?.lowercased(), scheme == "https" || scheme == "http",
              let host = url.host?.lowercased() else { return false }
        return host != "calendariociclismo.app" && !host.hasSuffix(".calendariociclismo.app")
    }

    static func open(_ url: URL) {
        UIApplication.shared.open(url)
    }

    /// Fichas de jornada y de ciclocross: sin red, aviso de enlace externo.
    static func open(_ url: URL, offlineAlert: Binding<OfflineAccessAlert?>) {
        guard NetworkMonitor.shared.isOnline else {
            offlineAlert.wrappedValue = .externalLinkOffline
            return
        }
        open(url)
    }
}
