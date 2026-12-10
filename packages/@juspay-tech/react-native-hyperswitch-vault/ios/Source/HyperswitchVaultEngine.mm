#import "HyperswitchVaultEngine.h"

#import <React/RCTBundleManager.h>
#import <React/RCTComponentViewFactory.h>
#import <React/RCTConvert.h>
#import <React/RCTSurfaceHostingProxyRootView.h>
#import <React/RCTSurfaceProtocol.h>
#import <ReactAppDependencyProvider/RCTAppDependencyProvider.h>
#import <React-RCTAppDelegate/RCTDefaultReactNativeFactoryDelegate.h>
#import <React-RCTAppDelegate/RCTReactNativeFactory.h>
#import <React-RCTAppDelegate/RCTRootViewFactory.h>

#import "HyperswitchVaultForm.h"
#import "HyperswitchVaultHostedModule.h"

@interface HyperswitchVaultEngine ()
/* `factory`'s JavaScript had a fatal error. Main thread. */
- (void)factoryStopped:(RCTReactNativeFactory *)factory;
@end

#pragma mark - Surface

@interface HyperswitchVaultSurface ()
@property (nonatomic, weak) HyperswitchVaultEngine *engine;
@property (nonatomic, strong) UIView *rootView;
@property (nonatomic, strong, nullable) id<RCTSurfaceProtocol> surface;
@property (nonatomic, weak, readwrite, nullable) id<HyperswitchVaultEventTarget> owner;
@end

@implementation HyperswitchVaultSurface

- (NSInteger)rootTag
{
  return _surface != nil ? _surface.rootTag : -1;
}

- (UIView *)view
{
  return _rootView;
}

- (void)update:(NSDictionary *)props
{
  _surface.properties = props;
}

- (void)stop
{
  [_engine forget:self];
  _owner = nil;
  [_surface stop];
  [_rootView removeFromSuperview];
}

@end

#pragma mark - What the second host can reach

/*
 * The app's dependency provider (RCTAppDependencyProvider, generated from what the app links), with
 * one change: no module is created when the engine starts.
 *
 * React Native creates every module named in unstableModulesRequiringMainQueueSetup as soon as a
 * host starts (RCTInstance). Libraries opt into that list, and with the app's own list each of them
 * would get a second instance here and run its start-up again: observers, delegates, an SDK's
 * set-up. With an empty list a module of this engine is created only when the vault's bundle first
 * uses it (React Native's own, react-native-svg's views, scan card, the hosted module), and React
 * Native still sets up on the main thread any module that needs it. The app's other modules stay
 * reachable by name, as on any second host, but nothing in the bundle asks for them, so they are
 * never created here. Android goes further and lists its four packages (VaultEngine.kt); on iOS the
 * app's modules come from one generated provider that cannot be trimmed by name without breaking on
 * each library's naming.
 */
@interface HyperswitchVaultDependencyProvider : NSObject <RCTDependencyProvider>
- (instancetype)initWithAppProvider:(id<RCTDependencyProvider>)app;
@end

@implementation HyperswitchVaultDependencyProvider {
  id<RCTDependencyProvider> _app;
}

- (instancetype)initWithAppProvider:(id<RCTDependencyProvider>)app
{
  if (self = [super init]) {
    _app = app;
  }
  return self;
}

- (NSArray<NSString *> *)unstableModulesRequiringMainQueueSetup
{
  return @[];
}

- (NSArray<NSString *> *)imageURLLoaderClassNames
{
  return _app.imageURLLoaderClassNames;
}

- (NSArray<NSString *> *)imageDataDecoderClassNames
{
  return _app.imageDataDecoderClassNames;
}

- (NSArray<NSString *> *)URLRequestHandlerClassNames
{
  return _app.URLRequestHandlerClassNames;
}

- (NSDictionary<NSString *, Class<RCTComponentViewProtocol>> *)thirdPartyFabricComponents
{
  return _app.thirdPartyFabricComponents;
}

- (NSDictionary<NSString *, id<RCTModuleProvider>> *)moduleProviders
{
  return _app.moduleProviders;
}

