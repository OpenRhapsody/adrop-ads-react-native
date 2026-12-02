import React, { useContext } from 'react'
import type { TextProps } from 'react-native'
import { Text } from 'react-native'
import { AdropNativeContext } from '../contexts/AdropNativeContext'
import useNativeAdAssetBinding from './useNativeAdAssetBinding'

const AdropAdvertiserView: React.FC<TextProps> = ({
    onLayout: onLayoutProp,
    ...props
}) => {
    const { nativeAd } = useContext(AdropNativeContext)
    const { ref, onLayout } = useNativeAdAssetBinding(
        'advertiser',
        onLayoutProp
    )

    const content = nativeAd?.properties.advertiser
    if (!content) return null

    return (
        <Text {...props} ref={ref} onLayout={onLayout}>
            {content}
        </Text>
    )
}

export default AdropAdvertiserView
