package io.adrop

import android.os.Handler
import android.os.Looper
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.modules.core.RCTNativeAppEventEmitter
import io.adrop.ads.model.AdropErrorCode
import io.adrop.ads.nativeAd.AdropAdChoicesPosition
import io.adrop.ads.nativeAd.AdropNativeAd
import io.adrop.ads.model.AdropAdValue
import io.adrop.ads.model.AdropPaidEventListener
import io.adrop.ads.nativeAd.AdropNativeAdListener
import io.adrop.bridge.AdropChannel
import io.adrop.bridge.toWritableMap
import io.adrop.bridge.AdropMethod
import java.io.BufferedInputStream
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONObject
import io.adrop.native.AdropNativeAdManager


class AdropNativeAdModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext), AdropNativeAdListener {

    override fun getName(): String = NAME

    @ReactMethod
    fun create(unitId: String, requestId: String, useCustomClick: Boolean = false, preferredAdChoicesPosition: Int = AdropAdChoicesPosition.TOP_RIGHT.value, contextId: String = "") {
        AdropNativeAdManager.create(reactContext, unitId, requestId, contextId, this, useCustomClick, preferredAdChoicesPosition, AdropPaidEventListener(::onNativePaidEvent))
    }

    @ReactMethod
    fun load(unitId: String, requestId: String, useCustomClick: Boolean = false, preferredAdChoicesPosition: Int = AdropAdChoicesPosition.TOP_RIGHT.value, contextId: String = "") {
        AdropNativeAdManager.load(reactContext, unitId, requestId, contextId, this, useCustomClick, preferredAdChoicesPosition, AdropPaidEventListener(::onNativePaidEvent))
    }

    @ReactMethod
    fun destroy(requestId: String) {
        AdropNativeAdManager.destroy(requestId)
    }

    /**
     * Batch load backing `AdropNativeAd.loads()` (JS): one network call, up to
     * 5 pre-loaded ads bound positionally to the JS-minted [requestIds]. A
     * per-call listener handles only the terminal batch callbacks; each ad's
     * listener is then swapped to this module so per-instance events route
     * exactly like the singular path.
     */
    @ReactMethod
    fun loads(unitId: String, requestIds: ReadableArray, useCustomClick: Boolean, contextId: String, promise: Promise) {
        val ids = (0 until requestIds.size()).mapNotNull { requestIds.getString(it) }

        val batchListener = object : AdropNativeAdListener {
            override fun onAdsReceived(ads: List<AdropNativeAd>) {
                val filled = Arguments.createArray()
                val metas = Arguments.createArray()
                ads.forEachIndexed { index, ad ->
                    if (index >= ids.size) {
                        // Cap-drift guard — destroying inside onAdsReceived is
                        // forbidden (AdropNativeAdListener KDoc), so post it.
                        AdropNativeAdManager.handler.post { ad.destroy() }
                        return@forEachIndexed
                    }
                    val requestId = ids[index]
                    ad.useCustomClick = useCustomClick
                    ad.listener = this@AdropNativeAdModule
                    AdropNativeAdManager.registerPreloaded(requestId, ad)
                    filled.pushString(requestId)
                    metas.pushMap(payloadOf(ad, requestId))
                }
                val response = Arguments.createMap()
                response.putArray("requestIds", filled)
                response.putArray("ads", metas)
                promise.resolve(response)
            }

            override fun onAdsFailedToReceive(errorCode: AdropErrorCode) {
                promise.reject(errorCode.name, "AdropNativeAd.loads failed")
            }

            // Singular callbacks can only fire between auto-attach and the swap
            // above — nothing is mounted yet, so they are intentionally dropped.
            override fun onAdReceived(ad: AdropNativeAd) {}
            override fun onAdClicked(ad: AdropNativeAd) {}
            override fun onAdFailedToReceive(ad: AdropNativeAd, errorCode: AdropErrorCode) {}
        }

        // Enter on the main thread, like every other bridge method.
        AdropNativeAdManager.handler.post {
            AdropNativeAd.loads(reactContext, unitId, contextId, batchListener)
        }
    }

    /**
     * Backfill preload backing `AdropNativeAd.preload()` (JS). Unrelated to the
     * batch path above: no instance is created, only the pool is filled.
     *
     * The core calls exactly one of the two preload callbacks per call, always
     * asynchronously on the main thread, so each maps 1:1 to the promise.
     * JS `preload()` does not take a `contextId` (the core only echoes it back), so the
     * core default is used.
     */
    @ReactMethod
    fun preload(unitId: String, preferredAdChoicesPosition: Int, promise: Promise) {
        val preloadListener = object : AdropNativeAdListener {
            override fun onAdPreloadReceived(unitId: String, contextId: String?) {
                promise.resolve(null)
            }

            override fun onAdPreloadFailedToReceive(unitId: String, contextId: String?, errorCode: AdropErrorCode) {
                promise.reject(errorCode.name, "AdropNativeAd.preload failed")
            }

            // Required by the interface; a preload never fires per-ad callbacks.
            override fun onAdReceived(ad: AdropNativeAd) {}
            override fun onAdClicked(ad: AdropNativeAd) {}
            override fun onAdFailedToReceive(ad: AdropNativeAd, errorCode: AdropErrorCode) {}
        }

        // Enter on the main thread, like every other bridge method.
        AdropNativeAdManager.handler.post {
            // Pass the Activity when there is one: some mediation adapters fail to
            // load without an Activity context, and the pool drops entries made
            // with an Activity once it is destroyed. Falls back to the
            // application context (e.g. called before the Activity is attached).
            val context = reactApplicationContext.currentActivity
                ?.takeUnless { it.isFinishing || it.isDestroyed } ?: reactContext
            AdropNativeAd.preload(
                context = context,
                unitId = unitId,
                preferredAdChoicesPosition = AdropNativeAdManager.toAdChoicesPosition(preferredAdChoicesPosition),
                listener = preloadListener
            )
        }
    }

