import UIKit
import React
import AdropAds

@objc
class AdropBannerViewWrapper: RCTView, AdropBannerDelegate {
    // Optional so the layout behaviour can be unit-tested without standing up an RCTBridge.
    // sendEvent already tolerates a missing emitter, so a nil bridge only means "no JS events".
    private var bridge: RCTBridge?
    // Cached weakly so each event skips the module registry lookup (and, under Bridgeless, the
    // RCTBridgeProxy shim) on the main thread; re-resolved if the module is released.
    private weak var eventEmitter: BannerEventEmitter?
    private var banner: AdropBanner?
    private var unitId = ""
    private var contextId = ""
    private var useCustomClick = false

    func onAdReceived(_ banner: AdropBanner) {
        sendEvent(ad: banner, method: AdropMethod.DID_RECEIVE_AD)
    }

    func onAdClicked(_ banner: AdropBanner) {
        sendEvent(ad: banner, method: AdropMethod.DID_CLICK_AD)
    }

    func onAdFailedToReceive(_ banner: AdropBanner, _ errorCode: AdropErrorCode) {
        sendEvent(ad: banner, method: AdropMethod.DID_FAIL_TO_RECEIVE_AD, errorCode: AdropErrorCodeToString(code: errorCode))
    }

    func onAdImpression(_ banner: AdropBanner) {
        sendEvent(ad: banner, method: AdropMethod.DID_IMPRESSION)
    }

    func onAdVideoStart(_ banner: AdropBanner) {
        sendEvent(ad: banner, method: AdropMethod.DID_VIDEO_START)
    }

    func onAdVideoEnd(_ banner: AdropBanner) {
        sendEvent(ad: banner, method: AdropMethod.DID_VIDEO_END)
    }

    func onPaidEvent(_ banner: AdropBanner, _ value: AdropAdValue) {
        sendEvent(ad: banner, method: AdropMethod.DID_PAID_EVENT, adValue: value)
    }

    @objc
    init (bridge: RCTBridge?) {
        self.bridge = bridge
        super.init(frame: .zero)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        // `bounds`, not `frame`: frame is this wrapper's rect in its superview's coordinate
        // space, so assigning it to a child offsets the banner by the wrapper's own origin.
        // Whenever RN lays the wrapper out at a non-zero origin (margins, padding, siblings)
        // the banner was pushed out of place. That also silently kills impressions: the core
        // SDK's viewability math (ViewVisibilityUtils) intersects the banner against *every*
        // superview's bounds regardless of clipsToBounds, so the offset alone shrinks the
        // measured visible area, and VisibilityTracker needs ≥50% to report an impression.
        // AdMob backfill viewability is penalised the same way.
        // Matches RNAdropNativeAdView (`adView.frame = bounds`) and the Flutter iOS banner.
        self.banner?.frame = bounds
    }

    @objc
    func setUnitId(_ unitId: NSString) {
        self.unitId = unitId as String
    }

    @objc
    func setContextId(_ contextId: NSString) {
        self.contextId = contextId as String
    }

    @objc
    func setUseCustomClick(_ useCustomClick: Bool) {
        self.useCustomClick = useCustomClick
        self.banner?.useCustomClick = useCustomClick
    }

    /// The core AdropBanner takes contextId only at init, so the banner is built here — after
    /// RN has applied the whole prop batch — rather than in a setter: setters run in no
    /// guaranteed order, so setUnitId could fire before setContextId/setUseCustomClick.
    override func didSetProps(_ changedProps: [String]!) {
        super.didSetProps(changedProps)
        guard changedProps?.contains("unitId") == true else { return }
        // Some React Native versions pass every prop key on any prop change, so only rebuild
        // when the banner is missing or its identity no longer matches the props. The core
        // banner takes unitId and contextId only at init, so a change means a new instance.
        if let current = self.banner, current.unitId == unitId, current.contextId == contextId {
            return
        }
        if let previous = self.banner {
            // This wrapper owns the banner: detach it so it neither stays on screen nor
            // reports events, then release its WebView and trackers.
            previous.delegate = nil
            previous.removeFromSuperview()
            previous.destroy()
        }

        let banner = AdropBanner(unitId: unitId, contextId: contextId)
        banner.delegate = self
        banner.useCustomClick = useCustomClick
        self.banner = banner
        self.addSubview(banner)

        sendEvent(ad: banner, method: AdropMethod.DID_CREATED_BANNER)
    }

    func load() {
        self.banner?.load()
    }

    func play() {
        self.banner?.play()
    }

    func pause() {
        self.banner?.pause()
    }

    private func resolveEventEmitter() -> BannerEventEmitter? {
        if let eventEmitter = eventEmitter {
            return eventEmitter
        }
        eventEmitter = bridge?.module(for: BannerEventEmitter.self) as? BannerEventEmitter
        return eventEmitter
    }

    private func sendEvent(ad: AdropBanner, method: String, errorCode: String? = nil, adValue: AdropAdValue? = nil) {

        if let eventEmitter = resolveEventEmitter() {
            let tag = self.reactTag ?? 0
            var body: [String: Any] = [
                "method": method,
                "errorCode": errorCode ?? "",
                "tag": tag,
                "unitId": ad.unitId,
                "creativeId": ad.creativeId,
                "destinationURL": ad.destinationURL,
                "txId": ad.txId,
                "campaignId": ad.campaignId,
                "browserTarget": ad.browserTargetValue.rawValue,
                "creativeType": ad.creativeType
            ]
            if let adValue = adValue {
                body["value"] = adValue.toDictionary()
            }
            eventEmitter.sendEvent(withName: AdropChannel.invokeBannerChannel, body: body)
        }
    }
}


@objc(BannerEventEmitter)
class BannerEventEmitter: RCTEventEmitter {
    // Must stay false. The wrapper looks this module up on the main thread (didSetProps → sendEvent)
    // while the JS thread may be creating it for NativeEventEmitter. With main-queue setup the JS
    // thread waits on the main queue while the main thread waits for the JS thread to finish
    // creating the module, so the screen freezes. Nothing here touches UIKit at init.
    override class func requiresMainQueueSetup() -> Bool {
        return false
    }
    override func supportedEvents() -> [String]! {
        return [AdropChannel.invokeBannerChannel]
    }

}
