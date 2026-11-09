import {
    NativeEventEmitter,
    NativeModules,
    Platform,
    type EmitterSubscription,
} from 'react-native'

import { nanoid } from '../utils/id'
import { maxLoadsBatch } from '../utils/loadsBatch'
import { AdropChannel, AdropMethod } from '../bridge'
import type { AdropAdValue } from './AdropAdValue'
import { AdType, BrowserTarget } from './AdropAd'
import { AdropAdChoicesPosition } from './AdropAdChoicesPosition'
import { AdropErrorCode } from '../AdropErrorCode'
import {
    nativeAdRequestIds,
    nativeAdDataListeners,
} from '../contexts/AdropNativeContext'

export type AdropNativeProfile = {
    displayName: string
    displayLogo: string
}

/**
 * One media slot defined on the unit by the publisher (image or video).
 * Value of `AdropNativeProperties.extraAssets`; the map key equals `id`.
 * Data only — per-slot rendering and video tracking are up to the publisher.
 */
export interface AdropNativeAsset {
    /** Slot id (default `m1`). */
    id: string
    /** Media URL (image or video). */
    asset: string
    /** HTML creative for rendering. */
    creative: string
    /** Video poster image URL; absent for image slots. */
    cover?: string
    /** Creative medium from the server; absent on legacy responses. */
    type?: 'display' | 'video'
    /** Whether the slot is a video (server `type` when present, else inferred). */
    isVideo: boolean
}

export type AdropNativeProperties = {
    icon?: string
    cover?: string
    headline?: string
    body?: string
    creative?: string
    asset?: string
    destinationURL?: string
    advertiserURL?: string
    accountTag?: string
    creativeTag?: string
    advertiser?: string
    callToAction?: string
    profile?: AdropNativeProfile
    /** Parsed once per ad and shared across reads — treat as read-only. */
    extra?: Record<string, string>
    /** Media slots defined on the unit (key = slot id, default `m1`). `{}` for single-media creatives (no slots) and backfill. Shared across reads — treat as read-only. */
    extraAssets?: Record<string, AdropNativeAsset>
    isBackfilled?: boolean
}

interface AdropNativeEvent extends AdropNativeProperties {
    value?: AdropAdValue
    unitId: string
    method: string
    creativeId?: string
    errorCode?: string
    txId?: string
    campaignId?: string
    creative?: string
    requestId?: string
    isBackfilled?: boolean
    isVideoAd?: boolean
    browserTarget?: BrowserTarget
    creativeType?: 'display' | 'video'
}

export type AdropNativeAdLoadsOptions = {
    unitId: string
    /** Optional context ID sent with the batch request for contextual targeting. */
    contextId?: string
    useCustomClick?: boolean
    listener?: AdropNativeAdListener
}

export type AdropNativeAdPreloadOptions = {
    unitId: string
    /**
     * Must equal the `preferredAdChoicesPosition` of the `AdropNativeAd` that
     * will consume it — the position is fixed into the loaded AdMob ad, so the
     * pool is keyed by it. Default `topRight` (same as the constructor).
     */
    preferredAdChoicesPosition?: AdropAdChoicesPosition
}

export interface AdropNativeAdListener {
    onAdReceived?: (ad: AdropNativeAd) => void
    onAdClicked?: (ad: AdropNativeAd) => void
    onAdImpression?: (ad: AdropNativeAd) => void
    onAdFailedToReceive?: (ad: AdropNativeAd, errorCode?: any) => void
    onAdVideoStart?: (ad: AdropNativeAd) => void
    onAdVideoEnd?: (ad: AdropNativeAd) => void
    onPaidEvent?: (ad: AdropNativeAd, value: AdropAdValue) => void
}

export default class AdropNativeAd {
    private readonly _unitId: string
    private readonly _requestId: string = ''
    private readonly _contextId: string = ''

    /**
     * Enables custom click handling for the native ad.
     * When set to true:
     * - Allows custom implementation of click behavior
     * - Enables video controller controls for video ads (when false, AdropNativeAdView intercepts all clicks)
     */
    private readonly _useCustomClick: boolean = false

