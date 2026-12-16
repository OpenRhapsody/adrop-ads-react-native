package io.adrop.native

import android.content.Context
import android.util.AttributeSet
import io.adrop.ads.nativeAd.AdropMediaView
import io.adrop.layout.NativeChildLayoutSync

/**
 * AdropMediaView hosted by React Native. The core puts the direct ad creative here and
 * the backfill puts the ad network's media or image view here, both from native code,
 * so RN never lays them out. Their requestLayout() calls reach this view and become a
 * single measure/layout pass at this view's own size through [NativeChildLayoutSync].
 * Re-attaching at an unchanged size does not lay the subtree out again.
 * Override nothing else from AdropMediaView here; see [NativeChildLayoutSync] for why.
 */
class RNAdropMediaView(context: Context, attrs: AttributeSet? = null) : AdropMediaView(context, attrs) {

    // Nullable on purpose: the View constructor may call requestLayout() before this
    // field is assigned, and a non-null field would crash view creation.
    private val layoutSync: NativeChildLayoutSync? = NativeChildLayoutSync(this)

    override fun requestLayout() {
        super.requestLayout()
        layoutSync?.schedule()
    }
}
