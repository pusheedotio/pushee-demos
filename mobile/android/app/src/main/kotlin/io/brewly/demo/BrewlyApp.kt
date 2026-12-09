package io.brewly.demo

import android.app.Application
import io.pushee.android.Pushee
import io.pushee.android.PusheeOptions
import io.pushee.core.PusheeLogLevel

class BrewlyApp : Application() {
    override fun onCreate() {
        super.onCreate()
        Brewly.load(this)

        // In Application.onCreate so the tap that launched the app is reported. With
        // consentRequired the SDK sends nothing until the onboarding consent toggle is on.
        Pushee.init(
            this,
            PusheeOptions(
                appKey = BuildConfig.PUSHEE_APP_KEY,
                consentRequired = true,
                logLevel = PusheeLogLevel.DEBUG,
            ),
        )

        Pushee.addNotificationReceivedListener { n ->
            Brewly.lastPayload = "received: ${n.title} / ${n.body}\ndata=${n.data}"
        }
        Pushee.addNotificationOpenedListener { e ->
            val n = e.notification
            Brewly.lastPayload = "opened (action=${e.actionId}): ${n.title}\nlaunchUrl=${n.launchUrl}\ndata=${n.data}"
            // A launch URL (brewly://...) is opened by the SDK itself and comes back through the
            // activity's intent filter. Pushes that carry the link in data instead are routed here.
            if (n.launchUrl == null) n.data["deep_link"]?.let(Brewly::deepLink)
        }
    }
}
