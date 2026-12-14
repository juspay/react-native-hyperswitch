//
//  WrapperGlue.swift
//  HyperswitchSdkReactNative
//
//  What the wrapper's modules and views share: a session as JS names it, and the result JSON.
//

import Foundation
internal import React_RCTAppDelegate

/// Payment outcomes as JSON strings.
internal enum ResultJSON {

    /// A result as the SDK's pass-through APIs hand it out.
    static func of(_ payload: PaymentExitPayload) -> String {
        string([
            "status": payload.status,
            "type": payload.type,
            "code": payload.code,
            "message": payload.message,
        ])
    }

    static func failure(code: String?, message: String) -> String {
        string(["status": "failed", "code": code, "message": message, "error": message])
    }

    static func success(code: String? = nil) -> String {
        string(["status": "succeeded", "code": code])
    }

    /// The `{code: "success"}` acknowledgement the session-setup calls resolve with.
    static func initialized(_ message: String) -> String {
        string(["code": "success", "message": message])
    }

    static var notInitialised: String {
        failure(code: "NOT_INITIALISED", message: "SDK not initialized. Call initialise first.")
    }

    static var missingAuthorization: String {
        failure(code: "INVALID_PARAMS", message: "paymentSessionConfig.sdkAuthorization is required")
    }

    /// JSON text of [object]; nil values are left out.
    static func string(_ object: [String: Any?]) -> String {
        jsonString(object.compactMapValues { $0 }) ?? "{}"
    }

    static func jsonString(_ object: Any) -> String? {
        guard JSONSerialization.isValidJSONObject(object),
            let data = try? JSONSerialization.data(withJSONObject: object),
            let text = String(data: data, encoding: .utf8)
        else { return nil }
        return text
    }
}

/// One SDK session as JS names it, by every `sdkAuthorization` it has had; its module holds it.
internal final class WrapperSession {

    /// Every authorization this session has run under, oldest first; the last is current.
    private(set) var authorizations: [String]
    /// The SDK session, once it has started.
    private(set) var session: PaymentSession?
    /// Who waits for the SDK session while it starts; nil when it is not starting.
    private var waiters: [(PaymentSession?) -> Void]?
    /// The intent update between `updateIntentInit` and `updateIntentComplete`.
    var update: PendingIntentUpdate?

    init(authorization: String) {
        authorizations = [authorization]
    }

    /// The authorization the SDK session runs under, or will start under.
    var authorization: String { authorizations[authorizations.count - 1] }

    func answers(to sdkAuthorization: String) -> Bool {
        authorizations.contains(sdkAuthorization)
    }

    var isStarting: Bool { waiters != nil }

    /// Calls [completion] once the SDK session has started. False when nothing is starting it yet.
    func awaitStart(_ completion: @escaping (PaymentSession?) -> Void) -> Bool {
        if waiters != nil {
            waiters?.append(completion)
            return true
        }
        waiters = [completion]
        return false
    }

    /// The SDK session started, or will not (nil): everyone waiting for it is told.
    func started(_ session: PaymentSession?) {
        self.session = session
        let waiting = waiters ?? []
        waiters = nil
        waiting.forEach { $0(session) }
    }

    /// An intent update moved the session to [sdkAuthorization].
    func move(to sdkAuthorization: String) {
        authorizations.removeAll { $0 == sdkAuthorization }
        authorizations.append(sdkAuthorization)
    }

    /// Closes the SDK session, which fails whatever still waits on it.
    func close() {
        session?.close()
        session = nil
    }
}

/// One session-level intent update, between `updateIntentInit` and `updateIntentComplete`.
internal final class PendingIntentUpdate {
    var initResolve: Once?
    var provide: ((String) -> Void)?
    var next: String?
    var completion: Once?
    var result: UpdateIntentResult?
    /// No SDK session when the update began: the new authorization is only recorded.
    var noSession = false
    init(_ initResolve: Once?) { self.initResolve = initResolve }
}

/// `SurfaceOwners`, for this pod's ObjC++ (SDKSurfaces.mm).
@objc(HSSurfaceOwners)
internal final class SurfaceOwnersBridge: NSObject {

    /// The factory of the SDK's React host, which knows every surface of the SDK by root tag.
    @objc static var hostFactory: RCTReactNativeFactory { RNViewManager.shared.factory }

    @objc(ownerOfSurface:)
    static func owner(of surface: AnyObject) -> AnyObject? {
        SurfaceOwners.owner(of: surface)
    }
}

extension PaymentMethod {
    /// The saved payment method as JS receives it, with snake_case keys.
    var wrapperJSON: [String: Any] {
        var json: [String: Any?] = [
            "payment_token": paymentToken,
            "payment_method_id": paymentMethodId,
            "customer_id": customerId,
            "payment_method": paymentMethod,
            "payment_method_type": paymentMethodType,
            "payment_method_issuer": paymentMethodIssuer,
            "payment_method_issuer_code": paymentMethodIssuerCode,
            "recurring_enabled": recurringEnabled,
            "installment_payment_enabled": installmentPaymentEnabled,
            "payment_experience": paymentExperience,
            "metadata": metadata,
            "created": created,
            "bank": bank,
            "surcharge_details": surchargeDetails,
            "requires_cvv": requiresCvv,
            "last_used_at": lastUsedAt,
            "default_payment_method_set": defaultPaymentMethodSet,
            "billing": billing,
        ]
        if let card {
            let cardJSON: [String: Any] = [
                "scheme": card.scheme,
                "issuer_country": card.issuerCountry,
                "last4_digits": card.last4Digits,
                "expiry_month": card.expiryMonth,
                "expiry_year": card.expiryYear,
                "card_token": card.cardToken ?? NSNull(),
                "card_holder_name": card.cardHolderName,
                "card_fingerprint": card.cardFingerprint ?? NSNull(),
                "nick_name": card.nickName,
                "card_network": card.cardNetwork,
                "card_isin": card.cardIsin,
                "card_issuer": card.cardIssuer,
                "card_type": card.cardType,
                "saved_to_locker": card.savedToLocker,
            ]
            json["card"] = cardJSON
        } else {
            json["card"] = NSNull()
        }
        return json.mapValues { $0 ?? NSNull() }
    }
}
