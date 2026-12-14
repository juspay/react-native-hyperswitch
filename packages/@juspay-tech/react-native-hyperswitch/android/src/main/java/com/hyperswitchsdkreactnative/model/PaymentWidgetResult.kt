package com.hyperswitchsdkreactnative.model

import com.facebook.react.bridge.Arguments
import com.facebook.react.uimanager.events.Event

/** `onPaymentResult`: a widget result JS did not ask for with confirmPayment, as result JSON. */
class PaymentWidgetResult(
    surfaceId: Int,
    viewId: Int,
    private val resultJson: String,
) : Event<PaymentWidgetResult>(surfaceId, viewId) {

    override fun getEventName() = "onPaymentResult"

    override fun getEventData() = Arguments.createMap().apply {
        putString("eventName", "paymentResult")
        putString("payload", resultJson)
    }
}
