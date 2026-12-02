import React, { useContext } from 'react'
import type { ImageProps, ImageSourcePropType } from 'react-native'
import { Image } from 'react-native'
import { AdropNativeContext } from '../contexts/AdropNativeContext'
import useNativeAdAssetBinding from './useNativeAdAssetBinding'

interface IconViewProps extends Omit<ImageProps, 'source'> {
    source?: ImageSourcePropType | undefined
}

const AdropProfileLogoView: React.FC<IconViewProps> = ({
    onLayout: onLayoutProp,
    ...props
}) => {
    const { nativeAd } = useContext(AdropNativeContext)
    const { ref, onLayout } = useNativeAdAssetBinding(
        'profileLogo',
        onLayoutProp
    )

    const src = nativeAd?.properties.profile?.displayLogo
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

export default AdropProfileLogoView
