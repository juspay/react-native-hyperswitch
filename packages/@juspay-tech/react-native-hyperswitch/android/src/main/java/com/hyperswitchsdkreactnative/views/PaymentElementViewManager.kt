package com.hyperswitchsdkreactnative.views

import com.facebook.react.bridge.Dynamic
import com.facebook.react.bridge.ReadableType
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.ViewManagerDelegate
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.viewmanagers.HyperswitchPaymentWidgetManagerDelegate
import com.facebook.react.viewmanagers.HyperswitchPaymentWidgetManagerInterface

class PaymentElementViewManager : SimpleViewManager<PaymentElementContainer>(),
    HyperswitchPaymentWidgetManagerInterface<PaymentElementContainer> {

    private val delegate: ViewManagerDelegate<PaymentElementContainer> = HyperswitchPaymentWidgetManagerDelegate(this)

    override fun getName(): String = NAME

    override fun getDelegate(): ViewManagerDelegate<PaymentElementContainer> = delegate

    override fun createViewInstance(reactContext: ThemedReactContext) = PaymentElementContainer(reactContext)

    @ReactProp(name = "widgetType")
    override fun setWidgetType(view: PaymentElementContainer, value: String?) {
        view.widgetType = value
    }

    @ReactProp(name = "sessionTag")
    override fun setSessionTag(view: PaymentElementContainer, value: Int) {
        view.sessionTag = value
    }

    @ReactProp(name = "options")
    override fun setOptions(view: PaymentElementContainer, value: Dynamic) {
        view.options = if (!value.isNull && value.type == ReadableType.Map) value.asMap() else null
    }

    override fun onAfterUpdateTransaction(view: PaymentElementContainer) {
        super.onAfterUpdateTransaction(view)
        view.applyProps()
    }

    override fun onDropViewInstance(view: PaymentElementContainer) {
        view.teardown()
        super.onDropViewInstance(view)
    }

    override fun getExportedCustomDirectEventTypeConstants(): MutableMap<String, Any> = mutableMapOf(
        EVENT_ON_PAYMENT to mutableMapOf<String, Any>("registrationName" to EVENT_ON_PAYMENT),
        EVENT_ON_PAYMENT_RESULT to mutableMapOf<String, Any>("registrationName" to EVENT_ON_PAYMENT_RESULT),
        EVENT_ON_SURFACE to mutableMapOf<String, Any>("registrationName" to EVENT_ON_SURFACE),
        EVENT_ON_SESSION_LOST to mutableMapOf<String, Any>("registrationName" to EVENT_ON_SESSION_LOST),
    )

    companion object {
        const val NAME = "HyperswitchPaymentWidget"
        const val EVENT_ON_PAYMENT = "onPaymentEvent"
        const val EVENT_ON_PAYMENT_RESULT = "onPaymentResult"
        const val EVENT_ON_SURFACE = "onSurface"
        const val EVENT_ON_SESSION_LOST = "onSessionLost"
    }
}
