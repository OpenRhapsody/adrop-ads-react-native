import Foundation
import AdropAds

public class AdropAdsNativeAdManager: NSObject {
    static var instance = AdropAdsNativeAdManager()

    private var _nativeAds =  [String: AdropNativeAd]()
    private var _nativeAdViews = NSMapTable<NSString, RNAdropNativeAdView>.strongToWeakObjects()

    /// Keys of ads delivered by the batch `loads()` path — swept on JS reload
    /// (each dev reload would otherwise stack up to 5 orphaned WebViews).
    private var _preloadedIds: Set<String> = []

    /// Registers an already-loaded ad delivered by `AdropNativeAd.loads()`
    /// under the JS-minted requestId (the create/load paths build their own
    /// instance, so batch adoption needs this insert seam). Main-thread only.
    func registerPreloaded(_ requestId: String, _ ad: AdropNativeAd) {
        _nativeAds[requestId] = ad
        _preloadedIds.insert(requestId)
    }

    func destroyAllPreloaded() {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            for requestId in self._preloadedIds {
                self._nativeAds.removeValue(forKey: requestId)
                self._nativeAdViews.removeObject(forKey: requestId as NSString)
            }
            self._preloadedIds.removeAll()
        }
    }

    func create(_ unitId: String, _ requestId: String, contextId: String, delegate: AdropNativeAdDelegate, useCustomClick: Bool, preferredAdChoicesPosition: Int = AdropAdChoicesPosition.topRight.rawValue) {
        if self._nativeAds[requestId] == nil {
            let nativeAd = AdropNativeAd(unitId: unitId, contextId: contextId)
            nativeAd.useCustomClick = useCustomClick
            nativeAd.preferredAdChoicesPosition = AdropAdChoicesPosition(rawValue: preferredAdChoicesPosition) ?? .topRight
            nativeAd.delegate = delegate
            self._nativeAds[requestId] = nativeAd
        }
    }

    func load(_ unitId: String, _ requestId: String, contextId: String, delegate: AdropNativeAdDelegate, useCustomClick: Bool, preferredAdChoicesPosition: Int = AdropAdChoicesPosition.topRight.rawValue) {
        DispatchQueue.main.async { [weak self, weak delegate] in
            guard let self = self, let delegate = delegate else { return }

            create(unitId, requestId, contextId: contextId, delegate: delegate, useCustomClick: useCustomClick, preferredAdChoicesPosition: preferredAdChoicesPosition)
            if let nativeAd = _nativeAds[requestId] {
                // Update the preferred position on the existing instance if the publisher specified a new one.
                nativeAd.preferredAdChoicesPosition = AdropAdChoicesPosition(rawValue: preferredAdChoicesPosition) ?? .topRight
                nativeAd.load()
            }
        }
    }

    func destroy(_ requestId: String) {
        DispatchQueue.main.async { [weak self] in
            self?._nativeAds.removeValue(forKey: requestId)
            self?._nativeAdViews.removeObject(forKey: requestId as NSString)
            self?._preloadedIds.remove(requestId)
        }
    }

    func getAd(_ requestId: String) -> AdropNativeAd? {
        return self._nativeAds[requestId]
    }

    func registerView(_ requestId: String, _ view: RNAdropNativeAdView) {
        _nativeAdViews.setObject(view, forKey: requestId as NSString)
    }

    func viewFor(_ requestId: String) -> RNAdropNativeAdView? {
        return _nativeAdViews.object(forKey: requestId as NSString)
    }

    func requestIdFor(_ ad: AdropNativeAd) -> String {
        for (entry) in self._nativeAds {
            if entry.value === ad {
                return entry.key
            }
        }
        return ""
    }
}
