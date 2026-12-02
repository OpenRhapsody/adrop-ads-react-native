package io.adrop.banner

import android.util.Log
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.modules.core.RCTNativeAppEventEmitter
import com.facebook.react.bridge.WritableNativeMap
import com.facebook.react.uimanager.ReactStylesDiffMap
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.StateWrapper
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp
import io.adrop.ads.banner.AdropBanner
import io.adrop.ads.banner.AdropBannerListener
import io.adrop.ads.model.AdropErrorCode
import io.adrop.ads.model.AdropAdValue
import io.adrop.ads.model.AdropPaidEventListener
import io.adrop.ads.model.CreativeSize
import io.adrop.bridge.AdropChannel
import io.adrop.bridge.toWritableMap
import io.adrop.bridge.AdropMethod


class AdropBannerViewManager(private val context: ReactApplicationContext) :
    SimpleViewManager<AdropBanner>(), AdropBannerListener {

    private val tagByUnitId: MutableMap<String, Int> = mutableMapOf()

    override fun getName(): String = "AdropBannerView"

    /**
     * contextId of the view being created, read from its initial props. The core
     * AdropBanner accepts contextId only through its constructor, so it must be
     * known before [createViewInstance] builds the banner — prop setters run after.
     */
    private var creatingContextId = ""

    override fun createViewInstance(
        reactTag: Int,
        reactContext: ThemedReactContext,
        initialProps: ReactStylesDiffMap?,
        stateWrapper: StateWrapper?
    ): AdropBanner {
        creatingContextId = initialProps?.getString(CONTEXT_ID) ?: ""
        try {
            return super.createViewInstance(reactTag, reactContext, initialProps, stateWrapper)
        } finally {
            creatingContextId = ""
        }
    }

    override fun createViewInstance(context: ThemedReactContext): AdropBanner {
        val banner = createBanner(context)
        banner.listener = this
        banner.paidEventListener = AdropPaidEventListener(::onBannerPaidEvent)
        return banner
    }

    private fun createBanner(context: ThemedReactContext): AdropBanner {
        if (isRNBannerLinkable) {
            try {
                return RNAdropBanner(context, "", creatingContextId)
            } catch (e: LinkageError) {
                // A core build that finalizes a method RNAdropBanner overrides would
                // otherwise crash the host app here. Fall back to the plain banner, which
                // renders without the RN layout sync, and stop referring to the type:
                // ART rethrows on every later resolution of a class that failed to link.
                isRNBannerLinkable = false
                Log.w(TAG, "RNAdropBanner unavailable with this AdropBanner; using AdropBanner", e)
            }
        }
        return AdropBanner(context, "", creatingContextId)
    }

    /**
     * RN unmount cleanup — without this, a JS unmount never calls destroy() so the WebView
     * (and any embedded backfill AdView) leaks. Mirrors AdropNativeAdViewManager: super first,
     * then release. destroy() is idempotent, so overlapping with a media company's explicit
     * destroy() is safe. tagByUnitId is keyed by unitId (unknown here) so remove by value == view.id.
     */
    override fun onDropViewInstance(view: AdropBanner) {
        super.onDropViewInstance(view)
        view.listener = null
        view.destroy()
        tagByUnitId.entries.removeAll { it.value == view.id }
    }

    override fun receiveCommand(banner: AdropBanner, command: String?, args: ReadableArray?) {
        super.receiveCommand(banner, command, args)

        when (command) {
            LOAD -> banner.load()
            PLAY -> banner.play()
            PAUSE -> banner.pause()
        }
    }

    @ReactProp(name = "unitId")
    fun setUnitId(banner: AdropBanner, unitId: String) {
        banner.setUnitId(unitId)
        tagByUnitId[unitId] = banner.id
        sendEvent(banner, AdropMethod.DID_CREATED_AD_BANNER)
    }

    /** Consumed at creation (see [creatingContextId]); declared so the prop reaches native. */
    @ReactProp(name = CONTEXT_ID)
    fun setContextId(banner: AdropBanner, contextId: String?) {}

    @ReactProp(name = "useCustomClick", defaultBoolean = false)
    fun setUseCustomClick(banner: AdropBanner, useCustomClick: Boolean) {
        banner.useCustomClick = useCustomClick
    }

    @ReactProp(name = "adSize")
    fun setAdSize(banner: AdropBanner, adSize: ReadableMap?) {
        if (adSize == null) return
        val width = adSize.getDouble("width")
        val height = adSize.getDouble("height")
        banner.adSize = CreativeSize(width, height)
    }

    override fun onAdClicked(banner: AdropBanner) {
        sendEvent(banner, AdropMethod.DID_CLICK_AD)
    }

    override fun onAdFailedToReceive(banner: AdropBanner, errorCode: AdropErrorCode) {
        sendEvent(banner, AdropMethod.DID_FAIL_TO_RECEIVE_AD, errorCode = errorCode.name)
    }

    override fun onAdReceived(banner: AdropBanner) {
        // A backfill ad view is laid out and nudged for viewability by RNAdropBanner.
        // This also covers creative swaps that arrive without addView/requestLayout.
        // The flag check comes first because even `as?` resolves the type, which
        // throws after a failed link and would skip the event below.
        if (banner.isBackfilled && isRNBannerLinkable) {
            (banner as? RNAdropBanner)?.onBackfillAdReceived()
        }

        sendEvent(banner, AdropMethod.DID_RECEIVE_AD)
    }

    override fun onAdImpression(banner: AdropBanner) {
        sendEvent(banner, AdropMethod.DID_IMPRESSION)
    }

    override fun onAdVideoStart(banner: AdropBanner) {
        sendEvent(banner, AdropMethod.DID_VIDEO_START)
    }

    override fun onAdVideoEnd(banner: AdropBanner) {
        sendEvent(banner, AdropMethod.DID_VIDEO_END)
    }

    private fun onBannerPaidEvent(banner: AdropBanner, value: AdropAdValue) {
        context.getJSModule(RCTNativeAppEventEmitter::class.java)
            .emit(AdropChannel.invokeBannerChannel, Arguments.createMap().apply {
                putString("method", AdropMethod.DID_PAID_EVENT)
                putInt("tag", banner.id)
                putString("unitId", banner.getUnitId())
                putMap("value", value.toWritableMap())
            })
    }

    private fun sendEvent(banner: AdropBanner, method: String, errorCode: String? = null) {
        context.getJSModule(RCTNativeAppEventEmitter::class.java)
            .emit(AdropChannel.invokeBannerChannel, Arguments.createMap().apply {
                putString("method", method)
                putString("errorCode", errorCode)
                putString("creativeId", banner.creativeId)
                putString("destinationURL", banner.destinationURL)
                putString("txId", banner.txId)
                putString("campaignId", banner.campaignId)
                putInt("tag", banner.id)
                putInt("browserTarget", banner.browserTarget)
                putString("creativeType", banner.creativeType)
            })
    }

    companion object {
        private const val LOAD = "load"
        private const val PLAY = "play"
        private const val PAUSE = "pause"
        private const val CONTEXT_ID = "contextId"
        private const val TAG = "AdropBannerView"

        /** False once RNAdropBanner failed to link; class linking is process-wide. */
        @Volatile
        private var isRNBannerLinkable = true
    }
}
