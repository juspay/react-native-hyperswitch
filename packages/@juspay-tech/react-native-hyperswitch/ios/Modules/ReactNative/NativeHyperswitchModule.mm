#import "NativeHyperswitchModule.h"
#import <React/RCTComponent.h>
#import <memory>
#import "SDKSurfaces.h"
#import "Hyperswitch-Swift.h"

// Bridge for NativeHyperswitchModule; NativeHyperswitchModuleImpl.swift does the work.
@implementation NativeHyperswitchModule {
    NativeHyperswitchModuleImpl *_impl;
}

- (instancetype)init
{
    if (self = [super init]) {
        _impl = [NativeHyperswitchModuleImpl new];
        _impl.surfaceOwner = ^id(NSNumber *rootTag) {
            return HSOwnerOfSDKSurface(rootTag.integerValue);
        };
    }
    return self;
}

// The React instance this module serves is going away (a reload, the app closing its host).
- (void)invalidate
{
    NativeHyperswitchModuleImpl *impl = _impl;
    dispatch_async(dispatch_get_main_queue(), ^{
        [impl invalidate];
    });
}

// The module name is the class name, which the JS spec looks up.
RCT_EXPORT_MODULE()

RCT_EXPORT_METHOD(initialise:(nonnull NSString *)publishableKey
                  platformPublishableKey:(nonnull NSString *)platformPublishableKey
                  profileId:(nonnull NSString *)profileId
                  environment:(nonnull NSString *)environment
                  customEndpoints:(nonnull NSDictionary *)customEndpoints
                  resolve:(nonnull RCTPromiseResolveBlock)resolve
                  reject:(nonnull RCTPromiseRejectBlock)reject)
{
    [[self moduleImpl] initialiseWithPublishableKey:publishableKey
                              platformPublishableKey:platformPublishableKey
                                           profileId:profileId
                                        environment:environment
                                    customEndpoints:customEndpoints
                                            resolve:resolve
                                             reject:reject];
}

RCT_EXPORT_METHOD(presentPaymentSheet:(nonnull NSDictionary *)params
                  resolve:(nonnull RCTPromiseResolveBlock)resolve
                  reject:(nonnull RCTPromiseRejectBlock)reject)
{
    [[self moduleImpl] presentPaymentSheet:params
                                   resolve:resolve
                                    reject:reject];
}

RCT_EXPORT_METHOD(getCustomerSavedPaymentMethods:(nonnull NSDictionary *)params
                  resolve:(nonnull RCTPromiseResolveBlock)resolve
                  reject:(nonnull RCTPromiseRejectBlock)reject)
{
    [[self moduleImpl] getCustomerSavedPaymentMethods:params
                                              resolve:resolve
                                               reject:reject];
}

RCT_EXPORT_METHOD(getCustomerLastUsedPaymentMethodData:(nonnull RCTPromiseResolveBlock)resolve
                  reject:(nonnull RCTPromiseRejectBlock)reject)
{
    [[self moduleImpl] getCustomerLastUsedPaymentMethodDataWithResolve:resolve
                                                                reject:reject];
}

RCT_EXPORT_METHOD(getCustomerDefaultSavedPaymentMethodData:(nonnull RCTPromiseResolveBlock)resolve
                  reject:(nonnull RCTPromiseRejectBlock)reject)
{
    [[self moduleImpl] getCustomerDefaultSavedPaymentMethodDataWithResolve:resolve
                                                                     reject:reject];
}

RCT_EXPORT_METHOD(getCustomerSavedPaymentMethodData:(nonnull RCTPromiseResolveBlock)resolve
                  reject:(nonnull RCTPromiseRejectBlock)reject)
{
    [[self moduleImpl] getCustomerSavedPaymentMethodDataWithResolve:resolve
                                                              reject:reject];
}

RCT_EXPORT_METHOD(confirmWithCustomerLastUsedPaymentMethod:(double)reactTag
                  resolve:(nonnull RCTPromiseResolveBlock)resolve
                  reject:(nonnull RCTPromiseRejectBlock)reject)
{
    [[self moduleImpl] confirmWithCustomerLastUsedPaymentMethod:reactTag
                                                        resolve:resolve
                                                         reject:reject];
}

