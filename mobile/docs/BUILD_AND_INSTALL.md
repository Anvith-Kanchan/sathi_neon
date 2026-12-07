# Build and Install

## Prerequisites

- Node.js 20 LTS and npm.
- Android Studio, Android SDK and a supported JDK for Android.
- macOS, Xcode and CocoaPods for local iOS builds.
- Native development build; Expo Go does not include custom native frame-processing modules.

## Install

From repository root:
```bash
cd mobile
npm ci
```

## Start Metro

From `mobile/`:
```bash
npx expo start --dev-client
```

## Android

From `mobile/`:
```bash
npx expo prebuild --platform android
npx expo run:android
```

## iOS (macOS only)

From `mobile/`:
```bash
npx expo prebuild --platform ios
npx expo run:ios
```

## Tests

From repository root:
```bash
npm --prefix mobile run typecheck
npm --prefix mobile test
npm --prefix mobile run lint
```

Native camera MediaPipe module selection must be completed and validated before a release build. See [DEVICE_COMPATIBILITY.md](DEVICE_COMPATIBILITY.md).
