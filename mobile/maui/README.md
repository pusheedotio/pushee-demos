# Brewly: .NET MAUI demo

The Brewly coffee app (see [`SPEC.md`](../../SPEC.md)) on [`Pushee.Maui`](https://github.com/pusheedotio/pushee-dotnet) 2.0.0, for Android (API 24+) and iOS. Plain C# pages, no XAML, no libraries beyond MAUI and the SDK.

> Compiled in CI for Android and the iOS simulator (`.github/workflows/ci.yml`); not yet run on a device.

## Prerequisites

- .NET 10 SDK (pinned in `global.json`) with the MAUI workload: `dotnet workload install maui`
- Android: Android SDK / emulator with Google Play services, and a Firebase project (`google-services.json`)
- iOS: a Mac with **Xcode 27.2** (the iOS 27 SDK the .NET 10.0.405 iOS workload builds against), an Apple developer account and an App ID with Push Notifications (simulators get no APNs token)
- A Pushee project with its public app key (`pk_...`), plus the FCM service account / APNs key uploaded in the dashboard

## Install

`Pushee.Maui` is not on NuGet yet, so the project references the SDK source:

```bash
# from the repo root
scripts/fetch-sdks.sh          # clones pushee-dotnet v2.0.0 into .sdks/
cd mobile/maui
dotnet restore
```

Once the package is published, delete the `ProjectReference` in `Brewly.csproj` and run `dotnet add package Pushee.Maui`.

## Configure

| What | Where |
|------|-------|
| `PUSHEE_APP_KEY` | build property `PusheeAppKey`, or the `PUSHEE_APP_KEY` environment variable at build time. Default: `pk_demo_replace_me` |
| Android Firebase | `Platforms/Android/google-services.json` (gitignored; included automatically when present) |
| iOS push | `Platforms/iOS/Entitlements.plist` (Debug, `aps-environment` development) and `Entitlements.Production.plist` (Release: ad-hoc, TestFlight, App Store, `production`), bundle id `io.pushee.demo.brewly` (change `ApplicationId` to yours) |

The key is written into the assembly metadata (`Brewly.csproj`) and read by `AppConfig.cs`. With the placeholder the app starts and shows the Brewly UI; SDK calls fail and the **Status** tab shows why.

## Run

```bash
export PUSHEE_APP_KEY=pk_...
dotnet build -t:Run -f net10.0-android
dotnet build -t:Run -f net10.0-ios      # on a Mac, device or simulator
```

Select Xcode 27.2 first (`sudo xcode-select -s /Applications/Xcode_27.2.app` or `DEVELOPER_DIR=...`): older versions stop the iOS build with "requires Xcode 27.2". For an ad-hoc build add `-c Release -p:CodesignKey="Apple Distribution: …" -p:CodesignProvision=<profile uuid>`; Release signs with `aps-environment` production, which a production APNs key needs.

## What maps to which SDK call

| Screen | Pushee.Maui |
|--------|-------------|
| Onboarding | `RequestPermissionAsync()`; consent toggle → `SetConsentGivenAsync(bool)` (options: `ConsentRequired = true`) |
| Menu / product | `TrackEventAsync("product_viewed", {product_id})`, `TrackEventAsync("added_to_cart", {product_id, price})` |
| Cart | `TrackEventAsync("order_placed", {order_id, total, items}, value: total)`, `SetTagsAsync({orders_count})` |
| Account | `LoginAsync(external_id)`, `SetTagsAsync({loyalty_tier, favorite_drink, city})`; store picker → `TrackEventAsync("store_selected", {store_id})` + `SetTagsAsync({store})`; sign out → `LogoutAsync(removeTags: …)` |
| Inbox | the SDK has **no inbox API**; the page lists pushes seen by `AddNotificationReceivedListener` / `AddNotificationOpenedListener` in this launch |
| In-app messages | **not supported** by Pushee.Maui 2.0.0 (README, "Not supported"); the Inbox tab says so |
| Status | `SubscriberId`, `IsConsentGiven`, `PusheeMaui.Initialization`, last `RequestPermissionAsync` result, last error, last payload. The push token itself is not exposed by the SDK |
| Deep links | `OpenLaunchUrl = false`; the opened listener reads `Notification.LaunchUrl` and routes `brewly://products/<id>` → product, `brewly://orders/latest` → cart (`DeepLinks.cs`) |

Not wired, because the SDK does not offer it: Live Activities (`EnterLiveActivityAsync` & co. always throw `UnsupportedPlatform`), iOS rich media / action buttons (needs a Notification Service Extension the SDK does not ship), Android big-picture images.

Identity verification is off in this demo: with it on, fetch the hash from the server demos' `POST /identity-hash` and pass it as `LoginAsync(externalId, identityHash)`, or set `IdentityHashProvider` in `MauiProgram.cs`.

## Try a deep link

Send a push with `"url": "brewly://products/prod_cold_brew"` (or `brewly://orders/latest`) from the dashboard or a server demo, then tap it.
