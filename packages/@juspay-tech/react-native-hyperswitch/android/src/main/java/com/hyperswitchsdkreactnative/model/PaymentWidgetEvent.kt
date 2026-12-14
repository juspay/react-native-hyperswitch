package com.hyperswitchsdkreactnative.model

import com.facebook.react.bridge.Arguments
import com.facebook.react.uimanager.events.Event

/** `onPaymentEvent`: the SDK's event name and its payload as a JSON string. */
class PaymentWidgetEvent(
    surfaceId: Int,
    viewId: Int,
    private val name: String,
    private val payloadJson: String,
) : Event<PaymentWidgetEvent>(surfaceId, viewId) {

    override fun getEventName() = "onPaymentEvent"

    override fun getEventData() = Arguments.createMap().apply {
        putString("eventName", name)
        putString("payload", payloadJson)
    }
}
