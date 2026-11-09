import React, {
    forwardRef,
    useCallback,
    useEffect,
    useImperativeHandle,
    useRef,
} from 'react'
import {
    findNodeHandle,
    requireNativeComponent,
    NativeModules,
    NativeEventEmitter,
    UIManager,
} from 'react-native'
import { AdropChannel, AdropMethod } from '../bridge'
import { BrowserTarget } from './AdropAd'
import type { AdropAdValue } from './AdropAdValue'

type AdropBannerNativeProp = {
    style: { height: number; width: number | string }
    unitId: string
    /**
     * Optional context ID sent with the ad request for contextual targeting.
     * Read once when the banner view is created — changing it on a mounted
     * banner has no effect; remount (e.g. change `key`) to apply a new value.
     */
    contextId?: string
    useCustomClick?: boolean
    adSize?: { width: number; height: number } | null
}

export type AdropBannerMetadata = {
    creativeId: string
    txId: string
    campaignId: string
    destinationURL: string
    browserTarget: BrowserTarget
    creativeType: 'display' | 'video'
}

type AdropBannerProp = AdropBannerNativeProp & {
    autoLoad?: boolean
    onAdReceived?: (unitId: string, metadata?: AdropBannerMetadata) => void
    onAdImpression?: (unitId: string, metadata?: AdropBannerMetadata) => void
    onAdClicked?: (unitId: string, metadata?: AdropBannerMetadata) => void
    onAdFailedToReceive?: (unitId: string, errorCode?: any) => void
    onAdVideoStart?: (unitId: string) => void
    onAdVideoEnd?: (unitId: string) => void
    onPaidEvent?: (unitId: string, value: AdropAdValue) => void
}

const ComponentName = 'AdropBannerView'

const BannerView = requireNativeComponent<AdropBannerNativeProp>(ComponentName)

