import SwiftUI

/// Slide del cintillo de Hoy con `targetType` «teams» (variante B de la
/// maqueta): las caras de `featuredRiderIds` en fila, un poco solapadas,
/// delante de «Equipos y corredores 2027». `TodayHighlightsBanner` lo pinta
/// dentro de su tarjeta: cada cara abre la ficha de su corredor y el resto de
/// la tarjeta, la portada de Equipos (`_buildGcFacesSlide` en la web).
struct TeamsBannerSlide: View {
    let stars: [TeamsStar]
    /// Caras como mucho: cuatro, o tres en móviles estrechos.
    var maxFaces: Int = 4
    let title: String
    let detail: String
    /// Portada de Equipos (VoiceOver: el texto es su botón).
    var onOpen: () -> Void = {}
    var onTapRider: (String) -> Void = { _ in }
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        // Letra muy grande: caras arriba y texto entero debajo.
        let large = typeSize.stacksTeamsRows
        let layout = large
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10))
            : AnyLayout(HStackLayout(spacing: 12))
        layout {
            if !stars.isEmpty { TeamsBannerFaces(stars: stars, maxFaces: maxFaces, onTapRider: onTapRider) }
            VStack(alignment: .leading, spacing: 2) {
                // Como en la web, el chevron acompaña al título: el subtítulo
                // dispone de todo el ancho junto a las caras.
                HStack(spacing: 5) {
                    // Con las flechas del carrusel y cuatro caras, el título
                    // pasa a dos líneas antes que cortarse.
                    Text(title)
                        .ccFont(.s14, weight: .semibold)
                        .foregroundStyle(.primary)
                        .lineLimit(large ? nil : 2)
                        .fixedSize(horizontal: false, vertical: true)
                    Image(ccSymbol: "chevron.right")
                        .font(.cc(10, weight: .semibold))
                        .foregroundStyle(AppTheme.textMuted.opacity(0.55))
                }
                Text(detail)
                    .ccFont(.s13)
                    .foregroundStyle(AppTheme.textMuted)
                    .lineLimit(large ? nil : 1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(title), \(detail)")
            .accessibilityAddTraits(.isButton)
            .accessibilityHint(LocaleService.t("Abre este destacado", "Opens this highlight"))
            .accessibilityAction { onOpen() }
        }
    }
}

/// Hasta cuatro caras de 36 pt solapadas 8 pt; cada una con un aro de 2 pt
/// del color de la tarjeta que la separa de la anterior.
struct TeamsBannerFaces: View {
    let stars: [TeamsStar]
    var maxFaces: Int = 4
    var onTapRider: ((String) -> Void)? = nil

    private let faceSide: CGFloat = 36
    private let overlap: CGFloat = 8
    private let ring: CGFloat = 2

    var body: some View {
        // El aro forma parte de cada cara: el solape visible es `overlap`.
        HStack(spacing: -(overlap + 2 * ring)) {
            ForEach(stars.prefix(maxFaces)) { star in
                RiderFace(
                    photo: star.photoThumbUrl,
                    initials: Self.initials(star),
                    colors: TeamHeaderPalette.colors(background: star.headerBg, text: star.headerText),
                    size: faceSide
                )
                .padding(ring)
                .background(
                    RoundedRectangle(cornerRadius: AppTheme.Radius.control + ring, style: .continuous)
                        .fill(AppTheme.cardBackground)
                )
                .contentShape(Rectangle())
                // Toque propio: tiene prioridad sobre el de la tarjeta, y el
                // deslizamiento del carrusel sigue igual.
                .onTapGesture { onTapRider?(star.riderId) }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(Self.fullName(star))
                .accessibilityAddTraits(.isButton)
                .accessibilityAction { onTapRider?(star.riderId) }
                .accessibilityIdentifier("teams_banner_face_\(star.riderId)")
            }
        }
        .padding(-ring)
    }

    static func fullName(_ star: TeamsStar) -> String {
        [star.firstName, star.lastName].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " ")
    }

    /// Primera letra del nombre y del apellido, sin quitar partículas («PV»).
    static func initials(_ star: TeamsStar) -> String {
        let first = (star.firstName ?? "").trimmingCharacters(in: .whitespaces).prefix(1)
        let last = (star.lastName ?? "").trimmingCharacters(in: .whitespaces).prefix(1)
        return String(first + last).uppercased()
    }
}
