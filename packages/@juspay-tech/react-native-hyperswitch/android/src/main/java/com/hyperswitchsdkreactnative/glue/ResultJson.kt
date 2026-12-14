package com.hyperswitchsdkreactnative.glue

import org.json.JSONObject

/** The wrapper's own answers, as the JSON string the TS layer maps onto PaymentResult. */
internal object ResultJson {

    fun failure(code: String?, message: String): String = JSONObject()
        .put("status", "failed")
        .put("code", code ?: JSONObject.NULL)
        .put("message", message)
        .put("error", message)
        .toString()

    fun success(message: String? = null, code: String? = null): String = JSONObject()
        .put("status", "succeeded")
        .apply {
            message?.let { put("message", it) }
            code?.let { put("code", it) }
        }
        .toString()

    /** The `{code: "success"}` acknowledgement the session-setup calls resolve with. */
    fun initialized(message: String): String = JSONObject()
        .put("code", "success")
        .put("message", message)
        .toString()

    val notInitialised: String
        get() = failure("NOT_INITIALISED", "SDK not initialized. Call initialise first.")

    val missingAuthorization: String
        get() = failure("INVALID_PARAMS", "paymentSessionConfig.sdkAuthorization is required")

    /** No live Activity to host the payment UI. */
    val noActivity: String
        get() = failure("ACTIVITY_UNAVAILABLE", "No active Activity")
}
