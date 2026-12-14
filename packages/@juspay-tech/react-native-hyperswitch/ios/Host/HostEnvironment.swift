//
//  HostEnvironment.swift
//  HyperswitchSdkReactNative
//

import Foundation
package import React_RCTAppDelegate

package enum HostEnvironment {

    package static func bundleURL(
        for realm: HostRealm,
        anchor: AnyClass,
        otaProvider: (any HyperswitchOTAProviding)?
    ) -> URL? {
        Bundle(for: anchor).url(forResource: realm.bundleName, withExtension: "bundle")
    }

    package static let startsOTA = false

    package static func warmUpPaymentsHost(_ factory: RCTReactNativeFactory) {}
}
