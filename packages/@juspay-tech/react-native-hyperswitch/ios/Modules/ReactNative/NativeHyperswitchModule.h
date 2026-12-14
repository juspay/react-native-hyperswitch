#if __has_include(<ReactCodegen/HyperswitchClientCoreSpec/HyperswitchClientCoreSpec.h>)
#import <ReactCodegen/HyperswitchClientCoreSpec/HyperswitchClientCoreSpec.h>
#else
#import "HyperswitchClientCoreSpec/HyperswitchClientCoreSpec.h"
#endif

#import <React/RCTInvalidating.h>

/** The merchant-facing native module; NativeHyperswitchModuleImpl.swift does the work. */
@interface NativeHyperswitchModule : NativeHyperswitchModuleSpecBase <NativeHyperswitchModuleSpec, RCTInvalidating>

@end
