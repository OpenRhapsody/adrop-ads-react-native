# Adrop Ads Example - React Native

Example applications demonstrating how to integrate [Adrop Ads SDK](https://adrop.io) in React Native.

![npm](https://img.shields.io/npm/v/adrop-ads-react-native)
![license](https://img.shields.io/npm/l/adrop-ads-react-native)
![platform](https://img.shields.io/badge/platform-iOS%20%7C%20Android-lightgrey)
![typescript](https://img.shields.io/badge/TypeScript-supported-blue)

Language: English | [한국어](https://github.com/OpenRhapsody/adrop-ads-react-native/blob/master/README.ko.md)

## Getting Started

- [Adrop Console](https://console.adrop.io) - Register your app and issue ad unit IDs
- [Adrop Developer Docs](https://docs.adrop.io/sdk/react-native) - SDK integration and advanced features
- [Test Ad Unit IDs](https://docs.adrop.io/sdk#test-environment) - Use test IDs during development

### iOS: CocoaPods source (required from 1.18.0)

From 1.18.0, `adrop-ads` and `adrop-ads-backfill` are published to the [adrop-specs](https://github.com/OpenRhapsody/adrop-specs) spec repo instead of CocoaPods trunk. Add both lines at the top of your app's `ios/Podfile` (adding them before 1.18.0 is harmless):

```ruby
source 'https://github.com/OpenRhapsody/adrop-specs.git'
source 'https://cdn.cocoapods.org/'
```

- Both lines are needed. Once a Podfile lists any `source`, CocoaPods stops adding trunk on its own, and the other pods (Google Mobile Ads, and React Native dependencies such as SocketRocket) still come from trunk.
- If your Podfile already has `source 'https://github.com/CocoaPods/Specs.git'`, add only the first line.
- Whenever you change the Podfile (including adding these lines), run `pod install` and commit the updated `Podfile.lock` — CI that runs `pod install --deployment` fails otherwise.
- When upgrading, run `cd ios && pod update adrop-ads` (add `adrop-ads-backfill` if you use it). `pod install` alone keeps the versions and sources recorded in `Podfile.lock`. If `pod install` reports "… required a higher minimum deployment target", that is the lock, not your deployment target — run the `pod update` above.
- Expo (prebuild): the Podfile is regenerated on every prebuild, so add the lines through a config plugin — see the Expo section of the [Adrop Developer Docs](https://docs.adrop.io/sdk/react-native), then run `npx expo prebuild --clean`.

## Examples

### Adrop Ads

|                      | Example |
|----------------------|---------|
| Banner               | [BannerExample.tsx](https://github.com/OpenRhapsody/adrop-ads-react-native/blob/master/example/src/views/BannerExample.tsx) |
| Interstitial (Class) | [InterstitialAdClassExample.tsx](https://github.com/OpenRhapsody/adrop-ads-react-native/blob/master/example/src/views/InterstitialAdClassExample.tsx) |
| Interstitial (Hook)  | [InterstitialAdHookExample.tsx](https://github.com/OpenRhapsody/adrop-ads-react-native/blob/master/example/src/views/InterstitialAdHookExample.tsx) |
| Rewarded (Class)     | [RewardedAdClassExample.tsx](https://github.com/OpenRhapsody/adrop-ads-react-native/blob/master/example/src/views/RewardedAdClassExample.tsx) |
| Rewarded (Hook)      | [RewardedAdHookExample.tsx](https://github.com/OpenRhapsody/adrop-ads-react-native/blob/master/example/src/views/RewardedAdHookExample.tsx) |
| Native               | [NativeAdExample.tsx](https://github.com/OpenRhapsody/adrop-ads-react-native/blob/master/example/src/views/NativeAdExample.tsx) |
| Popup                | [PopupAdClassExample.tsx](https://github.com/OpenRhapsody/adrop-ads-react-native/blob/master/example/src/views/PopupAdClassExample.tsx) |

### Targeting

|                  | Example |
|------------------|---------|
| Property & Event | [PropertyExample.tsx](https://github.com/OpenRhapsody/adrop-ads-react-native/blob/master/example/src/views/PropertyExample.tsx) |

### Consent (UMP)

> **Note:** Requires [adrop-ads-backfill](https://docs.adrop.io/sdk/react-native/backfill) module.

|                     | Example |
|---------------------|---------|
| Consent (GDPR/CCPA) | [ConsentExample.tsx](https://github.com/OpenRhapsody/adrop-ads-react-native/blob/master/example/src/views/ConsentExample.tsx) |


## How to Run

### 1. Clone the repository

```bash
git clone https://github.com/OpenRhapsody/adrop-ads-react-native.git
```

### 2. Install dependencies

```bash
cd adrop-ads-react-native
yarn install
```

### 3. Add configuration file

Download `adrop_service.json` from [Adrop Console](https://adrop.io) and place it in:

**Android:**
```
example/android/app/src/main/assets/adrop_service.json
```

**iOS:**

> **Note:** For iOS, you must add the configuration file through Xcode. Simply placing the file in the directory is not enough.

1. Open `example/ios/AdropAdsExample.xcworkspace` in Xcode
2. Drag and drop `adrop_service.json` into your project navigator
3. Make sure "Copy items if needed" is checked and the file is added to the target

### 4. Build and run

```bash
# Android
cd example
yarn android

# iOS
cd example/ios
pod install
cd ..
yarn ios
```
