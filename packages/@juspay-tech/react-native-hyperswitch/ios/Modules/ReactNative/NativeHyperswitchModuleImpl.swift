//
//  NativeHyperswitchModuleImpl.swift
//  HyperswitchSdkReactNative
//

import Foundation
import PassKit
internal import React

@objc(NativeHyperswitchModuleImpl)
final class NativeHyperswitchModuleImpl: NSObject {

    /// The owner of an SDK surface, by the surface's root tag (SDKSurfaces.h); the module sets it.
    @objc var surfaceOwner: ((NSNumber) -> AnyObject?)?

    /// The SDK as last configured by `initialise`; nil before that.
    private var hyperswitch: Hyperswitch?
    /// The sessions JS has named; holding them here keeps them alive.
    private var sessions: [WrapperSession] = []
    private var savedMethods: PaymentSessionHandlerImpl?
    /// The session the last `getWalletSession` named; the wallet buttons check and pay with it.
    private var walletSession: PaymentSession?

    // MARK: - initialise

    @objc(initialiseWithPublishableKey:platformPublishableKey:profileId:environment:customEndpoints:resolve:reject:)
    func initialise(
        publishableKey: String,
        platformPublishableKey: String,
        profileId: String,
        environment: String,
        customEndpoints: [String: Any],
        resolve: @escaping RCTPromiseResolveBlock,
        reject: @escaping RCTPromiseRejectBlock
    ) {
        let endpoints: CustomEndpointConfiguration?
        if let overrides = customEndpoints["overrideEndpoints"] as? [String: Any] {
            endpoints = .overrideEndpoints(
                OverrideEndpointConfiguration(
                    customBackendEndpoint: overrides["customBackendEndpoint"] as? String,
                    customAssetEndpoint: overrides["customAssetEndpoint"] as? String,
                    customSDKConfigEndpoint: overrides["customSDKConfigEndpoint"] as? String,
                    customConfirmEndpoint: overrides["customConfirmEndpoint"] as? String,
                    customAirborneEndpoint: overrides["customAirborneEndpoint"] as? String,
                    customLoggingEndpoint: overrides["customLoggingEndpoint"] as? String
                )
            )
        } else if let common = customEndpoints["commonEndpoint"] as? String, !common.isEmpty {
            endpoints = .commonEndpoint(common)
        } else {
            endpoints = nil
        }

        let environmentValue: HyperswitchEnvironment?
        switch environment.uppercased() {
        case "PROD", "PRODUCTION": environmentValue = .production
        case "SANDBOX": environmentValue = .sandbox
        case "INTEG": environmentValue = .integ
        default: environmentValue = nil
        }

        // Replaces the SDK configuration: every session of the previous one is closed.
        closeSessions()
        hyperswitch = Hyperswitch(
            configuration: HyperswitchConfiguration(
                publishableKey: publishableKey,
                profileId: profileId.isEmpty ? nil : profileId,
                customEndpoints: endpoints,
                environment: environmentValue
            )
        )
        resolve(UUID().uuidString)
    }

    /// The React instance this module serves is going away: its sessions go with it.
    @objc func invalidate() {
        closeSessions()
        hyperswitch = nil
    }

    private func closeSessions() {
        let closing = sessions
        sessions = []
        closing.forEach { $0.close() }
        savedMethods = nil
        walletSession = nil
    }

    // MARK: - sessions

    /// The session [sdkAuthorization] names, if JS has named it before.
    private func named(_ sdkAuthorization: String) -> WrapperSession? {
        sessions.first { $0.answers(to: sdkAuthorization) }
    }

    private func name(_ sdkAuthorization: String) -> WrapperSession {
        if let known = named(sdkAuthorization) { return known }
        let session = WrapperSession(authorization: sdkAuthorization)
        sessions.append(session)
        return session
    }

    /// The SDK session [sdkAuthorization] names, started if needed; nil when the SDK is not configured.
    private func started(_ sdkAuthorization: String, _ completion: @escaping (PaymentSession?) -> Void) {
        guard let hyperswitch else { return completion(nil) }
        let named = name(sdkAuthorization)
        if let session = named.session { return completion(session) }
        if named.awaitStart(completion) { return }
        Task { @MainActor [weak self] in
            let session = await hyperswitch.initPaymentSession(
                configuration: PaymentSessionConfiguration(sdkAuthorization: named.authorization)
            )
            // `initialise` or `invalidate` closed this session while it started.
            guard let self, self.sessions.contains(where: { $0 === named }) else {
                session.close()
                named.started(nil)
                return
            }
            named.started(session)
        }
    }

