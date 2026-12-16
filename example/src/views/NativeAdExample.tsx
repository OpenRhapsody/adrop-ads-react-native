import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
    AdropBodyView,
    AdropHeadLineView,
    AdropMediaView,
    AdropNativeAd,
    AdropNativeAdView,
    AdropProfileLogoView,
    AdropProfileNameView,
} from 'adrop-ads-react-native'
import { testUnitId, testUnitId_native } from '../TestUnitIds'
import { WebView } from 'react-native-webview'
import {
    Button,
    Dimensions,
    ScrollView,
    StyleSheet,
    Text,
    View,
    Linking,
    Platform,
} from 'react-native'
import { descriptionOf } from '../utils/Utils'
import type { AdropNativeAdListener } from 'adrop-ads-react-native'

// How the card is sized inside a fixed-height parent:
// - wrap: `style` only, the card wraps its content (default behavior)
// - fill: `containerStyle={{ flex: 1 }}` + `style={{ flex: 1 }}`, the card fills the parent
// - half: `containerStyle={{ flex: 1 }}` + `style={{ height: '50%' }}`
const layoutModes = ['wrap', 'fill', 'half'] as const
type LayoutMode = (typeof layoutModes)[number]
const fixedParentHeight = 1200

const NativeAdExample: React.FC = () => {
    const [nativeAd, setNativeAd] = useState<AdropNativeAd>()
    const [isLoaded, setIsLoaded] = useState(false)
    const [errorCode, setErrorCode] = useState('')
    const [layoutMode, setLayoutMode] = useState<LayoutMode>('wrap')

    const disabledReset = !errorCode

    const unit = useMemo(() => {
        // Use your actual native ad unit IDs here
        return Platform.OS === 'android' ? testUnitId_native : testUnitId_native
    }, [])

    const openUrl = useCallback((url: string) => {
        Linking.openURL(url).catch((err) =>
            console.error('Failed to open URL:', err)
        )
    }, [])

    // Define ad event listener
    const listener = useMemo(
        (): AdropNativeAdListener => ({
            // Callback: Called when the ad is successfully loaded
            onAdReceived: (ad) => {
                console.log(
                    `nativeAd received ${ad.unitId}`,
                    ad.properties,
                    ad.txId,
                    ad.campaignId,
                    ad.creativeId,
                    `browserTarget: ${ad.browserTarget}`
                )
                setIsLoaded(true)
                setErrorCode('')
            },

            // Callback: Called when the ad fails to load
            onAdFailedToReceive: (_, error) => {
                console.log('nativeAd onAdFailedToReceive', error)
                setErrorCode(error)
            },

            // Callback: Called when the ad is clicked
            onAdClicked: (ad) =>
                console.log(
                    `nativeAd clicked ${ad.unitId}, browserTarget: ${ad.browserTarget}`
                ),

            // Callback: Called when the ad is displayed and an impression is recorded
            onAdImpression: (ad) =>
                console.log(
                    `nativeAd impressed ${ad.unitId}, browserTarget: ${ad.browserTarget}`
                ),
            // Callback: Ad revenue for a single impression (impression-level ad revenue).
            // Fires ONLY for AdMob backfill ads — Adrop direct ads never fire it, so
            // seeing no callback on a direct ad is expected, not a bug.
            // `value.valueMicros` is 1/1,000,000 units of `value.currencyCode` and is
            // the ad provider's own gross estimate, not a settlement figure.
            onPaidEvent: (ad, value) =>
                console.log(
                    `nativeAd onPaidEvent ${ad.unitId}, ${value.valueMicros} ${value.currencyCode}, precision: ${value.precision}, network: ${value.network}, source: ${value.adSourceName}, externalUid: ${value.externalUid}`
                ),
        }),
        []
    )

    // Initialize native ad with unit ID and listener
    const initialize = useCallback(
        (unitId: string) => {
            // Create new AdropNativeAd instance
            let adropNativeAd = new AdropNativeAd(unitId, true)

            // Set event listener
            adropNativeAd.listener = listener

            setNativeAd((prev) => {
                // Destroy previous ad instance
                prev?.destroy()
                return adropNativeAd
            })
            setIsLoaded(false)
            setErrorCode('')
        },
        [listener]
    )

    useEffect(() => {
        initialize(unit)
    }, [initialize, unit])

    // Load the ad
    const load = () => nativeAd?.load()

    const resetTestAd = () => {
        initialize(unit)
    }

    const resetEmptyAd = () => {
        initialize(testUnitId)
    }

    const nextLayoutMode = () =>
        setLayoutMode(
            (mode) =>
                layoutModes[
                    (layoutModes.indexOf(mode) + 1) % layoutModes.length
                ]!
        )

    // Native ad view component
    const adView = useMemo(() => {
        if (!isLoaded) return null

        return (
            // AdropNativeAdView container for native ad components
            <AdropNativeAdView
                nativeAd={nativeAd}
                // containerStyle sizes the card from its parent; style styles its content
                containerStyle={layoutMode === 'wrap' ? undefined : styles.fill}
                style={[
                    styles.adContainer,
                    { width: Dimensions.get('window').width },
                    layoutMode === 'fill' && styles.fill,
                    layoutMode === 'half' && styles.halfHeight,
                ]}
                onLayout={(event) =>
                    console.log(
                        `nativeAd layout (${layoutMode}): content height ${event.nativeEvent.layout.height}`
                    )
                }
            >
                <View style={styles.rowContainer}>
                    {/*     Profile logo component */}
                    <AdropProfileLogoView style={styles.icon} />
                    {/*     Profile name component */}
                    <AdropProfileNameView style={styles.name} />
                </View>

                {/* Headline text component */}
                <AdropHeadLineView style={styles.headline} />
                {/* Body text component */}
                <AdropBodyView style={styles.body} />

                {/* Media view for backfilled ads or WebView for custom creatives */}
                {!nativeAd?.isVideoAd || nativeAd?.isBackfilled ? (
                    <AdropMediaView style={styles.adStyle} />
                ) : (
                    <WebView
                        source={{
                            html: nativeAd?.properties?.creative ?? '',
                        }}
                        style={styles.adStyle}
                        javaScriptEnabled={true}
                        mediaPlaybackRequiresUserAction={false}
                        allowsInlineMediaPlayback={true}
                        scrollEnabled={false}
                        onNavigationStateChange={(event) => {
                            // Android webview event
                            if (
                                event.url &&
                                event.url !== 'about:blank' &&
                                !event.url.startsWith('data:')
                            ) {
                                openUrl(event.url)
                            }
                        }}
                        onOpenWindow={(event) => {
                            // iOS webview event (window.open)
                            if (event.nativeEvent?.targetUrl) {
                                openUrl(event.nativeEvent.targetUrl)
                            }
                        }}
                    />
                )}
            </AdropNativeAdView>
        )
    }, [isLoaded, nativeAd, openUrl, layoutMode])

    return (
        <ScrollView>
            <View style={styles.container}>
                <View style={styles.button}>
                    <Button title={'nativeAd load'} onPress={load} />
                </View>
                <View style={styles.button}>
                    <Button
                        disabled={disabledReset}
                        title={'nativeAd reset (test ad)'}
                        onPress={resetTestAd}
                    />
                </View>
                <View style={styles.button}>
                    <Button
                        title={`card layout: ${layoutMode} (tap to change)`}
                        onPress={nextLayoutMode}
                    />
                </View>
                {layoutMode === 'wrap' ? (
                    adView
                ) : (
                    <View style={styles.fixedParent}>{adView}</View>
                )}
                <Text style={styles.description}>
                    Reset nativeAd, you can be received ad successfully when
                    click load button
                </Text>
                <View style={styles.button}>
                    <Button
                        disabled={disabledReset}
                        title={'nativeAd reset (empty ad)'}
                        onPress={resetEmptyAd}
                    />
                </View>
                <Text style={styles.description}>
                    Reset nativeAd, you can be received error callback when
                    click load button
                </Text>
                {errorCode && (
                    <>
                        <Text style={styles.error}>
                            Error Code : {errorCode}
                        </Text>
                        <Text style={styles.error}>
                            {descriptionOf(errorCode)}
                        </Text>
                    </>
                )}
            </View>
        </ScrollView>
    )
}

