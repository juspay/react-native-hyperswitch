//
//  NativeWidgetHelperModuleImpl.swift
//  HyperswitchSdkReactNative
//
//

import Foundation
internal import React

@objc(NativeWidgetHelperModuleImpl)
final class NativeWidgetHelperModuleImpl: NSObject {

    /// [surfaceOwner]: the SDK widget a surface tag resolves to; nil once that surface is gone.
    @objc func confirmPayment(surfaceOwner: AnyObject?, callback: @escaping RCTResponseSenderBlock) {
        guard let view = (surfaceOwner as? PaymentWidget)?.superview as? NativePaymentWidgetView else {
            return callback([ResultJSON.failure(code: "WIDGET_UNAVAILABLE", message: "The payment widget has no React root.")])
        }
        var answered = false
        view.confirmPayment { json in
            guard !answered else { return }
            answered = true
            callback([json])
        }
    }
}
