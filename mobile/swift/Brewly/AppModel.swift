import ActivityKit
import Pushee
import SwiftUI

@MainActor
final class AppModel: ObservableObject {
    enum Tab: Hashable { case menu, cart, inbox, account, status }

    let pushee: Pushee?
    let catalog = Catalog.shared

    // Navigation
    @Published var tab: Tab = .menu
    @Published var menuPath: [Catalog.Product] = []
    @Published var showsOnboarding: Bool

    // Shop
    @Published var cart: [CartLine] = []
    @Published var lastOrder: PlacedOrder?
    @Published var signedInUser: Catalog.User?
    @Published var store: Catalog.Store?
    @Published var ordersCount = 0

    // Status / debug
    @Published var subscriberId: String?
    @Published var permission: PusheePermissionStatus = .notDetermined
    @Published var consentGiven = false
    @Published var hasPushToken = false
    @Published var lastError: String?
    @Published var lastPayload: String?
    @Published var log: [String] = []
    @Published var inAppClicks: [String] = []

    private var subscriptions: [PusheeSubscription] = []

    init(pushee: Pushee?) {
        self.pushee = pushee
        showsOnboarding = !UserDefaults.standard.bool(forKey: "onboarded")
        lastError = AppConfig.keyProblem
        guard let pushee else { return }

        pushee.identityHashProvider = { externalId in await IdentityHashService.hash(for: externalId) }

        subscriptions.append(pushee.onNotificationReceived { [weak self] notification in
            Task { @MainActor in self?.recordPayload("received", notification) }
        })
        subscriptions.append(pushee.onNotificationOpened { [weak self] open in
            // The SDK already opens `pushee.url` (brewly://...), which comes back through onOpenURL.
            Task { @MainActor in self?.recordPayload("opened (action: \(open.actionId ?? "tap"))", open.notification) }
        })
        subscriptions.append(pushee.onError { [weak self] error in
            Task { @MainActor in self?.lastError = "\(error)" }
        })
        subscriptions.append(pushee.inAppMessages.onClick { [weak self] click in
            Task { @MainActor in self?.inAppClicks.insert("\(click.messageId) / \(click.buttonId): \(click.action)", at: 0) }
        })

        // Live Activities that Pushee starts with a push (iOS 17.2+) are registered automatically.
        if #available(iOS 17.2, *) {
            pushee.liveActivities.setupPushToStart(for: OrderActivityAttributes.self)
        } else {
            pushee.liveActivities.observeActivities(for: OrderActivityAttributes.self)
        }

