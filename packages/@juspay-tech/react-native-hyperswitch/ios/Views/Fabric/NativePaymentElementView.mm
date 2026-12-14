//
//  NativePaymentElementView.mm
//
//  Fabric host view for HyperswitchPaymentWidget; NativePaymentWidgetView hosts the SDK's widget.
//

#import "NativePaymentElementView.h"

#import <React/RCTBridgeModule.h>
#import <React/RCTComponent.h>
#import <React/RCTConversions.h>

#include <folly/json.h>

#import <react/renderer/components/HyperswitchClientCoreSpec/ComponentDescriptors.h>
#import <react/renderer/components/HyperswitchClientCoreSpec/EventEmitters.h>
#import <react/renderer/components/HyperswitchClientCoreSpec/Props.h>
#import <react/renderer/components/HyperswitchClientCoreSpec/RCTComponentViewHelpers.h>
#import "RCTFabricComponentsPlugins.h"

#import "SDKSurfaces.h"
#import "Hyperswitch-Swift.h"

using namespace facebook::react;

// ── Helper: folly::dynamic → NSDictionary via JSON round-trip ────────────────
static NSDictionary * _Nullable dynamicToDict(const folly::dynamic &dyn)
{
    if (dyn.isNull() || (!dyn.isObject() && !dyn.isArray())) {
        return nil;
    }
    NSString *json = [NSString stringWithUTF8String:folly::toJson(dyn).c_str()];
    if (!json) return nil;
    NSData *data = [json dataUsingEncoding:NSUTF8StringEncoding];
    id obj = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
    return [obj isKindOfClass:[NSDictionary class]] ? (NSDictionary *)obj : nil;
}

@interface NativePaymentElementView () <RCTHyperswitchPaymentWidgetViewProtocol>
@end

@implementation NativePaymentElementView {
    NativePaymentWidgetView *_widgetView;
    // Props are applied before the event emitter is attached, so both are kept until there is one.
    NSInteger _surfaceTag;
    BOOL _sessionLost;
}

+ (ComponentDescriptorProvider)componentDescriptorProvider
{
    return concreteComponentDescriptorProvider<HyperswitchPaymentWidgetComponentDescriptor>();
}

- (instancetype)initWithFrame:(CGRect)frame
{
    if (self = [super initWithFrame:frame]) {
        static const auto defaultProps = std::make_shared<const HyperswitchPaymentWidgetProps>();
        _props = defaultProps;

        _widgetView = [[NativePaymentWidgetView alloc] initWithFrame:frame];
        _widgetView.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
        [self addSubview:_widgetView];
        [self setupEventForwarding];

        self.contentView = _widgetView;
    }
    return self;
}

- (void)prepareForRecycle
{
    [super prepareForRecycle];
    // A recycled view must not keep showing the previous widget, nor speak for it.
    [_widgetView teardown];
    _surfaceTag = 0;
    _sessionLost = NO;
}

- (void)updateEventEmitter:(const EventEmitter::Shared &)eventEmitter
{
    [super updateEventEmitter:eventEmitter];
    [self reportToJS];
}

/// Sends what JS has not been told yet: the surface tag, and a session tag that named no session.
- (void)reportToJS
{
    auto em = std::dynamic_pointer_cast<const HyperswitchPaymentWidgetEventEmitter>(_eventEmitter);
    if (!em) return;
    if (_surfaceTag > 0) {
        HyperswitchPaymentWidgetEventEmitter::OnSurface surface;
        surface.surfaceTag = (int)_surfaceTag;
        em->onSurface(std::move(surface));
    }
    if (_sessionLost) {
        _sessionLost = NO;
        const auto &props = *std::static_pointer_cast<HyperswitchPaymentWidgetProps const>(_props);
        HyperswitchPaymentWidgetEventEmitter::OnSessionLost lost;
        lost.sessionTag = props.sessionTag;
        em->onSessionLost(std::move(lost));
    }
}

#pragma mark - Props

- (void)updateProps:(Props::Shared const &)props
           oldProps:(Props::Shared const &)oldProps
{
    const auto &p = *std::static_pointer_cast<HyperswitchPaymentWidgetProps const>(props);

    NSString *widgetType = [NSString stringWithUTF8String:p.widgetType.c_str()];

    _widgetView.widgetType = widgetType.length > 0 ? widgetType : nil;
    _widgetView.sessionTag = @(p.sessionTag);
    _widgetView.options = dynamicToDict(p.options);

    // `super` first: what the inner view reports while applying the props is read against them.
    [super updateProps:props oldProps:oldProps];

    // Fabric does not call didSetProps: itself.
    [_widgetView didSetProps];
}

- (void)layoutSubviews
{
    [super layoutSubviews];
    _widgetView.frame = self.bounds;
}

#pragma mark - Event forwarding (inner UIView → Fabric event emitter)

- (void)setupEventForwarding
{
    __weak NativePaymentElementView *weakSelf = self;

    // The SDK's objects are found by the root tag of their surface on the SDK's React host.
    _widgetView.surfaceOwner = ^id(NSNumber *rootTag) {
        return HSOwnerOfSDKSurface(rootTag.integerValue);
    };

    _widgetView.onSurface = ^(NSNumber *surfaceTag) {
        NativePaymentElementView *strongSelf = weakSelf;
        if (!strongSelf) return;
        strongSelf->_surfaceTag = surfaceTag.integerValue;
        [strongSelf reportToJS];
    };

    _widgetView.onSessionLost = ^{
        NativePaymentElementView *strongSelf = weakSelf;
        if (!strongSelf) return;
        strongSelf->_sessionLost = YES;
        [strongSelf reportToJS];
    };

    _widgetView.onPaymentResult = ^(NSDictionary *event) {
        NativePaymentElementView *strongSelf = weakSelf;
        if (!strongSelf) return;
        auto em = std::dynamic_pointer_cast<const HyperswitchPaymentWidgetEventEmitter>(strongSelf->_eventEmitter);
        if (!em) return;

        NSString *payload = event[@"payload"] ?: @"";
        HyperswitchPaymentWidgetEventEmitter::OnPaymentResult result;
        result.eventName = std::string("paymentResult");
        result.payload = std::string([payload UTF8String]);
        em->onPaymentResult(std::move(result));
    };

    _widgetView.onPaymentEvent = ^(NSDictionary *event) {
        NativePaymentElementView *strongSelf = weakSelf;
        if (!strongSelf) return;
        auto em = std::dynamic_pointer_cast<const HyperswitchPaymentWidgetEventEmitter>(strongSelf->_eventEmitter);
        if (!em) return;

        NSString *eventName = event[@"eventName"] ?: @"";
        NSString *payload = event[@"payload"] ?: @"";

        HyperswitchPaymentWidgetEventEmitter::OnPaymentEvent paymentEvent;
        paymentEvent.eventName = std::string([eventName UTF8String]);
        paymentEvent.payload = std::string([payload UTF8String]);
        em->onPaymentEvent(std::move(paymentEvent));
    };
}

@end

// Registers the component for codegenConfig.ios.componentProvider.
Class<RCTComponentViewProtocol> NativePaymentElementViewCls(void)
{
    return NativePaymentElementView.class;
}
