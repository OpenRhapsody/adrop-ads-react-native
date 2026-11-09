#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>

@interface RCT_EXTERN_MODULE(AdropBanner, RCTEventEmitter)

RCT_EXTERN_METHOD(loads:(NSString *)unitId
                  requestIds:(NSArray<NSString *> *) requestIds
                  useCustomClick:(BOOL) useCustomClick
                  contextId:(NSString *) contextId
                  resolver:(RCTPromiseResolveBlock) resolve
                  rejecter:(RCTPromiseRejectBlock) reject)

RCT_EXTERN_METHOD(destroy:(NSString *) requestId)

RCT_EXTERN_METHOD(preload:(NSString *)unitId
                  width:(double) width
                  height:(double) height
                  resolver:(RCTPromiseResolveBlock) resolve
                  rejecter:(RCTPromiseRejectBlock) reject)

+ (BOOL)requiresMainQueueSetup
{
    return true;
}

@end