        NotificationCenter.default.addObserver(forName: BrewlyAppDelegate.tokenChanged, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in await self?.refreshStatus() }
        }
    }

    // MARK: Onboarding / consent

    func setConsent(_ given: Bool) async {
        guard let pushee = requireSDK("consent") else { return }
        await pushee.setConsentGiven(given)
        append("consent \(given ? "given" : "revoked")")
        await refreshStatus()
    }

    func requestPermission() async {
        guard let pushee = requireSDK("permission") else { return }
        await run("permission") {
            let granted = try await pushee.requestPermission()
            self.append("permission granted: \(granted)")
        }
        await refreshStatus()
    }

    func finishOnboarding() {
        UserDefaults.standard.set(true, forKey: "onboarded")
        showsOnboarding = false
    }

    // MARK: Menu and cart

    func viewed(_ product: Catalog.Product) async {
        await track("product_viewed", ["product_id": .string(product.id)])
    }

    func addToCart(_ product: Catalog.Product) async {
        if let index = cart.firstIndex(where: { $0.product.id == product.id }) {
            cart[index].quantity += 1
        } else {
            cart.append(CartLine(product: product, quantity: 1))
        }
        await track("added_to_cart", ["product_id": .string(product.id), "price": .double(product.price)])
        pushee?.inAppMessages.addTrigger("cart_items", .int(cartCount))
        pushee?.inAppMessages.triggerEvent("added_to_cart")
    }

    func remove(_ line: CartLine) {
        cart.removeAll { $0.id == line.id }
    }

    var cartCount: Int { cart.reduce(0) { $0 + $1.quantity } }
    var cartTotal: Double { cart.reduce(0) { $0 + $1.product.price * Double($1.quantity) } }

    func placeOrder() async {
        guard !cart.isEmpty else { return }
        let order = PlacedOrder(
            id: "BRW-\(Int.random(in: 1000...9999))", lines: cart, total: (cartTotal * 100).rounded() / 100, date: Date()
        )
        lastOrder = order
        cart = []
        await track("order_placed", [
            "order_id": .string(order.id),
            "total": .double(order.total),
            "items": .int(order.lines.reduce(0) { $0 + $1.quantity }),
        ], value: order.total)
        ordersCount += 1
        if let pushee {
            await run("orders_count tag") { _ = try await pushee.setTags(["orders_count": .int(self.ordersCount)]) }
            pushee.inAppMessages.addTrigger("cart_items", 0)
            pushee.inAppMessages.triggerEvent("order_placed")
        }
        startLiveActivity(for: order)
    }

    private func startLiveActivity(for order: PlacedOrder) {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else {
            append("Live Activities are off for Brewly")
            return
        }
        do {
            let activity = try Activity.request(
                attributes: OrderActivityAttributes(orderId: order.id, storeName: store?.name ?? "Brewly", pushee: nil),
                content: .init(state: .init(status: "Order received", minutesLeft: 5), staleDate: nil),
                pushType: .token
            )
            // Your own activity id: update or end it through the Pushee API with "order-<id>".
            pushee?.liveActivities.enter(activityId: "order-\(order.id)", activity: activity)
            append("Live Activity started: order-\(order.id)")
        } catch {
            append("Live Activity not started: \(error.localizedDescription)")
        }
    }

    // MARK: Account

    func signIn(_ user: Catalog.User) async {
        guard let pushee = requireSDK("login") else { return }
        signedInUser = user
        ordersCount = Int(user.tags["orders_count"] ?? "") ?? 0
        await run("login") {
            let hash = await IdentityHashService.hash(for: user.externalId)
            let result = try await pushee.login(externalId: user.externalId, identityHash: hash)
            self.append("signed in as \(result.externalId ?? "-"), verified: \(result.identityVerified)")
        }
        let tags: [String: TagValue] = [
            "loyalty_tier": .string(user.tags["loyalty_tier"] ?? ""),
            "favorite_drink": .string(user.tags["favorite_drink"] ?? ""),
            "city": .string(user.tags["city"] ?? ""),
        ]
        await run("tags") { _ = try await pushee.setTags(tags) }
        pushee.inAppMessages.addTriggers(tags)
        await refreshStatus()
    }

    func signOut() async {
        guard let pushee = requireSDK("logout") else { return }
        signedInUser = nil
        await run("logout") {
            _ = try await pushee.logout()
            self.append("signed out")
        }
        pushee.inAppMessages.clearTriggers()
        await refreshStatus()
    }

    func select(_ store: Catalog.Store) async {
        self.store = store
        await track("store_selected", ["store_id": .string(store.id)])
        if let pushee {
            await run("store tag") { _ = try await pushee.setTags(["store": .string(store.id)]) }
        }
    }

    // MARK: Deep links

    /// brewly://products/<id> opens the product, brewly://orders/latest opens the cart.
    func handle(url: URL) {
        guard url.scheme == "brewly" else { return }
        append("deep link \(url.absoluteString)")
        let path = url.pathComponents.filter { $0 != "/" }
        switch url.host {
        case "products":
            guard let id = path.first, let product = catalog.product(id: id) else { return }
            tab = .menu
            menuPath = [product]
        case "orders":
            tab = .cart
        default:
            break
        }
    }

    // MARK: Status

    func refreshStatus() async {
        hasPushToken = BrewlyAppDelegate.hasPushToken
        if let tokenError = BrewlyAppDelegate.tokenError { lastError = "APNs: \(tokenError)" }
        guard let pushee else { return }
        subscriberId = await pushee.subscriberId
        permission = await pushee.permissionStatus()
        consentGiven = await pushee.consentGiven
    }

    func flush() async {
        await pushee?.flush()
        await refreshStatus()
    }

    // MARK: Helpers

    private func track(_ name: String, _ properties: [String: PusheeEventProperty], value: Double? = nil) async {
        guard let pushee else {
            append("\(name) (not sent: SDK not configured)")
            return
        }
        await run(name) {
            try await pushee.trackEvent(name: name, properties: properties, value: value)
            self.append("event \(name)")
        }
    }

    private func requireSDK(_ action: String) -> Pushee? {
        if pushee == nil {
            lastError = AppConfig.keyProblem
            append("\(action) skipped: SDK not configured")
        }
        return pushee
    }

    private func run(_ label: String, _ work: () async throws -> Void) async {
        do {
            try await work()
        } catch PusheeError.queued(let reason) {
            append("\(label) queued (\(reason)); the SDK sends it later by itself")
        } catch {
            lastError = "\(label): \(error)"
            append("\(label) failed: \(error)")
        }
    }

    private func recordPayload(_ kind: String, _ notification: PusheeNotification) {
        var lines = ["\(kind) at \(Date().formatted(date: .omitted, time: .standard))"]
        lines.append("id: \(notification.id ?? "-")")
        lines.append("title: \(notification.title ?? "-")")
        lines.append("body: \(notification.body ?? "-")")
        if let url = notification.launchURL { lines.append("url: \(url.absoluteString)") }
        if let image = notification.imageURL { lines.append("image: \(image.absoluteString)") }
        if !notification.actions.isEmpty { lines.append("actions: \(notification.actions.map(\.id).joined(separator: ", "))") }
        if !notification.data.isEmpty {
            lines.append("data: " + notification.data.sorted { $0.key < $1.key }.map { "\($0.key)=\($0.value)" }.joined(separator: ", "))
        }
        if notification.isSilent { lines.append("silent: true") }
        lastPayload = lines.joined(separator: "\n")
        append("push \(kind)")
    }

    func append(_ line: String) {
        log.insert("\(Date().formatted(date: .omitted, time: .standard))  \(line)", at: 0)
        if log.count > 50 { log.removeLast() }
    }
}
