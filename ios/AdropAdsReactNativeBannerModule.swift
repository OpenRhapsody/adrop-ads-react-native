import Foundation
import AdropAds
import React

/// NativeModule backing the batch `AdropBanner.loads()` JS API.
///
/// Batch flow: one network call, up to 5 pre-loaded banners bound positionally
/// to the JS-minted requestIds. A per-call delegate handles only the terminal
/// batch callbacks; after registration each banner's delegate is swapped to
/// this module so per-instance events are emitted on the requestId-keyed
/// preloaded channel.
@objc(AdropBanner)
class AdropAdsReactNativeBannerModule: RCTEventEmitter, AdropBannerDelegate {

    override var methodQueue: DispatchQueue! { DispatchQueue.main }

    /// Per-call batch delegates, held strongly until the terminal callback.
    /// REQUIRED: the core stores `AdropBanner.delegate` weakly and `loads()`
    /// captures `[weak delegate]` — without this map the delegate deallocates
    /// and the JS Promise never settles.
    private var pendingLoadsDelegates: [String: RNBannerLoadsDelegate] = [:]

    @objc(loads:requestIds:useCustomClick:contextId:resolver:rejecter:)
    func loads(
        _ unitId: String,
        _ requestIds: [String],
        _ useCustomClick: Bool,
        _ contextId: String,
        _ resolve: @escaping RCTPromiseResolveBlock,
        _ reject: @escaping RCTPromiseRejectBlock
    ) {
        let batchKey = UUID().uuidString
        let delegate = RNBannerLoadsDelegate(
            onBatchReceived: { [weak self] banners in
                guard let self = self else { return }
                var filled: [String] = []
                var metas: [[String: Any]] = []
                for (index, banner) in banners.enumerated() {
                    if index >= requestIds.count {
                        // Cap-drift guard: native returned more rows than minted ids.
                        DispatchQueue.main.async { banner.destroy() }
                        continue
                    }
                    let requestId = requestIds[index]
                    banner.useCustomClick = useCustomClick
                    banner.delegate = self
                    AdropPreloadedBannerStore.instance.banners[requestId] = banner
                    filled.append(requestId)
                    metas.append(self.payloadOf(banner, requestId: requestId))
                }
                self.pendingLoadsDelegates.removeValue(forKey: batchKey)
                resolve(["requestIds": filled, "ads": metas])
            },
            onBatchFailed: { [weak self] errorCode in
                self?.pendingLoadsDelegates.removeValue(forKey: batchKey)
                reject(AdropErrorCodeToString(code: errorCode), "AdropBanner.loads failed", nil)
            })
        pendingLoadsDelegates[batchKey] = delegate
        AdropBanner.loads(unitId: unitId, contextId: contextId, delegate: delegate)
    }

    @objc(destroy:)
    func destroy(_ requestId: String) {
        AdropPreloadedBannerStore.instance.banners.removeValue(forKey: requestId)?.destroy()
    }

    /// Per-call preload delegates, held strongly until the terminal callback.
    /// REQUIRED: the core holds the preload delegate weakly — without this map
    /// the delegate deallocates and the JS Promise never settles. Removing the
    /// entry is also the exactly-once latch for the promise.
    private var pendingPreloadDelegates: [String: RNBannerPreloadDelegate] = [:]

    /// Backfill preload backing `AdropBanner.preload()` (JS). Unrelated to the
    /// batch path above: nothing is registered, only the pool is filled.
    /// JS `preload()` does not take a `contextId` (the core only echoes it back), so the
    /// core default is used. A 0x0 size means "not set" (core default 320x50).
    @objc(preload:width:height:resolver:rejecter:)
    func preload(
        _ unitId: String,
        _ width: Double,
        _ height: Double,
        _ resolve: @escaping RCTPromiseResolveBlock,
        _ reject: @escaping RCTPromiseRejectBlock
    ) {
        let key = UUID().uuidString
        let delegate = RNBannerPreloadDelegate(onSettled: { [weak self] errorCode in
            guard self?.pendingPreloadDelegates.removeValue(forKey: key) != nil else { return }
            if let errorCode = errorCode {
                reject(AdropErrorCodeToString(code: errorCode), "AdropBanner.preload failed", nil)
            } else {
                resolve(nil)
            }
        })
        pendingPreloadDelegates[key] = delegate
        let adSize = width > 0 && height > 0 ? CGSize(width: width, height: height) : .zero
        AdropBanner.preload(unitId: unitId, adSize: adSize, delegate: delegate)
    }

    /// Dev reload keeps the process (and this registry) alive while every JS
    /// reference dies — sweep so each reload doesn't stack up to 5 WebViews.
    /// Bridge teardown may call this off-main; view destruction must be main.
    override func invalidate() {
        DispatchQueue.main.async {
            AdropPreloadedBannerStore.instance.banners.values.forEach { $0.destroy() }
            AdropPreloadedBannerStore.instance.banners.removeAll()
        }
        super.invalidate()
    }

    override class func requiresMainQueueSetup() -> Bool {
        return true
    }