    /// An intent update moved [named] to [sdkAuthorization]; a session already named by it gives way.
    private func move(_ named: WrapperSession, to sdkAuthorization: String) {
        guard !sdkAuthorization.isEmpty else { return }
        let displaced = sessions.filter { $0 !== named && $0.answers(to: sdkAuthorization) }
        sessions.removeAll { other in displaced.contains { $0 === other } }
        displaced.forEach { $0.close() }
        named.move(to: sdkAuthorization)
    }

    /// The tag of the session [sdkAuthorization] names: `{status: "succeeded", sessionTag}`.
    @objc(getSessionTag:resolve:reject:)
    func getSessionTag(
        sdkAuthorization: String,
        resolve: @escaping RCTPromiseResolveBlock,
        reject: @escaping RCTPromiseRejectBlock
    ) {
        let once = Once(resolve)
        guard hyperswitch != nil else { return once(ResultJSON.notInitialised) }
        guard !sdkAuthorization.isEmpty else { return once(ResultJSON.missingAuthorization) }
        started(sdkAuthorization) { session in
            guard let tag = session?.sessionTag else { return once(ResultJSON.notInitialised) }
            once(ResultJSON.string(["status": "succeeded", "sessionTag": tag]))
        }
    }

    // MARK: - payment sheet

    @objc(presentPaymentSheet:resolve:reject:)
    func presentPaymentSheet(
        params: [String: Any],
        resolve: @escaping RCTPromiseResolveBlock,
        reject: @escaping RCTPromiseRejectBlock
    ) {
        let once = Once(resolve)
        withSession(params, once) { session in
            guard let viewController = RCTPresentedViewController() else {
                return once(ResultJSON.failure(code: "NO_VIEW_CONTROLLER", message: "Could not find presented view controller"))
            }
            session.presentPaymentSheetWithParams(
                viewController: viewController,
                params: params["configuration"] as? [String: Any] ?? [:],
                rawCompletion: { once(ResultJSON.of($0)) }
            )
        }
    }

    // MARK: - saved payment methods

    @objc(getCustomerSavedPaymentMethods:resolve:reject:)
    func getCustomerSavedPaymentMethods(
        params: [String: Any]?,
        resolve: @escaping RCTPromiseResolveBlock,
        reject: @escaping RCTPromiseRejectBlock
    ) {
        let once = Once(resolve)
        withSession(params, once) { [weak self] session in
            session.getCustomerSavedPaymentMethods(
                { handler in
                    DispatchQueue.main.async {
                        // The SDK's own handler type, whose pass-through confirms answer raw.
                        self?.savedMethods = handler as? PaymentSessionHandlerImpl
                        once(ResultJSON.initialized("Saved payment methods is initialized"))
                    }
                },
                configuration: Self.savedMethodsConfiguration(params?["configuration"] as? [String: Any])
            )
        }
    }

    @objc(getCustomerLastUsedPaymentMethodDataWithResolve:reject:)
    func getCustomerLastUsedPaymentMethodData(
        resolve: @escaping RCTPromiseResolveBlock,
        reject: @escaping RCTPromiseRejectBlock
    ) {
        resolvePaymentMethod(resolve) { $0.getCustomerLastUsedPaymentMethodData() }
    }

    @objc(getCustomerDefaultSavedPaymentMethodDataWithResolve:reject:)
    func getCustomerDefaultSavedPaymentMethodData(
        resolve: @escaping RCTPromiseResolveBlock,
        reject: @escaping RCTPromiseRejectBlock
    ) {
        resolvePaymentMethod(resolve) { $0.getCustomerDefaultSavedPaymentMethodData() }
    }

