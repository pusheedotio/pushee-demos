import SwiftUI

struct OnboardingView: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        VStack(spacing: 24) {
            Spacer()
            Image(systemName: "bell.badge.fill")
                .font(.system(size: 64))
                .foregroundStyle(.brown)
            Text("Welcome to \(model.catalog.app.name)").font(.largeTitle.bold())
            Text(model.catalog.app.tagline).font(.title3).foregroundStyle(.secondary)
            Text("We send a push when your order is ready, when fresh beans land at your store and for the occasional happy hour. Nothing else.")
                .multilineTextAlignment(.center)

            Toggle(isOn: Binding(
                get: { model.consentGiven },
                set: { given in Task { await model.setConsent(given) } }
            )) {
                VStack(alignment: .leading) {
                    Text("Privacy consent")
                    Text("Allow Brewly to register this device with its push service.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .disabled(model.pushee == nil)
            .padding()
            .background(.quaternary.opacity(0.5), in: RoundedRectangle(cornerRadius: 12))

            Button {
                Task { await model.requestPermission() }
            } label: {
                Label("Allow notifications", systemImage: "bell")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderedProminent)
            .controlSize(.large)
            .disabled(model.pushee == nil || model.permission != .notDetermined)

            if model.pushee == nil {
                Text(AppConfig.keyProblem ?? "").font(.footnote).foregroundStyle(.red).multilineTextAlignment(.center)
            } else {
                Text("Permission: \(model.permission.rawValue)").font(.footnote).foregroundStyle(.secondary)
            }
            Spacer()
            Button("Continue") { model.finishOnboarding() }
                .buttonStyle(.bordered)
        }
        .padding(24)
        .tint(.brown)
        // The SDK shows nothing while paused: keep in-app messages away from the onboarding.
        .onAppear { model.pushee?.inAppMessages.pause() }
        .onDisappear { model.pushee?.inAppMessages.resume() }
        .task { await model.refreshStatus() }
    }
}
