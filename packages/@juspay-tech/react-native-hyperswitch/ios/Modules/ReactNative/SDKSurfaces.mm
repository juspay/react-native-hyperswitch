//
//  SDKSurfaces.mm
//  HyperswitchSdkReactNative
//

#import "SDKSurfaces.h"

#import <React/RCTFabricSurface.h>
#import <React/RCTSurfacePresenter.h>

#import "Hyperswitch-Swift.h"

id HSOwnerOfSDKSurface(NSInteger rootTag)
{
    if (rootTag <= 0) {
        return nil;
    }
    // Nil until the SDK's host has started its first surface, when no tag can name one yet.
    RCTHost *host = HSSurfaceOwners.hostFactory.rootViewFactory.reactHost;
    RCTFabricSurface *surface = [host.surfacePresenter surfaceForRootTag:rootTag];
    return surface != nil ? [HSSurfaceOwners ownerOfSurface:surface] : nil;
}
