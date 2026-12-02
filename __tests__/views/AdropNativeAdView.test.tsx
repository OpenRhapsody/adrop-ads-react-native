import React from 'react'
import { Text } from 'react-native'
import { act, fireEvent, render } from '@testing-library/react-native'
import AdropNativeAdView from '../../src/views/AdropNativeAdView'
import { nativeAdRequestIds } from '../../src/contexts/AdropNativeContext'

const layoutEvent = {
    nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 250 } },
}

const createNativeAd = (isBackfilled: boolean) => {
    const ad: any = { isBackfilled, useCustomClick: false, properties: {} }
    nativeAdRequestIds.set(ad, () => 'test_request_id')
    return ad
}

// The mocked native component instance that AdropNativeAdView holds in its ref
const findNativeAdViewInstance = (root: any) =>
    root.findAll(
        (node: any) =>
            typeof node.type === 'function' &&
            node.type.displayName === 'AdropNativeAdView'
    )[0].instance

describe('AdropNativeAdView onLayout', () => {
    test.each([
        ['direct ad', false],
        ['backfilled ad', true],
    ])(
        '%s: calls the app onLayout and still rebinds the native view',
        (_, isBackfilled) => {
            const onLayout = jest.fn()
            const { getByTestId, UNSAFE_root } = render(
                <AdropNativeAdView
                    nativeAd={createNativeAd(isBackfilled)}
                    onLayout={onLayout}
                    testID="native-ad-content"
                >
                    <Text>ad</Text>
                </AdropNativeAdView>
            )
            const nativeView = findNativeAdViewInstance(UNSAFE_root)
            expect(nativeView.setNativeProps).not.toHaveBeenCalled()

            act(() => {
                fireEvent(
                    getByTestId('native-ad-content'),
                    'layout',
                    layoutEvent
                )
            })

            expect(onLayout).toHaveBeenCalledTimes(1)
            expect(onLayout).toHaveBeenCalledWith(layoutEvent)
            expect(nativeView.setNativeProps).toHaveBeenCalledWith({
                nativeAdRequestId: 'test_request_id',
            })
        }
    )

    test('works without an app onLayout', () => {
        const { getByTestId, UNSAFE_root } = render(
            <AdropNativeAdView
                nativeAd={createNativeAd(false)}
                testID="native-ad-content"
            >
                <Text>ad</Text>
            </AdropNativeAdView>
        )

        act(() => {
            fireEvent(getByTestId('native-ad-content'), 'layout', layoutEvent)
        })

        expect(
            findNativeAdViewInstance(UNSAFE_root).setNativeProps
        ).toHaveBeenCalledWith({ nativeAdRequestId: 'test_request_id' })
    })
})
