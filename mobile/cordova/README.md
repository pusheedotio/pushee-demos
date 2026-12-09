# Brewly for Cordova

The Brewly coffee-chain demo (see [`SPEC.md`](../../SPEC.md)) built with
[`cordova-plugin-pushee`](https://github.com/pusheedotio/pushee-cordova) 1.2.0, installed from its
git tag. Plain HTML, CSS and JavaScript, no build step, no UI framework.

| Screen | Pushee calls |
| --- | --- |
| Onboarding | `setConsentGiven()` (consent toggle), `requestPermission()` |
| Menu / product | `trackEvent('product_viewed', { product_id })`, `trackEvent('added_to_cart', { product_id, price }, price)` |
| Cart | `trackEvent('order_placed', { order_id, total, items }, total)`, `setTags({ orders_count })` |
| Account | `login(external_id, { identityHash })`, `setTags({ loyalty_tier, favorite_drink, city })`, store picker: `trackEvent('store_selected', { store_id })` + `setTags({ store })`, `logout({ removeTags })` |
| Inbox | see below |
| In-app messages | rendered by the SDK in the WebView; `inAppMessages.setDeepLinkHandler()` routes their deep links |
| Status | `getSubscriberId()`, `isConsentGiven()`, permission, last SDK error, last notification payload, `flush()` |
| Deep links | `addNotificationOpenedListener()` routes `notification.launchUrl` (`brewly://products/<id>`, `brewly://orders/latest`) |

### What the Cordova SDK does not have (v1.2.1)

- **Message Center (inbox):** no inbox API. The Inbox tab lists the pushes this device received
  (foreground) or opened, stored locally, with read, delete and mark all read. It is not synced with
  Pushee's server-side inbox.
- **Push token / permission getters:** none. The Status screen shows the result of the last
  `requestPermission()` and treats a subscriber id as "token reached Pushee".
- **Live Activities:** reject with `unsupported_platform` (not used).

The SDK runs in consent mode (`consentRequired: true`): nothing is sent until the consent toggle is on.

## Prerequisites

- Node.js 20+ and npm (the Cordova CLI 12+ comes as a dev dependency, run it with `npx cordova`)
- Android: Android Studio with the Android SDK, JDK 17, and a `gradle` on your PATH (cordova-android builds with it; e.g. `brew install gradle`)
- iOS: macOS with Xcode and CocoaPods (cordova-ios 7+), a real iPhone for pushes
- A Pushee project **without websites** (the WebView sends an `Origin` header that projects with
  Web Push sites refuse) with an Android app and/or iOS app whose id is `io.pushee.demo.brewly`
  (or change `id` in `config.xml`), and its public app key `pk_...`

## Install

```bash
cd mobile/cordova
npm install                     # Cordova CLI + cordova-plugin-pushee from git (#v1.2.1)
npx cordova platform add android   # generates platforms/ and plugins/ (not committed)
npx cordova platform add ios
```

`cordova platform add` installs the plugin listed under `cordova.plugins` in `package.json`. To add it
by hand: `npx cordova plugin add https://github.com/pusheedotio/pushee-cordova#v1.2.1`.

## Configure

1. **App key.** Put your public app key into [`www/js/config.js`](www/js/config.js) (`pusheeAppKey`,
   placeholder `pk_demo_replace_me`). Without a real key the app still starts; SDK calls fail and
   the Status screen says why.
2. **Android push credentials.** Add an Android app with id `io.pushee.demo.brewly` in the Firebase
   console, save its `google-services.json` next to `config.xml` (copied by a `<resource-file>`; the
   Android build needs it), and upload a Firebase service account JSON in the Pushee dashboard.
   The Auto Backup exclusion rules the SDK requires are already in `res/xml/` and `config.xml`.
3. **iOS push credentials.** Upload an APNs key (`.p8`, key id, team id) in the Pushee dashboard and
   enable Push Notifications for the App ID; the plugin adds the `aps-environment` entitlement.
   Open `platforms/ios/Brewly.xcworkspace` once to pick your signing team.
4. **Content-Security-Policy.** `www/index.html` already allows `connect-src https://pushee.io`.
5. **Identity verification (optional).** Set `identityHashUrl` in `www/js/config.js` to a server
   demo's `POST /identity-hash` endpoint and add its origin to `connect-src` in `www/index.html`.

## Run

```bash
npx cordova run android --device   # or --emulator
npx cordova run ios --device
npm run check                      # syntax check of www/js
```

Then: onboarding (consent on, allow notifications), sign in as a customer on **Account**, and read
the subscriber id on **Status**. Send a push that opens a product:

```bash
curl -X POST https://pushee.io/api/v1/notifications \
  -H 'Authorization: Bearer sk_your_rest_key' \
  -H 'Content-Type: application/json' -H 'Accept: application/json' \
  -d '{"title":"New beans just landed","body":"Ethiopia Yirgacheffe","launch_url":"brewly://products/prod_beans_ethiopia","subscriber_ids":["<subscriber id>"]}'
```

Tapping it opens the product (the app routes the launch URL itself, `openLaunchUrl: false`);
`brewly://orders/latest` opens the cart. Push deep links are routed in JavaScript, so no URL scheme
registration is needed; opening `brewly://` links from other apps would need a custom-URL-scheme
plugin, left out to keep the demo to the Pushee SDK only.

## Files

- `www/js/app.js`: all screens, the SDK calls and the deep-link router
- `www/js/config.js`: app key and identity-hash URL
- `www/js/brewly-data.js`: copy of [`data/brewly.json`](../../data/brewly.json) as `window.BREWLY_DATA`
- `config.xml`: app id, Firebase config, Auto Backup rules
- `res/xml/`: the Pushee Auto Backup exclusion rules
