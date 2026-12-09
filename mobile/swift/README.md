# Brewly for iOS (Swift / SwiftUI)

The Brewly demo app on the [Pushee Swift SDK](https://github.com/pusheedotio/pushee-swift) (SwiftPM, from `1.2.0`).
Screens and behaviour follow [`../../SPEC.md`](../../SPEC.md). The dummy data is embedded as
`Brewly/Resources/brewly.json`, a copy of `data/brewly.json`.

| Target | Links | Does |
| --- | --- | --- |
| `Brewly` (app) | `Pushee`, `PusheeLiveActivities` | all screens |
| `BrewlyNotificationService` | `PusheeNotificationService` | images, action buttons, badge, `received` for rich pushes |
| `BrewlyWidgets` | `PusheeLiveActivities` | the order Live Activity (lock screen + Dynamic Island) |

No other dependencies. You do not need XcodeGen: `Brewly.xcodeproj` is checked in.

## Prerequisites

- Xcode 15 or newer (built here with Xcode 26), iOS 17+ deployment target.
- For real pushes: a Pushee project with an iOS app (bundle id, APNs `.p8` key), an Apple Developer team and a
  real iPhone. The simulator runs the UI and the SDK calls, but it is not a reliable push target.

## Install

```bash
cd mobile/swift
open Brewly.xcodeproj      # Xcode resolves the Pushee package on its own
# or from the CLI:
xcodebuild -project Brewly.xcodeproj -scheme Brewly -resolvePackageDependencies
```

## Configure

All settings are in `Config/Brewly.xcconfig`. The committed values are placeholders (`pk_demo_replace_me`).
Put your own values in a git-ignored `Config/Local.xcconfig`, which overrides them:

```bash
cp Config/Local.xcconfig.example Config/Local.xcconfig
```

| Setting | Meaning |
| --- | --- |
| `PUSHEE_APP_KEY` | Public app key (`pk_...`) from the Pushee API keys page. Never a REST key (`sk_...`). |
| `BREWLY_BUNDLE_ID` | The bundle id registered in Pushee. The extensions use `<id>.NotificationService` and `<id>.Widgets`. |
| `DEVELOPMENT_TEAM` | Your Team ID. With it, the app and the extension share the App Group `group.<id>.pushee` and the Keychain group `<TeamID>.<id>.shared`. |
| `BREWLY_IDENTITY_HASH_URL` | Optional. The server demos' `webhooks` command serves `POST /identity-hash`. `//` starts a comment in an xcconfig, so write `http:/$()/localhost:8787/identity-hash`. |

The values reach the code through `Brewly/Info.plist` (`PusheeAppKey`, ...) and the extension's Info.plist.
If the key is still the placeholder, the app runs and shows the Brewly UI, but it does not start the SDK.
The Status tab and the Inbox say why.

## Run

Pick the `Brewly` scheme, then a simulator or your iPhone, and Run. From the CLI:

```bash
xcodebuild -project Brewly.xcodeproj -scheme Brewly \
  -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
```

## What each screen does

1. **Onboarding** (first launch, again from Status): the SDK is created with `consentRequired: true`. Until the
   **Privacy consent** toggle (`setConsentGiven`) is on, it sends nothing. **Allow notifications** calls
   `requestPermission()`. In-app messages are paused while the onboarding is visible.
2. **Menu**: opening a product sends `product_viewed {product_id}`. **Add to cart** sends
   `added_to_cart {product_id, price}`, sets the in-app trigger `cart_items` and fires the in-app event
   `added_to_cart`.
3. **Cart**: **Place order** sends `order_placed {order_id, total, items}` (with `value` = total). It also sets the
   tag `orders_count` (the user's count plus one) and starts the order Live Activity. The activity is entered
   with `pushee.liveActivities.enter(activityId: "order-<id>")`, so you can update or end it through the Pushee
   API.
4. **Account**: picking one of the 5 users calls `login(externalId:identityHash:)`, using the hash from
   `BREWLY_IDENTITY_HASH_URL` if that is set. It then sets the tags `loyalty_tier`, `favorite_drink` and `city`,
   and adds the same values as in-app triggers. The store picker sends `store_selected {store_id}` and sets the
   tag `store`. **Sign out** calls `logout()`.
5. **Inbox**: the SDK's `PusheeInboxView`, which has read and unread, swipe to delete and "Mark all read". The tab
   badge is `inbox.unreadCount`. Tapping a message with `data.deep_link` follows the link.
6. **In-app messages** (Status, In-app messages): the SDK shows messages from the dashboard on its own. This screen
   fires the event `brewly_demo`, sets and clears triggers, pauses and resumes messages, and lists button clicks
   (`onClick`).
7. **Status**: subscriber id, push token yes/no, permission, consent, signed-in user, last SDK error
   (`onError` and failed calls), the last notification payload (`onNotificationReceived` /
   `onNotificationOpened`), a log, and **Send queued requests now** (`flush()`).
8. **Deep links**: the `brewly` URL scheme is registered. When a push has `url: brewly://...`, the SDK opens that
   URL on tap and it comes back through `onOpenURL`:
   - `brewly://products/<id>` opens the product.
   - `brewly://orders/latest` opens the cart, which shows the latest order.

   Try it without a push: `xcrun simctl openurl booted brewly://products/prod_flat_white`.

### Live Activity

The type is `OrderActivityAttributes` (`Shared/`, compiled into the app and the widget). On iOS 17.2+,
`setupPushToStart(for:)` registers the push-to-start token. Activities that Pushee starts are then picked up
automatically. Payload examples:

- update `content-state`: `{"status": "Ready for pickup", "minutesLeft": 0}`
- start `attributes`: `{"orderId": "BRW-1042", "storeName": "Brewly Schanze"}`

## Not in this demo

- The SDK has no public getter for the APNs token. "Push token: yes/no" comes from `BrewlyAppDelegate`, a
  `PusheeAppDelegate` subclass that notes the `didRegisterForRemoteNotifications` callback.
- Without `DEVELOPMENT_TEAM`, no App Group or Keychain group is passed to the SDK. The app then works on its
  own, but the Notification Service Extension cannot share its state.