    @objc(getCustomerSavedPaymentMethodDataWithResolve:reject:)
    func getCustomerSavedPaymentMethodData(
        resolve: @escaping RCTPromiseResolveBlock,
        reject: @escaping RCTPromiseRejectBlock
    ) {
        guard let handler = savedMethods else { return resolve(Self.noSavedMethodsHandler) }
        switch handler.getCustomerSavedPaymentMethodData() {
        case .success(let methods):
            resolve(ResultJSON.jsonString(methods.map(\.wrapperJSON)) ?? "[]")
        case .failure(let error):
            resolve(ResultJSON.failure(code: error.code, message: error.message))
        }
    }

    @objc(confirmWithCustomerLastUsedPaymentMethod:resolve:reject:)
    func confirmWithCustomerLastUsedPaymentMethod(
        reactTag: Double,
        resolve: @escaping RCTPromiseResolveBlock,
        reject: @escaping RCTPromiseRejectBlock
    ) {
        confirmSaved(surfaceTag: Int(reactTag), lastUsed: true, resolve: resolve)
    }

    @objc(confirmWithCustomerDefaultPaymentMethod:resolve:reject:)
    func confirmWithCustomerDefaultPaymentMethod(
        reactTag: Double,
        resolve: @escaping RCTPromiseResolveBlock,
        reject: @escaping RCTPromiseRejectBlock
    ) {
        confirmSaved(surfaceTag: Int(reactTag), lastUsed: false, resolve: resolve)
    }

    @objc(confirmWithCustomerPaymentToken:token:resolve:reject:)
    func confirmWithCustomerPaymentToken(
        reactTag: Double,
        token: String,
        resolve: @escaping RCTPromiseResolveBlock,
        reject: @escaping RCTPromiseRejectBlock
    ) {
        let once = Once(resolve)
        guard let handler = savedMethods else { return once(Self.noSavedMethodsHandler) }
        guard !token.isEmpty else {
            return once(ResultJSON.failure(code: "INVALID_PARAMS", message: "Token cannot be null"))
        }
        handler.confirmWithCustomerPaymentToken(paymentToken: token, rawResultHandler: { once(ResultJSON.of($0)) })
    }

    // MARK: - platform pay

    @objc(isGooglePaySupportedWithResolve:reject:)
    func isGooglePaySupported(resolve: @escaping RCTPromiseResolveBlock, reject: @escaping RCTPromiseRejectBlock) {
        resolve(false)
    }

    @objc(isApplePaySupportedWithResolve:reject:)
    func isApplePaySupported(resolve: @escaping RCTPromiseResolveBlock, reject: @escaping RCTPromiseRejectBlock) {
        resolve(PKPaymentAuthorizationController.canMakePayments())
    }

    // MARK: - wallet buttons

    @objc(getWalletSessionWithParams:resolve:reject:)
    func getWalletSession(
        params: [String: Any]?,
        resolve: @escaping RCTPromiseResolveBlock,
        reject: @escaping RCTPromiseRejectBlock
    ) {
        let once = Once(resolve)
        withSession(params, once) { [weak self] session in
            self?.walletSession = session
            // Resolves once the session knows whether Apple Pay can pay for it.
            session.isApplePaySupported { _ in once(ResultJSON.initialized("Wallet session is initialized")) }
        }
    }

    /// Eligible when the device can pay with Apple Pay and the payment takes it.
    @objc(isWalletEligibleWithWallet:resolve:reject:)
    func isWalletEligible(wallet: String, resolve: @escaping RCTPromiseResolveBlock, reject: @escaping RCTPromiseRejectBlock) {
        guard wallet == "apple_pay", let session = walletSession, session.canMakePayment() else { return resolve(false) }
        session.isApplePaySupported { resolve($0) }
    }

    @objc(launchWalletWithWallet:resolve:reject:)
    func launchWallet(wallet: String, resolve: @escaping RCTPromiseResolveBlock, reject: @escaping RCTPromiseRejectBlock) {
        let once = Once(resolve)
        guard let session = walletSession else {
            return once(ResultJSON.failure(code: "NOT_INITIALISED", message: "Wallet session handler not initialized."))
        }
        guard wallet == "apple_pay" else {
            return once(ResultJSON.failure(code: "WALLET_NOT_SUPPORTED", message: "\(wallet) is not supported on iOS"))
        }
        session.launchApplePay(rawCompletion: { once(ResultJSON.of($0)) })
    }

