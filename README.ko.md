# Adrop Ads Example - React Native

React Native에서 [Adrop Ads SDK](https://adrop.io)를 연동하는 예제 앱입니다.

![npm](https://img.shields.io/npm/v/adrop-ads-react-native)
![license](https://img.shields.io/npm/l/adrop-ads-react-native)
![platform](https://img.shields.io/badge/platform-iOS%20%7C%20Android-lightgrey)
![typescript](https://img.shields.io/badge/TypeScript-supported-blue)

Language: [English](https://github.com/OpenRhapsody/adrop-ads-react-native/blob/master/README.md) | 한국어

## 시작하기

- [Adrop 콘솔](https://console.adrop.io) - 앱 등록 및 광고 단위 ID 발급
- [Adrop 개발자 문서](https://docs.adrop.io/ko/sdk/react-native) - SDK 연동 및 고급 기능
- [테스트 광고 단위 ID](https://docs.adrop.io/ko/sdk#테스트-환경) - 개발 중 테스트용 ID

### iOS: CocoaPods source (1.18.0 부터 필수)

1.18.0 부터 `adrop-ads`·`adrop-ads-backfill` 은 CocoaPods trunk 가 아니라 [adrop-specs](https://github.com/OpenRhapsody/adrop-specs) spec repo 로 배포됩니다. 앱의 `ios/Podfile` 맨 위에 두 줄을 모두 넣으세요(1.18.0 전에 넣어도 문제없습니다):

```ruby
source 'https://github.com/OpenRhapsody/adrop-specs.git'
source 'https://cdn.cocoapods.org/'
```

- 두 줄이 모두 필요합니다. Podfile 에 `source` 를 하나라도 적으면 CocoaPods 가 trunk 를 자동으로 붙이지 않는데, 나머지 pod(Google Mobile Ads, SocketRocket 같은 React Native 의존 pod 등)은 계속 trunk 에서 받습니다.
- Podfile 에 이미 `source 'https://github.com/CocoaPods/Specs.git'` 가 있으면 첫 줄만 더하세요.
- Podfile 을 바꿀 때마다(이 두 줄을 넣을 때도) `pod install` 을 실행하고 바뀐 `Podfile.lock` 을 커밋하세요. 안 그러면 CI 의 `pod install --deployment` 가 실패합니다.
- 버전을 올릴 때는 `cd ios && pod update adrop-ads` 를 실행하세요(백필을 쓰면 `adrop-ads-backfill` 도 붙입니다). `pod install` 만으로는 `Podfile.lock` 에 기록된 버전과 출처가 유지됩니다. `pod install` 이 "… required a higher minimum deployment target" 으로 실패하면 배포 타깃이 아니라 lock 때문이니 위의 `pod update` 를 실행하세요.
- Expo(prebuild): prebuild 때마다 Podfile 이 새로 만들어지므로 config plugin 으로 넣어야 합니다 — [Adrop 개발자 문서](https://docs.adrop.io/ko/sdk/react-native)의 Expo 안내를 보고, `npx expo prebuild --clean` 을 실행하세요.

## 예제

### Adrop Ads

|             | 예제 |
|-------------|------|
| 배너          | [BannerExample.tsx](https://github.com/OpenRhapsody/adrop-ads-react-native/blob/master/example/src/views/BannerExample.tsx) |
| 전면 (Class)  | [InterstitialAdClassExample.tsx](https://github.com/OpenRhapsody/adrop-ads-react-native/blob/master/example/src/views/InterstitialAdClassExample.tsx) |
| 전면 (Hook)   | [InterstitialAdHookExample.tsx](https://github.com/OpenRhapsody/adrop-ads-react-native/blob/master/example/src/views/InterstitialAdHookExample.tsx) |
| 보상형 (Class) | [RewardedAdClassExample.tsx](https://github.com/OpenRhapsody/adrop-ads-react-native/blob/master/example/src/views/RewardedAdClassExample.tsx) |
| 보상형 (Hook)  | [RewardedAdHookExample.tsx](https://github.com/OpenRhapsody/adrop-ads-react-native/blob/master/example/src/views/RewardedAdHookExample.tsx) |
| 네이티브        | [NativeAdExample.tsx](https://github.com/OpenRhapsody/adrop-ads-react-native/blob/master/example/src/views/NativeAdExample.tsx) |
| 팝업          | [PopupAdClassExample.tsx](https://github.com/OpenRhapsody/adrop-ads-react-native/blob/master/example/src/views/PopupAdClassExample.tsx) |

### 타겟팅

|          | 예제 |
|----------|------|
| 속성 & 이벤트 | [PropertyExample.tsx](https://github.com/OpenRhapsody/adrop-ads-react-native/blob/master/example/src/views/PropertyExample.tsx) |

### 개인정보 & 동의

> **참고:** [adrop-ads-backfill](https://docs.adrop.io/ko/sdk/react-native/backfill) 모듈이 필요합니다.

|                   | 예제 |
|-------------------|------|
| 동의 관리 (GDPR/CCPA) | [ConsentExample.tsx](https://github.com/OpenRhapsody/adrop-ads-react-native/blob/master/example/src/views/ConsentExample.tsx) |


## 실행 방법

### 1. 저장소 클론

```bash
git clone https://github.com/OpenRhapsody/adrop-ads-react-native.git
```

### 2. 의존성 설치

```bash
cd adrop-ads-react-native
yarn install
```

### 3. 설정 파일 추가

[Adrop 콘솔](https://adrop.io)에서 `adrop_service.json`을 다운로드하고 다음 경로에 배치합니다:

**Android:**
```
example/android/app/src/main/assets/adrop_service.json
```

**iOS:**

> **주의:** iOS의 경우 Xcode를 통해 설정 파일을 추가해야 합니다. 단순히 디렉토리에 파일을 배치하는 것만으로는 충분하지 않습니다.

1. Xcode에서 `example/ios/AdropAdsExample.xcworkspace`를 엽니다
2. `adrop_service.json` 파일을 프로젝트 네비게이터로 드래그 앤 드롭합니다
3. "Copy items if needed"가 체크되어 있고 파일이 타겟에 추가되었는지 확인합니다

### 4. 빌드 및 실행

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
