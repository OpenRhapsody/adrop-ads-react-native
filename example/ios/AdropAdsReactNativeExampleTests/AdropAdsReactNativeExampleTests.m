#import <UIKit/UIKit.h>
#import <XCTest/XCTest.h>

#import <React/RCTLog.h>
#import <React/RCTRootView.h>
#import <React/UIView+React.h>

#define TIMEOUT_SECONDS 600
#define TEXT_TO_LOOK_FOR @"Welcome to React"

@interface AdropAdsReactNativeExampleTests : XCTestCase

@end

@implementation AdropAdsReactNativeExampleTests

- (BOOL)findSubviewInView:(UIView *)view matching:(BOOL (^)(UIView *view))test
{
  if (test(view)) {
    return YES;
  }
  for (UIView *subview in [view subviews]) {
    if ([self findSubviewInView:subview matching:test]) {
      return YES;
    }
  }
  return NO;
}

- (void)testRendersWelcomeScreen
{
  UIViewController *vc = [[[RCTSharedApplication() delegate] window] rootViewController];
  NSDate *date = [NSDate dateWithTimeIntervalSinceNow:TIMEOUT_SECONDS];
  BOOL foundElement = NO;

  __block NSString *redboxError = nil;
#ifdef DEBUG
  RCTSetLogFunction(
      ^(RCTLogLevel level, RCTLogSource source, NSString *fileName, NSNumber *lineNumber, NSString *message) {
        if (level >= RCTLogLevelError) {
          redboxError = message;
        }
      });
#endif

  while ([date timeIntervalSinceNow] > 0 && !foundElement && !redboxError) {
    [[NSRunLoop mainRunLoop] runMode:NSDefaultRunLoopMode beforeDate:[NSDate dateWithTimeIntervalSinceNow:0.1]];
    [[NSRunLoop mainRunLoop] runMode:NSRunLoopCommonModes beforeDate:[NSDate dateWithTimeIntervalSinceNow:0.1]];

    foundElement = [self findSubviewInView:vc.view
                                  matching:^BOOL(UIView *view) {
                                    if ([view.accessibilityLabel isEqualToString:TEXT_TO_LOOK_FOR]) {
                                      return YES;
                                    }
                                    return NO;
                                  }];
  }

#ifdef DEBUG
  RCTSetLogFunction(RCTDefaultLogFunction);
#endif

  XCTAssertNil(redboxError, @"RedBox error: %@", redboxError);
  XCTAssertTrue(foundElement, @"Couldn't find element with text '%@' in %d seconds", TEXT_TO_LOOK_FOR, TIMEOUT_SECONDS);
}

#pragma mark - Banner layout regression guard

/// The banner is reached through the ObjC runtime because AdropBannerViewWrapper is internal to
/// the adrop-ads-react-native pod (a @testable import would require ENABLE_TESTABILITY and a
/// Swift file in this ObjC test target). Tries the module-qualified name Swift registers first.
- (Class)adropBannerWrapperClass
{
  Class cls = NSClassFromString(@"adrop_ads_react_native.AdropBannerViewWrapper");
  if (cls == nil) {
    cls = NSClassFromString(@"AdropBannerViewWrapper");
  }
  return cls;
}

/// Creates a wrapper the way RN does, with `initWithBridge:` and no props applied yet.
- (UIView *)makeBannerWrapper
{
  Class wrapperClass = [self adropBannerWrapperClass];
  XCTAssertNotNil(wrapperClass, @"AdropBannerViewWrapper not found in the ObjC runtime");

  SEL initSel = NSSelectorFromString(@"initWithBridge:");
  id allocated = [wrapperClass alloc];
  XCTAssertTrue([allocated respondsToSelector:initSel], @"initWithBridge: is not exposed to ObjC");

#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Warc-performSelector-leaks"
  // nil bridge: the wrapper only uses it to emit JS events, which sendEvent already guards.
  return [allocated performSelector:initSel withObject:nil];
#pragma clang diagnostic pop
}