    // MARK: - updateIntent

    @objc(updateIntentInit:resolve:reject:)
    func updateIntentInit(
        sdkAuthorization: String,
        resolve: @escaping RCTPromiseResolveBlock,
        reject: @escaping RCTPromiseRejectBlock
    ) {
        let once = Once(resolve)
        let named = name(sdkAuthorization)
        guard named.update == nil else {
            return once(ResultJSON.failure(code: "ALREADY_IN_PROGRESS", message: "updateIntent already in progress"))
        }
        let pending = PendingIntentUpdate(once)
        named.update = pending
        let begin: (PaymentSession?) -> Void = { [weak self] session in
            guard let session else {
                // The SDK was configured again while the session started.
                if named.update === pending { named.update = nil }
                pending.initResolve = nil
                return once(ResultJSON.failure(code: "SESSION_CLOSED", message: "The payment session was closed"))
            }
            session.updateIntent(
                authorizationProvider: { provide in
                    DispatchQueue.main.async {
                        pending.provide = provide
                        pending.initResolve?(ResultJSON.success())
                        pending.initResolve = nil
                    }
                },
                completion: { result in
                    DispatchQueue.main.async { self?.finishUpdate(named, pending, result) }
                }
            )
        }
        if let session = named.session {
            begin(session)
        } else if named.isStarting {
            _ = named.awaitStart(begin)
        } else {
            // Nothing on screen yet: the new authorization applies from the next native call.
            pending.noSession = true
            pending.initResolve = nil
            once(ResultJSON.success(code: "NO_SESSION"))
        }
    }

    @objc(updateIntentComplete:newSdkAuthorization:resolve:reject:)
    func updateIntentComplete(
        sdkAuthorization: String,
        newSdkAuthorization: String,
        resolve: @escaping RCTPromiseResolveBlock,
        reject: @escaping RCTPromiseRejectBlock
    ) {
        let once = Once(resolve)
        let named = name(sdkAuthorization)
        guard let pending = named.update, !pending.noSession else {
            named.update = nil
            // No SDK session to update, unless one started while the merchant resolved the intent.
            let record: (PaymentSession?) -> Void = { [weak self] live in
                guard let live, !newSdkAuthorization.isEmpty else {
                    self?.move(named, to: newSdkAuthorization)
                    return once(ResultJSON.success())
                }
                live.updateIntent(
                    authorizationProvider: { provide in provide(newSdkAuthorization) },
                    completion: { result in
                        DispatchQueue.main.async {
                            if case .success = result { self?.move(named, to: newSdkAuthorization) }
                            once(Self.updateJSON(result))
                        }
                    }
                )
            }
            if named.isStarting {
                _ = named.awaitStart(record)
            } else {
                record(named.session)
            }
            return
        }
        if let result = pending.result {
            named.update = nil
            return once(Self.updateJSON(result))
        }
        guard let provide = pending.provide else {
            return once(ResultJSON.failure(code: "NOT_READY", message: "updateIntentInit has not finished"))
        }
        pending.completion = once
        pending.provide = nil
        pending.next = newSdkAuthorization
        // An empty authorization cancels the update (the SDK's convention).
        provide(newSdkAuthorization)
    }

    private func finishUpdate(_ named: WrapperSession, _ pending: PendingIntentUpdate, _ result: UpdateIntentResult) {
        if case .success = result, let next = pending.next {
            move(named, to: next)
        }
        pending.result = result
        if let initResolve = pending.initResolve {
            // The update never started, and JS does not complete it, so it ends here.
            initResolve(Self.updateJSON(result))
            pending.initResolve = nil
            if named.update === pending { named.update = nil }
            return
        }
        if let completion = pending.completion {
            completion(Self.updateJSON(result))
            if named.update === pending { named.update = nil }
        }
    }

    private static func updateJSON(_ result: UpdateIntentResult) -> String {
        switch result {
        case .success: return ResultJSON.success()
        case .cancelled: return ResultJSON.string(["status": "cancelled"])
        case .failure(let error):
            let error = error as NSError
            return ResultJSON.failure(
                code: error.domain.isEmpty ? "UPDATE_INTENT_FAILED" : error.domain,
                message: error.userInfo["message"] as? String ?? error.localizedDescription
            )
        }
    }