    /**
     * Preferred placement for the AdChoices icon on AdMob backfill native ads.
     * Has no effect on direct ads; the backfill network (e.g. AdMob) may
     * override this per policy.
     */
    private readonly _preferredAdChoicesPosition: AdropAdChoicesPosition =
        AdropAdChoicesPosition.topRight

    private _loaded: boolean = false
    private _event?: AdropNativeEvent
    /**
     * Parse results keyed by the raw JSON of `extra`/`extraAssets`. Child views read `properties` on every render and
     * `extraAssets` carries several slot HTML documents, so the same raw string returns the same object without reparsing
     * (stable reference). `_adoptPreloaded` skips field initializers, so this may start as undefined.
     */
    private _parsed?: Partial<
        Record<'extra' | 'extraAssets', { raw: string; value: unknown }>
    >
    private _subscription?: EmitterSubscription
    public listener?: AdropNativeAdListener

    /**
     * @param contextId Optional context ID sent with the ad request for
     * contextual targeting.
     */
    constructor(
        unitId: string,
        useCustomClick: boolean = false,
        preferredAdChoicesPosition: AdropAdChoicesPosition = AdropAdChoicesPosition.topRight,
        contextId: string = ''
    ) {
        this._unitId = unitId
        this._requestId = nanoid()
        // `null` from plain JS would reach the native modules as a null String
        // (a non-null parameter on Android); the default only covers `undefined`.
        this._contextId = contextId ?? ''
        this._useCustomClick = useCustomClick
        this._preferredAdChoicesPosition = preferredAdChoicesPosition

        this.getNativeModule()?.create(
            this._unitId,
            this._requestId,
            this._useCustomClick,
            this._preferredAdChoicesPosition,
            this._contextId
        )
        this._subscription = new NativeEventEmitter(
            this.eventEmitter()
        ).addListener(
            AdropChannel.nativeEventListenerChannel,
            this._handleEvent.bind(this)
        )
        nativeAdRequestIds.set(this, () => this._requestId)
    }

    /**
     * Loads up to 5 native ads with a single network request. The returned
     * instances are already loaded (`isLoaded` is `true`) — do NOT call
     * `load()` on them (a second load would issue another network request).
     * Bind each to `<AdropNativeAdView>` as usual; re-mounting a recycled
     * list item re-binds the same instance.
     *
     * Batch-loaded ads are always direct ads (`isBackfilled` is `false`) —
     * the batch path intentionally skips the backfill fallback.
     *
     * Every returned instance owns a native WebView (~5-15 MB): call
     * `destroy()` on each one when done, including instances never bound to
     * a view.
     *
     * Rejects with `{ code: AdropErrorCode name, message }` (e.g.
     * `ERROR_CODE_AD_NO_FILL` when nothing filled).
     */
    public static async loads(
        options: AdropNativeAdLoadsOptions
    ): Promise<AdropNativeAd[]> {
        const nativeModule = NativeModules[AdType.adropNativeAd]
        if (!nativeModule) {
            return Promise.reject({
                code: 'ERROR_CODE_INITIALIZE',
                message: 'AdropNativeAd native module unavailable',
            })
        }
        const requestIds = Array.from({ length: maxLoadsBatch }, () => nanoid())
        const response = await nativeModule.loads(
            options.unitId,
            requestIds,
            options.useCustomClick ?? false,
            options.contextId ?? ''
        )

        const filled: string[] = response?.requestIds ?? []
        const ads: any[] = response?.ads ?? []
        return filled.map((requestId, index) =>
            AdropNativeAd._adoptPreloaded(
                options.unitId,
                requestId,
                ads[index] ?? {},
                options.useCustomClick ?? false,
                options.contextId ?? '',
                options.listener
            )
        )
    }

