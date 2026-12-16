import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
    Pressable,
    type FlexStyle,
    type LayoutChangeEvent,
    type StyleProp,
    type ViewProps,
    Platform,
    StyleSheet,
} from 'react-native'
import {
    requireNativeComponent,
    View,
    NativeModules,
    findNodeHandle,
} from 'react-native'
import {
    AdropNativeContext,
    nativeAdRequestIds,
    nativeAdDataListeners,
} from '../contexts/AdropNativeContext'
import AdropNativeAd from '../ads/AdropNativeAd'

/**
 * Layout properties the outer native ad view accepts through `containerStyle`.
 *
 * Only properties that size and place the card inside its parent are allowed.
 * Visual properties (backgroundColor, borderRadius, shadows, ...) and properties
 * that arrange the card's content (padding, flexDirection, alignItems, ...)
 * belong in `style`, which is applied to the inner content view.
 */
export type AdropNativeAdViewContainerStyle = Pick<
    FlexStyle,
    | 'flex'
    | 'flexGrow'
    | 'flexShrink'
    | 'flexBasis'
    | 'alignSelf'
    | 'width'
    | 'height'
    | 'minWidth'
    | 'maxWidth'
    | 'minHeight'
    | 'maxHeight'
    | 'aspectRatio'
    | 'margin'
    | 'marginTop'
    | 'marginBottom'
    | 'marginLeft'
    | 'marginRight'
    | 'marginHorizontal'
    | 'marginVertical'
    | 'marginStart'
    | 'marginEnd'
    | 'position'
    | 'top'
    | 'bottom'
    | 'left'
    | 'right'
    | 'start'
    | 'end'
>

type Props = ViewProps & {
    nativeAd?: AdropNativeAd
    /**
     * Style for the outer native ad view, which is what the parent lays out.
     *
     * `style` is applied to the inner content view, so values that depend on the
     * parent's size (`flex: 1`, `height: '50%'`, ...) have no effect there on their
     * own because the outer view wraps its content. Pass those values here to size
     * the card from its parent; `style` can then fill the outer view
     * (for example `containerStyle={{ flex: 1 }}` with `style={{ flex: 1 }}`).
     *
     * The whole outer view is the ad's click and visibility area, including any
     * space the content does not cover.
     *
     * When omitted, the outer view wraps its content as before.
     */
    containerStyle?: StyleProp<AdropNativeAdViewContainerStyle>
}

type NativeAdViewProps = ViewProps & {
    nativeAdRequestId?: string
}

const NativeAdViewComponent =
    requireNativeComponent<NativeAdViewProps>('AdropNativeAdView')

const AdropNativeAdView: React.FC<Props> = ({
    nativeAd,
    children,
    onLayout: onLayoutProp,
    containerStyle,
    ...props
}) => {
    const [nativeAdView, setNativeAdView] = useState<any>()
    const [revision, setRevision] = useState(0)
    const nativeAdRef = useRef(null)

    useEffect(() => {
        if (!nativeAd) return
        if (!nativeAdDataListeners.has(nativeAd)) {
            nativeAdDataListeners.set(nativeAd, new Set())
        }
        const callback = () => setRevision((r) => r + 1)
        nativeAdDataListeners.get(nativeAd)!.add(callback)
        return () => {
            nativeAdDataListeners.get(nativeAd)?.delete(callback)
        }
    }, [nativeAd])

    const onLayout = useCallback(
        (event: LayoutChangeEvent) => {
            const view = nativeAdRef.current
            setNativeAdView(view)
            onLayoutProp?.(event)
        },
        [onLayoutProp]
    )

    const onCustomClick = useCallback(() => {
        if (Platform.OS !== 'ios' || !nativeAd?.useCustomClick) return

        const requestId = nativeAd ? nativeAdRequestIds.get(nativeAd)?.() : ''
        const nodeHandle = findNodeHandle(nativeAdRef.current)

        if (nodeHandle != null) {
            try {
                NativeModules.AdropNativeAdViewManager.performClick(
                    nodeHandle,
                    requestId
                )
            } catch (e) {
                console.error('Adrop NativeModules error: ', e)
            }
        }
    }, [nativeAd])

    const nativeAdRequestId = useMemo(() => {
        if (!nativeAd) return undefined
        return nativeAdRequestIds.get(nativeAd)?.()
    }, [nativeAd])

    // When .load() is called repeatedly on the same AdropNativeAd instance, the nativeAd
    // ref stays stable, so React does not detect a prop change and the
    // setNativeAdRequestId ReactProp setter is not fired again. As a result the native
    // chain setNativeAd → handler.setupAdView → setAdMobNativeAd never rebinds to the
    // new admob ad, and the previous mediaView lingers. Since nativeAdDataListeners
    // (the event channel) bumps revision for us, explicitly call setNativeProps when
    // revision changes to re-fire the ReactProp setter and trigger a rebind.
    useEffect(() => {
        if (!nativeAdView || !nativeAd) return
        const requestId = nativeAdRequestIds.get(nativeAd)?.()
        if (!requestId) return
        nativeAdView.setNativeProps({ nativeAdRequestId: requestId })
        // revision is bumped by the nativeAdDataListeners callback; it must be in the
        // deps so the effect re-runs on a same-instance reload.
    }, [revision, nativeAd, nativeAdView])

    const contextValue = useMemo(
        () => ({ nativeAd, nativeAdView }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [nativeAd, nativeAdView, revision]
    )

    const content = (
        <View {...props} onLayout={onLayout}>
            {children}
        </View>
    )

    return (
        <AdropNativeContext.Provider value={contextValue}>
            <NativeAdViewComponent
                ref={nativeAdRef}
                nativeAdRequestId={nativeAdRequestId}
                style={containerStyle}
            >
                {nativeAd?.isBackfilled ? (
                    containerStyle ? (
                        // Same fill layer as the press area below, so the native
                        // container's direct child always matches its size.
                        <View style={styles.fill} collapsable={false}>
                            {content}
                        </View>
                    ) : (
                        content
                    )
                ) : (
                    <Pressable
                        onPress={onCustomClick}
                        // The native container re-lays out its direct child to its own
                        // size on Android, so that child must fill the container. With
                        // containerStyle the container can be larger than the content;
                        // filling it also lets the content view resolve flex and
                        // percentage sizes against the container.
                        style={containerStyle ? styles.fill : undefined}
                    >
                        {content}
                    </Pressable>
                )}
            </NativeAdViewComponent>
        </AdropNativeContext.Provider>
    )
}

const styles = StyleSheet.create({
    fill: { flexGrow: 1 },
})

export default AdropNativeAdView
