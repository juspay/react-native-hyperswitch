package com.hyperswitchsdkreactnative.modules

import com.facebook.react.bridge.Callback
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.uimanager.UIManagerHelper
import com.hyperswitchsdkreactnative.glue.ResultJson
import com.hyperswitchsdkreactnative.views.PaymentElementContainer
import io.hyperswitch.react.codegen.NativeWidgetHelperModuleSpec

/** Confirms the payment widget JS names by the tag its view reported (`onSurface`). */
class NativeWidgetHelperModule(reactContext: ReactApplicationContext) :
    NativeWidgetHelperModuleSpec(reactContext) {

    override fun getName(): String = NAME

    override fun confirmPayment(surfaceTag: Double, callback: Callback) {
        UiThreadUtil.runOnUiThread {
            val tag = surfaceTag.toInt()
            val container = try {
                UIManagerHelper.getUIManagerForReactTag(reactApplicationContext, tag)?.resolveView(tag)
            } catch (_: Exception) {
                null
            } as? PaymentElementContainer
            if (container == null) {
                callback.invoke(ResultJson.failure("WIDGET_NOT_READY", "Widget not ready"))
                return@runOnUiThread
            }
            container.confirmPayment { callback.invoke(it) }
        }
    }

    companion object {
        const val NAME = "NativeWidgetHelperModule"
    }
}