/// Applies one prop batch the way RN does: the string prop setters in `order`, then
/// `didSetProps:` once the whole batch is applied — the wrapper creates its AdropBanner there.
- (void)applyProps:(NSDictionary<NSString *, NSString *> *)props
             order:(NSArray<NSString *> *)order
         toWrapper:(UIView *)wrapper
{
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Warc-performSelector-leaks"
  for (NSString *prop in order) {
    NSString *setter = [NSString stringWithFormat:@"set%@%@:",
                                                  [[prop substringToIndex:1] uppercaseString],
                                                  [prop substringFromIndex:1]];
    SEL sel = NSSelectorFromString(setter);
    XCTAssertTrue([wrapper respondsToSelector:sel], @"%@ is not exposed to ObjC", setter);
    [wrapper performSelector:sel withObject:props[prop]];
  }
#pragma clang diagnostic pop
  [wrapper didSetProps:order];
}

- (UIView *)makeBannerWrapperWithProps:(NSDictionary<NSString *, NSString *> *)props
                                 order:(NSArray<NSString *> *)order
{
  UIView *wrapper = [self makeBannerWrapper];
  [self applyProps:props order:order toWrapper:wrapper];
  return wrapper;
}

/// The core AdropBanner subviews of a wrapper.
- (NSArray<UIView *> *)bannersInWrapper:(UIView *)wrapper
{
  Class bannerClass = NSClassFromString(@"AdropAds.AdropBanner");
  if (bannerClass == nil) {
    bannerClass = NSClassFromString(@"AdropBanner");
  }
  XCTAssertNotNil(bannerClass, @"AdropBanner not found in the ObjC runtime");
  NSPredicate *isBanner = [NSPredicate predicateWithBlock:^BOOL(id view, NSDictionary *bindings) {
    return [view isKindOfClass:bannerClass];
  }];
  return [wrapper.subviews filteredArrayUsingPredicate:isBanner];
}

/**
 * Guards the invariant that the banner child fills the wrapper.
 *
 * layoutSubviews must size the banner from `bounds`, not `frame`: `frame` is the wrapper's rect
 * in its *superview's* coordinate space, so assigning it to a child offsets the banner by the
 * wrapper's own origin. RN lays banners out at a non-zero origin whenever there are margins,
 * padding or siblings. That is not only cosmetic: the core SDK's ViewVisibilityUtils intersects
 * the banner against every superview's bounds regardless of clipsToBounds, and VisibilityTracker
 * needs ≥50% to report an impression — so the offset alone can silently suppress impressions on
 * direct ads, with AdMob backfill viewability penalised the same way.
 */
- (void)testBannerFillsWrapperBoundsWhenLaidOutAtNonZeroOrigin
{
  UIView *wrapper = [self makeBannerWrapperWithProps:@{@"unitId" : @"PUBLIC_TEST_UNIT_ID_320_50"}
                                               order:@[ @"unitId" ]];

  // A non-zero origin is the whole point — at origin (0,0) `frame` and `bounds` are identical
  // and the bug is invisible.
  wrapper.frame = CGRectMake(24, 100, 320, 50);
  [wrapper setNeedsLayout];
  [wrapper layoutIfNeeded];

  UIView *banner = wrapper.subviews.firstObject;
  XCTAssertNotNil(banner, @"didSetProps: should have added the AdropBanner as a subview");

  XCTAssertTrue(
      CGRectEqualToRect(banner.frame, wrapper.bounds),
      @"The banner must fill the wrapper's bounds, but was %@ (expected %@). layoutSubviews is "
      @"probably assigning `frame` instead of `bounds`, which offsets the ad by the wrapper's "
      @"own origin and can push it out of view.",
      NSStringFromCGRect(banner.frame),
      NSStringFromCGRect(wrapper.bounds));
}

#pragma mark - Banner contextId

/// The core AdropBanner takes contextId only at init and RN applies prop setters in no guaranteed
/// order, so the banner must carry contextId whether setContextId: runs before or after setUnitId:.
- (void)testBannerGetsContextIdRegardlessOfPropOrder
{
  NSDictionary *props = @{@"unitId" : @"PUBLIC_TEST_UNIT_ID_320_50", @"contextId" : @"ctx-sports"};
  for (NSArray *order in @[ @[ @"unitId", @"contextId" ], @[ @"contextId", @"unitId" ] ]) {
    UIView *wrapper = [self makeBannerWrapperWithProps:props order:order];
    UIView *banner = wrapper.subviews.firstObject;
    XCTAssertNotNil(banner, @"no banner for prop order %@", order);
    XCTAssertEqualObjects([banner valueForKey:@"contextId"], @"ctx-sports", @"prop order %@", order);
  }
}

