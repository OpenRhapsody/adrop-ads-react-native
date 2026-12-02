import { useCallback, useContext, useEffect, useRef } from 'react'
import { findNodeHandle } from 'react-native'
import type { LayoutChangeEvent } from 'react-native'
import {
    AdropNativeContext,
    nativeAdRequestIds,
} from '../contexts/AdropNativeContext'

type NativeAdAssetKey =
    | 'headline'
    | 'body'
    | 'callToAction'
    | 'advertiser'
    | 'icon'
    | 'profileName'
    | 'profileLogo'

/**
 * Registers an asset view with the enclosing AdropNativeAdView under `key`, on
 * mount, when the ad or native ad view changes, and on every layout.
 *
 * Take `onLayout` out of the asset view's props and pass it as `onLayoutProp`,
 * then put the returned `ref` and `onLayout` on the view after `{...props}`. The
 * returned `onLayout` also calls the app's `onLayout`. `onLayoutProp` is required
 * (it may be undefined) so that a new asset view cannot silently drop it.
 */
export default function useNativeAdAssetBinding(
    key: NativeAdAssetKey,
    onLayoutProp: ((event: LayoutChangeEvent) => void) | undefined
) {
    const { nativeAd, nativeAdView } = useContext(AdropNativeContext)
    const ref = useRef(null)

    const bind = useCallback(() => {
        const tag = findNodeHandle(ref.current) ?? 0
        tag > 0 &&
            nativeAdView?.setNativeProps({
                [key]: {
                    tag,
                    requestId: nativeAd
                        ? nativeAdRequestIds.get(nativeAd)?.()
                        : '',
                },
            })
    }, [key, nativeAd, nativeAdView])

    useEffect(() => {
        bind()
    }, [bind])

    const onLayout = useCallback(
        (event: LayoutChangeEvent) => {
            bind()
            onLayoutProp?.(event)
        },
        [bind, onLayoutProp]
    )

    return { ref, onLayout }
}