    override func supportedEvents() -> [String]! {
        return [AdropChannel.invokePreloadedBannerChannel]
    }

    /// Single payload builder for both the loads() response and every emitted
    /// event (SSOT within the preloaded path). Field set mirrors the frozen
    /// singular builder in AdropBannerViewWrapper.sendEvent — keep in sync.
    private func payloadOf(
        _ banner: AdropBanner,
        requestId: String,
        method: String? = nil,
        errorCode: String? = nil
    ) -> [String: Any] {
        var payload: [String: Any] = [
            "unitId": banner.unitId,
            "requestId": requestId,
            "creativeId": banner.creativeId,
            "txId": banner.txId,
            "campaignId": banner.campaignId,
            "destinationURL": banner.destinationURL,
            "creativeSizeWidth": banner.creativeSize.width,
            "creativeSizeHeight": banner.creativeSize.height,
            "browserTarget": banner.browserTargetValue.rawValue,
            "creativeType": banner.creativeType,
        ]
        if let method = method { payload["method"] = method }
        if let errorCode = errorCode { payload["errorCode"] = errorCode }
        return payload
    }

    private func emit(_ banner: AdropBanner, method: String, errorCode: String? = nil) {
        let requestId = AdropPreloadedBannerStore.instance.requestIdFor(banner)
        guard !requestId.isEmpty else { return }
        sendEvent(
            withName: AdropChannel.invokePreloadedBannerChannel,
            body: payloadOf(banner, requestId: requestId, method: method, errorCode: errorCode))
    }

    // Swap-target delegate — full override set (a missed method silently drops
    // that event for every preloaded banner).
    func onAdReceived(_ banner: AdropBanner) {
        // Native re-fires the singular onAdReceived on AdMob's internal creative
        // swap (BackfillBannerAdapter txId rotation). The batch path drops that
        // re-fire on purpose: the batch contract is one receive per requestId,
        // and a re-fire has no requestIds mapping to ride on.
    }

    func onAdFailedToReceive(_ banner: AdropBanner, _ errorCode: AdropErrorCode) {
        emit(banner, method: AdropMethod.DID_FAIL_TO_RECEIVE_AD, errorCode: AdropErrorCodeToString(code: errorCode))
    }

    func onAdClicked(_ banner: AdropBanner) {
        emit(banner, method: AdropMethod.DID_CLICK_AD)
    }

    func onAdImpression(_ banner: AdropBanner) {
        emit(banner, method: AdropMethod.DID_IMPRESSION)
    }

    func onAdVideoStart(_ banner: AdropBanner) {
        emit(banner, method: AdropMethod.DID_VIDEO_START)
    }

    func onAdVideoEnd(_ banner: AdropBanner) {
        emit(banner, method: AdropMethod.DID_VIDEO_END)
    }
}

/// Per-call delegate for `AdropBanner.loads`. Captures the promise closures;
/// the module keeps a strong reference until the terminal callback (the core
/// holds delegates weakly).
private class RNBannerLoadsDelegate: NSObject, AdropBannerDelegate {
    private let onBatchReceived: ([AdropBanner]) -> Void
    private let onBatchFailed: (AdropErrorCode) -> Void

    init(onBatchReceived: @escaping ([AdropBanner]) -> Void,
         onBatchFailed: @escaping (AdropErrorCode) -> Void) {
        self.onBatchReceived = onBatchReceived
        self.onBatchFailed = onBatchFailed
        super.init()
    }

    func onAdsReceived(_ banners: [AdropBanner]) {
        onBatchReceived(banners)
    }

    func onAdsFailedToReceive(_ errorCode: AdropErrorCode) {
        onBatchFailed(errorCode)
    }

    // Required by the protocol; singular callbacks can only fire between
    // auto-attach and the delegate swap — nothing is mounted yet, drop them.
    func onAdReceived(_ banner: AdropBanner) {}
    func onAdFailedToReceive(_ banner: AdropBanner, _ errorCode: AdropErrorCode) {}
}

/// Per-call delegate for `AdropBanner.preload`. `onSettled(nil)` on success,
/// `onSettled(code)` on failure or skip. The module keeps a strong reference
/// until the terminal callback (the core holds the delegate weakly).
private class RNBannerPreloadDelegate: NSObject, AdropBannerDelegate {
    private let onSettled: (AdropErrorCode?) -> Void

    init(onSettled: @escaping (AdropErrorCode?) -> Void) {
        self.onSettled = onSettled
        super.init()
    }

    func onAdPreloadReceived(_ unitId: String, _ contextId: String) {
        onSettled(nil)
    }

    func onAdPreloadFailedToReceive(_ unitId: String, _ contextId: String, _ errorCode: AdropErrorCode) {
        onSettled(errorCode)
    }

    // Required by the protocol; a preload never fires per-banner callbacks.
    func onAdReceived(_ banner: AdropBanner) {}
    func onAdFailedToReceive(_ banner: AdropBanner, _ errorCode: AdropErrorCode) {}
}
