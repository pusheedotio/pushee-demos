import SwiftUI

struct MenuView: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        NavigationStack(path: $model.menuPath) {
            List {
                ForEach(categories, id: \.self) { category in
                    Section(category.capitalized) {
                        ForEach(model.catalog.products.filter { $0.category == category }) { product in
                            NavigationLink(value: product) {
                                HStack(spacing: 12) {
                                    ProductImage(url: product.image).frame(width: 56, height: 56)
                                    VStack(alignment: .leading) {
                                        Text(product.name)
                                        Text(model.catalog.price(product.price))
                                            .font(.subheadline)
                                            .foregroundStyle(.secondary)
                                    }
                                }
                            }
                        }
                    }
                }
            }
            .navigationTitle("Menu")
            .navigationDestination(for: Catalog.Product.self) { ProductDetailView(product: $0) }
        }
    }

    private var categories: [String] {
        var seen: [String] = []
        for product in model.catalog.products where !seen.contains(product.category) { seen.append(product.category) }
        return seen
    }
}

struct ProductDetailView: View {
    @EnvironmentObject private var model: AppModel
    let product: Catalog.Product
    @State private var added = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                ProductImage(url: product.image)
                    .frame(height: 260)
                    .frame(maxWidth: .infinity)
                Text(product.name).font(.title.bold())
                Text(model.catalog.price(product.price)).font(.title3).foregroundStyle(.secondary)
                Button {
                    Task {
                        await model.addToCart(product)
                        added = true
                    }
                } label: {
                    Label(added ? "Added" : "Add to cart", systemImage: added ? "checkmark" : "bag.badge.plus")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
            }
            .padding()
        }
        .navigationBarTitleDisplayMode(.inline)
        .task(id: product.id) { await model.viewed(product) }
    }
}

struct ProductImage: View {
    let url: URL?

    var body: some View {
        AsyncImage(url: url) { image in
            image.resizable().scaledToFill()
        } placeholder: {
            Rectangle().fill(.brown.opacity(0.15)).overlay(Image(systemName: "cup.and.saucer").foregroundStyle(.brown))
        }
        .clipShape(RoundedRectangle(cornerRadius: 10))
    }
}