const AdropBanner = forwardRef<HTMLDivElement, AdropBannerProp>(
    (
        {
            unitId,
            contextId = '',
            autoLoad = true,
            useCustomClick = false,
            onAdClicked,
            onAdImpression,
            onAdFailedToReceive,
            onAdReceived,
            onAdVideoStart,
            onAdVideoEnd,
            onPaidEvent,
            style,
        },
        ref
    ) => {
        const bannerRef = useRef(null)
        const isLoaded = useRef(false)
        // The native banner takes contextId only at creation, so pin the
        // mount-time value: every platform then ignores later changes the
        // same way.
        // `?? ''`: plain JS may pass null, which the default value doesn't cover.
        const mountContextId = useRef(contextId ?? '').current

        const adSize =
            typeof style.width === 'number'
                ? { width: style.width, height: style.height }
                : null

        const getViewTag = useCallback(
            () => findNodeHandle(bannerRef.current) ?? 0,
            []
        )

        const validateView = useCallback(
            (viewTag: number) => viewTag === getViewTag(),
            [getViewTag]
        )

        const load = useCallback(() => {
            UIManager.dispatchViewManagerCommand(getViewTag(), 'load', [])
        }, [getViewTag])

        const play = useCallback(() => {
            UIManager.dispatchViewManagerCommand(getViewTag(), 'play', [])
        }, [getViewTag])

        const pause = useCallback(() => {
            UIManager.dispatchViewManagerCommand(getViewTag(), 'pause', [])
        }, [getViewTag])

        useImperativeHandle(ref, () => ({ load, play, pause }))

        const handleCreated = useCallback(
            (viewTag: number) => {
                if (!validateView(viewTag)) return
                if (autoLoad) load()
            },
            [autoLoad, load, validateView]
        )

        const handleAdClicked = useCallback(
            (event: any) => {
                if (!validateView(event.tag)) return
                const metadata: AdropBannerMetadata = {
                    creativeId: event.creativeId ?? '',
                    txId: event.txId ?? '',
                    destinationURL: event.destinationURL ?? '',
                    campaignId: event.campaignId ?? '',
                    browserTarget:
                        event.browserTarget ?? BrowserTarget.EXTERNAL,
                    creativeType: event.creativeType ?? 'display',
                }
                onAdClicked?.(unitId, metadata)
            },
            [onAdClicked, validateView, unitId]
        )

        const handleAdReceived = useCallback(
            (event: any) => {
                if (!validateView(event.tag)) return
                const metadata: AdropBannerMetadata = {
                    creativeId: event.creativeId ?? '',
                    txId: event.txId ?? '',
                    destinationURL: event.destinationURL ?? '',
                    campaignId: event.campaignId ?? '',
                    browserTarget:
                        event.browserTarget ?? BrowserTarget.EXTERNAL,
                    creativeType: event.creativeType ?? 'display',
                }
                onAdReceived?.(unitId, metadata)
                isLoaded.current = true
            },
            [onAdReceived, validateView, unitId]
        )

        const handlePaidEvent = useCallback(
            (event: any) => {
                if (!validateView(event.tag)) return
                if (!event.value) return
                onPaidEvent?.(unitId, event.value)
            },
            [onPaidEvent, validateView, unitId]
        )

        const handleAdImpression = useCallback(
            (event: any) => {
                if (!validateView(event.tag)) return
                const metadata: AdropBannerMetadata = {
                    creativeId: event.creativeId ?? '',
                    txId: event.txId ?? '',
                    destinationURL: event.destinationURL ?? '',
                    campaignId: event.campaignId ?? '',
                    browserTarget:
                        event.browserTarget ?? BrowserTarget.EXTERNAL,
                    creativeType: event.creativeType ?? 'display',
                }
                onAdImpression?.(unitId, metadata)
            },
            [onAdImpression, validateView, unitId]
        )

        const handleAdFailedReceive = useCallback(
            (event: any) => {
                if (!validateView(event.tag)) return
                onAdFailedToReceive?.(unitId, event.errorCode)
                isLoaded.current = false
            },
            [onAdFailedToReceive, validateView, unitId]
        )

        const handleAdVideoStart = useCallback(
            (event: any) => {
                if (!validateView(event.tag)) return
                onAdVideoStart?.(unitId)
            },
            [onAdVideoStart, validateView, unitId]
        )

        const handleAdVideoEnd = useCallback(
            (event: any) => {
                if (!validateView(event.tag)) return
                onAdVideoEnd?.(unitId)
            },
            [onAdVideoEnd, validateView, unitId]
        )

        useEffect(() => {
            const eventListener = new NativeEventEmitter(
                NativeModules.BannerEventEmitter
            ).addListener(
                AdropChannel.bannerEventListenerChannel,
                (event: any) => {
                    switch (event.method) {
                        case AdropMethod.didCreatedBanner:
                            handleCreated(event.tag)
                            break
                        case AdropMethod.didClickAd:
                            handleAdClicked(event)
                            break
                        case AdropMethod.didReceiveAd:
                            handleAdReceived(event)
                            break
                        case AdropMethod.didImpression:
                            handleAdImpression(event)
                            break
                        case AdropMethod.didFailToReceiveAd:
                            handleAdFailedReceive(event)
                            break
                        case AdropMethod.didVideoStart:
                            handleAdVideoStart(event)
                            break
                        case AdropMethod.didVideoEnd:
                            handleAdVideoEnd(event)
                            break
                        case AdropMethod.didPaidEvent:
                            handlePaidEvent(event)
                            break
                    }
                }
            )

            return () => {
                eventListener.remove()
            }
        }, [
            handleCreated,
            handleAdClicked,
            handleAdImpression,
            handleAdReceived,
            handleAdFailedReceive,
            handleAdVideoStart,
            handleAdVideoEnd,
            handlePaidEvent,
        ])

        return (
            <BannerView
                ref={bannerRef}
                style={style}
                unitId={unitId}
                contextId={mountContextId}
                useCustomClick={useCustomClick}
                adSize={adSize}
            />
        )
    }
)
export default AdropBanner
