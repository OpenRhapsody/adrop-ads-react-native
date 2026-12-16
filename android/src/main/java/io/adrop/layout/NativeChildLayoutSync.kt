package io.adrop.layout

import android.view.View

/**
 * Lays out children that are added natively under a React Native view.
 *
 * RN sizes only the views it creates: it calls measure/layout on a view when its
 * Yoga layout changes, and ReactViewGroup.requestLayout() is a no-op. A child added
 * later from native code (a WebView or an ad network view) therefore stays at 0x0
 * or at a stale size unless the host measures and lays itself out again. The owning
 * view forwards [View.requestLayout] here; attach, detach and size changes are
 * observed with listeners registered on the view.
 *
 * - Requests are coalesced: at most one pass is pending at a time.
 * - A pass runs only while the view is attached. A request made while detached stays
 *   pending and is posted (not run synchronously) on the next attach, so detached
 *   periods never pile up work that would all run at once on re-attach.
 * - A pass re-measures the view at its own size only. FrameLayout measures every
 *   child that is not GONE (INVISIBLE included), so neither recursion nor changing
 *   child visibility is needed, and visibility set by the SDK is left untouched.
 *
 * Owners must hold this as a nullable field and call it with `?.`: View and
 * ViewGroup constructors call requestLayout() before subclass fields are assigned.
 *
 * Listeners are used instead of overriding onAttachedToWindow, onDetachedFromWindow
 * or onSizeChanged because published core classes (AdropBanner, AdropMediaView) may
 * declare such methods final after minification even though their source does not;
 * an override then compiles (Kotlin reads the source-level metadata) but fails to
 * load at runtime. Owners should override requestLayout() only.
 *
 * Do NOT call viewTreeObserver.dispatchOnGlobalLayout() from here. ViewTreeObserver
 * is shared by the whole window, so the dispatch synchronously runs every global
 * layout listener in the window (including those of navigation libraries) and
 * caused ANRs on low-end devices.
 */
internal class NativeChildLayoutSync(private val view: View) {

    private var isLayoutScheduled = false
    private var isViewabilityNudgePending = false

    private val layoutPass = Runnable { runLayoutPass() }

    init {
        view.addOnAttachStateChangeListener(object : View.OnAttachStateChangeListener {
            override fun onViewAttachedToWindow(v: View) {
                if (isLayoutScheduled) {
                    view.removeCallbacks(layoutPass)
                    view.post(layoutPass)
                }
            }

            override fun onViewDetachedFromWindow(v: View) {
                // Runs before the view drops its attach info, so the pending pass is
                // removed from the handler. It stays scheduled and is posted on re-attach.
                view.removeCallbacks(layoutPass)
            }
        })
        // RN gives a view its size with measure/layout only, without requestLayout(), so
        // a nudge that was waiting for a non-zero size is scheduled here.
        view.addOnLayoutChangeListener { _, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom ->
            val wasEmpty = oldRight - oldLeft <= 0 || oldBottom - oldTop <= 0
            val isEmpty = right - left <= 0 || bottom - top <= 0
            if (wasEmpty && !isEmpty && isViewabilityNudgePending) schedule()
        }
    }

    /** Requests one measure/layout pass. Must be called on the main thread. */
    fun schedule() {
        if (isLayoutScheduled) return
        isLayoutScheduled = true
        if (view.isAttachedToWindow) view.post(layoutPass)
    }

    /**
     * Requests a pass followed by one viewability nudge. The nudge is held until a
     * pass runs at a non-zero size, so an ad received while the view is 0x0 or
     * detached still gets its nudge once it can actually be seen.
     */
    fun scheduleWithViewabilityNudge() {
        isViewabilityNudgePending = true
        schedule()
    }

    private fun runLayoutPass() {
        if (!isLayoutScheduled || !view.isAttachedToWindow) return
        isLayoutScheduled = false

        val width = view.width
        val height = view.height
        if (width <= 0 || height <= 0) return

        view.measure(
            View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY)
        )
        view.layout(view.left, view.top, view.right, view.bottom)

        if (isViewabilityNudgePending) {
            isViewabilityNudgePending = false
            nudgeViewability()
        }
    }

    /**
     * Ad network viewability observers listen for scroll/layout/draw events that RN
     * never produces for a natively injected child, so an ad shown in a static screen
     * would not record an impression until the user interacts. A momentary scroll
     * (+1px then back, net 0) fires OnScrollChangedListener without entering the
     * global layout path.
     */
    private fun nudgeViewability() {
        val x = view.scrollX
        val y = view.scrollY
        view.scrollTo(x, y + 1)
        view.scrollTo(x, y)
    }
}
