import UIKit
import UserNotifications
import UserNotificationsUI

/// Vista desplegada de los avisos automáticos (categoría `race_logo`).
///
/// iOS amplía a todo el ancho la imagen adjunta al desplegar un aviso. Con
/// esta extensión el aviso desplegado repite la composición del plegado:
/// título y texto con el logo de la carrera en pequeño a la derecha. El
/// contenido por defecto queda oculto (`UNNotificationExtensionDefaultContentHidden`).
final class NotificationViewController: UIViewController, UNNotificationContentExtension {

    private static let logoSide: CGFloat = 38

    private let titleLabel = UILabel()
    private let bodyLabel = UILabel()
    private let logoView = UIImageView()

    override func viewDidLoad() {
        super.viewDidLoad()

        titleLabel.font = Self.font(.subheadline, weight: .semibold)
        titleLabel.adjustsFontForContentSizeCategory = true
        titleLabel.numberOfLines = 0
        titleLabel.textColor = .label

        bodyLabel.font = UIFont.preferredFont(forTextStyle: .subheadline)
        bodyLabel.adjustsFontForContentSizeCategory = true
        bodyLabel.numberOfLines = 0
        bodyLabel.textColor = .label

        logoView.contentMode = .scaleAspectFit
        logoView.clipsToBounds = true
        logoView.layer.cornerRadius = 4
        logoView.isHidden = true
        NSLayoutConstraint.activate([
            logoView.widthAnchor.constraint(equalToConstant: Self.logoSide),
            logoView.heightAnchor.constraint(equalToConstant: Self.logoSide),
        ])

        let texts = UIStackView(arrangedSubviews: [titleLabel, bodyLabel])
        texts.axis = .vertical
        texts.spacing = 2

        let row = UIStackView(arrangedSubviews: [texts, logoView])
        row.axis = .horizontal
        row.alignment = .top
        row.spacing = 12
        row.translatesAutoresizingMaskIntoConstraints = false

        view.addSubview(row)
        NSLayoutConstraint.activate([
            row.topAnchor.constraint(equalTo: view.topAnchor, constant: 12),
            row.bottomAnchor.constraint(equalTo: view.bottomAnchor, constant: -12),
            row.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 16),
            row.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -16),
        ])
    }

    func didReceive(_ notification: UNNotification) {
        let content = notification.request.content
        titleLabel.text = content.title
        bodyLabel.text = content.body
        bodyLabel.isHidden = content.body.isEmpty

        if let attachment = content.attachments.first {
            let url = attachment.url
            let accessing = url.startAccessingSecurityScopedResource()
            let image = UIImage(contentsOfFile: url.path)
            if accessing { url.stopAccessingSecurityScopedResource() }
            logoView.image = image
            logoView.isHidden = image == nil
        }

        updatePreferredSize()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        updatePreferredSize()
    }

    /// Ajusta el alto de la vista al texto: el sistema parte de
    /// `UNNotificationExtensionInitialContentSizeRatio` y lo corrige con este valor.
    private func updatePreferredSize() {
        let width = view.bounds.width
        guard width > 0 else { return }
        let fitting = view.systemLayoutSizeFitting(
            CGSize(width: width, height: UIView.layoutFittingCompressedSize.height),
            withHorizontalFittingPriority: .required,
            verticalFittingPriority: .fittingSizeLevel
        )
        let size = CGSize(width: width, height: ceil(fitting.height))
        if preferredContentSize != size { preferredContentSize = size }
    }

    private static func font(_ style: UIFont.TextStyle, weight: UIFont.Weight) -> UIFont {
        // Tamaño de referencia (categoría por defecto): `scaledFont` lo adapta
        // a Dynamic Type sin escalarlo dos veces.
        let base = UIFont.preferredFont(
            forTextStyle: style,
            compatibleWith: UITraitCollection(preferredContentSizeCategory: .large)
        )
        let font = UIFont.systemFont(ofSize: base.pointSize, weight: weight)
        return UIFontMetrics(forTextStyle: style).scaledFont(for: font)
    }
}
