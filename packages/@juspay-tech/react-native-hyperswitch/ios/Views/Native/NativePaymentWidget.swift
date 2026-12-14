//
//  NativePaymentWidget.swift
//  HyperswitchSdkReactNative
//
//  The view behind `HyperswitchPaymentWidget`: the SDK's payment widget or CVC widget.
//

internal import React
import UIKit

@objc(NativePaymentWidgetView)
final class NativePaymentWidgetView: UIView {

    @objc var widgetType: String?
    /// The session a payment widget pays for, by its tag; 0 until JS knows it.
    @objc var sessionTag: NSNumber?
    @objc var options: [String: Any]?
    @objc var onPaymentEvent: RCTDirectEventBlock?
    @objc var onPaymentResult: RCTDirectEventBlock?
    /// The surface tag of the widget on screen, 0 when there is none.
    @objc var onSurface: ((NSNumber) -> Void)?
    /// `sessionTag` names no running session: JS asks the module for the session again.
    @objc var onSessionLost: (() -> Void)?
    /// The owner of an SDK surface, by the surface's root tag (SDKSurfaces.h); the host view sets it.
    @objc var surfaceOwner: ((NSNumber) -> AnyObject?)?

    private var paymentWidget: PaymentWidget?
    private(set) var cvcWidget: CVCWidget?
    private var appliedKey: String?

    /// Applies the props: (re)creates the SDK widget when what it shows changed. Main thread.
    @objc func didSetProps() {
        guard let type = widgetType else { return }
        let configuration = options?["configuration"] as? [String: Any]
        let tag = sessionTag?.intValue ?? 0
        let isCvc = type == Self.cvcWidgetType
        // The CVC widget has no session until a confirm hands it one.
        let key = [type, isCvc ? "" : String(tag), configuration.flatMap { ResultJSON.jsonString($0) } ?? ""]
            .joined(separator: "\u{0}")
        if key == appliedKey { return }
        // A payment widget on screen stays as it is while JS asks for its session again.
        if !isCvc && tag <= 0 { return }

        teardown()
        appliedKey = key
        defer { onSurface?((paymentWidget?.widgetReactTag ?? cvcWidget?.widgetReactTag) ?? 0) }

        if isCvc {
            let cvc = CVCWidget(configurationDict: configuration, subscribe: subscriptions(configuration))
            cvcWidget = cvc
            embed(cvc)
            return
        }
        // Session tag → the session's surface → its owner, the session.
        guard let session = surfaceOwner?(NSNumber(value: tag)) as? PaymentSession else {
            onSessionLost?()
            return
        }
        let widget = PaymentWidget(
            paymentSession: session,
            configurationDict: configuration,
            rawCompletion: { [weak self] result in
                // A result nobody asked for with confirmPayment (e.g. a wallet inside the widget).
                let json = ResultJSON.of(result)
                self?.onPaymentResult?(["eventName": "paymentResult", "payload": json])
            },
            subscribe: subscriptions(configuration)
        )
        paymentWidget = widget
        embed(widget)
    }

    /// `NativeWidgetHelperModule.confirmPayment`: answers [callback] once with the result JSON.
    @objc func confirmPayment(_ callback: @escaping (String) -> Void) {
        guard let paymentWidget else {
            return callback(ResultJSON.failure(code: "WIDGET_NOT_READY", message: "Widget not ready"))
        }
        paymentWidget.confirm(rawCompletion: { callback(ResultJSON.of($0)) })
    }

    @objc func teardown() {
        paymentWidget?.removeFromSuperview()
        cvcWidget?.removeFromSuperview()
        paymentWidget = nil
        cvcWidget = nil
        appliedKey = nil
    }

    /// The SDK's subscribed events, forwarded as `{eventName, payload: <JSON>}`.
    private func subscriptions(_ configuration: [String: Any]?) -> ((PaymentEventSubscriptionBuilder) -> Void)? {
        let types = (configuration?["subscribedEvents"] as? [String] ?? []).compactMap(PaymentEventType.init(rawValue:))
        guard !types.isEmpty else { return nil }
        return { [weak self] builder in
            for type in types {
                builder.on(type) { event in
                    let payload = ResultJSON.jsonString(event.payload) ?? "{}"
                    DispatchQueue.main.async {
                        self?.onPaymentEvent?(["eventName": event.type, "payload": payload])
                    }
                }
            }
        }
    }

    private func embed(_ widget: UIView) {
        addSubview(widget)
        widget.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            widget.topAnchor.constraint(equalTo: topAnchor),
            widget.bottomAnchor.constraint(equalTo: bottomAnchor),
            widget.leadingAnchor.constraint(equalTo: leadingAnchor),
            widget.trailingAnchor.constraint(equalTo: trailingAnchor),
        ])
    }

    private static let cvcWidgetType = "cvcWidget"
}
