//
//  NativeWidgetHelperModule.mm
//  HyperswitchSdkReactNative
//
//  TurboModule for widget operations; NativeWidgetHelperModuleImpl.swift does the work.
//

#import "NativeWidgetHelperModule.h"
#import "SDKSurfaces.h"
#import "Hyperswitch-Swift.h"

#if __has_include(<ReactCodegen/HyperswitchClientCoreSpec/HyperswitchClientCoreSpec.h>)
#import <ReactCodegen/HyperswitchClientCoreSpec/HyperswitchClientCoreSpec.h>
#else
#import "HyperswitchClientCoreSpec/HyperswitchClientCoreSpec.h"
#endif

@interface NativeWidgetHelperModule () <NativeWidgetHelperModuleSpec>
@end

@implementation NativeWidgetHelperModule {
    NativeWidgetHelperModuleImpl *_impl;
}

RCT_EXPORT_MODULE(NativeWidgetHelperModule);

- (instancetype)init
{
    if (self = [super init]) {
        _impl = [NativeWidgetHelperModuleImpl new];
    }
    return self;
}

+ (BOOL)requiresMainQueueSetup
{
    return NO;
}

RCT_EXPORT_METHOD(confirmPayment:(double)surfaceTag
                  callback:(RCTResponseSenderBlock)callback)
{
    dispatch_async(dispatch_get_main_queue(), ^{
        [self->_impl confirmPaymentWithSurfaceOwner:HSOwnerOfSDKSurface((NSInteger)surfaceTag) callback:callback];
    });
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
    return std::make_shared<facebook::react::NativeWidgetHelperModuleSpecJSI>(params);
}

@end