    /**
     * Preloads a **backfill (AdMob)** native ad into an in-memory pool so that
     * a later `load()` of the same `unitId` **and the same
     * `preferredAdChoicesPosition`** that falls back to backfill uses it
     * without the AdMob round-trip. Direct ads are never preloaded: `load()`
     * still asks the Adrop server first. Unrelated to `loads()` (batch direct
     * ads); no instance is created — call `load()` on your own instance.
     *
     * - Resolves when the preload finished (an already-waiting `load()` may
     *   have consumed it). Re-calling for the same slot is not a refresh: a
     *   filled slot resolves again, an in-flight one is joined — unless
     *   consent changed since, which replaces it with a new request. One ad
     *   per slot, at most 5 slots per format, entries expire after 30 minutes.
     * - Rejects with `{ code: AdropErrorCode name, message }`.
     *   `AdropErrorCode.preloadSkipped` is the **normal** result while the app
     *   may serve direct ads (no AdMob request was made) — call `preload`
     *   again right before the next screen. `adNoFill`: backfill module or
     *   mapping missing (retry later, not in a loop — it never changes without
     *   the backfill module); `backfillNoFill`: AdMob had no fill; `internal`:
     *   the request was dropped (e.g. the Android Activity was destroyed while
     *   loading). Outside the target countries Android rejects with
     *   `initialize`, iOS with `adNoFill`.
     * - Always handle the rejection (`.catch` / try-catch); a fire-and-forget
     *   call surfaces an unhandled promise rejection on skip.
     */
    public static async preload(
        options: AdropNativeAdPreloadOptions
    ): Promise<void> {
        const nativeModule = NativeModules[AdType.adropNativeAd]
        if (!nativeModule) {
            return Promise.reject({
                code: AdropErrorCode.initialize,
                message: 'AdropNativeAd native module unavailable',
            })
        }
        await nativeModule.preload(
            options.unitId,
            options.preferredAdChoicesPosition ??
                AdropAdChoicesPosition.topRight
        )
    }

    /**
     * Wraps an ad already loaded natively by `loads()`. Bypasses the public
     * constructor (which would call `create` and mint a fresh instance) via
     * `Object.create`, then seeds the private fields directly — `_event` is
     * hydrated from the batch response since `didReceiveAd` never fires on
     * the batch path.
     */
    private static _adoptPreloaded(
        unitId: string,
        requestId: string,
        event: AdropNativeEvent,
        useCustomClick: boolean,
        contextId: string,
        listener?: AdropNativeAdListener
    ): AdropNativeAd {
        const ad = Object.create(AdropNativeAd.prototype) as AdropNativeAd
        // Readonly fields are normally constructor-assigned; this factory is
        // the class-internal second construction path.
        const mutable = ad as any
        mutable._unitId = unitId
        mutable._requestId = requestId
        mutable._contextId = contextId
        mutable._useCustomClick = useCustomClick
        mutable._preferredAdChoicesPosition = AdropAdChoicesPosition.topRight
        mutable._loaded = true
        mutable._event = event
        ad.listener = listener
        mutable._subscription = new NativeEventEmitter(
            ad.eventEmitter()
        ).addListener(
            AdropChannel.nativeEventListenerChannel,
            ad._handleEvent.bind(ad)
        )
        nativeAdRequestIds.set(ad, () => requestId)
        return ad
    }

    public get isLoaded() {
        return this._loaded
    }

    public get unitId() {
        return this._unitId
    }

    public get contextId(): string {
        return this._contextId
    }

    /**
     * @deprecated This property will be removed in future versions
     */
    public get requestId() {
        return ''
    }

    public get useCustomClick(): boolean {
        return this._useCustomClick
    }

    public get creativeId(): string {
        return this._event?.creativeId ?? ''
    }

    public get txId(): string {
        return this._event?.txId ?? ''
    }

    public get campaignId(): string {
        return this._event?.campaignId ?? ''
    }

    public get isBackfilled(): boolean {
        return this._event?.isBackfilled ?? false
    }

    public get isVideoAd(): boolean {
        return this._event?.isVideoAd ?? false
    }

