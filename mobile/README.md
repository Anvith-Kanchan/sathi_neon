# ClearSign Mobile

A native Android and iOS companion application for the existing ClearSign local-first ASL isolated-sign communication assistant.

This is a separate React Native / Expo application. The existing browser application remains at `frontend/` and is not embedded in a WebView.

## Current delivery status

This branch begins from the audited `master` baseline. The mobile scaffold and architecture audit are being introduced independently. A working mobile UI or sample replay is not evidence of a functioning native camera/MediaPipe pipeline. Physical camera, platform builds and hardware performance must be validated separately.

**Model provenance:** The repository manifest currently identifies the committed weights as `pipeline_verification_weights` and `is_real_world_asl_trained: false`. They are for pipeline verification only and must never be represented as real-world ASL recognition.

## Structure

- `app/`: Expo Router screens
- `src/core/`: mobile-safe adapters around shared, platform-independent recognition code
- `src/native/`: native camera/vision integration contracts
- `src/storage/`: local preferences and transcript persistence
- `tests/`: mobile unit and component tests
- `docs/`: architecture, privacy, build and test guidance

## Prerequisites

- Node.js 20 LTS (match CI toolchain)
- npm
- Android Studio and Android SDK for Android builds
- macOS with Xcode and CocoaPods for local iOS builds
- Expo development build; Expo Go is not expected to support the native vision module

## Install and run

From repository root:

```bash
cd mobile
npm ci
npx expo install --check
npx expo prebuild
```

Android (from `mobile/`):

```bash
npx expo run:android
```

iOS (from `mobile/`, macOS only):

```bash
npx expo run:ios
```

Start Metro (from `mobile/`):

```bash
npx expo start --dev-client
```

## Tests

From repository root:

```bash
npm --prefix mobile ci
npm --prefix mobile run typecheck
npm --prefix mobile test -- --runInBand
```

See [BUILD_AND_INSTALL.md](docs/BUILD_AND_INSTALL.md), [MOBILE_ARCHITECTURE.md](docs/MOBILE_ARCHITECTURE.md) and [MOBILE_TESTING.md](docs/MOBILE_TESTING.md).
