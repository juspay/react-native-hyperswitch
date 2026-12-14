package io.hyperswitch.reactnative

// Stands in for the react-native module's R; a real class named R is dropped from libraries.
typealias R = ModuleResources

object ModuleResources {
    val id = Ids

    object Ids {
        val hs_surface_owner: Int get() = io.hyperswitch.R.id.hs_surface_owner
    }
}
