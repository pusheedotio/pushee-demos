package io.brewly.demo

import android.content.Context
import io.pushee.core.PusheeResult
import io.pushee.core.PusheeTask
import org.json.JSONObject
import java.util.Locale

data class User(val externalId: String, val name: String, val tags: Map<String, String>)
data class Product(val id: String, val name: String, val price: Double, val category: String)
data class Store(val id: String, val name: String, val city: String)

/** The dummy data (assets/brewly.json, a copy of data/brewly.json) and the demo's session state. */
object Brewly {
    lateinit var users: List<User>
    lateinit var products: List<Product>
    lateinit var stores: List<Store>

    val cart = ArrayList<Product>()
    var user: User? = null
    var store: Store? = null
    var ordersCount = 0
    var lastOrderId: String? = null
    var lastError: String? = null
    var lastPayload: String? = null

    /** Set by MainActivity; deep links that arrive without it wait in [pendingDeepLink]. */
    var deepLinkHandler: ((String) -> Unit)? = null
    var pendingDeepLink: String? = null

    fun load(context: Context) {
        val json = JSONObject(context.assets.open("brewly.json").bufferedReader().use { it.readText() })
        users = json.getJSONArray("users").let { a ->
            (0 until a.length()).map { i ->
                val u = a.getJSONObject(i)
                val t = u.getJSONObject("tags")
                User(u.getString("external_id"), u.getString("name"), t.keys().asSequence().associateWith { t.getString(it) })
            }
        }
        products = json.getJSONArray("products").let { a ->
            (0 until a.length()).map { i ->
                val p = a.getJSONObject(i)
                Product(p.getString("id"), p.getString("name"), p.getDouble("price"), p.getString("category"))
            }
        }
        stores = json.getJSONArray("stores").let { a ->
            (0 until a.length()).map { i ->
                val s = a.getJSONObject(i)
                Store(s.getString("id"), s.getString("name"), s.getString("city"))
            }
        }
    }

    fun deepLink(url: String) {
        deepLinkHandler?.invoke(url) ?: run { pendingDeepLink = url }
    }

    fun euro(amount: Double): String = String.format(Locale.US, "€%.2f", amount)
}

/** Runs a Pushee call; a failure is kept for the status screen instead of crashing the demo. */
fun <T> PusheeTask<T>.report(label: String, onSuccess: (T) -> Unit = {}): PusheeTask<T> = onComplete { result ->
    when (result) {
        is PusheeResult.Success -> onSuccess(result.value)
        is PusheeResult.Failure -> Brewly.lastError = "$label: ${result.error.code.wireName} ${result.error.message}"
    }
}
