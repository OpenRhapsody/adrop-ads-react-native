import React, { useContext } from 'react'
import type { TextProps } from 'react-native'
import { Text } from 'react-native'
import { AdropNativeContext } from '../contexts/AdropNativeContext'
import useNativeAdAssetBinding from './useNativeAdAssetBinding'

const AdropHeadLineView: React.FC<TextProps> = ({
    onLayout: onLayoutProp,
    ...props
}) => {
    const { nativeAd } = useContext(AdropNativeContext)
    const { ref, onLayout } = useNativeAdAssetBinding('headline', onLayoutProp)

    const content = nativeAd?.properties.headline
    if (!content) return null

    return (
        <Text {...props} ref={ref} onLayout={onLayout}>
            {content}
        </Text>
    )
}

export default AdropHeadLineView