    public get browserTarget(): BrowserTarget {
        return this._event?.browserTarget ?? BrowserTarget.EXTERNAL
    }

    /**
     * Creative medium of the loaded ad: `'display'` or `'video'`.
     * Defaults to `'display'` before an ad is received.
     */
    public get creativeType(): 'display' | 'video' {
        return this._event?.creativeType ?? 'display'
    }

    private _parseOnce<T>(key: 'extra' | 'extraAssets', raw: string): T {
        const cache = (this._parsed ??= {})
        const hit = cache[key]
        if (hit && hit.raw === raw) return hit.value as T
        const value = JSON.parse(raw) as T
        cache[key] = { raw, value }
        return value
    }

    public get properties(): AdropNativeProperties {
        if (!this._event) return {} as AdropNativeProperties

        return {
            icon: this._event?.icon,
            cover: this._event?.cover,
            headline: this._event?.headline,
            body: this._event?.body,
            destinationURL: this._event?.destinationURL,
            advertiserURL: this._event?.advertiserURL,
            accountTag: this._event?.accountTag,
            creativeTag: this._event?.creativeTag,
            advertiser: this._event?.advertiser,
            callToAction: this._event?.callToAction,
            creative: this._event?.creative,
            extra: this._parseOnce<Record<string, string>>(
                'extra',
                (this._event?.extra as any) ?? '{}'
            ),
            extraAssets: this._parseOnce<Record<string, AdropNativeAsset>>(
                'extraAssets',
                (this._event?.extraAssets as any) ?? '{}'
            ),
            profile: {
                displayName: (this._event as any).profileName ?? '',
                displayLogo: (this._event as any).profileLogo ?? '',
            },
            asset: this._event?.asset,
            isBackfilled: this._event?.isBackfilled,
        }
    }

    public load() {
        this._loaded = false
        this._event = undefined

        const nativeModule = this.getNativeModule()
        if (!nativeModule) {
            this.listener?.onAdFailedToReceive?.(
                this,
                AdropErrorCode.initialize
            )
            return
        }

        nativeModule.load(
            this._unitId,
            this._requestId,
            this._useCustomClick,
            this._preferredAdChoicesPosition,
            this._contextId
        )
    }

    public destroy() {
        this._subscription?.remove()
        this._subscription = undefined
        this.getNativeModule()?.destroy(this._requestId)
        nativeAdRequestIds.delete(this)
        nativeAdDataListeners.delete(this)
    }

    private _handleEvent(event: AdropNativeEvent) {
        if (event.requestId !== this._requestId) return

        // A paid event only carries revenue data, so caching it would wipe the ad's
        // headline/body/media and flip isBackfilled — the ad would render blank.
        if (event.method !== AdropMethod.didPaidEvent) {
            this._event = event
        }

        switch (event.method) {
            case AdropMethod.didReceiveAd:
                this._loaded = true
                nativeAdDataListeners.get(this)?.forEach((fn) => fn())
                this.listener?.onAdReceived?.(this)
                break
            case AdropMethod.didClickAd:
                this.listener?.onAdClicked?.(this)
                break
            case AdropMethod.didFailToReceiveAd:
                this.listener?.onAdFailedToReceive?.(this, event.errorCode)
                break
            case AdropMethod.didImpression:
                this.listener?.onAdImpression?.(this)
                break
            case AdropMethod.didVideoStart:
                this.listener?.onAdVideoStart?.(this)
                break
            case AdropMethod.didVideoEnd:
                this.listener?.onAdVideoEnd?.(this)
                break
            case AdropMethod.didPaidEvent:
                if (event.value) {
                    this.listener?.onPaidEvent?.(this, event.value)
                }
                break
        }
    }

    private eventEmitter() {
        if (Platform.OS === 'android') return NativeModules.EventEmitter
        return this.getNativeModule()
    }

    private getNativeModule(): any {
        return NativeModules[AdType.adropNativeAd]
    }
}
