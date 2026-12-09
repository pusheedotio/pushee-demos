# Brewly: React Native / Expo demo

The Brewly coffee app built on [`@pushee/react-native-expo`](https://github.com/pusheedotio/pushee-react-native) (Expo module + config plugin). Same screens as every other mobile demo in this repo, see [`SPEC.md`](../../SPEC.md).

| Screen | Pushee API used |
| --- | --- |
| Onboarding / consent | `init({ consentRequired: true })`, `setConsentGiven()`, `isConsentGiven()`, `requestPermission()` |
| Menu / product | `trackEvent('product_viewed')`, `trackEvent('added_to_cart', { product_id, price })` |
| Cart | `trackEvent('order_placed', { order_id, total, items })`, `setTags({ orders_count })` |
| Account | `login(external_id)`, `setTags({ loyalty_tier, favorite_drink, city })`, `trackEvent('store_selected')`, `setTags({ store })`, `logout({ removeTags })` |
| Inbox | `<PusheeInbox />` (the SDK's Message Center), `useInboxUnreadCount()` for the tab badge |
| In-app | `<PusheeInAppMessageHost />` at the root, `inAppMessages.triggerEvent()`, `addTrigger()`, `clearTriggers()`, `setDeepLinkHandler()`, `addClickListener()` |
| Status | `getSubscriberId()`, `isConsentGiven()`, `flush()`, `SDK_VERSION`, last error, last payload from `addNotificationReceivedListener` / `addNotificationOpenedListener` |
| Deep links | Scheme `brewly`: `brewly://products/<id>` opens the product, `brewly://orders/latest` opens the cart. The SDK opens a tapped push's `url` with `Linking.openURL`; `App.tsx` routes it. |

Notes:

- `items` in `order_placed` is the item count: SDK event properties are flat (no arrays).
- The SDK does not expose the push token or a permission getter. The Status screen shows "token present" once the device has a subscriber id (it registers with a token), and the permission from the last `requestPermission()` answer.
- Sign-in uses no identity verification (`identityHashProvider` returns `null`). With verification on, fetch the hash from your backend (the server demos serve `POST :8787/identity-hash`) and pass it to `login(id, { identityHash })`.
- The Notification Service Extension (images, action buttons, badge) is added by the config plugin at prebuild. Live Activities are left out: they need a widget extension, which this demo does not ship.

## Prerequisites

- Node 20+ and npm.
- Xcode 26 + CocoaPods (iOS) and/or Android Studio with an emulator or device (Android).
- A Pushee project with an iOS and/or Android app whose bundle id / application id is `io.pushee.demo.brewly` (or change both in `app.json`), and its public app key (`pk_...`).
- The SDK checkout: it is not on npm yet, so from the repo root run

  ```bash
  ./scripts/fetch-sdks.sh
  ```

  It clones and builds `.sdks/pushee-react-native`; this app depends on it with `file:../../.sdks/pushee-react-native` (and `metro.config.js` watches that folder).

This is a **development build** app (`expo-dev-client`). It does not run in Expo Go.

## Install

```bash
cd mobile/react-native-expo
npm install
```

## Configure

1. **App key**: in `app.json` replace `extra.pusheeAppKey` (`pk_demo_replace_me`) with your key. Without it the app still runs; registration fails and the Status screen says why.
2. **iOS push**: upload an APNs key (.p8, key id, team id) in the Pushee dashboard and set your team in `app.json`: `"ios": { "appleTeamId": "ABCDE12345", ... }`.
3. **Android push**: download `google-services.json` for `io.pushee.demo.brewly` from Firebase into this folder (it is git-ignored) and add `"googleServicesFile": "./google-services.json"` under `expo.android` in `app.json`. Upload the Firebase service account JSON in the Pushee dashboard.

## Run

```bash
npx expo prebuild               # generates ios/ and android/ with the Pushee plugin applied
npx expo run:ios --device       # push needs a real iPhone or an Apple-silicon simulator
npx expo run:android --device
```

Then: switch on consent and allow notifications in onboarding, pick a user under Account, and send a push from the dashboard or a server demo. Try a deep link without a push:

```bash
xcrun simctl openurl booted brewly://products/prod_cold_brew
adb shell am start -a android.intent.action.VIEW -d brewly://orders/latest
```

Type check: `npm run typecheck`.
