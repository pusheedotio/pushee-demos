package io.brewly.demo

import android.app.Activity
import android.content.Intent
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Switch
import android.widget.TextView
import android.widget.Toast
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import io.pushee.android.Pushee
import io.pushee.android.PusheeInboxView
import io.pushee.core.PusheeSubscription

/**
 * The whole Brewly demo in one activity with plain Views: onboarding, menu, cart, inbox, account
 * and status. Every Pushee call goes through [report], which keeps the last error for the status screen.
 */
class MainActivity : Activity() {
    private val prefs by lazy { getSharedPreferences("brewly", MODE_PRIVATE) }
    private lateinit var content: FrameLayout
    private lateinit var tabs: LinearLayout
    private lateinit var inboxTab: Button
    private val inboxView by lazy {
        PusheeInboxView(this).apply { setOnMessageClickListener { m -> m.deepLink?.let(::route) } }
    }
    private var unreadSubscription: PusheeSubscription? = null
    private var inAppClickSubscription: PusheeSubscription? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        content = FrameLayout(this)
        tabs = LinearLayout(this)
        listOf("Menu" to ::showMenu, "Cart" to ::showCart, "Inbox" to ::showInbox, "Account" to ::showAccount, "Status" to ::showStatus)
            .forEach { (label, open) ->
                val tab = Button(this).apply { text = label; textSize = 12f; setOnClickListener { open() } }
                if (label == "Inbox") inboxTab = tab
                tabs.addView(tab, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            }
        setContentView(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(content, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
            addView(tabs)
            // Android 15 draws apps edge to edge: keep the screens clear of the status and navigation bars.
            setOnApplyWindowInsetsListener { view, insets ->
                @Suppress("DEPRECATION")
                view.setPadding(insets.systemWindowInsetLeft, insets.systemWindowInsetTop, insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
                insets
            }
        })

        // The SDK keeps the signed-in external_id across restarts; the demo remembers which member that was.
        if (Brewly.user == null) {
            Brewly.user = Brewly.users.firstOrNull { it.externalId == prefs.getString("user", null) }
        }

        // Unread badge on the Inbox tab, kept current by the SDK while the listener is attached.
        unreadSubscription = Pushee.inbox.addUnreadCountListener { count ->
            inboxTab.text = if (count > 0) "Inbox ($count)" else "Inbox"
        }
        inAppClickSubscription = Pushee.inAppMessages.onClick { click ->
            Brewly.lastPayload = "in-app click: message=${click.messageId} button=${click.buttonId} action=${click.action}"
        }

        if (prefs.getBoolean("onboarded", false)) showMenu() else showOnboarding()
        Brewly.deepLinkHandler = ::route
        Brewly.pendingDeepLink?.let { Brewly.pendingDeepLink = null; route(it) }
        handleViewIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        // A plain Activity (not ComponentActivity) reports background push taps itself.
        Pushee.handleIntent(intent)
        handleViewIntent(intent)
    }

    override fun onDestroy() {
        unreadSubscription?.remove()
        inAppClickSubscription?.remove()
        if (Brewly.deepLinkHandler == ::route) Brewly.deepLinkHandler = null
        super.onDestroy()
    }

    private fun handleViewIntent(intent: Intent?) {
        if (intent?.action == Intent.ACTION_VIEW) intent.data?.toString()?.let(::route)
    }

    /** brewly://products/<id> opens that product, brewly://orders/latest the cart. */
    private fun route(url: String) {
        val uri = Uri.parse(url)
        if (uri.scheme != "brewly") return
        if (!prefs.getBoolean("onboarded", false)) return toast("Finish the onboarding first")
        when (uri.host) {
            "products" -> Brewly.products.firstOrNull { it.id == uri.lastPathSegment }?.let(::showProduct) ?: showMenu()
            "orders" -> showCart()
        }
    }

    // ---- 1. Onboarding / consent ----

    private fun showOnboarding() {
        tabs.visibility = View.GONE
        Pushee.inAppMessages.pause() // no in-app messages over the onboarding
        val result = text("")
        screen(
            "Welcome to Brewly",
            text("Fresh coffee, brought back to you.\n\nWe send a push when your order is ready, when new beans land and for happy hour. You can turn this off at any time."),
            button("Allow notifications") {
                Pushee.requestPermission(this).report("requestPermission") { granted ->
                    result.text = if (granted) "Notifications allowed." else "Notifications not allowed (you can change this in system settings)."
                }
            },
            result,
            consentSwitch(),
            button("Continue") {
                prefs.edit().putBoolean("onboarded", true).apply()
                tabs.visibility = View.VISIBLE
                Pushee.inAppMessages.resume()
                showMenu()
            },
        )
    }

    private fun consentSwitch() = Switch(this).apply {
        text = "Share my device and activity with Brewly (privacy consent)"
        isChecked = prefs.getBoolean("consent", false)
        setOnCheckedChangeListener { _, on ->
            prefs.edit().putBoolean("consent", on).apply()
            Pushee.setConsentGiven(on)
        }
    }

    // ---- 2. Menu ----

    private fun showMenu() {
        screen("Menu", *Brewly.products.map { p ->
            button("${p.name}  ·  ${Brewly.euro(p.price)}") { showProduct(p) }
        }.toTypedArray())
    }

    private fun showProduct(p: Product) {
        Pushee.trackEvent("product_viewed", mapOf("product_id" to p.id)).report("product_viewed")
        Pushee.inAppMessages.triggerEvent("product_viewed")
        screen(
            p.name,
            text("${p.category}  ·  ${Brewly.euro(p.price)}"),
            button("Add to cart") {
                Brewly.cart += p
                Pushee.trackEvent("added_to_cart", mapOf("product_id" to p.id, "price" to p.price)).report("added_to_cart")
                Pushee.inAppMessages.addTrigger("cart_items", Brewly.cart.size)
                toast("${p.name} added")
            },
            button("Back to menu") { showMenu() },
        )
    }

    // ---- 3. Cart / checkout ----

    private fun showCart() {
        val total = Brewly.cart.sumOf { it.price }
        val lines = Brewly.cart.groupBy { it.id }.values.joinToString("\n") { "${it.size} × ${it[0].name}  ${Brewly.euro(it.sumOf { p -> p.price })}" }
        screen(
            "Cart",
            text(if (Brewly.cart.isEmpty()) "Your cart is empty." else "$lines\n\nTotal ${Brewly.euro(total)}"),
            button("Place order") {
                if (Brewly.cart.isEmpty()) return@button toast("Add something first")
                val orderId = "ord_${System.currentTimeMillis()}"
                Pushee.trackEvent(
                    "order_placed",
                    mapOf("order_id" to orderId, "total" to total, "items" to Brewly.cart.size),
                    total,
                ).report("order_placed")
                Brewly.ordersCount += 1
                Pushee.setTags(mapOf("orders_count" to Brewly.ordersCount)).report("setTags orders_count")
                Pushee.inAppMessages.triggerEvent("order_placed")
                Pushee.inAppMessages.addTrigger("cart_items", 0)
                Brewly.cart.clear()
                Brewly.lastOrderId = orderId
                showCart()
            },
            text(Brewly.lastOrderId?.let { "Last order: $it (orders_count = ${Brewly.ordersCount})" } ?: ""),
        )
    }

    // ---- 4. Account ----

    private fun showAccount() {
        val user = Brewly.user
        val views = ArrayList<View>()
        views += text(user?.let { "Signed in as ${it.name} (${it.externalId})" } ?: "Not signed in. Pick a Brewly member:")
        if (user == null) {
            Brewly.users.forEach { u -> views += button("${u.name} · ${u.tags["loyalty_tier"]} · ${u.tags["city"]}") { signIn(u) } }
        } else {
            views += button("Sign out") {
                Pushee.logout(removeTags = listOf("loyalty_tier", "favorite_drink", "city", "store", "orders_count")).report("logout")
                Brewly.user = null
                Brewly.store = null
                prefs.edit().remove("user").apply()
                showAccount()
            }
        }
        views += text("\nYour store: ${Brewly.store?.name ?: "none"}")
        Brewly.stores.forEach { s ->
            views += button("${s.name} (${s.city})") {
                Brewly.store = s
                Pushee.trackEvent("store_selected", mapOf("store_id" to s.id)).report("store_selected")
                Pushee.setTags(mapOf("store" to s.id)).report("setTags store")
                showAccount()
            }
        }
        screen("Account", *views.toTypedArray())
    }

    private fun signIn(u: User) {
        Brewly.user = u
        prefs.edit().putString("user", u.externalId).apply()
        Brewly.ordersCount = u.tags["orders_count"]?.toIntOrNull() ?: 0
        // Projects with identity verification also pass identityHash (computed on your server).
        Pushee.login(u.externalId).report("login")
        Pushee.setTags(u.tags.filterKeys { it in setOf("loyalty_tier", "favorite_drink", "city") }).report("setTags")
        showAccount()
    }

    // ---- 5. Inbox (the SDK's drop-in Message Center) ----

    private fun showInbox() {
        (inboxView.parent as? ViewGroup)?.removeView(inboxView)
        content.removeAllViews()
        content.addView(inboxView)
        inboxView.refresh()
    }

    // ---- 6 + 7. Status / debug, with the in-app message controls ----

    @Suppress("DEPRECATION") // FirebaseMessaging.token: still the documented way to read the token
    private fun showStatus() {
        val token = text("FCM token: checking…")
        if (FirebaseApp.getApps(this).isEmpty()) {
            token.text = "FCM token: no (Firebase not configured: add app/google-services.json)"
        } else {
            FirebaseMessaging.getInstance().token.addOnCompleteListener { t ->
                token.text = "FCM token: " + if (t.isSuccessful && !t.result.isNullOrEmpty()) "yes" else "no (${t.exception?.message})"
            }
        }
        val key = BuildConfig.PUSHEE_APP_KEY
        val iam = Pushee.inAppMessages
        screen(
            "Status",
            text(
                listOf(
                    "SDK ${Pushee.version}, app id $packageName",
                    "App key: " + if (key == "pk_demo_replace_me") "placeholder (set pushee.appKey in local.properties)" else key.take(8) + "…",
                    "Subscriber id: ${Pushee.subscriberId ?: "not registered yet"}",
                    "Notification permission: ${if (Pushee.notificationsPermitted()) "granted" else "not granted"}",
                    "Privacy consent: ${if (prefs.getBoolean("consent", false)) "given" else "not given (the SDK sends nothing)"}",
                    "Push enabled (in-app opt-out): ${Pushee.pushEnabled}",
                    "Signed in: ${Brewly.user?.externalId ?: "no"}",
                    "In-app triggers: ${iam.triggers}, paused: ${iam.isPaused}",
                    "Last SDK error: ${Brewly.lastError ?: "none"}",
                    "Last notification: ${Brewly.lastPayload ?: "none"}",
                ).joinToString("\n\n"),
            ),
            token,
            button("Refresh") { showStatus() },
            consentSwitch(),
            button("Turn pushes ${if (Pushee.pushEnabled) "off" else "on"}") {
                Pushee.setPushEnabled(!Pushee.pushEnabled)
                showStatus()
            },
            text("\nIn-app messages (create them in the dashboard with these conditions):"),
            button("Event: happy_hour") { iam.triggerEvent("happy_hour") },
            button("Trigger: loyalty_tier = ${Brewly.user?.tags?.get("loyalty_tier") ?: "gold"}") {
                iam.addTrigger("loyalty_tier", Brewly.user?.tags?.get("loyalty_tier") ?: "gold")
                showStatus()
            },
            button("Clear triggers") { iam.clearTriggers(); showStatus() },
            button(if (iam.isPaused) "Resume in-app messages" else "Pause in-app messages") {
                if (iam.isPaused) iam.resume() else iam.pause()
                showStatus()
            },
        )
    }

    // ---- tiny view helpers ----

    private fun screen(title: String, vararg views: View) {
        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 48, 48, 48)
            addView(TextView(context).apply { text = title; textSize = 24f; setTypeface(typeface, Typeface.BOLD) })
            views.forEach { addView(it) }
        }
        content.removeAllViews()
        content.addView(ScrollView(this).apply { addView(column) })
    }

    private fun text(value: String) = TextView(this).apply { text = value; textSize = 15f; setPadding(0, 16, 0, 16) }

    private fun button(label: String, onClick: () -> Unit) = Button(this).apply {
        text = label
        isAllCaps = false
        setOnClickListener { onClick() }
    }

    private fun toast(message: String) = Toast.makeText(this, message, Toast.LENGTH_SHORT).show()
}
