# Brewly: Unity demo

The Brewly coffee app (see [`SPEC.md`](../../SPEC.md)) on the [Pushee Unity SDK](https://github.com/pusheedotio/pushee-unity) 1.1.0, for Android and iOS. The UI is drawn in code with IMGUI and started by a `[RuntimeInitializeOnLoadMethod]` bootstrap, so there is no hand-made scene and no UI package.

> **Not compiled yet.** This project was written against the SDK sources without a Unity installation. Open it once and check the Console.

## Prerequisites

- Unity 2022.3 LTS (2021.3 LTS or newer works; `ProjectSettings/ProjectVersion.txt` says 2022.3.50f1, the Hub offers to switch) with the Android and/or iOS build modules
- Android: a Firebase project, [EDM4U](https://github.com/googlesamples/unity-jar-resolver) and **Firebase App (Core)** from the Firebase Unity SDK. Do **not** install Firebase Messaging (only one `FirebaseMessagingService` receives pushes)
- iOS: Xcode, an Apple developer account, an App ID with Push Notifications
- A Pushee project with its public app key (`pk_...`), plus the FCM service account / APNs key uploaded in the dashboard

## Install

Open the `mobile/unity` folder in Unity Hub. The SDK comes from the UPM git URL in `Packages/manifest.json`:

```json
"com.pushee.sdk": "https://github.com/pusheedotio/pushee-unity.git#v1.1.0"
```

On first open, `Assets/Editor/BrewlySceneSetup.cs`:

- creates an empty `Assets/Scenes/Main.unity` and puts it in Build Settings (a player build needs one scene; the demo itself is spawned by `BrewlyApp.Bootstrap`),
- sets product name `Brewly`, bundle id `io.pushee.demo.brewly` (change it to yours) and Android minimum API level 24 (the Pushee plugin needs it).

Unity creates `Library/`, the rest of `ProjectSettings/` and `Packages/packages-lock.json` on first open (`Library/` is gitignored). The `.meta` files under `Assets/` are committed with fixed GUIDs, like Unity would.

### Android Firebase

1. Put `google-services.json` anywhere under `Assets/` (gitignored).
2. Import Firebase App (Core), then *Assets › External Dependency Manager › Android Resolver › Resolve* (the Pushee package's `Editor/PusheeDependencies.xml` declares `firebase-messaging`).
3. Optional, from the SDK README: exclude `pushee_secure.xml` from backups with a custom main manifest.

iOS needs nothing extra: the package's build postprocessor adds the Push Notifications capability and the `remote-notification` background mode.

## Configure

| What | Where |
|------|-------|
| `PUSHEE_APP_KEY` | `Assets/Resources/PusheeConfig.txt` (one line, ships in the build; keep a real key out of git). In the Editor the `PUSHEE_APP_KEY` environment variable wins. Default: `pk_demo_replace_me` |

With the placeholder the app starts and shows the Brewly UI; SDK calls fail and the **Status** tab shows why. In the Editor the SDK never registers (no push token), so login, tags and events wait in its queue; build to a device to see them arrive.

## Run

- Editor: press Play (any scene; the bootstrap adds the app).
- Device: *File › Build Settings*, pick Android or iOS, *Build And Run*.

## What maps to which SDK call

| Screen | Pushee Unity |
|--------|--------------|
| Onboarding | `PusheeUnity.RequestPermission()`; consent toggle → `PusheeUnity.SetConsentGiven(bool)` (options: `ConsentRequired = true`) |
| Menu / product | `PusheeUnity.TrackEvent("product_viewed", {product_id})`, `TrackEvent("added_to_cart", {product_id, price})` |
| Cart | `TrackEvent("order_placed", {order_id, total, items}, total)`, `SetTags({orders_count})` |
| Account | `PusheeUnity.Login(external_id)`, `SetTags({loyalty_tier, favorite_drink, city})`; store buttons → `TrackEvent("store_selected", {store_id})` + `SetTags({store})`; sign out → `PusheeUnity.Logout(tags)` |
| Inbox | the SDK has **no inbox API**; the tab lists pushes seen by `AddNotificationReceivedListener` / `AddNotificationOpenedListener` in this launch |
| In-app messages | **not supported** by the Unity SDK 1.1.0; the Inbox tab says so |
| Status | `PusheeUnity.SubscriberId`, `Client.IsConsentGiven`, the `Initialize` task, last `RequestPermission` result, last error, last payload. The push token itself is not exposed by the SDK |
| Deep links | `OpenLaunchUrl = false`; the opened listener reads `Notification.LaunchUrl` and routes `brewly://products/<id>` → product, `brewly://orders/latest` → cart |

Not wired, because the SDK does not offer it: Live Activities (always `UnsupportedPlatform`), rich images (iOS would need a Notification Service Extension), `received` events for background pushes.

Identity verification is off in this demo: with it on, fetch the hash from the server demos' `POST /identity-hash` and pass it as `PusheeUnity.Login(externalId, identityHash)`, or set `IdentityHashProvider` in `BrewlyApp.Awake`.

## Try a deep link

Send a push with `"url": "brewly://products/prod_cold_brew"` (or `brewly://orders/latest`) to the device, then tap it.
