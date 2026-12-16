package io.adrop.banner

import android.content.Context
import io.adrop.ads.banner.AdropBanner
import io.adrop.layout.NativeChildLayoutSync

/**
 * AdropBanner hosted by React Native. Backfill ad views, network-internal layout
 * requests and creative reloads all end in requestLayout(), which RN drops; this
 * subclass turns them into a real measure/layout pass through [NativeChildLayoutSync].
 * Override nothing else from AdropBanner here; see [NativeChildLayoutSync] for why.
 */
internal class RNAdropBanner(
    context: Context,
    unitId: String,
    contextId: String?
) : AdropBanner(context, unitId, contextId) {

    // Nullable on purpose: the AdropBanner constructor adds its WebView, which calls
    // requestLayout() before this field is assigned. A non-null field would throw
    // there, and the core swallows that exception and leaves the banner empty.
    private val layoutSync: NativeChildLayoutSync? = NativeChildLayoutSync(this)

    /** Called when a backfill ad is received; see [NativeChildLayoutSync.scheduleWithViewabilityNudge]. */
    fun onBackfillAdReceived() {
        layoutSync?.scheduleWithViewabilityNudge()
    }

    override fun requestLayout() {
        super.requestLayout()
        layoutSync?.schedule()
    }
}
