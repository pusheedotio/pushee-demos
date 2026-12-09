import ActivityKit
import PusheeLiveActivities

/// The Live Activity for a Brewly order. Compiled into the app and the widget extension.
///
/// Its Pushee activity type is the Swift name, `OrderActivityAttributes`. Update pushes carry a content state
/// like `{"status": "Ready for pickup", "minutesLeft": 0}`; push-to-start pushes (iOS 17.2+) carry attributes
/// like `{"orderId": "BRW-1042", "storeName": "Brewly Schanze"}` (Pushee adds `pushee.activity_id`).
struct OrderActivityAttributes: ActivityAttributes, PusheeActivityAttributes {
    struct ContentState: Codable, Hashable {
        var status: String
        var minutesLeft: Int
    }

    var orderId: String
    var storeName: String
    /// Set by Pushee for activities it starts with a push.
    var pushee: PusheeLiveActivityAttributeData?
}
