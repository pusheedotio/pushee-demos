# Brewly for Capacitor

The Brewly coffee-chain demo (see [`SPEC.md`](../../SPEC.md)) built with
[`@pushee/capacitor`](https://github.com/pusheedotio/pushee-capacitor) 1.3: plain HTML, CSS and
TypeScript, bundled with Vite, no UI framework.

| Screen | Pushee calls |
| --- | --- |
| Onboarding | `setConsentGiven()` (consent toggle), `requestPermission()` |
| Menu / product | `trackEvent('product_viewed', { product_id })`, `trackEvent('added_to_cart', { product_id, price }, price)` |
| Cart | `trackEvent('order_placed', { order_id, total, items }, total)`, `setTags({ orders_count })`, `inAppMessages.triggerEvent('order_placed')` |
| Account | `login(external_id, { identityHash })`, `setTags({ loyalty_tier, favorite_drink, city })`, store picker: `trackEvent('store_selected', { store_id })` + `setTags({ store })`, `logout({ removeTags })` |
| Inbox | `inbox.mount()` (the SDK's drop-in Message Center: read, delete, mark all read, paging), `inbox.addUnreadCountListener()` for the tab badge |
| In-app messages (Status screen) | `inAppMessages.addTrigger('loyalty_tier', …)` on sign-in, `triggerEvent('happy_hour')`, `pause()` / `resume()`, `clearTriggers()`, `addClickListener()` |
| Status | `getSubscriberId()`, permission, consent, last SDK error, last notification payload |
| Deep links | `addNotificationOpenedListener()` routes `notification.launchUrl` (`brewly://products/<id>`, `brewly://orders/latest`); in-app `deep_link` buttons are routed from the click listener |

The SDK has no getter for the push token or the permission, so the Status screen shows the result
of the last `requestPermission()` call and treats a subscriber id as "token reached Pushee". The
consent toggle reads `isConsentGiven()` after `init()`, so it shows the saved answer after a restart. The SDK runs in consent mode (`consentRequired: true`):
nothing is sent until the consent toggle is on.

## Prerequisites

- Node.js 20+ and npm
- Android: Android Studio (JDK 17+, Android SDK, API 24+ device or emulator)
- iOS: macOS with Xcode 16+ and a real iPhone (or an Apple-silicon simulator) for pushes
- A Pushee project with an Android app and/or an iOS app whose application id / bundle id is
  `io.pushee.demo.brewly` (or change `appId` in `capacitor.config.ts`), and its public app key `pk_...`
- The SDK checked out and built: `@pushee/capacitor` is not on npm yet, so it is linked from
  `../../.sdks/pushee-capacitor`. Run once from the repo root:

  ```bash
  scripts/fetch-sdks.sh
  ```

## Install

```bash
cd mobile/capacitor
npm install
npm run build          # type-check + Vite build into dist/
npx cap add android    # generates android/ (not committed)
npx cap add ios        # generates ios/ (not committed)
npx cap sync
```

The plugin's Android library depends on `io.pushee:pushee-android`, which is not on Maven Central
yet. After `npx cap add android`, append this to the generated `android/settings.gradle` so Gradle
builds it from the clone `scripts/fetch-sdks.sh` made:

```groovy
includeBuild('../../../.sdks/pushee-android') {
    dependencySubstitution {
        substitute module('io.pushee:pushee-android') using project(':pushee')
        substitute module('io.pushee:pushee-core') using project(':pushee-core')
    }
}
```

## Configure

1. **App key.** Put your public app key into [`src/config.ts`](src/config.ts) (`PUSHEE_APP_KEY`,
   placeholder `pk_demo_replace_me`). `capacitor.config.ts` imports the same constant into
   `plugins.Pushee.appKey`, so the native SDK starts before the web view. Run `npx cap sync` after
   changing it. Without a real key the app still starts; SDK calls fail and the Status screen says why.
2. **Android push credentials.** Add an Android app with id `io.pushee.demo.brewly` in the Firebase
   console, save its `google-services.json` to `android/app/`, and upload a Firebase service
   account JSON in the Pushee dashboard.
3. **iOS push credentials.** Upload an APNs key (`.p8`, key id, team id) in the Pushee dashboard. In
   Xcode (`npx cap open ios`) add the **Push Notifications** capability to the App target and forward
   the token in `ios/App/App/AppDelegate.swift`:

   ```swift
   func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
       NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
   }

   func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
       NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
   }
   ```

   For silent pushes also enable **Background Modes > Remote notifications** and forward
   `didReceiveRemoteNotification` to `PusheePlugin.didReceiveRemoteNotification` (see the SDK README).
   Images and buttons on iOS need a Notification Service Extension with the SDK's
   `PusheeNotificationService` product (SDK README, "Images and buttons on iOS").
4. **Identity verification (optional).** Set `IDENTITY_HASH_URL` in `src/config.ts` to a server
   demo's `POST /identity-hash` endpoint (for example `http://10.0.2.2:8787/identity-hash` from the
   Android emulator). Empty means `login()` without a hash.
5. **In-app messages (optional).** Create messages in the dashboard with an event trigger
   `happy_hour` or `order_placed`, or a trigger `loyalty_tier` = `gold`.

## Run

```bash
npm run android        # build, sync, open Android Studio; press Run
npm run ios            # build, sync, open Xcode; press Run
npm run dev            # the web build in a browser (Web Push; no events, listeners or in-app messages)
```

Then: onboarding (consent on, allow notifications), sign in as a customer on **Account**, and read
the subscriber id on **Status**. Send a push that opens a product:

```bash
curl -X POST https://pushee.io/api/v1/notifications \
  -H 'Authorization: Bearer sk_your_rest_key' \
  -H 'Content-Type: application/json' -H 'Accept: application/json' \
  -d '{"title":"New beans just landed","body":"Ethiopia Yirgacheffe","launch_url":"brewly://products/prod_beans_ethiopia","inbox":true,"subscriber_ids":["<subscriber id>"]}'
```

Tapping it opens the product (the app routes the launch URL itself, `openLaunchUrl: false`);
`brewly://orders/latest` opens the cart. With `"inbox": true` it also appears on the **Inbox** tab.

### Deep links from outside the app

Push and in-app links are routed in JavaScript, so no URL scheme registration is needed for them.
To open `brewly://` links from other apps too, register the scheme (Android intent filter, iOS
`CFBundleURLTypes`) and add the official `@capacitor/app` plugin with
`App.addListener('appUrlOpen', ({ url }) => openDeepLink(url))`; it is left out to keep the demo to
the Pushee SDK only.

## Files

- `src/main.ts`: all screens, the SDK calls and the deep-link router
- `src/config.ts`: app key and identity-hash URL
- `src/brewly.json`: copy of [`data/brewly.json`](../../data/brewly.json)
- `capacitor.config.ts`: app id and `plugins.Pushee`
- `public/pushee-sw.js`: Pushee service worker for the web build
- `vite.config.ts`: dedupes `@capacitor/core` (the linked SDK has its own dev copy)
