# Brewly: Pushee Android (Kotlin) demo

The Brewly coffee-chain demo built on the [Pushee Android SDK](https://github.com/pusheedotio/pushee-android) 1.2.0. It uses plain Android Views and one activity, and has no libraries besides the SDK.

| Screen | Pushee API used |
|--------|-----------------|
| Onboarding | `Pushee.requestPermission(activity)`, consent switch → `Pushee.setConsentGiven()` (the SDK starts with `consentRequired = true`) |
| Menu | opening a product → `trackEvent("product_viewed")`, "Add to cart" → `trackEvent("added_to_cart", product_id, price)` |
| Cart | "Place order" → `trackEvent("order_placed", order_id, total, items)` + `setTags(orders_count)` |
| Account | pick a dummy user → `login(external_id)` + `setTags(loyalty_tier, favorite_drink, city)`; store → `trackEvent("store_selected")` + `setTags(store)`; "Sign out" → `logout()` |
| Inbox | the SDK's drop-in `PusheeInboxView` (read, swipe to delete, mark all read, pull to refresh), unread badge from `inbox.addUnreadCountListener` |
| In-app messages | `inAppMessages`: `triggerEvent` on `product_viewed` / `order_placed` (plus a `happy_hour` button), `addTrigger("cart_items", n)` / `loyalty_tier`, `pause()` during onboarding, `onClick` listener |
| Status | subscriber id, FCM token yes/no, permission, consent, push enabled (`setPushEnabled`), in-app triggers, last SDK error, last notification payload |
| Deep links | `brewly://products/<id>` opens the product, `brewly://orders/latest` opens the cart (from a push launch URL, `data.deep_link`, an inbox message or an in-app button) |

## Prerequisites

- Android Studio (or a JDK 17+ and the Android SDK with platform 35)
- The SDK clone: run `scripts/fetch-sdks.sh` once from the repo root. It puts the SDK in `.sdks/pushee-android`
- For real pushes: a Pushee project with an Android app whose application id matches this app's (`io.brewly.demo` by default), and a Firebase project

## Install

The SDK is not on Maven Central yet, so `settings.gradle.kts` builds it from `../../.sdks/pushee-android` as a Gradle composite build (`includeBuild`). It substitutes `io.pushee:pushee-android` with the SDK's `:pushee` module. When `io.pushee:pushee-android:1.2.0` is published, delete the `includeBuild` block in `settings.gradle.kts`. The dependency in `app/build.gradle.kts` then resolves from `mavenCentral()` without any other change.

The SDK build only adds its Android module when it finds an Android SDK. If `ANDROID_HOME` is not set, `settings.gradle.kts` copies the `sdk.dir` line from this project's `local.properties` into `.sdks/pushee-android/local.properties`.

## Configure

`local.properties` (git-ignored; Android Studio creates it with `sdk.dir`):

```properties
sdk.dir=/Users/you/Library/Android/sdk
pushee.appKey=pk_your_public_app_key
# optional, must equal the Android app's application id in your Pushee project
pushee.applicationId=io.brewly.demo
```

Without `pushee.appKey` the app uses the placeholder `pk_demo_replace_me`. It still starts and shows the Brewly UI. SDK calls then fail, and the Status screen tells you why.

**Firebase:** copy your Firebase project's `google-services.json` to `app/google-services.json`. It is git-ignored and must never be committed. When the file is there, the build applies the `com.google.gms.google-services` plugin. Without it the app still builds and runs, but there is no FCM token, so no pushes arrive. Tags, events, in-app messages and the inbox still work. In the Pushee dashboard, upload the Firebase service account JSON for the Android app.

## Run

```bash
./gradlew :app:installDebug        # or Run in Android Studio
```

Using the app:

1. On the onboarding screen, tap "Allow notifications", turn on the consent switch, then tap "Continue". Until consent is given the SDK sends nothing.
2. In Account, sign in as one of the five Brewly members and pick a store.
3. Send a push from the dashboard (or a server demo) with the launch URL `brewly://products/prod_cold_brew`. Tapping it opens Cold Brew.
4. Try the deep links without a push:
   ```bash
   adb shell am start -a android.intent.action.VIEW -d "brewly://products/prod_flat_white"
   adb shell am start -a android.intent.action.VIEW -d "brewly://orders/latest"
   ```
5. In-app messages: in the dashboard, create one with an `event` condition such as `order_placed` or `happy_hour`, or a `trigger` condition such as `cart_items` or `loyalty_tier`. Then place an order, or use the buttons on the Status screen.

Identity verification is not wired in. To use it, compute the hash on a server (the server demos' `POST /identity-hash`) and pass it as `Pushee.login(externalId, identityHash)`.
