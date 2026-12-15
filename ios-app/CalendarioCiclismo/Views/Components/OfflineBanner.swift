import SwiftUI

/// Banner sutil que indica que los datos mostrados provienen de la caché offline.
struct OfflineBanner: View {
    let ageLabel: String?

    var body: some View {
        HStack(spacing: 6) {
            Image(ccSymbol: "icloud.slash")
                .font(.cc(.caption2))
                .accessibilityHidden(true)
            Text(LocaleService.t("Sin conexión", "Offline"))
                .ccFont(.s12, weight: .medium)
            if let ageLabel {
                MetaSeparatorView()
                Text(ageLabel)
                    .ccFont(.s12)
            }
        }
        .foregroundStyle(AppTheme.textMuted)
        .padding(.horizontal, 12)
        .padding(.vertical, 5)
        .frame(maxWidth: .infinity)
        .background(Color(.tertiarySystemBackground))
        .accessibilityElement(children: .combine)
        .accessibilityLabel(LocaleService.t("Datos sin conexión", "Offline data") + (ageLabel.map { ", \($0)" } ?? ""))
    }
}
