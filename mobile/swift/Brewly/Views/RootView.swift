import Pushee
import SwiftUI

struct RootView: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        TabView(selection: $model.tab) {
            MenuView()
                .tabItem { Label("Menu", systemImage: "cup.and.saucer") }
                .tag(AppModel.Tab.menu)
            CartView()
                .tabItem { Label("Cart", systemImage: "bag") }
                .badge(model.cartCount)
                .tag(AppModel.Tab.cart)
            inbox
                .tabItem { Label("Inbox", systemImage: "tray") }
                .tag(AppModel.Tab.inbox)
            AccountView()
                .tabItem { Label("Account", systemImage: "person.crop.circle") }
                .tag(AppModel.Tab.account)
            StatusView()
                .tabItem { Label("Status", systemImage: "waveform.path.ecg") }
                .tag(AppModel.Tab.status)
        }
        .tint(.brown)
        .fullScreenCover(isPresented: $model.showsOnboarding) { OnboardingView() }
        .task { await model.refreshStatus() }
    }

    @ViewBuilder
    private var inbox: some View {
        if let pushee = model.pushee {
            InboxScreen(inbox: pushee.inbox)
        } else {
            NavigationStack {
                NotConfiguredView()
                    .navigationTitle("Inbox")
            }
        }
    }
}

/// Shown where a screen needs the SDK but no app key is configured.
struct NotConfiguredView: View {
    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: "key.slash").font(.largeTitle).foregroundStyle(.secondary)
            Text("Pushee is not configured").font(.headline)
            Text(AppConfig.keyProblem ?? "")
                .font(.footnote)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
        }
        .padding()
    }
}
