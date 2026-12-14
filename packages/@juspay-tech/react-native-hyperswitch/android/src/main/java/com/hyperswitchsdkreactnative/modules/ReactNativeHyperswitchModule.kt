package com.hyperswitchsdkreactnative.modules

import android.app.Activity
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.ReadableType
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.uimanager.UIManagerHelper
import com.hyperswitchsdkreactnative.glue.Once
import com.hyperswitchsdkreactnative.glue.PendingIntentUpdate
import com.hyperswitchsdkreactnative.glue.ResultJson
import com.hyperswitchsdkreactnative.glue.WrapperSession
import com.hyperswitchsdkreactnative.views.PaymentElementContainer
import io.hyperswitch.model.CustomEndpointConfiguration
import io.hyperswitch.model.HyperswitchConfiguration
import io.hyperswitch.model.HyperswitchEnvironment
import io.hyperswitch.model.OverrideEndpoints
import io.hyperswitch.paymentsession.GooglePayReadiness
import io.hyperswitch.paymentsession.PMError
import io.hyperswitch.paymentsession.PaymentMethod
import io.hyperswitch.paymentsession.PaymentMethodType
import io.hyperswitch.paymentsession.PaymentSessionHandler
import io.hyperswitch.paymentsession.PaymentSessionHandlerImpl
import io.hyperswitch.paymentsession.SavedPaymentMethodsConfiguration
import io.hyperswitch.react.codegen.NativeHyperswitchModuleSpec
import io.hyperswitch.sdk.Elements
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/** The merchant-facing native module; `@ReactModule` lets the widget's view find it. */
@ReactModule(name = ReactNativeHyperswitchModule.NAME)
class ReactNativeHyperswitchModule(reactContext: ReactApplicationContext) :
    NativeHyperswitchModuleSpec(reactContext) {

    override fun getName(): String = NAME

    /** The React instance this module serves is going away: its sessions go with it. */
    override fun invalidate() {
        UiThreadUtil.runOnUiThread {
            closeSessions()
            configuration = null
        }
        super.invalidate()
    }

    // ── sessions ──────────────────────────────────────────────────────────────

    /** The SDK configuration `initialise` set; null before that. Main thread. */
    internal var configuration: HyperswitchConfiguration? = null
        private set

    /** The sessions JS has named; holding them here keeps them alive. */
    private val sessions = ArrayList<WrapperSession>()

    /** The session [sdkAuthorization] names, if JS has named it before. */
    private fun named(sdkAuthorization: String): WrapperSession? =
        sessions.firstOrNull { it.answersTo(sdkAuthorization) }

    private fun name(sdkAuthorization: String): WrapperSession =
        named(sdkAuthorization) ?: WrapperSession(sdkAuthorization).also { sessions.add(it) }

    /** The SDK session [sdkAuthorization] names on [activity], started if needed. */
    private fun started(activity: Activity, sdkAuthorization: String): Elements =
        name(sdkAuthorization).startedOn(activity, configuration)

    /** [named] moved to [sdkAuthorization]; a session already named by it gives way. */
    private fun move(named: WrapperSession, sdkAuthorization: String) {
        if (sdkAuthorization.isEmpty()) return
        val displaced = sessions.filter { it !== named && it.answersTo(sdkAuthorization) }
        sessions.removeAll { other -> displaced.any { it === other } }
        displaced.forEach { it.close() }
        named.moveTo(sdkAuthorization)
    }

    private fun closeSessions() {
        val closing = sessions.toList()
        sessions.clear()
        closing.forEach { it.close() }
        savedMethods = null
        walletElements = null
    }

    /** The running SDK session whose tag is [sessionTag], for the payment widget's view. */
    internal fun sessionWithTag(sessionTag: Int): Elements? =
        sessions.firstNotNullOfOrNull { session ->
            session.running()?.takeIf { it.getPaymentSession().sessionTag == sessionTag }
        }

    /** The tag of the session [sdkAuthorization] names: `{status: "succeeded", sessionTag}`. */
    override fun getSessionTag(sdkAuthorization: String?, promise: Promise) {
        val once = Once(promise)
        UiThreadUtil.runOnUiThread {
            if (configuration == null) return@runOnUiThread once.resolve(ResultJson.notInitialised)
            if (sdkAuthorization.isNullOrEmpty()) return@runOnUiThread once.resolve(ResultJson.missingAuthorization)
            val activity = liveActivity() ?: return@runOnUiThread once.resolve(ResultJson.noActivity)
            try {
                val tag = started(activity, sdkAuthorization).getPaymentSession().sessionTag
                    ?: return@runOnUiThread once.resolve(
                        ResultJson.failure("SESSION_CLOSED", "The payment session was closed")
                    )
                once.resolve(JSONObject().put("status", "succeeded").put("sessionTag", tag).toString())
            } catch (e: Exception) {
                once.resolve(ResultJson.failure("UNKNOWN_ERROR", e.message ?: "Unexpected error"))
            }
        }
    }

    /** An Activity on its way out would take the session's UI with it. */
    private fun liveActivity(): Activity? = reactApplicationContext.currentActivity
        ?.takeUnless { it.isFinishing || it.isDestroyed || it.isChangingConfigurations }

    // ── initialise ────────────────────────────────────────────────────────────

    override fun initialise(
        publishableKey: String?,
        platformPublishableKey: String?,
        profileId: String?,
        environment: String?,
        customEndpoints: ReadableMap?,
        promise: Promise,
    ) {
        if (publishableKey.isNullOrBlank()) {
            promise.reject("INITIALIZATION_ERROR", "publishableKey is required")
            return
        }
        val configuration = HyperswitchConfiguration(
            publishableKey = publishableKey,
            profileId = profileId?.takeIf { it.isNotEmpty() },
            customConfig = customEndpoints?.let(::parseCustomEndpoints),
            environment = parseEnvironment(environment),
        )
        UiThreadUtil.runOnUiThread {
            // Replaces the SDK configuration: every session of the previous one is closed.
            closeSessions()
            this.configuration = configuration
            promise.resolve(UUID.randomUUID().toString())
        }
    }

    // ── payment sheet ─────────────────────────────────────────────────────────

    override fun presentPaymentSheet(params: ReadableMap?, promise: Promise) {
        val once = Once(promise)
        withSession(params, once) { elements ->
            val session = elements.getPaymentSession()
            // The session's authorization wins over the one JS sent: an intent update moves it.
            val props = HashMap<String, Any?>(params?.toHashMap() ?: emptyMap())
            props["type"] = "payment"
            props["paymentSessionConfig"] = hashMapOf<String, Any?>("sdkAuthorization" to session.getSdkAuthorization())
            if (props["configuration"] !is Map<*, *>) props["configuration"] = HashMap<String, Any?>()
            session.presentPaymentSheetRaw(props, null) { json -> once.resolve(json) }
        }
    }

    // ── saved payment methods ─────────────────────────────────────────────────

    override fun getCustomerSavedPaymentMethods(params: ReadableMap?, promise: Promise) {
        val once = Once(promise)
        withSession(params, once) { elements ->
            val hidden = hiddenPaymentMethods(params?.optMap("configuration"))
            elements.getCustomerSavedPaymentMethods(SavedPaymentMethodsConfiguration(hidden)) { handler ->
                UiThreadUtil.runOnUiThread {
                    // The SDK's own handler type, whose pass-through confirms answer raw.
                    savedMethods = handler as? PaymentSessionHandlerImpl
                    once.resolve(ResultJson.initialized("Saved payment methods is initialized"))
                }
            }
        }
    }

    override fun getCustomerLastUsedPaymentMethodData(promise: Promise) =
        resolvePaymentMethod(promise) { it.getCustomerLastUsedPaymentMethodData() }

    override fun getCustomerDefaultSavedPaymentMethodData(promise: Promise) =
        resolvePaymentMethod(promise) { it.getCustomerDefaultSavedPaymentMethodData() }

    override fun getCustomerSavedPaymentMethodData(promise: Promise) {
        UiThreadUtil.runOnUiThread {
            val handler = savedMethods ?: return@runOnUiThread promise.resolve(noSavedMethodsHandler)
            handler.getCustomerSavedPaymentMethodData().fold(
                onSuccess = { list -> promise.resolve(JSONArray(list.map { JSONObject(it.toMap()) }).toString()) },
                onFailure = { promise.resolve(pmFailure(it)) },
            )
        }
    }

    override fun confirmWithCustomerLastUsedPaymentMethod(reactTag: Double, promise: Promise) =
        confirmSaved(reactTag.toInt(), promise, lastUsed = true)

    override fun confirmWithCustomerDefaultPaymentMethod(reactTag: Double, promise: Promise) =
        confirmSaved(reactTag.toInt(), promise, lastUsed = false)

    override fun confirmWithCustomerPaymentToken(reactTag: Double, token: String?, promise: Promise) {
        val once = Once(promise)
        UiThreadUtil.runOnUiThread {
            val handler = savedMethods ?: return@runOnUiThread once.resolve(noSavedMethodsHandler)
            if (token.isNullOrEmpty()) {
                return@runOnUiThread once.resolve(ResultJson.failure("INVALID_PARAMS", "Token cannot be null"))
            }
            handler.confirmWithCustomerPaymentTokenRaw(token, null) { once.resolve(it) }
        }
    }

    // ── platform pay ──────────────────────────────────────────────────────────

    /** The SDK's own device check (`PaymentSession.canMakePayment`), which needs no session. */
    override fun isGooglePaySupported(promise: Promise) {
        UiThreadUtil.runOnUiThread {
            GooglePayReadiness.check(reactApplicationContext, configuration?.publishableKey) {
                promise.resolve(it)
            }
        }
    }

    override fun isApplePaySupported(promise: Promise) {
        promise.resolve(false)
    }

    // ── wallet buttons ────────────────────────────────────────────────────────

    override fun getWalletSession(params: ReadableMap?, promise: Promise) {
        val once = Once(promise)
        withSession(params, once) { elements ->
            walletElements = elements
            // Resolves once the session knows whether Google Pay can pay for it.
            elements.isGooglePaySupported { once.resolve(ResultJson.initialized("Wallet session is initialized")) }
        }
    }

    /** Eligible when the device can pay with Google Pay and the payment takes it. */
    override fun isWalletEligible(wallet: String?, promise: Promise) {
        UiThreadUtil.runOnUiThread {
            val elements = walletElements
            if (wallet != "google_pay" || elements == null) return@runOnUiThread promise.resolve(false)
            elements.canMakePayment { canPay ->
                if (canPay) elements.isGooglePaySupported { promise.resolve(it) } else promise.resolve(false)
            }
        }
    }

    override fun launchWallet(wallet: String?, promise: Promise) {
        val once = Once(promise)
        UiThreadUtil.runOnUiThread {
            val elements = walletElements
                ?: return@runOnUiThread once.resolve(
                    ResultJson.failure("NOT_INITIALISED", "Wallet session handler not initialized.")
                )
            if (wallet != "google_pay") {
                return@runOnUiThread once.resolve(ResultJson.failure("WALLET_NOT_SUPPORTED", "$wallet is not supported on Android"))
            }
            elements.launchGooglePayRaw { once.resolve(it) }
        }
    }

    // ── updateIntent ──────────────────────────────────────────────────────────

    override fun updateIntentInit(sdkAuthorization: String?, promise: Promise) {
        val once = Once(promise)
        UiThreadUtil.runOnUiThread {
            val named = name(sdkAuthorization ?: "")
            if (named.update != null) {
                return@runOnUiThread once.resolve(
                    ResultJson.failure("ALREADY_IN_PROGRESS", "updateIntent already in progress")
                )
            }
            val elements = named.running()
            val pending = PendingIntentUpdate(once)
            named.update = pending
            if (elements == null) {
                // Nothing on screen yet: the new authorization applies from the next native call.
                pending.noSession = true
                pending.initPromise = null
                return@runOnUiThread once.resolve(ResultJson.success(code = "NO_SESSION"))
            }
            elements.getPaymentSession().updateIntent(
                authorizationProvider = { onAuthorization ->
                    UiThreadUtil.runOnUiThread {
                        pending.onAuthorization = onAuthorization
                        pending.initPromise?.resolve(ResultJson.success())
                        pending.initPromise = null
                    }
                },
                onResult = { result ->
                    UiThreadUtil.runOnUiThread { finishUpdate(named, pending, result) }
                },
            )
        }
    }

    override fun updateIntentComplete(sdkAuthorization: String?, newSdkAuthorization: String?, promise: Promise) {
        val once = Once(promise)
        UiThreadUtil.runOnUiThread {
            val named = name(sdkAuthorization ?: "")
            val next = newSdkAuthorization ?: ""
            val pending = named.update
            if (pending == null || pending.noSession) {
                named.update = null
                val live = named.running()
                if (live != null && next.isNotEmpty()) {
                    // A session started while the merchant resolved the intent: update it for real.
                    live.getPaymentSession().updateIntent(
                        authorizationProvider = { onAuthorization -> onAuthorization(next) },
                        onResult = { result ->
                            UiThreadUtil.runOnUiThread {
                                result.onSuccess { move(named, it) }
                                once.resolve(updateResultJson(result))
                            }
                        },
                    )
                    return@runOnUiThread
                }
                move(named, next)
                return@runOnUiThread once.resolve(ResultJson.success())
            }
            pending.result?.let { result ->
                named.update = null
                return@runOnUiThread once.resolve(updateResultJson(result))
            }
            val onAuthorization = pending.onAuthorization
                ?: return@runOnUiThread once.resolve(
                    ResultJson.failure("NOT_READY", "updateIntentInit has not finished")
                )
            pending.completion = once
            pending.onAuthorization = null
            // An empty authorization cancels the update (the SDK's convention).
            onAuthorization(next)
        }
    }

    private fun finishUpdate(named: WrapperSession, pending: PendingIntentUpdate, result: Result<String>) {
        result.onSuccess { move(named, it) }
        pending.result = result
        pending.initPromise?.let {
            // The update never started, and JS does not complete it, so it ends here.
            it.resolve(updateResultJson(result))
            pending.initPromise = null
            if (named.update === pending) named.update = null
            return
        }
        pending.completion?.let {
            it.resolve(updateResultJson(result))
            if (named.update === pending) named.update = null
        }
    }

    private fun updateResultJson(result: Result<String>): String = result.fold(
        onSuccess = { ResultJson.success() },
        onFailure = { ResultJson.failure(it.cause?.message ?: "UPDATE_INTENT_FAILED", it.message ?: "updateIntent failed") },
    )

    // ── helpers ───────────────────────────────────────────────────────────────

    private var savedMethods: PaymentSessionHandlerImpl? = null

    /** The session the last `getWalletSession` named; the wallet buttons check and pay with it. */
    private var walletElements: Elements? = null

    private val noSavedMethodsHandler: String
        get() = ResultJson.failure("NOT_INITIALISED", "Payment session handler not initialized.")

    /** Runs [block] on the main thread with the SDK session the params name. */
    private fun withSession(params: ReadableMap?, once: Once, block: (Elements) -> Unit) {
        UiThreadUtil.runOnUiThread {
            if (configuration == null) return@runOnUiThread once.resolve(ResultJson.notInitialised)
            val auth = sdkAuthorization(params) ?: return@runOnUiThread once.resolve(ResultJson.missingAuthorization)
            val activity = liveActivity() ?: return@runOnUiThread once.resolve(ResultJson.noActivity)
            try {
                block(started(activity, auth))
            } catch (e: Exception) {
                once.resolve(ResultJson.failure("UNKNOWN_ERROR", e.message ?: "Unexpected error"))
            }
        }
    }

    private fun resolvePaymentMethod(promise: Promise, read: (PaymentSessionHandler) -> Result<PaymentMethod>) {
        UiThreadUtil.runOnUiThread {
            val handler = savedMethods ?: return@runOnUiThread promise.resolve(noSavedMethodsHandler)
            read(handler).fold(
                onSuccess = { promise.resolve(JSONObject(it.toMap()).toString()) },
                onFailure = { promise.resolve(pmFailure(it)) },
            )
        }
    }

    /** [reactTag] names the CVC widget to take the CVC from: the tag its view reported to JS. */
    private fun confirmSaved(reactTag: Int, promise: Promise, lastUsed: Boolean) {
        val once = Once(promise)
        UiThreadUtil.runOnUiThread {
            val handler = savedMethods ?: return@runOnUiThread once.resolve(noSavedMethodsHandler)
            val method = if (lastUsed) handler.getCustomerLastUsedPaymentMethodData()
            else handler.getCustomerDefaultSavedPaymentMethodData()
            val pm = method.getOrElse { return@runOnUiThread once.resolve(pmFailure(it)) }
            val onResult: (String) -> Unit = { once.resolve(it) }
            if (reactTag > 0 && pm.requiresCvv && pm.paymentMethod == PaymentMethodType.CARD) {
                val cvcWidget = (resolveView(reactTag) as? PaymentElementContainer)?.cvcWidget
                    ?: return@runOnUiThread once.resolve(
                        ResultJson.failure("NO_WIDGET", "CvcWidget not found at reactTag $reactTag")
                    )
                if (lastUsed) handler.confirmWithCustomerLastUsedPaymentMethodRaw(cvcWidget, onResult)
                else handler.confirmWithCustomerDefaultPaymentMethodRaw(cvcWidget, onResult)
            } else {
                if (lastUsed) handler.confirmWithCustomerLastUsedPaymentMethodRaw(cvc = null, resultHandler = onResult)
                else handler.confirmWithCustomerDefaultPaymentMethodRaw(cvc = null, resultHandler = onResult)
            }
        }
    }

    private fun resolveView(reactTag: Int) = try {
        UIManagerHelper.getUIManagerForReactTag(reactApplicationContext, reactTag)?.resolveView(reactTag)
    } catch (_: Exception) {
        null
    }

    private fun pmFailure(error: Throwable): String {
        val pmError = error as? PMError
        return ResultJson.failure(
            pmError?.code ?: "UNKNOWN",
            pmError?.message ?: error.message ?: "Unknown error",
        )
    }

    companion object {
        const val NAME = "NativeHyperswitchModule"

        private fun ReadableMap.optMap(key: String): ReadableMap? =
            if (hasKey(key) && getType(key) == ReadableType.Map) getMap(key) else null

        private fun ReadableMap.optString(key: String): String? =
            if (hasKey(key) && getType(key) == ReadableType.String) getString(key) else null

        internal fun sdkAuthorization(params: ReadableMap?): String? =
            params?.optMap("paymentSessionConfig")?.optString("sdkAuthorization")?.takeIf { it.isNotEmpty() }

        private fun hiddenPaymentMethods(configuration: ReadableMap?): List<String> {
            val array = configuration?.optMap("paymentMethodLayout")?.optMap("savedMethodCustomization")
                ?.takeIf { it.hasKey("hiddenPaymentMethods") && it.getType("hiddenPaymentMethods") == ReadableType.Array }
                ?.getArray("hiddenPaymentMethods")
                ?: configuration?.takeIf { it.hasKey("hiddenPaymentMethods") && it.getType("hiddenPaymentMethods") == ReadableType.Array }
                    ?.getArray("hiddenPaymentMethods")
                ?: return emptyList()
            return (0 until array.size()).mapNotNull { array.getString(it) }
        }

        // Absent or unknown environments mean PROD; a test environment must be chosen explicitly.
        private fun parseEnvironment(environment: String?): HyperswitchEnvironment? =
            when (environment?.trim()?.uppercase()) {
                "PROD", "PRODUCTION" -> HyperswitchEnvironment.PROD
                "SANDBOX" -> HyperswitchEnvironment.SANDBOX
                "INTEG" -> HyperswitchEnvironment.INTEG
                else -> HyperswitchEnvironment.PROD
            }

        private fun parseCustomEndpoints(map: ReadableMap): CustomEndpointConfiguration? {
            val overrides = map.optMap("overrideEndpoints")?.let {
                OverrideEndpoints(
                    customBackendEndpoint = it.optString("customBackendEndpoint"),
                    customLoggingEndpoint = it.optString("customLoggingEndpoint"),
                    customAssetEndpoint = it.optString("customAssetEndpoint"),
                    customSDKConfigEndpoint = it.optString("customSDKConfigEndpoint"),
                    customConfirmEndpoint = it.optString("customConfirmEndpoint"),
                    customAirborneEndpoint = it.optString("customAirborneEndpoint"),
                )
            }
            val common = map.optString("commonEndpoint")?.takeIf { it.isNotEmpty() }
            return if (overrides == null && common == null) null
            else CustomEndpointConfiguration(overrideEndpoints = overrides, commonEndpoint = common)
        }
    }
}
