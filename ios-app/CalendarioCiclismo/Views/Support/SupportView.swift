import StoreKit
import SwiftUI

/// Hoja de apoyo voluntario: Amigo, aportaciones puntuales y restauración de
/// compras. Con Premium anterior vigente reconoce al Fundador y no ofrece Amigo.
/// No bloquea funciones.
struct SupportView: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var colorScheme
    @State private var premium = PremiumService.shared
    @State private var selectedPlan: PremiumService.PremiumPlan = .yearly
    @State private var alertMessage: String?
    @State private var contributionCountAtOpen = 0

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 20) {
                    header
                    guaranteeCard
                    transparencyCard

                    if premium.legacyPremiumEntitlementActive {
                        legacyPremiumCard
                    } else {
                        planSelector
                        subscribeButton
                    }

                    contributionSection
                    restoreButton
                    legalText
                }
                .padding(20)
            }
            .background(AppTheme.background.ignoresSafeArea())
            .toolbar {
                CCToolbarItem(placement: .topBarTrailing) {
                    Button {
                        premium.dismissSupport()
                        dismiss()
                    } label: {
                        Image(ccSymbol: "xmark")
                    }
                    .accessibilityLabel(LocaleService.t("Cerrar", "Close"))
                }
            }
        }
        .task {
            contributionCountAtOpen = premium.contributionCount
            await premium.loadProducts()
        }
        .onChange(of: premium.isSubscribed) { _, active in
            if active {
                premium.dismissSupport()
                dismiss()
            }
        }
        .onChange(of: premium.contributionCount) { _, count in
            if count > contributionCountAtOpen {
                contributionCountAtOpen = count
                alertMessage = LocaleService.t(
                    "Gracias por ayudar a sostener Calendario Ciclismo.",
                    "Thank you for helping sustain Calendario Ciclismo."
                )
            }
        }
        .onChange(of: premium.purchaseError) { _, error in
            if let error { alertMessage = error }
        }
        .alert(LocaleService.t("Amigo de Calendario Ciclismo", "Friend of Calendario Ciclismo"),
               isPresented: Binding(
                get: { alertMessage != nil },
                set: { if !$0 { alertMessage = nil } }
               )) {
            Button(LocaleService.t("Aceptar", "OK")) { alertMessage = nil }
        } message: {
            Text(alertMessage ?? "")
        }
        .onDisappear {
            premium.clearRedemptionFlag()
        }
    }

    private var header: some View {
        VStack(spacing: 10) {
            Image("SupportIconFriend")
                .resizable()
                .scaledToFit()
                .frame(width: 84, height: 84)
                .clipShape(RoundedRectangle(cornerRadius: AppTheme.Radius.surface, style: .continuous))
                .accessibilityHidden(true)
            Text(LocaleService.t(
                "Hazte Amigo de Calendario Ciclismo",
                "Become a Friend of Calendario Ciclismo"
            ))
            .accessibilityAddTraits(.isHeader)
            .ccFont(.s20, weight: .bold)
            .multilineTextAlignment(.center)
            Text(LocaleService.t(
                "Ayuda voluntariamente a cubrir servidores, herramientas y mantenimiento.",
                "Voluntarily help cover servers, tools and maintenance."
            ))
            .ccFont(.s14)
            .foregroundStyle(AppTheme.textMuted)
            .multilineTextAlignment(.center)
        }
    }

    private var guaranteeCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            Label(
                LocaleService.t("Icono exclusivo mientras seas Amigo", "Exclusive icon while you are a Friend"),
                ccSymbol: "app.badge"
            )
            Label(
                LocaleService.t("La app completa es gratuita para todos", "The complete app is free for everyone"),
                ccSymbol: "checkmark.seal.fill"
            )
        }
        .ccFont(.s14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .ccCardSurface()
    }

    private var transparencyCard: some View {
        Link(destination: URL(string: "https://www.calendariociclismo.app/abierto.html")!) {
            HStack {
                VStack(alignment: .leading, spacing: 3) {
                    Text(LocaleService.t("Código y cuentas públicas", "Public code and accounts"))
                        .ccFont(.s14, weight: .bold)
                    Text(LocaleService.t(
                        "Consulta cómo se hace y se sostiene el proyecto.",
                        "See how the project is built and sustained."
                    ))
                    .ccFont(.s12)
                    .foregroundStyle(AppTheme.textMuted)
                }
                Spacer()
                Image(ccSymbol: "arrow.up.right")
                    .accessibilityHidden(true)
            }
            .padding(16)
            .ccCardSurface()
        }
        .buttonStyle(.plain)
    }

    private var legacyPremiumCard: some View {
        VStack(spacing: 8) {
            Image(ccSymbol: "medal.fill")
                .font(.cc(.title))
                .foregroundStyle(.orange)
                .accessibilityHidden(true)
            Text(LocaleService.t("Eres Fundador", "You are a Founder"))
                .ccFont(.s16, weight: .semibold)
            Text(LocaleService.t(
                "Tu Premium sigue activo hasta su vencimiento y no volverá a renovarse. Cuando termine podrás hacerte Amigo. Mientras tanto, si quieres seguir apoyando el proyecto, puedes hacer una aportación puntual.",
                "Your Premium remains active until it expires and will not renew again. Once it ends, you can become a Friend. In the meantime, if you want to keep supporting the project, you can make a one-time contribution."
            ))
            .ccFont(.s14)
            .foregroundStyle(AppTheme.textMuted)
            .multilineTextAlignment(.center)
        }
        .padding(16)
        .ccCardSurface()
    }

    private var planSelector: some View {
        VStack(spacing: 10) {
            planRow(.yearly, fallback: "17,99 €", period: LocaleService.t("al año", "per year"))
            planRow(.monthly, fallback: "2,99 €", period: LocaleService.t("al mes", "per month"))
        }
    }

    private func planRow(
        _ plan: PremiumService.PremiumPlan,
        fallback: String,
        period: String
    ) -> some View {
        Button {
            selectedPlan = plan
        } label: {
            HStack {
                Image(ccSymbol: selectedPlan == plan ? "largecircle.fill.circle" : "circle")
                    .accessibilityHidden(true)
                Text(product(for: plan)?.displayPrice ?? fallback)
                    .ccFont(.s16, weight: .semibold)
                Text(period)
                    .ccFont(.s14)
                    .foregroundStyle(AppTheme.textMuted)
                Spacer()
                if plan == .yearly {
                    Text(LocaleService.t("Mejor opción", "Best value"))
                        .ccFont(.s12, weight: .semibold)
                        .padding(.horizontal, 6)
                        .padding(.vertical, 3)
                        .background(AppTheme.neutralFill)
                        .foregroundStyle(.primary)
                        .clipShape(RoundedRectangle(cornerRadius: AppTheme.Radius.control))
                }
            }
            .padding(16)
            .ccCardSurface()
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selectedPlan == plan ? .isSelected : [])
    }

    private var subscribeButton: some View {
        Button {
            premium.subscribe(plan: selectedPlan)
        } label: {
            HStack {
                if premium.isPurchasing { ProgressView().tint(AppTheme.onAccent) }
                Text(LocaleService.t("Hacerme amigo", "Become a Friend"))
                    .ccFont(.s16, weight: .semibold)
            }
            .foregroundStyle(AppTheme.onAccent)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 14)
        }
        .buttonStyle(.borderedProminent)
        .buttonBorderShape(.roundedRectangle(radius: AppTheme.Radius.control))
        .disabled(premium.isPurchasing)
    }

    private var contributionSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(LocaleService.t("Aportación puntual", "One-time contribution"))
                .ccFont(.s16, weight: .semibold)
            Text(LocaleService.t(
                "Sin suscripción y sin ventajas funcionales.",
                "No subscription and no functional advantages."
            ))
            .ccFont(.s12)
            .foregroundStyle(AppTheme.textMuted)

            HStack(spacing: 8) {
                contributionButton(id: PremiumService.contributionSmallID, fallback: "2,99 €")
                contributionButton(id: PremiumService.contributionMediumID, fallback: "5,99 €")
                contributionButton(id: PremiumService.contributionLargeID, fallback: "11,99 €")
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    @ViewBuilder
    private func contributionButton(id: String, fallback: String) -> some View {
        // Los tres importes se reparten el ancho de la fila.
        let button = Button {
            premium.contribute(productID: id)
        } label: {
            Text(product(id: id)?.displayPrice ?? fallback)
                .foregroundStyle(colorScheme == .dark ? AppTheme.onAccent : Color.accentColor)
                .frame(maxWidth: .infinity)
        }
        .buttonBorderShape(.roundedRectangle(radius: AppTheme.Radius.control))
        .tint(Color.accentColor)
        .disabled(premium.isPurchasing)
        // Acento atenuado en claro; en oscuro, relleno, como en la bienvenida.
        if colorScheme == .dark {
            button.buttonStyle(.borderedProminent)
        } else {
            button.buttonStyle(.bordered)
        }
    }

    private var restoreButton: some View {
        Button(LocaleService.t("Restaurar compras", "Restore purchases")) {
            Task {
                let restored = await premium.restorePurchases()
                if !restored {
                    alertMessage = LocaleService.t(
                        "No encontramos compras anteriores en este Apple ID.",
                        "We couldn't find previous purchases on this Apple ID."
                    )
                }
            }
        }
        .ccFont(.s14)
    }

    private var legalText: some View {
        Text(premium.legacyPremiumEntitlementActive
             ? LocaleService.t(
                "Las aportaciones puntuales se cobran una sola vez. Tu Premium anterior conserva su vigencia ya pagada y no se renovará de nuevo.",
                "One-time contributions are charged only once. Your previous Premium keeps its already-paid validity and will not renew again."
             )
             : LocaleService.t(
                "La membresía se renueva automáticamente al precio indicado hasta que la canceles desde tu cuenta de Apple. Todas las funciones permanecen gratuitas.",
                "The membership renews automatically at the displayed price until you cancel it from your Apple account. All features remain free."
             ))
        .ccFont(.s12)
        .foregroundStyle(AppTheme.textMuted)
        .multilineTextAlignment(.center)
    }

    private func product(for plan: PremiumService.PremiumPlan) -> Product? {
        product(id: plan == .yearly ? PremiumService.yearlyProductID : PremiumService.monthlyProductID)
    }

    private func product(id: String) -> Product? {
        premium.products.first { $0.id == id }
    }
}
