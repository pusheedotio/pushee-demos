import SwiftUI

struct AccountView: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        NavigationStack {
            List {
                if let user = model.signedInUser {
                    Section("Signed in") {
                        LabeledContent("Name", value: user.name)
                        LabeledContent("External id", value: user.externalId)
                        LabeledContent("Tier", value: user.tags["loyalty_tier"] ?? "-")
                        LabeledContent("Favorite", value: user.tags["favorite_drink"] ?? "-")
                        LabeledContent("City", value: user.tags["city"] ?? "-")
                        LabeledContent("Orders", value: "\(model.ordersCount)")
                        Button("Sign out", role: .destructive) { Task { await model.signOut() } }
                    }
                } else {
                    Section {
                        ForEach(model.catalog.users) { user in
                            Button {
                                Task { await model.signIn(user) }
                            } label: {
                                VStack(alignment: .leading) {
                                    Text(user.name).foregroundStyle(.primary)
                                    Text("\(user.externalId) · \(user.tags["loyalty_tier"] ?? "") · \(user.tags["city"] ?? "")")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                            }
                        }
                    } header: {
                        Text("Sign in as")
                    } footer: {
                        Text("Calls login with the external id, then sets the loyalty_tier, favorite_drink and city tags.")
                    }
                }

                Section("Your store") {
                    ForEach(model.catalog.stores) { store in
                        Button {
                            Task { await model.select(store) }
                        } label: {
                            HStack {
                                VStack(alignment: .leading) {
                                    Text(store.name).foregroundStyle(.primary)
                                    Text(store.city).font(.caption).foregroundStyle(.secondary)
                                }
                                Spacer()
                                if model.store == store { Image(systemName: "checkmark") }
                            }
                        }
                    }
                }
            }
            .navigationTitle("Account")
        }
    }
}
