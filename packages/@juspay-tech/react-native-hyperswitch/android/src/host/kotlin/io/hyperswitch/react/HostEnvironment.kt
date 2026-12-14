package io.hyperswitch.react

import android.app.Application
import com.facebook.react.ReactPackage
import com.facebook.react.uimanager.DisplayMetricsHolder

/** client-core's host policy for the wrapper, compiled instead of its `src/sdkHost` copy. */
internal object HostEnvironment {

    /** The merchant's app owns uncaught-exception handling. */
    @Suppress("UNUSED_PARAMETER")
    fun installCrashHandler(application: Application) {}

    /** SoLoader and the new-architecture entry point already ran in the merchant's Application. */
    fun bootstrapReactNative(application: Application) {
        DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(application.applicationContext)
    }

    /** React Native core and the merchant's copies of the libraries the SDK bundle calls. */
    @Suppress("UNUSED_PARAMETER")
    fun reactPackages(application: Application, host: SdkHost): MutableList<ReactPackage> =
        HyperswitchSdkHostPackages.packages(application)

    /** The bundle built from client-core by scripts/build-bundles.mjs. No OTA. */
    @Suppress("UNUSED_PARAMETER")
    fun bundlePath(application: Application, host: SdkHost): String = "assets://${host.bundleAssetName}"

    /** Never load from a packager: in a merchant debug build that would be the merchant's Metro. */
    val allowPackagerServerAccess: Boolean = false

    val useDevSupport: Boolean = false
}