export default NativeAdExample

const styles = StyleSheet.create({
    container: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 5,
        paddingHorizontal: 66,
    },
    button: {
        marginVertical: 4,
    },
    description: {
        color: 'black',
        marginBottom: 24,
        paddingHorizontal: 16,
        textAlign: 'center',
    },
    error: {
        color: 'black',
        marginVertical: 2,
    },
    adContainer: {
        paddingHorizontal: 16,
        backgroundColor: '#eef2ff',
    },
    fill: {
        flex: 1,
    },
    halfHeight: {
        height: '50%',
    },
    fixedParent: {
        height: fixedParentHeight,
        borderWidth: 1,
        borderColor: '#999',
    },
    adStyle: {
        width: '100%',
        height: 400,
        marginBottom: 24,
    },
    icon: {
        width: 32,
        height: 32,
        marginRight: 8,
    },
    name: {
        fontSize: 14,
        fontWeight: 'bold',
        color: 'black',
    },
    headline: {
        fontSize: 16,
        fontWeight: 'bold',
        color: 'black',
    },
    body: {
        fontSize: 14,
        color: 'black',
        marginVertical: 16,
    },
    rowContainer: {
        display: 'flex',
        flexDirection: 'row',
        justifyContent: 'flex-start',
        alignItems: 'center',
        marginBottom: 8,
    },
})
