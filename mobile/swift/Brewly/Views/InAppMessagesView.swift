import Pushee
import SwiftUI

/// In-app messages are created in the dashboard and shown by the SDK on its own (session start, events,
/// triggers). This screen feeds it the local events and triggers the dashboard conditions can match.
struct InAppMessagesView: View {
    @EnvironmentObject private var model: AppModel
    @State private var paused = false
    @State private var triggers: [String: TagValue] = [:]

    var body: some View {
        List {
            if let iam = model.pushee?.inAppMessages {
                Section {
                    Button("Fire event \"brewly_demo\"") { iam.triggerEvent("brewly_demo") }
                    Button("Set trigger promo = happy_hour") {
                        iam.addTrigger("promo", "happy_hour")
                        triggers = iam.triggers
                    }
                    Button("Clear triggers", role: .destructive) {
                        iam.clearTriggers()
                        triggers = iam.triggers
                    }
                    Toggle("Pause in-app messages", isOn: $paused)
                        .onChange(of: paused) { _, value in value ? iam.pause() : iam.resume() }
                } footer: {
                    Text("The app also fires the events added_to_cart and order_placed and sets the triggers cart_items, loyalty_tier, favorite_drink and city. Create a message in the dashboard with one of them as its condition.")
                }

                Section("Current triggers") {
                    if triggers.isEmpty { Text("none").foregroundStyle(.secondary) }
                    ForEach(triggers.keys.sorted(), id: \.self) { key in
                        LabeledContent(key, value: "\(triggers[key].map { "\($0)" } ?? "")")
                    }
                }

                Section("Button clicks") {
                    if model.inAppClicks.isEmpty { Text("none yet").foregroundStyle(.secondary) }
                    ForEach(Array(model.inAppClicks.enumerated()), id: \.offset) { _, line in
                        Text(line).font(.caption.monospaced())
                    }
                }
            } else {
                NotConfiguredView()
            }
        }
        .navigationTitle("In-app messages")
        .onAppear {
            paused = model.pushee?.inAppMessages.isPaused ?? false
            triggers = model.pushee?.inAppMessages.triggers ?? [:]
        }
    }
}
