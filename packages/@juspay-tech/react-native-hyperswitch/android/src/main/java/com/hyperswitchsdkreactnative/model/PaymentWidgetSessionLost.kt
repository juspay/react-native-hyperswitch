package com.hyperswitchsdkreactnative.model

import com.facebook.react.bridge.Arguments
import com.facebook.react.uimanager.events.Event

/** `onSessionLost`: the view's `sessionTag` names no running session; JS asks for it again. */
class PaymentWidgetSessionLost(
    surfaceId: Int,
    viewId: Int,
    private val sessionTag: Int,
) : Event<PaymentWidgetSessionLost>(surfaceId, viewId) {

    override fun getEventName() = "onSessionLost"

    override fun getEventData() = Arguments.createMap().apply {
        putInt("sessionTag", sessionTag)
    }
}