#pragma mark - Banner replacement

/// The core banner takes unitId only at init, so a new unitId needs a new banner. The old one must
/// leave the view tree and stop reporting events instead of staying behind the new one.
- (void)testBannerIsReplacedNotStackedWhenUnitIdChanges
{
  UIView *wrapper = [self makeBannerWrapperWithProps:@{@"unitId" : @"PUBLIC_TEST_UNIT_ID_320_50"}
                                               order:@[ @"unitId" ]];
  UIView *oldBanner = [self bannersInWrapper:wrapper].firstObject;
  XCTAssertNotNil(oldBanner);
  XCTAssertNotNil([oldBanner valueForKey:@"delegate"], @"the first banner should report to the wrapper");

  [self applyProps:@{@"unitId" : @"PUBLIC_TEST_UNIT_ID_320_100"} order:@[ @"unitId" ] toWrapper:wrapper];

  NSArray<UIView *> *banners = [self bannersInWrapper:wrapper];
  XCTAssertEqual(banners.count, 1u, @"banners stacked up after a unitId change: %@", banners);
  XCTAssertNotEqual(banners.firstObject, oldBanner, @"a new unitId needs a new banner");
  XCTAssertEqualObjects([banners.firstObject valueForKey:@"unitId"], @"PUBLIC_TEST_UNIT_ID_320_100");
  XCTAssertNil(oldBanner.superview, @"the old banner is still in the view tree");
  XCTAssertNil([oldBanner valueForKey:@"delegate"], @"the old banner can still report events");
}

/// Some React Native versions pass every prop key whenever any prop changes. With unchanged values
/// the wrapper must keep its banner rather than build and load a new one.
- (void)testBannerIsKeptWhenAllPropKeysArriveUnchanged
{
  NSDictionary *props = @{@"unitId" : @"PUBLIC_TEST_UNIT_ID_320_50", @"contextId" : @"ctx-sports"};
  UIView *wrapper = [self makeBannerWrapperWithProps:props order:@[ @"unitId", @"contextId" ]];
  UIView *banner = [self bannersInWrapper:wrapper].firstObject;
  XCTAssertNotNil(banner);

  // Keys only, no setters: the values did not change. useCustomClick is a BOOL prop, so it is
  // passed as a key without calling its setter.
  [wrapper didSetProps:@[ @"unitId", @"contextId", @"useCustomClick" ]];

  NSArray<UIView *> *banners = [self bannersInWrapper:wrapper];
  XCTAssertEqual(banners.count, 1u);
  XCTAssertEqual(banners.firstObject, banner, @"unchanged props should keep the same banner");
  XCTAssertNotNil([banner valueForKey:@"delegate"]);
}

/// React Native drops an undefined prop from the batch, so a first mount without unitId must not
/// build a banner that would only fail to load.
- (void)testNoBannerWhenFirstMountHasNoUnitId
{
  UIView *wrapper = [self makeBannerWrapperWithProps:@{@"contextId" : @"ctx-sports"}
                                               order:@[ @"contextId" ]];
  XCTAssertEqual([self bannersInWrapper:wrapper].count, 0u);
}

#pragma mark - Banner event module setup

/// The wrapper looks BannerEventEmitter up on the main thread while the JS thread may be creating
/// it. With main-queue setup the TurboModule manager makes the creating thread wait on the main
/// queue, while the main thread waits for that creation to finish — the screen freezes on mount.
- (void)testBannerEventEmitterDoesNotRequireMainQueueSetup
{
  Class emitterClass = NSClassFromString(@"BannerEventEmitter");
  XCTAssertNotNil(emitterClass, @"BannerEventEmitter not found in the ObjC runtime");
  XCTAssertTrue([emitterClass respondsToSelector:@selector(requiresMainQueueSetup)]);
  XCTAssertFalse([emitterClass requiresMainQueueSetup],
                 @"BannerEventEmitter must not require main-queue setup: the banner wrapper "
                 @"resolves it on the main thread");
}

@end
