import Foundation
import Pushee

/// Values from Info.plist, filled from Config/Brewly.xcconfig (and Config/Local.xcconfig).
enum AppConfig {
    static let placeholderKey = "pk_demo_replace_me"

    static var appKey: String { string("PusheeAppKey") ?? "" }

    /// Why the SDK is not started, or nil when the key looks usable.
    static var keyProblem: String? {
        let key = appKey
        if key.isEmpty || key == placeholderKey {
            return "No app key: set PUSHEE_APP_KEY in Config/Local.xcconfig (it is still \(placeholderKey))."
        }
        if !key.hasPrefix("pk_") {
            return "PUSHEE_APP_KEY must be the public app key (pk_...), never a REST key."
        }
        return nil
    }

    /// App Group and Keychain group are only usable with a signing team (the extension shares them).
    static var hasTeam: Bool { !(string("BrewlyTeamID") ?? "").isEmpty }
    static var appGroup: String? { hasTeam ? string("BrewlyAppGroup") : nil }
    static var keychainGroup: String? { hasTeam ? string("BrewlyKeychainGroup") : nil }

    static var identityHashURL: URL? { string("BrewlyIdentityHashURL").flatMap(URL.init(string:)) }

    /// Creates and starts the SDK, or returns nil when no real key is configured.
    static func makePushee() -> Pushee? {
        guard keyProblem == nil else { return nil }
        return Pushee(appKey: appKey, options: PusheeOptions(
            appGroup: appGroup,
            keychainAccessGroup: keychainGroup,
            logLevel: .info,
            consentRequired: true   // nothing is sent until the onboarding consent toggle is on
        ))
    }

    private static func string(_ key: String) -> String? {
        guard let value = Bundle.main.object(forInfoDictionaryKey: key) as? String else { return nil }
        let trimmed = value.trimmingCharacters(in: .whitespaces)
        return trimmed.isEmpty ? nil : trimmed
    }
}

/// Stand-in for the app's own backend: asks the server demo for the identity hash of an external id.
/// The identity secret never ships in the app.
enum IdentityHashService {
    static func hash(for externalId: String) async -> String? {
        guard let url = AppConfig.identityHashURL else { return nil }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try? JSONSerialization.data(withJSONObject: ["external_id": externalId])
        guard let (data, _) = try? await URLSession.shared.data(for: request),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
        return json["hash"] as? String
    }
}
