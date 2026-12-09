import Foundation

/// The dummy data, embedded from Resources/brewly.json (a copy of the repo's data/brewly.json).
struct Catalog: Decodable {
    struct Product: Decodable, Identifiable, Hashable {
        let id: String
        let name: String
        let price: Double
        let category: String
        let image: URL?
    }

    struct User: Decodable, Identifiable, Hashable {
        let externalId: String
        let name: String
        let email: String
        let tags: [String: String]
        var id: String { externalId }
    }

    struct Store: Decodable, Identifiable, Hashable {
        let id: String
        let name: String
        let city: String
    }

    struct App: Decodable {
        let name: String
        let tagline: String
        let currency: String
    }

    let app: App
    let users: [User]
    let products: [Product]
    let stores: [Store]

    static let shared: Catalog = {
        guard let url = Bundle.main.url(forResource: "brewly", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { fatalError("brewly.json missing from the bundle") }
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        do { return try decoder.decode(Catalog.self, from: data) } catch { fatalError("brewly.json: \(error)") }
    }()

    func product(id: String) -> Product? { products.first { $0.id == id } }

    func price(_ value: Double) -> String {
        value.formatted(.currency(code: app.currency))
    }
}

struct CartLine: Identifiable, Hashable {
    let product: Catalog.Product
    var quantity: Int
    var id: String { product.id }
}

struct PlacedOrder: Hashable {
    let id: String
    let lines: [CartLine]
    let total: Double
    let date: Date
}
