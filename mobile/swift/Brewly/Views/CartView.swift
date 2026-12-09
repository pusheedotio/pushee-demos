import SwiftUI

struct CartView: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        NavigationStack {
            List {
                if model.cart.isEmpty {
                    Text("Your cart is empty.").foregroundStyle(.secondary)
                } else {
                    Section {
                        ForEach(model.cart) { line in
                            HStack {
                                Text("\(line.quantity)×")
                                Text(line.product.name)
                                Spacer()
                                Text(model.catalog.price(line.product.price * Double(line.quantity)))
                            }
                            .swipeActions { Button("Remove", role: .destructive) { model.remove(line) } }
                        }
                        HStack {
                            Text("Total").bold()
                            Spacer()
                            Text(model.catalog.price(model.cartTotal)).bold()
                        }
                    }
                    Section {
                        Text("Pickup at \(model.store?.name ?? "any Brewly")")
                            .foregroundStyle(.secondary)
                        Button("Place order") { Task { await model.placeOrder() } }
                            .bold()
                    }
                }

                // brewly://orders/latest lands here.
                if let order = model.lastOrder {
                    Section("Latest order") {
                        LabeledContent("Order", value: order.id)
                        LabeledContent("Items", value: "\(order.lines.reduce(0) { $0 + $1.quantity })")
                        LabeledContent("Total", value: model.catalog.price(order.total))
                        LabeledContent("Placed", value: order.date.formatted(date: .omitted, time: .shortened))
                    }
                }
            }
            .navigationTitle("Cart")
        }
    }
}
