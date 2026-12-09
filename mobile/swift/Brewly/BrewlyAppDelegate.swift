import Pushee
import UIKit

/// `PusheeAppDelegate` hands the APNs token to Pushee. The subclass only remembers whether a token arrived,
/// for the status screen (the SDK does not expose the token).
final class BrewlyAppDelegate: PusheeAppDelegate {
    static let tokenChanged = Notification.Name("BrewlyPushTokenChanged")
    @MainActor static var hasPushToken = false
    @MainActor static var tokenError: String?

    override func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        super.application(application, didRegisterForRemoteNotificationsWithDeviceToken: deviceToken)
        Self.hasPushToken = true
        Self.tokenError = nil
        NotificationCenter.default.post(name: Self.tokenChanged, object: nil)
    }

    override func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        super.application(application, didFailToRegisterForRemoteNotificationsWithError: error)
        Self.tokenError = error.localizedDescription
        NotificationCenter.default.post(name: Self.tokenChanged, object: nil)
    }
}
