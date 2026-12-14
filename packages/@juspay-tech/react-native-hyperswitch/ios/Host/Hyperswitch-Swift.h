//
//  Hyperswitch-Swift.h
//  HyperswitchSdkReactNative
//
//  client-core's ObjC++ imports "Hyperswitch-Swift.h"; here that name finds this pod's Swift header.
//

#import "HyperReactPrelude.h"
#import <React/RCTBridgeModule.h>
#import <React/RCTComponent.h>

// Quoted for static libraries, framework form under use_frameworks!.
#if __has_include("HyperswitchSdkReactNative-Swift.h")
#import "HyperswitchSdkReactNative-Swift.h"
#else
#import <HyperswitchSdkReactNative/HyperswitchSdkReactNative-Swift.h>
#endif