@end

#pragma mark - The second host's factory

/*
 * A fatal JavaScript error in the vault's engine ends the card forms, never the app.
 *
 * React Native's iOS host offers each JavaScript error to its delegate first (RCTHost.mm), and the
 * factory is that delegate. RCTReactNativeFactory does not take the offer, so the error went on to
 * ExceptionsManager, which calls RCTFatal for a fatal one: the app ended, in release builds too.
 * This factory takes it. On a fatal error every open form ends (the merchant's side then reports
 * unsupported_configuration and draws no field) and only the error's name is logged: its message can
 * carry what the customer typed. Errors that are not fatal are dropped without a log for the same
 * reason. Android does the same through its host's exceptionHandler (VaultEngine.kt).
 *
 * Then the engine starts again from nothing (HyperswitchVaultEngine factoryStopped:): this factory,
 * its host and its runtime go, and the next form gets a new runtime, as on Android. A runtime kept
 * after a fatal error could not report the next one (React Native reports one per runtime,
 * JsErrorHandler), so a later form hit by the same bug would end only through its timeouts.
 *
 * React Native marks this delegate method deprecated; 0.82 to 0.88 all still call it. Check it again
 * before TESTED_REACT_NATIVE goes past 0.88.
 */
@interface HyperswitchVaultReactNativeFactory : RCTReactNativeFactory
@end

/* An error's name (TypeError, RangeError), or "Error" when it looks like anything else. */
static NSString *SafeErrorName(NSString *_Nullable name)
{
  static NSCharacterSet *notLetters;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    NSMutableCharacterSet *letters = [NSMutableCharacterSet characterSetWithCharactersInString:
        @"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"];
    notLetters = [letters invertedSet];
  });
  if (name.length == 0 || name.length > 40 || [name rangeOfCharacterFromSet:notLetters].location != NSNotFound) {
    return @"Error";
  }
  return name;
}

@implementation HyperswitchVaultReactNativeFactory

#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-implementations"
- (void)host:(RCTHost *)host
    didReceiveJSErrorStack:(NSArray<NSDictionary<NSString *, id> *> *)stack
                   message:(NSString *)message
           originalMessage:(NSString *_Nullable)originalMessage
                      name:(NSString *_Nullable)name
            componentStack:(NSString *_Nullable)componentStack
               exceptionId:(NSUInteger)exceptionId
                   isFatal:(BOOL)isFatal
                 extraData:(NSDictionary<NSString *, id> *)extraData
{
  if (!isFatal) {
    return;
  }
  NSLog(@"[HyperswitchVault] The card form's engine stopped: %@", SafeErrorName(name));
  /* Called on the engine's JavaScript thread; the forms and the engine live on the main thread. */
  RCTReactNativeFactory *stopped = self;
  dispatch_async(dispatch_get_main_queue(), ^{
    [HyperswitchVaultEngine.shared factoryStopped:stopped];
  });
}
#pragma clang diagnostic pop

@end

#pragma mark - The second host's delegate

/*
 * What makes the second host the vault's: where its bundle is, and the one module that exists for
 * the bundle to talk to. Every other native module and view it can reach is what the app links
 * (HyperswitchVaultDependencyProvider above), created only if the bundle uses it.
 */
@interface HyperswitchVaultEngineDelegate : RCTDefaultReactNativeFactoryDelegate
@property (nonatomic, weak) HyperswitchVaultEngine *engine;
@end

@implementation HyperswitchVaultEngineDelegate

+ (NSURL *)bundleFile
{
  return [[NSBundle bundleForClass:HyperswitchVaultEngine.class] URLForResource:HyperswitchVaultBundleName
                                                                  withExtension:HyperswitchVaultBundleExtension];
}

/* The bundle inside the app, in every build type: never a development server. */
- (NSURL *)bundleURL
{
  return [HyperswitchVaultEngineDelegate bundleFile];
}

- (NSURL *)sourceURLForBridge:(RCTBridge *)bridge
{
  return [self bundleURL];
}

