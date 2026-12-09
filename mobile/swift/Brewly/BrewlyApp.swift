import Pushee
import SwiftUI

@main
struct BrewlyApp: App {
    @UIApplicationDelegateAdaptor(BrewlyAppDelegate.self) private var appDelegate
    @StateObject private var model: AppModel

    init() {
        // Create Pushee before the first scene, so its notification-center delegate is in place when iOS
        // delivers the tap that launched the app.
        let pushee = AppConfig.makePushee()
        _model = StateObject(wrappedValue: AppModel(pushee: pushee))
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(model)
                // brewly:// links: from a push's launch URL (the SDK opens it), an inbox message or an in-app button.
                .onOpenURL { model.handle(url: $0) }
        }
    }
}
