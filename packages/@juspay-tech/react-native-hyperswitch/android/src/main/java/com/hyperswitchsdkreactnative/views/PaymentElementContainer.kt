package com.hyperswitchsdkreactnative.views

import android.widget.FrameLayout
import androidx.fragment.app.FragmentActivity
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.ReadableType
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.events.Event
import com.hyperswitchsdkreactnative.glue.ResultJson
import com.hyperswitchsdkreactnative.model.PaymentWidgetEvent
import com.hyperswitchsdkreactnative.model.PaymentWidgetResult
import com.hyperswitchsdkreactnative.model.PaymentWidgetSessionLost
import com.hyperswitchsdkreactnative.model.PaymentWidgetSurface
import com.hyperswitchsdkreactnative.modules.ReactNativeHyperswitchModule
import io.hyperswitch.PaymentEvent
import io.hyperswitch.PaymentEventListener
import io.hyperswitch.sdk.Elements
import io.hyperswitch.sdk.HyperswitchBoundElement
import io.hyperswitch.view.CVCWidget
import io.hyperswitch.view.HyperswitchElement
import org.json.JSONObject

/** The view behind `HyperswitchPaymentWidget`: hosts and lays out the SDK's widget. */
class PaymentElementContainer(private val reactContext: ThemedReactContext) : FrameLayout(reactContext) {

    var widgetType: String? = null

    /** The session a payment widget pays for, by its tag; 0 until JS knows it. */
    var sessionTag: Int = 0
    var options: ReadableMap? = null

    private var element: HyperswitchElement? = null
    private var bound: HyperswitchBoundElement? = null
    private var boundTo: Elements? = null
    private var appliedKey: String? = null

    /** The session tag JS was last told names no session, so it is told once. */
    private var lostSessionTag = 0

    /** The module of this view's React instance, which holds the sessions JS has named. */
    private val module: ReactNativeHyperswitchModule?
        get() = reactContext.getNativeModule(ReactNativeHyperswitchModule::class.java)

    /** The CVC widget on screen, for confirming a saved card with it. */
    val cvcWidget: CVCWidget?
        get() = element as? CVCWidget

    /** (Re)creates the SDK widget when what it shows changed. Main thread. */
    fun applyProps() {
        val configuration = options?.optMap("configuration")
        val type = widgetType ?: return
        val isCvc = type == CVC_WIDGET
        // The CVC widget has no session until a confirm hands it one.
        val key = listOf(
            type,
            if (isCvc) "" else sessionTag.toString(),
            configuration?.toHashMap()?.let { JSONObject(it).toString() } ?: "",
        ).joinToString("\u0000")
        if (element != null && key == appliedKey) return

        val activity = reactContext.currentActivity as? FragmentActivity ?: return
        val module = module ?: return
        val hsConfig = module.configuration ?: return
        // A payment widget on screen stays as it is while JS asks for its session again.
        if (!isCvc && sessionTag <= 0) return

        teardown()
        appliedKey = key

        val elements = if (isCvc) null else module.sessionWithTag(sessionTag)
        if (!isCvc && elements == null) {
            if (lostSessionTag != sessionTag) {
                lostSessionTag = sessionTag
                val lost = sessionTag
                post { dispatch(PaymentWidgetSessionLost(surfaceId(), id, lost)) }
            }
            return
        }
        lostSessionTag = 0

        val subscribed = configuration?.optStringArray("subscribedEvents").orEmpty()
        val listener = object : PaymentEventListener {
            override fun onPaymentEvent(event: PaymentEvent) {
                post { dispatch(PaymentWidgetEvent(surfaceId(), id, event.type, JSONObject(event.payload).toString())) }
            }
        }
        val widget: HyperswitchElement = if (type == CVC_WIDGET) {
            CVCWidget(activity).also { cvc ->
                cvc.initWidget(hsConfig)
                configuration?.let { cvc.setConfiguration(it) }
                cvc.setSubscribedEvents(subscribed)
                cvc.setOnEventCallback(listener)
                cvc.onPaymentResultRaw(::onResult)
            }
        } else {
            HyperswitchElement(activity).also { el ->
                el.type = type
                val b = elements!!.bind(el, configuration?.toHashMap() ?: HashMap())
                el.setSubscribedEvents(subscribed)
                el.setOnEventCallback(listener)
                b.onPaymentResultRaw(::onResult)
                bound = b
                boundTo = elements
            }
        }
        element = widget
        addView(widget, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
        requestLayout()
        // The widget answers to this view's own tag: the module resolves it to this view.
        post { dispatch(PaymentWidgetSurface(surfaceId(), id, id)) }
    }

    /** `NativeWidgetHelperModule.confirmPayment`: answers [callback] once with the result JSON. */
    fun confirmPayment(callback: (String) -> Unit) {
        val b = bound
        if (b == null || element is CVCWidget) {
            callback(ResultJson.failure("WIDGET_NOT_READY", "Widget not ready"))
            return
        }
        b.confirmPaymentRaw { json -> post { callback(json) } }
    }

    /** A result nobody asked for with confirmPayment (e.g. a wallet inside the widget), as JSON. */
    private fun onResult(json: String) {
        post { dispatch(PaymentWidgetResult(surfaceId(), id, json)) }
    }

    fun teardown() {
        bound?.let { b ->
            b.destroy()
            boundTo?.unbind(b)
        }
        element?.let {
            it.destroy()
            removeView(it)
        }
        bound = null
        boundTo = null
        element = null
        appliedKey = null
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        // Props can arrive before the Activity is reachable; retry once on screen.
        applyProps()
    }

    private fun surfaceId(): Int = UIManagerHelper.getSurfaceId(this)

    private fun dispatch(event: Event<*>) {
        UIManagerHelper.getEventDispatcherForReactTag(reactContext, id)?.dispatchEvent(event)
    }

    // React Native lays out only its own views: size the SDK widget to this view.
    private val measureAndLayout = Runnable {
        measure(
            MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY),
            MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY),
        )
        layout(left, top, right, bottom)
    }

    override fun requestLayout() {
        super.requestLayout()
        post(measureAndLayout)
    }

    private companion object {
        const val CVC_WIDGET = "cvcWidget"

        fun ReadableMap.optMap(key: String): ReadableMap? =
            if (hasKey(key) && getType(key) == ReadableType.Map) getMap(key) else null

        fun ReadableMap.optString(key: String): String? =
            if (hasKey(key) && getType(key) == ReadableType.String) getString(key) else null

        fun ReadableMap.optStringArray(key: String): List<String>? {
            if (!hasKey(key) || getType(key) != ReadableType.Array) return null
            val array: ReadableArray = getArray(key) ?: return null
            return (0 until array.size()).mapNotNull { array.getString(it) }
        }
    }
}
