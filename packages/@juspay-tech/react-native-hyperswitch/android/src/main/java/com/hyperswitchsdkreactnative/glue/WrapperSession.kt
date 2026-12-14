package com.hyperswitchsdkreactnative.glue

import android.app.Activity
import com.facebook.react.bridge.Promise
import io.hyperswitch.model.HyperswitchConfiguration
import io.hyperswitch.model.PaymentSessionConfiguration
import io.hyperswitch.sdk.Elements
import java.lang.ref.WeakReference
import java.util.concurrent.atomic.AtomicBoolean

/** One SDK session as JS names it, by every `sdkAuthorization` it has had; its module holds it. */
internal class WrapperSession(authorization: String) {

    /** Every authorization this session has run under, oldest first; the last is current. */
    private val authorizations = arrayListOf(authorization)

    /** The SDK session, once it has started, and the Activity it was started for. */
    private var elements: Elements? = null
    private var activity: WeakReference<Activity>? = null

    /** The intent update between `updateIntentInit` and `updateIntentComplete`. */
    var update: PendingIntentUpdate? = null

    /** The authorization the SDK session runs under, or will start under. */
    val authorization: String
        get() = authorizations.last()

    fun answersTo(sdkAuthorization: String): Boolean = sdkAuthorization in authorizations

    /** An intent update moved the session to [sdkAuthorization]. */
    fun moveTo(sdkAuthorization: String) {
        authorizations.remove(sdkAuthorization)
        authorizations.add(sdkAuthorization)
    }

    /** The running SDK session, if there is one. A session follows its Activity and closes with it. */
    fun running(): Elements? {
        val owner = activity?.get()
        return elements?.takeIf { owner != null && !owner.isFinishing && !owner.isDestroyed }
    }

    /** The SDK session on [activity], started if none is running there. */
    fun startedOn(activity: Activity, configuration: HyperswitchConfiguration?): Elements {
        running()?.takeIf { this.activity?.get() === activity }?.let { return it }
        close()
        return Elements(activity, configuration, PaymentSessionConfiguration(authorization)).also {
            elements = it
            this.activity = WeakReference(activity)
        }
    }

    /** Closes the SDK session, which fails whatever still waits on it. */
    fun close() {
        elements?.let { runCatching { it.close() } }
        elements = null
        activity = null
    }
}

/** One session-level intent update, between `updateIntentInit` and `updateIntentComplete`. */
internal class PendingIntentUpdate(var initPromise: Once?) {
    var onAuthorization: ((String) -> Unit)? = null
    var completion: Once? = null
    var result: Result<String>? = null

    /** No SDK session when the update began: the new authorization is only recorded. */
    var noSession = false
}

/** Resolves once; later calls (late callbacks, a reloaded JS context) are dropped. */
internal class Once(private val promise: Promise) {
    private val done = AtomicBoolean(false)
    fun resolve(value: Any?) {
        if (done.compareAndSet(false, true)) promise.resolve(value)
    }
}
