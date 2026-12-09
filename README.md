# Pushee demos

One demo app per [Pushee](https://pushee.io) SDK, all in this repository and
all built around the same fictional coffee chain, **Brewly**, with dummy
users, products, segments, templates and campaigns
([`data/brewly.json`](data/brewly.json)). What each demo does is defined in
[`SPEC.md`](SPEC.md).

## Mobile

| Platform | Folder | SDK |
|----------|--------|-----|
| iOS (SwiftUI) | [`mobile/swift`](mobile/swift) | [pushee-swift](https://github.com/pusheedotio/pushee-swift) via SwiftPM |
| Android (Kotlin) | [`mobile/android`](mobile/android) | [pushee-android](https://github.com/pusheedotio/pushee-android) |
| Flutter | [`mobile/flutter`](mobile/flutter) | [`pushee`](https://pub.dev/packages/pushee) on pub.dev |
| React Native / Expo | [`mobile/react-native-expo`](mobile/react-native-expo) | [pushee-react-native](https://github.com/pusheedotio/pushee-react-native) |
| Capacitor | [`mobile/capacitor`](mobile/capacitor) | [pushee-capacitor](https://github.com/pusheedotio/pushee-capacitor) |
| Cordova | [`mobile/cordova`](mobile/cordova) | [pushee-cordova](https://github.com/pusheedotio/pushee-cordova) |
| .NET MAUI | [`mobile/maui`](mobile/maui) | [pushee-dotnet](https://github.com/pusheedotio/pushee-dotnet) |
| Unity | [`mobile/unity`](mobile/unity) | [pushee-unity](https://github.com/pusheedotio/pushee-unity) via UPM |

## Server

| Language | Folder | SDK |
|----------|--------|-----|
| Node.js | [`server/node`](server/node) | [pushee-node](https://github.com/pusheedotio/pushee-node) |
| Python | [`server/python`](server/python) | [pushee-python](https://github.com/pusheedotio/pushee-python) |
| Go | [`server/go`](server/go) | [pushee-go](https://github.com/pusheedotio/pushee-go) |
| PHP | [`server/php`](server/php) | [`pushee/pushee-php`](https://packagist.org/packages/pushee/pushee-php) |
| Laravel | [`server/laravel`](server/laravel) | [`pushee/laravel`](https://packagist.org/packages/pushee/laravel) |

## Getting started

1. Create a project in the Pushee dashboard and add your APNs / FCM credentials.
2. Some SDKs are not on their package registry yet (npm, Maven Central,
   NuGet). Fetch them once:

   ```sh
   ./scripts/fetch-sdks.sh
   ```

3. Seed the dummy data with any server demo (needs the project's REST key):

   ```sh
   cd server/node && PUSHEE_API_KEY=... node brewly.js seed
   ```

4. Run a mobile demo with the project's app key (`pk_...`), sign in as one of
   the dummy users and send it a push from the server demo:

   ```sh
   node brewly.js send-user user_1001
   ```

Every demo has its own README with prerequisites and run instructions.