/* The hosted module of THIS host is made here, so the engine knows which instance carries its commands. */
- (id<RCTTurboModule>)getModuleInstanceFromClass:(Class)moduleClass
{
  if (moduleClass == HyperswitchVaultHostedModule.class) {
    HyperswitchVaultHostedModule *module = [HyperswitchVaultHostedModule new];
    [_engine attach:module];
    return (id<RCTTurboModule>)module;
  }
  return nil;
}

@end

#pragma mark - Engine

/*
 * The release level the app's own React Native factory uses. React Native allows one per process:
 * a second factory created with another level raises. Expo apps record theirs in Info.plist
 * (expo-build-properties `ios.reactNativeReleaseLevel`); without that key it is Stable, React
 * Native's default.
 */
static RCTReleaseLevel AppReleaseLevel(void)
{
  id value = [NSBundle.mainBundle objectForInfoDictionaryKey:@"ReactNativeReleaseLevel"];
  if ([value isKindOfClass:NSString.class]) {
    NSString *level = [(NSString *)value lowercaseString];
    if ([level isEqualToString:@"experimental"]) {
      return Experimental;
    }
    if ([level isEqualToString:@"canary"]) {
      return Canary;
    }
  }
  return Stable;
}

@implementation HyperswitchVaultEngine {
  HyperswitchVaultEngineDelegate *_delegate;
  RCTReactNativeFactory *_factory;
  /* Set once, if the factory could not be made. Never retried in this process. */
  BOOL _unavailable;
  __weak HyperswitchVaultHostedModule *_module;

  /*
   * The running roots. An event from the bundle names its root by root tag, and the owner is found
   * by asking each root for its tag when the event arrives.
   */
  NSMutableArray<HyperswitchVaultSurface *> *_running;
}

+ (instancetype)shared
{
  static HyperswitchVaultEngine *engine;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    engine = [HyperswitchVaultEngine new];
  });
  return engine;
}

+ (BOOL)isBundled
{
  return [HyperswitchVaultEngineDelegate bundleFile] != nil;
}

- (instancetype)init
{
  if (self = [super init]) {
    _running = [NSMutableArray new];
    _delegate = [HyperswitchVaultEngineDelegate new];
    _delegate.engine = self;
    _delegate.dependencyProvider =
        [[HyperswitchVaultDependencyProvider alloc] initWithAppProvider:[RCTAppDependencyProvider new]];
  }
  return self;
}

/*
 * The second host, made the first time a root is asked for, or nil when it cannot be made here.
 *
 * RCTReactNativeFactory assumes it is the app's only factory. Creating it
 *   - raises if the app's own factory chose another release level (one per process);
 *   - makes itself the process-wide provider of third-party Fabric components;
 *   - sets the process-wide default colour space.
 * So it is created with the app's release level, the provider and the colour space are put back
 * right after, and any failure (an Objective-C or a C++ exception) is caught, remembered and never
 * retried: React Native's set-up may be half done after one. The forms then report that they did not
 * start (unsupported_configuration in the app's JavaScript).
 */
- (nullable RCTReactNativeFactory *)factory
{
  if (_factory != nil || _unavailable) {
    return _factory;
  }
  RCTComponentViewFactory *components = [RCTComponentViewFactory currentComponentViewFactory];
  id<RCTComponentViewFactoryComponentProvider> provider = components.thirdPartyFabricComponentsProvider;
  RCTColorSpace colorSpace = RCTGetDefaultColorSpace();
  RCTReactNativeFactory *factory = nil;
  @try {
    try {
      factory = [[HyperswitchVaultReactNativeFactory alloc] initWithDelegate:_delegate releaseLevel:AppReleaseLevel()];
    } catch (...) {
      factory = nil;
    }
  } @catch (NSException *exception) {
    factory = nil;
  }
  components.thirdPartyFabricComponentsProvider = provider;
  RCTSetDefaultColorSpace(colorSpace);
  _factory = factory;
  _unavailable = factory == nil;
  return _factory;
}

