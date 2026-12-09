# Brewly — Pushee Flutter demo

The Brewly coffee shop app (see [`../../SPEC.md`](../../SPEC.md)) built on the
[`pushee`](https://pub.dev/packages/pushee) Flutter SDK (`^1.2.0`, from pub.dev).
No other packages: the app uses only Flutter, `dart:io` and the SDK.

| Tab / screen | SDK calls |
| --- | --- |
| Onboarding (first launch without permission, or Account > Notifications & privacy) | `Pushee.requestPermission`, `Pushee.setConsentGiven` (the app inits with `consentRequired: true`) |
| Menu / product | `trackEvent('product_viewed', {product_id})`, `trackEvent('added_to_cart', {product_id, price})` |
| Cart | `trackEvent('order_placed', {order_id, total, items})`, `setTags({'orders_count': n})` |
| Account | `login(external_id, identityHash:)`, `setTags(loyalty_tier, favorite_drink, city)`, `trackEvent('store_selected', {store_id})` + `setTags({'store': id})`, `logout(removeTags:)`, `setPushEnabled` |
| Inbox | the SDK's drop-in `PusheeInbox` widget (read, swipe to delete, mark all read), unread badge from `Pushee.inbox.unreadCountListenable` |
| In-app messages | `PusheeInAppMessageHost` in `MaterialApp.builder`; `triggerEvent` on product view, add to cart and order; pause / resume, extra event and trigger buttons on the Status tab; click listener and `brewly://` deep link handler |
| Status | app key, subscriber id, push token present (derived: the SDK does not expose the token), permission, consent, last SDK error, last received / opened notification payload, SDK log |

Deep links: a push whose `launch_url` (or `data.deep_link`, which the inbox uses) is
`brewly://products/<id>` opens that product, `brewly://orders/latest` opens the
cart. The app passes `openLaunchUrl: false` and routes the link itself in
`Pushee.onNotificationOpened`; the `brewly` scheme is also registered with the
OS, so links from other apps work too.

iOS rich pushes (images, buttons, background `received`) use the
`NotificationService` extension target, a copy of the SDK's template.

## Prerequisites

- Flutter 3.32 or newer (Dart 3.8+). Built and checked with Flutter 3.47.
- Android: Android SDK (API 24+ device or emulator with Google Play services),
  a Firebase project.
- iOS: Xcode, iOS 15+, an Apple developer account for a real device (pushes do
  not arrive in the simulator from APNs).
- A Pushee project: [pushee.io](https://pushee.io).

## Install

```bash
cd mobile/flutter
flutter pub get
```

## Configure

1. **Pushee dashboard:** copy the project's public app key (`pk_...`). Add an
   Android app with id `io.pushee.demo.brewly` (FCM service account JSON) and an
   iOS app with bundle id `io.pushee.demo.brewly` (APNs auth key).
2. **Android:** in Firebase add an Android app `io.pushee.demo.brewly` and put
   its `google-services.json` in `android/app/` (git-ignored). The Google services
   Gradle plugin is applied only when the file exists, so the app builds without
   it, but then the SDK logs "Firebase is not configured" and gets no token.
3. **iOS:** open `ios/Runner.xcworkspace`, pick your team on the **Runner** and
   **NotificationService** targets. Both already have the entitlements the SDK
   README asks for: Push Notifications (Runner) and Keychain Sharing with the
   group `io.pushee.demo.brewly.shared` (both targets; also named in both
   `Info.plist` files as `PusheeKeychainAccessGroup`). Change the bundle ids if
   `io.pushee.demo.brewly` is not available to your team.
4. **Optional identity verification:** if the project has an identity secret,
   run a server demo's `webhooks` command and pass its endpoint (the app sends
   `POST {"external_id": "..."}` and reads `{"hash": "..."}`):
   `--dart-define=IDENTITY_HASH_URL=http://10.0.2.2:8787/identity-hash`
   (Android emulator; `http://localhost:8787/identity-hash` on the iOS
   simulator). Debug builds allow plain HTTP for this.

The app key is never committed. Without it the app still runs on the
placeholder `pk_demo_replace_me`; SDK calls then fail and the Status tab says why.

## Run

```bash
flutter run --dart-define=PUSHEE_APP_KEY=pk_your_app_key
```

Then, in the app: allow notifications and turn on the consent switch, sign in
as one of the demo users on the Account tab, and copy the subscriber id from the
Status tab. Send a push from a server demo or with curl:

```bash
curl -X POST https://pushee.io/api/v1/notifications \
  -H 'Authorization: Bearer sk_your_rest_key' \
  -H 'Content-Type: application/json' -H 'Accept: application/json' \
  -d '{"title":"Your flat white is ready","body":"Pick it up at Brewly Schanze.",
       "launch_url":"brewly://orders/latest",
       "data":{"deep_link":"brewly://orders/latest"},"inbox":true,
       "subscriber_ids":["<subscriber id>"]}'
```

Try the deep links without a push:

```bash
adb shell am start -a android.intent.action.VIEW -d "brewly://products/prod_cold_brew"
xcrun simctl openurl booted "brewly://orders/latest"
```

## Build checks

```bash
flutter analyze
flutter build apk --debug
flutter build ios --simulator --no-codesign
```

## Notes

- Consent: the SDK persists the consent choice but has no getter, so the Status
  tab shows "not changed this session" until you flip the switch (or the device
  registers, which needs consent).
- Badge increments on iOS need an App Group (`PusheeAppGroup`); this demo leaves
  it out to keep signing simple. See the SDK README.
- Live Activities are supported by the SDK but need a widget extension of your
  own; they are not part of this demo.
