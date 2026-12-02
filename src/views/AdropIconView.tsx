import React, { useContext } from 'react'
import type { ImageProps, ImageSourcePropType } from 'react-native'
import { Image } from 'react-native'
import { AdropNativeContext } from '../contexts/AdropNativeContext'
import useNativeAdAssetBinding from './useNativeAdAssetBinding'

interface IconViewProps extends Omit<ImageProps, 'source'> {
    source?: ImageSourcePropType | undefined
}

const AdropIconView: React.FC<IconViewProps> = ({
    onLayout: onLayoutProp,
    ...props
}) => {
    const { nativeAd } = useContext(AdropNativeContext)
    const { ref, onLayout } = useNativeAdAssetBinding('icon', onLayoutProp)

    const src = nativeAd?.properties.icon
    if (!src) return null
    return (
        <Image
            {...props}
            ref={ref}
            source={{ uri: src }}
            onLayout={onLayout}
            resizeMode="cover"
        />
    )
}

export default AdropIconView
