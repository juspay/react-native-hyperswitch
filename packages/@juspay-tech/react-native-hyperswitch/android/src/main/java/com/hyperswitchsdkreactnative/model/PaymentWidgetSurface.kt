package com.hyperswitchsdkreactnative.model

import com.facebook.react.bridge.Arguments
import com.facebook.react.uimanager.events.Event

/** `onSurface`: the tag native resolves the widget by. */
class PaymentWidgetSurface(
    surfaceId: Int,
    viewId: Int,
    private val surfaceTag: Int,
) : Event<PaymentWidgetSurface>(surfaceId, viewId) {

    override fun getEventName() = "onSurface"

    override fun getEventData() = Arguments.createMap().apply {
        putInt("surfaceTag", surfaceTag)
    }
}