RCT_EXPORT_METHOD(confirmWithCustomerDefaultPaymentMethod:(double)reactTag
                  resolve:(nonnull RCTPromiseResolveBlock)resolve
                  reject:(nonnull RCTPromiseRejectBlock)reject)
{
    [[self moduleImpl] confirmWithCustomerDefaultPaymentMethod:reactTag
                                                       resolve:resolve
                                                        reject:reject];
}

RCT_EXPORT_METHOD(confirmWithCustomerPaymentToken:(double)reactTag
                  token:(nonnull NSString *)token
                  resolve:(nonnull RCTPromiseResolveBlock)resolve
                  reject:(nonnull RCTPromiseRejectBlock)reject)
{
    [[self moduleImpl] confirmWithCustomerPaymentToken:reactTag
                                                 token:token
                                               resolve:resolve
                                                reject:reject];
}

RCT_EXPORT_METHOD(isGooglePaySupported:(nonnull RCTPromiseResolveBlock)resolve
                  reject:(nonnull RCTPromiseRejectBlock)reject)
{
    [[self moduleImpl] isGooglePaySupportedWithResolve:resolve reject:reject];
}

RCT_EXPORT_METHOD(isApplePaySupported:(nonnull RCTPromiseResolveBlock)resolve
                  reject:(nonnull RCTPromiseRejectBlock)reject)
{
    [[self moduleImpl] isApplePaySupportedWithResolve:resolve reject:reject];
}

RCT_EXPORT_METHOD(getWalletSession:(nonnull NSDictionary *)params
                  resolve:(nonnull RCTPromiseResolveBlock)resolve
                  reject:(nonnull RCTPromiseRejectBlock)reject)
{
    [[self moduleImpl] getWalletSessionWithParams:params resolve:resolve reject:reject];
}

RCT_EXPORT_METHOD(getSessionTag:(nonnull NSString *)sdkAuthorization
                  resolve:(nonnull RCTPromiseResolveBlock)resolve
                  reject:(nonnull RCTPromiseRejectBlock)reject)
{
    [[self moduleImpl] getSessionTag:sdkAuthorization resolve:resolve reject:reject];
}

RCT_EXPORT_METHOD(isWalletEligible:(nonnull NSString *)wallet
                  resolve:(nonnull RCTPromiseResolveBlock)resolve
                  reject:(nonnull RCTPromiseRejectBlock)reject)
{
    [[self moduleImpl] isWalletEligibleWithWallet:wallet resolve:resolve reject:reject];
}

RCT_EXPORT_METHOD(launchWallet:(nonnull NSString *)wallet
                  resolve:(nonnull RCTPromiseResolveBlock)resolve
                  reject:(nonnull RCTPromiseRejectBlock)reject)
{
    [[self moduleImpl] launchWalletWithWallet:wallet resolve:resolve reject:reject];
}

RCT_EXPORT_METHOD(updateIntentInit:(nonnull NSString *)sdkAuthorization
                  resolve:(nonnull RCTPromiseResolveBlock)resolve
                  reject:(nonnull RCTPromiseRejectBlock)reject)
{
    [[self moduleImpl] updateIntentInit:sdkAuthorization resolve:resolve reject:reject];
}

RCT_EXPORT_METHOD(updateIntentComplete:(nonnull NSString *)sdkAuthorization
                  newSdkAuthorization:(nonnull NSString *)newSdkAuthorization
                  resolve:(nonnull RCTPromiseResolveBlock)resolve
                  reject:(nonnull RCTPromiseRejectBlock)reject)
{
    [[self moduleImpl] updateIntentComplete:sdkAuthorization
                        newSdkAuthorization:newSdkAuthorization
                                    resolve:resolve
                                     reject:reject];
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
    return std::make_shared<facebook::react::NativeHyperswitchModuleSpecJSI>(params);
}

+ (BOOL)requiresMainQueueSetup
{
    return YES;
}

- (dispatch_queue_t)methodQueue
{
    return dispatch_get_main_queue();
}

- (NativeHyperswitchModuleImpl *)moduleImpl
{
    return _impl;
}

@end
