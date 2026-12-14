//
//  SDKSurfaces.h
//  HyperswitchSdkReactNative
//
//  Finds an SDK object from a surface root tag JS holds: root tag → surface → owner.
//

#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

#ifdef __cplusplus
extern "C" {
#endif

/// The owner of the SDK surface with [rootTag]; nil when no such surface is running. Main thread.
id _Nullable HSOwnerOfSDKSurface(NSInteger rootTag);

#ifdef __cplusplus
}
#endif

NS_ASSUME_NONNULL_END
