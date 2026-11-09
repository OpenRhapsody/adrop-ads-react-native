import { NativeModules } from 'react-native'
import {
    AdropAdChoicesPosition,
    AdropBanner,
    AdropErrorCode,
    AdropNativeAd,
    type AdropBannerPreloadOptions,
    type AdropNativeAdPreloadOptions,
} from '../src'

const mockBannerPreload = jest.fn()
const mockNativePreload = jest.fn()
const mockNativeCreate = jest.fn()

jest.mock('react-native', () => {
    const RN = jest.requireActual('react-native')
    const emitterStub = {
        addListener: jest.fn(),
        removeListeners: jest.fn(),
    }
    RN.NativeModules.AdropBanner = {
        ...emitterStub,
        loads: jest.fn(),
        destroy: jest.fn(),
        preload: (...args: any[]) => mockBannerPreload(...args),
    }
    RN.NativeModules.AdropNativeAd = {
        ...emitterStub,
        create: (...args: any[]) => mockNativeCreate(...args),
        load: jest.fn(),
        loads: jest.fn(),
        destroy: jest.fn(),
        preload: (...args: any[]) => mockNativePreload(...args),
    }
    RN.NativeModules.EventEmitter = emitterStub
    return RN
})

// What the native modules reject with: `promise.reject(errorCode.name, …)`
// (Android) / `reject(AdropErrorCodeToString(code), …)` (iOS).
const nativeRejection = (code: string, message: string) => ({ code, message })

describe('AdropBanner.preload', () => {
    const unitId = 'BANNER_UNIT'

    beforeEach(() => {
        mockBannerPreload.mockReset()
    })

    test('sends unitId and the numeric slot size only (no contextId)', async () => {
        mockBannerPreload.mockResolvedValue(null)

        await AdropBanner.preload({
            unitId,
            adSize: { width: 360, height: 80 },
        })

        expect(mockBannerPreload).toHaveBeenCalledTimes(1)
        expect(mockBannerPreload.mock.calls[0]).toEqual([unitId, 360, 80])
    })

    test('sends 0x0 when adSize is omitted (native default 320x50)', async () => {
        mockBannerPreload.mockResolvedValue(null)

        await AdropBanner.preload({ unitId })

        expect(mockBannerPreload.mock.calls[0]).toEqual([unitId, 0, 0])
    })

    test('resolves with undefined when the native preload finished', async () => {
        mockBannerPreload.mockResolvedValue(null)

        await expect(AdropBanner.preload({ unitId })).resolves.toBeUndefined()
    })

    test('rejects a skip as { code: preloadSkipped, message }', async () => {
        mockBannerPreload.mockRejectedValue(
            nativeRejection(
                'ERROR_CODE_AD_PRELOAD_SKIPPED',
                'AdropBanner.preload failed'
            )
        )

        const error = await AdropBanner.preload({ unitId }).catch((e) => e)

        expect(error.code).toBe(AdropErrorCode.preloadSkipped)
        expect(typeof error.message).toBe('string')
    })

    test('passes other native codes through unchanged', async () => {
        mockBannerPreload.mockRejectedValue(
            nativeRejection(
                'ERROR_CODE_AD_BACKFILL_NO_FILL',
                'AdropBanner.preload failed'
            )
        )

        await expect(AdropBanner.preload({ unitId })).rejects.toMatchObject({
            code: AdropErrorCode.backfillNoFill,
        })
    })

    test('rejects with initialize when the native module is missing', async () => {
        const saved = NativeModules.AdropBanner
        delete NativeModules.AdropBanner
        try {
            await expect(AdropBanner.preload({ unitId })).rejects.toMatchObject(
                { code: AdropErrorCode.initialize }
            )
        } finally {
            NativeModules.AdropBanner = saved
        }
        expect(mockBannerPreload).not.toHaveBeenCalled()
    })
})

describe('AdropNativeAd.preload', () => {
    const unitId = 'NATIVE_UNIT'

    beforeEach(() => {
        mockNativePreload.mockReset()
        mockNativeCreate.mockReset()
    })

    test('sends unitId and the default AdChoices position only (no contextId)', async () => {
        mockNativePreload.mockResolvedValue(null)

        await AdropNativeAd.preload({ unitId })

        expect(mockNativePreload).toHaveBeenCalledTimes(1)
        expect(mockNativePreload.mock.calls[0]).toEqual([
            unitId,
            AdropAdChoicesPosition.topRight,
        ])
    })

    test('sends the requested AdChoices position as its native integer', async () => {
        mockNativePreload.mockResolvedValue(null)

        await AdropNativeAd.preload({
            unitId,
            preferredAdChoicesPosition: AdropAdChoicesPosition.bottomLeft,
        })

        expect(mockNativePreload.mock.calls[0]).toEqual([unitId, 2])
    })

    test('creates no native ad instance', async () => {
        mockNativePreload.mockResolvedValue(null)

        await AdropNativeAd.preload({ unitId })

        expect(mockNativeCreate).not.toHaveBeenCalled()
    })

    test('resolves with undefined when the native preload finished', async () => {
        mockNativePreload.mockResolvedValue(null)

        await expect(AdropNativeAd.preload({ unitId })).resolves.toBeUndefined()
    })

    test('rejects a skip as { code: preloadSkipped, message }', async () => {
        mockNativePreload.mockRejectedValue(
            nativeRejection(
                'ERROR_CODE_AD_PRELOAD_SKIPPED',
                'AdropNativeAd.preload failed'
            )
        )

        const error = await AdropNativeAd.preload({ unitId }).catch((e) => e)

        expect(error.code).toBe(AdropErrorCode.preloadSkipped)
        expect(typeof error.message).toBe('string')
    })

    test('rejects with initialize when the native module is missing', async () => {
        const saved = NativeModules.AdropNativeAd
        delete NativeModules.AdropNativeAd
        try {
            await expect(
                AdropNativeAd.preload({ unitId })
            ).rejects.toMatchObject({ code: AdropErrorCode.initialize })
        } finally {
            NativeModules.AdropNativeAd = saved
        }
        expect(mockNativePreload).not.toHaveBeenCalled()
    })
})

describe('preload public surface', () => {
    test('is exposed as statics on AdropBanner and AdropNativeAd', () => {
        expect(typeof AdropBanner.preload).toBe('function')
        expect(typeof AdropNativeAd.preload).toBe('function')
    })

    test('option types accept only unitId and the format key', () => {
        // Compile-time check (yarn typecheck): contextId is not part of the
        // RN surface.
        const banner: AdropBannerPreloadOptions = {
            unitId: 'u',
            adSize: { width: 320, height: 50 },
        }
        const native: AdropNativeAdPreloadOptions = {
            unitId: 'u',
            preferredAdChoicesPosition: AdropAdChoicesPosition.topLeft,
        }
        const withContext: AdropBannerPreloadOptions = {
            unitId: 'u',
            // @ts-expect-error contextId is not exposed to JS
            contextId: 'c',
        }
        expect([banner, native, withContext]).toHaveLength(3)
    })
})
