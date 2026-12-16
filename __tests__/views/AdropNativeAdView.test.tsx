import React from 'react'
import { Pressable, StyleSheet, Text } from 'react-native'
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

// The mocked native component that AdropNativeAdView renders as the outer view
const findNativeAdView = (root: any) =>
    root.findAll(
        (node: any) =>
            typeof node.type === 'function' &&
            node.type.displayName === 'AdropNativeAdView'
    )[0]

// The element rendered directly inside the native container (below the mock's host node)
const findContainerChild = (root: any) =>
    findNativeAdView(root).children[0].children[0]

// The mocked native component instance that AdropNativeAdView holds in its ref
const findNativeAdViewInstance = (root: any) => findNativeAdView(root).instance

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

describe('AdropNativeAdView containerStyle', () => {
    const contentStyle = { flex: 1, backgroundColor: 'white' }

    test.each([
        ['direct ad', false],
        ['backfilled ad', true],
    ])(
        '%s: without containerStyle the outer view and press area keep wrapping the content',
        (_, isBackfilled) => {
            const { getByTestId, UNSAFE_root } = render(
                <AdropNativeAdView
                    nativeAd={createNativeAd(isBackfilled)}
                    style={contentStyle}
                    testID="native-ad-content"
                >
                    <Text>ad</Text>
                </AdropNativeAdView>
            )

            expect(findNativeAdView(UNSAFE_root).props.style).toBeUndefined()
            expect(getByTestId('native-ad-content').props.style).toEqual(
                contentStyle
            )
            // The native container's direct child is the press area (direct ad)
            // or the content view itself (backfill), unchanged from before.
            const directChild = findContainerChild(UNSAFE_root)
            if (isBackfilled) {
                expect(directChild.props.testID).toBe('native-ad-content')
            } else {
                expect(directChild.type).toBe(Pressable)
                expect(directChild.props.style).toBeUndefined()
            }
        }
    )

    test.each([
        ['direct ad', false],
        ['backfilled ad', true],
    ])(
        '%s: containerStyle goes to the outer view and style stays on the content view',
        (_, isBackfilled) => {
            const containerStyle = { flex: 1, height: '50%' as const }
            const { getByTestId, UNSAFE_root } = render(
                <AdropNativeAdView
                    nativeAd={createNativeAd(isBackfilled)}
                    containerStyle={containerStyle}
                    style={contentStyle}
                    testID="native-ad-content"
                >
                    <Text>ad</Text>
                </AdropNativeAdView>
            )

            expect(findNativeAdView(UNSAFE_root).props.style).toEqual(
                containerStyle
            )
            const content = getByTestId('native-ad-content')
            expect(content.props.style).toEqual(contentStyle)
            expect(content.props.containerStyle).toBeUndefined()

            // The native container's direct child fills it in both branches: the
            // press area for a direct ad, a non-collapsable layer for backfill.
            const directChild = findContainerChild(UNSAFE_root)
            expect(StyleSheet.flatten(directChild.props.style)).toEqual({
                flexGrow: 1,
            })
            if (isBackfilled) {
                expect(directChild.type).not.toBe(Pressable)
                expect(directChild.props.collapsable).toBe(false)
            } else {
                expect(directChild.type).toBe(Pressable)
            }
            expect(
                directChild.findAllByProps({ testID: 'native-ad-content' })
                    .length
            ).toBeGreaterThan(0)
        }
    )

    test('direct ad with containerStyle still rebinds and handles presses', () => {
        const nativeAd = createNativeAd(false)
        const { getByTestId, UNSAFE_root } = render(
            <AdropNativeAdView
                nativeAd={nativeAd}
                containerStyle={{ flex: 1 }}
                style={contentStyle}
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
        expect(findNativeAdView(UNSAFE_root).props.nativeAdRequestId).toBe(
            'test_request_id'
        )
        expect(UNSAFE_root.findByType(Pressable).props.onPress).toEqual(
            expect.any(Function)
        )
    })
})
