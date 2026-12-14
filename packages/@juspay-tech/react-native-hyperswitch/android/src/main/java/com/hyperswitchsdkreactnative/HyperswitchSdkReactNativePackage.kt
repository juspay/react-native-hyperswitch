package com.hyperswitchsdkreactnative

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.facebook.react.uimanager.ViewManager
import com.hyperswitchsdkreactnative.googlepay.HyperGooglePayButtonManager
import com.hyperswitchsdkreactnative.modules.NativeWidgetHelperModule
import com.hyperswitchsdkreactnative.modules.ReactNativeHyperswitchModule
import com.hyperswitchsdkreactnative.views.PaymentElementViewManager

/** The wrapper's modules and views; the SDK's own modules live in its host. */
class HyperswitchSdkReactNativePackage : BaseReactPackage() {

    override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
        when (name) {
            ReactNativeHyperswitchModule.NAME -> ReactNativeHyperswitchModule(reactContext)
            NativeWidgetHelperModule.NAME -> NativeWidgetHelperModule(reactContext)
            else -> null
        }

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
        listOf(HyperGooglePayButtonManager(), PaymentElementViewManager())

    override fun getReactModuleInfoProvider(): ReactModuleInfoProvider = ReactModuleInfoProvider {
        listOf(ReactNativeHyperswitchModule.NAME, NativeWidgetHelperModule.NAME).associateWith {
            ReactModuleInfo(
                name = it,
                className = it,
                canOverrideExistingModule = false,
                needsEagerInit = false,
                isCxxModule = false,
                isTurboModule = true,
            )
        }.toMutableMap()
    }
}
