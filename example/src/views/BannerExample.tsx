import React, { useMemo, useRef, useState } from 'react'
import {
    Button,
    Dimensions,
    Platform,
    StyleSheet,
    Text,
    View,
} from 'react-native'
import {
    AdropBanner,
    type AdropAdValue,
    type AdropBannerMetadata,
} from 'adrop-ads-react-native'
import { testUnitId, testUnitId_50 } from '../TestUnitIds'
import { descriptionOf } from '../utils/Utils'

interface IBanner {
    load: () => void
    play: () => void
    pause: () => void
}

const BannerExample: React.FC = () => {
    // Create a ref to control banner ad loading
    const bannerRef = useRef<IBanner>(null)
    const emptyBannerRef = useRef<IBanner>(null)
    const [errorCode, setErrorCode] = useState('')
    const [emptyErrorCode, setEmptyErrorCode] = useState('')
    const [preloadResult, setPreloadResult] = useState('')

    const unit = useMemo(() => {
        // Use your actual banner ad unit IDs here
        return Platform.OS === 'android' ? testUnitId_50 : testUnitId_50
    }, [])

    // Load banner ad
    const loadBanner = () => {
        bannerRef.current?.load()
        setErrorCode('')
    }

    const loadEmptyBanner = () => {
        emptyBannerRef.current?.load()
        setEmptyErrorCode('')
    }

    // Callback: Called when the ad is clicked
    const onAdClicked = (unitId: string, metadata?: AdropBannerMetadata) =>
        console.log(
            'banner clicked',
            unitId,
            metadata,
            `browserTarget: ${metadata?.browserTarget}`
        )

    // Callback: Called when the ad is successfully loaded
    const onAdReceived = (unitId: string, metadata?: AdropBannerMetadata) =>
        console.log(
            'banner received',
            unitId,
            metadata,
            `browserTarget: ${metadata?.browserTarget}`
        )

    // Callback: Called when the ad fails to load
    const onAdFailedToReceive = (unitId: string, error?: string) => {
        console.log('banner onAdFailedToReceive', unitId, error)
        setErrorCode(error ?? '')
    }

    // Callback: Called when the ad is displayed and an impression is recorded
    const onAdImpression = (unitId: string, metadata?: AdropBannerMetadata) =>
        console.log(
            'banner onAdImpression',
            unitId,
            metadata,
            `browserTarget: ${metadata?.browserTarget}`
        )

    const onEmptyAdFailedToReceive = (_: string, error?: string) => {
        console.log('banner onAdFailedToReceive', _, error)
        setEmptyErrorCode(error ?? '')
    }

    const screenWidth = Dimensions.get('window').width

    // Preload a backfill (AdMob) banner for the first banner below. adSize must
    // equal that banner's numeric style size. A rejection is a normal outcome
    // (e.g. preloadSkipped while the app may serve direct ads) — always catch it.
    const preloadBanner = () => {
        setPreloadResult('')
        AdropBanner.preload({
            unitId: unit,
            adSize: { width: screenWidth, height: styles.banner.height },
        })
            .then(() => setPreloadResult('preloaded'))
            .catch((error) => setPreloadResult(error?.code ?? 'UNDEFINED'))
    }

    // Callback: Ad revenue for a single impression (impression-level ad revenue).
    // Fires ONLY for AdMob backfill ads — Adrop direct ads never fire it, so seeing no
    // callback on a direct ad is expected, not a bug. `value.valueMicros` is 1/1,000,000
    // units of `value.currencyCode` and is the ad provider's own gross estimate, not a
    // settlement figure.
    const onPaidEvent = (unitId: string, value: AdropAdValue) =>
        console.log(
            'banner onPaidEvent',
            unitId,
            `${value.valueMicros} ${value.currencyCode}`,
            `precision: ${value.precision}`,
            `network: ${value.network}`,
            `source: ${value.adSourceName}`,
            `externalUid: ${value.externalUid}`
        )

    return (
        <View style={styles.container}>
            <Button
                title={'Preload banner (backfill)'}
                onPress={preloadBanner}
            />
            {preloadResult && (
                <Text style={styles.error}>
                    {preloadResult} {descriptionOf(preloadResult)}
                </Text>
            )}

            <Button title={'Load banner (test ad)'} onPress={loadBanner} />

            {/* AdropBanner component with callbacks */}
            <AdropBanner
                ref={bannerRef}
                unitId={unit}
                style={{ ...styles.banner, width: screenWidth }}
                autoLoad={false}
                onAdClicked={onAdClicked}
                onAdReceived={onAdReceived}
                onAdFailedToReceive={onAdFailedToReceive}
                onPaidEvent={onPaidEvent}
                onAdImpression={onAdImpression}
            />

            {errorCode && (
                <>
                    <Text style={styles.error}>{errorCode}</Text>
                    <Text style={styles.error}>{descriptionOf(errorCode)}</Text>
                </>
            )}

            <View style={styles.divider} />

            <Button
                title={'Load banner (empty ad)'}
                onPress={loadEmptyBanner}
            />

            <AdropBanner
                ref={emptyBannerRef}
                unitId={testUnitId}
                style={{ ...styles.banner, width: screenWidth }}
                autoLoad={false}
                onAdFailedToReceive={onEmptyAdFailedToReceive}
            />

            {emptyErrorCode && (
                <>
                    <Text style={styles.error}>{emptyErrorCode}</Text>
                    <Text style={styles.error}>
                        {descriptionOf(emptyErrorCode)}
                    </Text>
                </>
            )}
        </View>
    )
}

export default BannerExample

const styles = StyleSheet.create({
    container: {
        flex: 1,
        alignItems: 'center',
        marginVertical: 50,
        paddingHorizontal: 16,
    },
    banner: {
        width: '100%',
        height: 80,
        marginVertical: 4,
    },
    error: {
        marginVertical: 2,
        color: 'black',
        textAlign: 'center',
    },
    divider: {
        width: '100%',
        height: 1,
        marginVertical: 16,
        backgroundColor: 'black',
    },
})
