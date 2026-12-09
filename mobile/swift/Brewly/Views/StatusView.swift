import SwiftUI

struct StatusView: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        NavigationStack {
            List {
                Section("SDK") {
                    row("App key", AppConfig.keyProblem == nil ? "configured" : "missing")
                    row("Subscriber id", model.subscriberId ?? "not registered")
                    row("Push token", model.hasPushToken ? "yes" : "no")
                    row("Permission", model.permission.rawValue)
                    row("Consent", model.consentGiven ? "given" : "not given")
                    row("Signed in", model.signedInUser?.externalId ?? "no")
                }

                Section("Last SDK error") {
                    Text(model.lastError ?? "none")
                        .font(.footnote.monospaced())
                        .foregroundStyle(model.lastError == nil ? Color.secondary : Color.red)
                        .textSelection(.enabled)
                }

                Section("Last notification payload") {
                    Text(model.lastPayload ?? "none yet")
                        .font(.footnote.monospaced())
                        .textSelection(.enabled)
                }

                Section {
                    NavigationLink("In-app messages") { InAppMessagesView() }
                    Button("Show onboarding again") { model.showsOnboarding = true }
                    Button("Send queued requests now") { Task { await model.flush() } }
                        .disabled(model.pushee == nil)
                }

                Section("Log") {
                    if model.log.isEmpty { Text("nothing yet").foregroundStyle(.secondary) }
                    ForEach(Array(model.log.enumerated()), id: \.offset) { _, line in
                        Text(line).font(.caption.monospaced())
                    }
                }
            }
            .navigationTitle("Status")
            .refreshable { await model.refreshStatus() }
            .task { await model.refreshStatus() }
        }
    }

    private func row(_ title: String, _ value: String) -> some View {
        LabeledContent(title) {
            Text(value).font(.footnote.monospaced()).textSelection(.enabled)
        }
    }
}
