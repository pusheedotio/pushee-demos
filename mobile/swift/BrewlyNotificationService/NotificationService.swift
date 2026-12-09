import PusheeNotificationService

/// Everything is inherited from the SDK: attaches `pushee.image`, builds the action buttons from
/// `pushee.actions`, keeps the badge count and reports `received`. Settings come from this target's Info.plist
/// (`PusheeAppGroup`, `PusheeKeychainAccessGroup`, `PusheeAppKey`).
final class NotificationService: PusheeNotificationServiceExtension {}