    /**
     * Dev reload keeps this process-level registry alive while every JS
     * reference dies — sweep batch-loaded ads so reloads don't stack WebViews.
     */
    override fun invalidate() {
        AdropNativeAdManager.destroyAllPreloaded()
        super.invalidate()
    }


    /**
     * Single payload builder for both events and the batch loads() response
     * (SSOT — a field added here reaches both consumers).
     */
    private fun payloadOf(
        ad: AdropNativeAd,
        requestId: String,
        method: String? = null,
        errorCode: String? = null
    ): WritableMap {
        var creative = ad.creative
        val adPlayerCallback = "window.adPlayerVisibilityCallback"
        val isVideoAd = creative?.contains(adPlayerCallback) == true

        if (isVideoAd && creative?.contains("callback(true);$adPlayerCallback") == false) {
            creative = creative.replace(adPlayerCallback, "callback(true);$adPlayerCallback")
        }

        return Arguments.createMap().apply {
            putString("unitId", ad.unitId)
            putString("txId", ad.txId)
            putString("campaignId", ad.campaignId)
            putString("requestId", requestId)
            method?.let { putString("method", it) }
            errorCode?.let { putString("errorCode", it) }
            putString("icon", ad.icon)
            putString("cover", ad.cover)
            putString("headline", ad.headline)
            putString("body", ad.body)
            putString("destinationURL", ad.destinationURL)
            putString("advertiserURL", ad.advertiserURL)
            putString("accountTag", ad.accountTag.toString())
            putString("creativeTag", ad.creativeTag.toString())
            putString("advertiser", ad.advertiser)
            putString("callToAction", ad.callToAction)
            putString("creative", creative)
            putString("creativeId", ad.creativeId)
            putString("profileName", ad.profile.displayName)
            putString("profileLogo", ad.profile.displayLogo)
            putString("extra", ad.extra.toString())
            putString("extraAssets", extraAssetsJson(ad))
            putString("asset", ad.asset)
            putBoolean("isBackfilled", ad.isBackfilled)
            putBoolean("isVideoAd", isVideoAd)
            putInt("browserTarget", ad.browserTarget)
            putString("creativeType", ad.creativeType)
        }
    }

    /** Passes a JSON string shaped like `extra`: `{ "<id>": { id, asset, creative, cover?, type?, isVideo } }` (server order preserved). */
    private fun extraAssetsJson(ad: AdropNativeAd): String {
        val json = JSONObject()
        ad.extraAssets.forEach { (id, asset) ->
            json.put(id, JSONObject().apply {
                put("id", asset.id)
                put("asset", asset.asset)
                put("creative", asset.creative)
                asset.cover?.let { put("cover", it) }
                asset.type?.let { put("type", it) }
                put("isVideo", asset.isVideo)
            })
        }
        return json.toString()
    }

    private fun sendEvent(
        ad: AdropNativeAd,
        method: String,
        errorCode: String? = null
    ) {
        AdropNativeAdManager.handler.post {
            val requestId = AdropNativeAdManager.requestIdFor(ad)
            if (requestId.isEmpty()) return@post
            reactContext.getJSModule(RCTNativeAppEventEmitter::class.java)
                .emit(
                    AdropChannel.invokeNativeChannel,
                    payloadOf(ad, requestId, method, errorCode)
                )
        }
    }

    override fun onAdReceived(ad: AdropNativeAd) {
        sendEvent(ad, AdropMethod.DID_RECEIVE_AD)
    }

    override fun onAdClicked(ad: AdropNativeAd) {
        sendEvent(ad, AdropMethod.DID_CLICK_AD)
    }

    override fun onAdFailedToReceive(ad: AdropNativeAd, errorCode: AdropErrorCode) {
        sendEvent(ad, AdropMethod.DID_FAIL_TO_RECEIVE_AD, errorCode.name)
    }

    override fun onAdImpression(ad: AdropNativeAd) {
        sendEvent(ad, AdropMethod.DID_IMPRESSION)
    }

    override fun onAdVideoStart(ad: AdropNativeAd) {
        sendEvent(ad, AdropMethod.DID_VIDEO_START)
    }

    override fun onAdVideoEnd(ad: AdropNativeAd) {
        sendEvent(ad, AdropMethod.DID_VIDEO_END)
    }

    @Suppress("unused")
    fun onNativePaidEvent(ad: AdropNativeAd, value: AdropAdValue) {
        AdropNativeAdManager.handler.post {
            val requestId = AdropNativeAdManager.requestIdFor(ad)
            if (requestId.isEmpty()) return@post
            reactContext.getJSModule(RCTNativeAppEventEmitter::class.java)
                .emit(AdropChannel.invokeNativeChannel, Arguments.createMap().apply {
                    putString("unitId", ad.unitId)
                    putString("requestId", requestId)
                    putString("method", AdropMethod.DID_PAID_EVENT)
                    putString("creativeId", ad.creativeId)
                    putString("txId", ad.txId)
                    putString("campaignId", ad.campaignId)
                    putMap("value", value.toWritableMap())
                })
        }
    }

    companion object {
        const val NAME = "AdropNativeAd"
    }
}