    // MARK: - helpers

    private static var noSavedMethodsHandler: String {
        ResultJSON.failure(code: "NOT_INITIALISED", message: "Payment session handler not initialized.")
    }

    static func sdkAuthorization(_ params: [String: Any]?) -> String? {
        guard let auth = (params?["paymentSessionConfig"] as? [String: Any])?["sdkAuthorization"] as? String,
            !auth.isEmpty
        else { return nil }
        return auth
    }

    private static func savedMethodsConfiguration(_ configuration: [String: Any]?) -> SavedPaymentMethodsConfiguration? {
        let layout = (configuration?["paymentMethodLayout"] as? [String: Any])?["savedMethodCustomization"] as? [String: Any]
        guard let hidden = layout?["hiddenPaymentMethods"] as? [String] ?? configuration?["hiddenPaymentMethods"] as? [String] else {
            return nil
        }
        return SavedPaymentMethodsConfiguration(hiddenPaymentMethods: hidden)
    }

    /// Runs [block] with the SDK session `params.paymentSessionConfig.sdkAuthorization` names.
    private func withSession(_ params: [String: Any]?, _ once: Once, _ block: @escaping (PaymentSession) -> Void) {
        guard hyperswitch != nil else { return once(ResultJSON.notInitialised) }
        guard let auth = Self.sdkAuthorization(params) else { return once(ResultJSON.missingAuthorization) }
        started(auth) { session in
            guard let session else { return once(ResultJSON.notInitialised) }
            block(session)
        }
    }

    private func resolvePaymentMethod(
        _ resolve: @escaping RCTPromiseResolveBlock,
        _ read: (any PaymentSessionHandler) -> Result<PaymentMethod, PMError>
    ) {
        guard let handler = savedMethods else { return resolve(Self.noSavedMethodsHandler) }
        switch read(handler) {
        case .success(let method):
            resolve(ResultJSON.jsonString(method.wrapperJSON) ?? "{}")
        case .failure(let error):
            resolve(ResultJSON.failure(code: error.code, message: error.message))
        }
    }

    /// [surfaceTag] names the CVC widget to take the CVC from: the tag its view reported to JS.
    private func confirmSaved(surfaceTag: Int, lastUsed: Bool, resolve: @escaping RCTPromiseResolveBlock) {
        let once = Once(resolve)
        guard let handler = savedMethods else { return once(Self.noSavedMethodsHandler) }
        let method = lastUsed ? handler.getCustomerLastUsedPaymentMethodData() : handler.getCustomerDefaultSavedPaymentMethodData()
        let pm: PaymentMethod
        switch method {
        case .success(let value): pm = value
        case .failure(let error): return once(ResultJSON.failure(code: error.code, message: error.message))
        }
        let onResult: (PaymentExitPayload) -> Void = { once(ResultJSON.of($0)) }
        if surfaceTag > 0 && pm.requiresCvv && pm.paymentMethod == "card" {
            // Surface tag → surface → its owner, the widget itself.
            guard let cvcWidget = surfaceOwner?(NSNumber(value: surfaceTag)) as? CVCWidget else {
                return once(ResultJSON.failure(code: "NO_WIDGET", message: "CvcWidget not found at reactTag \(surfaceTag)"))
            }
            if lastUsed {
                handler.confirmWithCustomerLastUsedPaymentMethod(cvcWidget: cvcWidget, rawResultHandler: onResult)
            } else {
                handler.confirmWithCustomerDefaultPaymentMethod(cvcWidget: cvcWidget, rawResultHandler: onResult)
            }
        } else if lastUsed {
            handler.confirmWithCustomerLastUsedPaymentMethod(rawResultHandler: onResult)
        } else {
            handler.confirmWithCustomerDefaultPaymentMethod(rawResultHandler: onResult)
        }
    }
}

/// Resolves a promise once; later calls (late callbacks, a reloaded JS context) are dropped.
internal final class Once {
    private var resolve: RCTPromiseResolveBlock?
    init(_ resolve: @escaping RCTPromiseResolveBlock) { self.resolve = resolve }
    func callAsFunction(_ value: Any) {
        let resolve = self.resolve
        self.resolve = nil
        resolve?(value)
    }
}
