import React from 'react'
import { act, fireEvent, render } from '@testing-library/react-native'
import {
    AdropNativeContext,
    nativeAdRequestIds,
} from '../../src/contexts/AdropNativeContext'
import AdropHeadLineView from '../../src/views/AdropHeadLineView'
import AdropBodyView from '../../src/views/AdropBodyView'
import AdropCallToActionView from '../../src/views/AdropCallToActionView'
import AdropAdvertiserView from '../../src/views/AdropAdvertiserView'
import AdropProfileNameView from '../../src/views/AdropProfileNameView'
import AdropIconView from '../../src/views/AdropIconView'
import AdropProfileLogoView from '../../src/views/AdropProfileLogoView'

// findNodeHandle is a getter on the react-native index, so plain assignment does
// not replace it.
jest.mock('react-native', () => {
    const RN = jest.requireActual('react-native')
    Object.defineProperty(RN, 'findNodeHandle', { value: jest.fn(() => 1) })
    return RN
})

const layoutEvent = {
    nativeEvent: { layout: { x: 0, y: 0, width: 120, height: 40 } },
}

const properties = {
    headline: 'Headline',
    body: 'Body',
    callToAction: 'Install',
    advertiser: 'Advertiser',
    icon: 'https://icon.png',
    profile: { displayName: 'Profile', displayLogo: 'https://logo.png' },
}

const createNativeAd = () => {
    const ad: any = { properties, isLoaded: true, isBackfilled: false }
    nativeAdRequestIds.set(ad, () => 'test_request_id')
    return ad
}

const assetViews: [string, React.ComponentType<any>, string][] = [
    ['AdropHeadLineView', AdropHeadLineView, 'headline'],
    ['AdropBodyView', AdropBodyView, 'body'],
    ['AdropCallToActionView', AdropCallToActionView, 'callToAction'],
    ['AdropAdvertiserView', AdropAdvertiserView, 'advertiser'],
    ['AdropProfileNameView', AdropProfileNameView, 'profileName'],
    ['AdropIconView', AdropIconView, 'icon'],
    ['AdropProfileLogoView', AdropProfileLogoView, 'profileLogo'],
]

const renderAssetView = (
    AssetView: React.ComponentType<any>,
    onLayout?: jest.Mock
) => {
    const nativeAdView = { setNativeProps: jest.fn() }
    const utils = render(
        <AdropNativeContext.Provider
            value={{ nativeAd: createNativeAd(), nativeAdView }}
        >
            <AssetView testID="asset" onLayout={onLayout} />
        </AdropNativeContext.Provider>
    )
    return { ...utils, nativeAdView }
}

describe('native ad asset views onLayout', () => {
    test.each(assetViews)(
        '%s: calls the app onLayout and rebinds the asset',
        (_, AssetView, key) => {
            const onLayout = jest.fn()
            const { getByTestId, nativeAdView } = renderAssetView(
                AssetView,
                onLayout
            )
            const binding = {
                [key]: { tag: 1, requestId: 'test_request_id' },
            }
            expect(nativeAdView.setNativeProps).toHaveBeenCalledWith(binding)
            nativeAdView.setNativeProps.mockClear()

            act(() => {
                fireEvent(getByTestId('asset'), 'layout', layoutEvent)
            })

            expect(onLayout).toHaveBeenCalledTimes(1)
            expect(onLayout).toHaveBeenCalledWith(layoutEvent)
            expect(nativeAdView.setNativeProps).toHaveBeenCalledTimes(1)
            expect(nativeAdView.setNativeProps).toHaveBeenCalledWith(binding)
        }
    )

    test.each(assetViews)(
        '%s: rebinds on layout without an app onLayout',
        (_, AssetView, key) => {
            const { getByTestId, nativeAdView } = renderAssetView(AssetView)
            nativeAdView.setNativeProps.mockClear()

            act(() => {
                fireEvent(getByTestId('asset'), 'layout', layoutEvent)
            })

            expect(nativeAdView.setNativeProps).toHaveBeenCalledWith({
                [key]: { tag: 1, requestId: 'test_request_id' },
            })
        }
    )
})