- (nullable HyperswitchVaultSurface *)start:(NSString *)rootName
                                      props:(NSDictionary *)props
                                      owner:(id<HyperswitchVaultEventTarget>)owner
{
  RCTReactNativeFactory *factory = _unavailable ? nil : [self factory];
  if (factory == nil) {
    return nil;
  }
  /*
   * The first root also creates the engine's runtime, and that can raise outside the factory's own
   * set-up above: React Native's default delegate raises in createJSRuntimeFactory when the app uses
   * third-party JavaScriptCore (the podspec builds the stand-in for such apps; this is the second
   * line of defence). As there, the failure is caught, remembered and never retried, and the form
   * reports that it did not start (unsupported_configuration in the app's JavaScript) instead of
   * ending the app.
   */
  UIView *rootView = nil;
  @try {
    try {
      rootView = [factory.rootViewFactory viewWithModuleName:rootName initialProperties:props];
    } catch (...) {
      rootView = nil;
    }
  } @catch (NSException *exception) {
    rootView = nil;
  }
  if (rootView == nil) {
    _unavailable = YES;
    return nil;
  }
  rootView.backgroundColor = UIColor.clearColor;

  HyperswitchVaultSurface *surface = [HyperswitchVaultSurface new];
  surface.engine = self;
  surface.rootView = rootView;
  surface.owner = owner;
  if ([rootView isKindOfClass:RCTSurfaceHostingProxyRootView.class]) {
    RCTSurfaceHostingProxyRootView *hosting = (RCTSurfaceHostingProxyRootView *)rootView;
    /* As wide as the view it is put in, as tall as its own content. */
    hosting.sizeFlexibility = RCTRootViewSizeFlexibilityHeight;
    surface.surface = hosting.surface;
  }
  [_running addObject:surface];
  return surface;
}

- (void)forget:(HyperswitchVaultSurface *)surface
{
  [_running removeObject:surface];
}

/*
 * After a fatal error the engine starts again from nothing, as on Android, where React Native
 * destroys the instance and the next root gets a new one.
 *   1. Every open form ends: the merchant's side reports unsupported_configuration, and a command
 *      already sent is answered as delivered (unknown_outcome for a tokenize).
 *   2. Every root of the old runtime stops and leaves the screen. Its owner's later stop does
 *      nothing more (RCTFabricSurface stop returns when the surface is not running).
 *   3. The factory goes. It is the only owner of its host (factory -> rootViewFactory -> reactHost;
 *      the host's delegate and a surface's presenter are weak), and the host's dealloc invalidates
 *      its runtime (RCTHost.mm). The next root makes a new factory, and with it a new runtime that
 *      can report its own fatal error.
 * A report from a factory already replaced is ignored: the forms open now belong to the new one.
 */
- (void)factoryStopped:(RCTReactNativeFactory *)factory
{
  if (factory != _factory) {
    return;
  }
  [HyperswitchVaultForms engineStopped];
  for (HyperswitchVaultSurface *surface in [_running copy]) {
    [surface stop];
  }
  [_running removeAllObjects];
  _module = nil;
  _factory = nil;
}

- (void)deliver:(NSInteger)rootTag eventName:(NSString *)eventName payload:(NSString *)payloadJson
{
  dispatch_block_t work = ^{
    for (HyperswitchVaultSurface *surface in [self->_running copy]) {
      if (surface.rootTag == rootTag) {
        [surface.owner vaultEvent:eventName payload:payloadJson];
        return;
      }
    }
  };
  if (NSThread.isMainThread) {
    work();
  } else {
    dispatch_async(dispatch_get_main_queue(), work);
  }
}

- (void)attach:(HyperswitchVaultHostedModule *)module
{
  _module = module;
}

- (BOOL)isAttached:(HyperswitchVaultHostedModule *)module
{
  return module != nil && _module == module;
}

- (BOOL)send:(NSDictionary *)command
{
  HyperswitchVaultHostedModule *module = _module;
  if (module == nil) {
    return NO;
  }
  return [module sendCommand:command];
}

@end
