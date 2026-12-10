#import "HyperswitchVaultHostedModule.h"

#import "HyperswitchVaultEngine.h"

@implementation HyperswitchVaultHostedModule

RCT_EXPORT_MODULE(HyperswitchVaultHosted)

+ (BOOL)requiresMainQueueSetup
{
  return YES;
}

/* Events are handed to their owners on the main thread, so they arrive in the order they were sent. */
- (dispatch_queue_t)methodQueue
{
  return dispatch_get_main_queue();
}

- (BOOL)sendCommand:(NSDictionary *)command
{
  if (!_eventEmitterCallback) {
    return NO;
  }
  [self emitOnCommand:command];
  return YES;
}

#pragma mark - NativeHyperswitchVaultHostedSpec

/*
 * On iOS this module is registered for every engine in the app (codegen's modulesProvider), so the
 * merchant's engine can call it too. Only the instance the vault's own engine made carries events:
 * any other is ignored, so code in the merchant's engine cannot fail or end a form from outside.
 */
- (void)emitFieldEvent:(NSInteger)rootTag eventName:(NSString *)eventName payload:(NSString *)payload
{
  if (![HyperswitchVaultEngine.shared isAttached:self]) {
    return;
  }
  [HyperswitchVaultEngine.shared deliver:rootTag eventName:eventName payload:payload ?: @"{}"];
}

- (void)emitFormEvent:(NSInteger)rootTag eventName:(NSString *)eventName payload:(NSString *)payload
{
  if (![HyperswitchVaultEngine.shared isAttached:self]) {
    return;
  }
  [HyperswitchVaultEngine.shared deliver:rootTag eventName:eventName payload:payload ?: @"{}"];
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeHyperswitchVaultHostedSpecJSI>(params);
}

@end
