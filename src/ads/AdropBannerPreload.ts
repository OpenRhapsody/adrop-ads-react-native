import { NativeModules } from 'react-native'

import { AdropErrorCode } from '../AdropErrorCode'

export type AdropBannerPreloadOptions = {
    unitId: string
    /**
     * Slot size in dp (Android) / pt (iOS). Pass the **same numbers** as the
     * `style.width` / `style.height` of the `<AdropBanner>` that will consume
     * it — the pool is keyed by size, and a banner whose width is not a
     * number (e.g. `'100%'`) never matches. Omitted → 320x50; then give the consuming `<AdropBanner>`
     * `style={{ width: 320, height: 50 }}`.
     */
    adSize?: { width: number; height: number }
}

/**
 * Preloads a **backfill (AdMob)** banner into an in-memory pool so that a
 * later `<AdropBanner>` load of the same `unitId` **and size** that falls back
 * to backfill attaches it without the AdMob round-trip. Direct ads are never
 * preloaded: the banner still asks the Adrop server first. Unrelated to
 * `AdropBanner.loads()` / `<AdropPreloadedBanner>` (batch direct ads).
 *
 * - Resolves when the preload finished (an already-waiting banner may have
 *   consumed it). Re-calling for the same slot is not a refresh: a filled
 *   slot resolves again, an in-flight one is joined — unless consent changed
 *   since, which replaces it with a new request. One ad per slot, at most 5
 *   slots per format, entries expire after 30 minutes.
 * - Rejects with `{ code: AdropErrorCode name, message }`.
 *   `AdropErrorCode.preloadSkipped` is the **normal** result while the app may
 *   serve direct ads (no AdMob request was made) — call `preload` again right
 *   before the next screen. `adNoFill`: backfill module or mapping missing
 *   (retry later, not in a loop — it never changes without the backfill
 *   module); `backfillNoFill`: AdMob had no fill; `internal`: the request was
 *   dropped (e.g. the Android Activity was destroyed while loading). Outside
 *   the target countries Android rejects with `initialize`, iOS with
 *   `adNoFill`.
 * - Always handle the rejection (`.catch` / try-catch); a fire-and-forget call
 *   surfaces an unhandled promise rejection on skip.
 */
export const preloadBanner = async (
    options: AdropBannerPreloadOptions
): Promise<void> => {
    const module = NativeModules.AdropBanner
    if (!module) {
        return Promise.reject({
            code: AdropErrorCode.initialize,
            message: 'AdropBanner native module unavailable',
        })
    }
    // 0x0 = no size; the native side maps it to the SDK default (320x50).
    await module.preload(
        options.unitId,
        options.adSize?.width ?? 0,
        options.adSize?.height ?? 0
    )
}
