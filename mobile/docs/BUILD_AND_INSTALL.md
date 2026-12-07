# Build and Install

## Toolchain

- Node.js 22.13.0 or newer in the Node 22 line
- Expo SDK 58 / React Native 0.88.1 / React 19.3
- Android Studio and Android SDK API 37
- JDK 17 for the Android Gradle build
- macOS, Xcode 26 and CocoaPods for local iOS builds
- Expo development client; Expo Go cannot load the custom native MediaPipe frame processor

The iOS deployment target in this branch is 16.4. Android minimum SDK is 28 for the native MediaPipe Tasks dependency.

## Install (from repository root)

```bash
cd mobile
npm ci
npm run models:verify
npm run models:download
```

The feature-branch CI workflow creates and commits `mobile/package-lock.json` if missing. After that first workflow run, use `npm ci` for reproducible installs. The TCN weights stay in the repository root `models/` directory; the verification script generates a canonical SHA-256 value and the mobile runtime verifies the weights before inference. The download script fetches the versioned Google MediaPipe hand and pose task files into ignored `mobile/assets/models/` and records their hashes.

## Android development build

From `mobile/`:

```bash
npx expo prebuild --platform android --clean
npx expo run:android
```

This requires Android SDK API 37, JDK 17, a running emulator or an attached Android device with developer mode enabled. You can alternatively run `npm run android`, which downloads/validates assets before running the native build.

## iOS development build (macOS only)

From `mobile/`:

```bash
npx expo prebuild --platform ios --clean
cd ios
pod install
cd ..
npx expo run:ios
```

Use Xcode 26 and a supported iOS simulator or physical iPhone. The MediaPipe pod and custom Swift/Objective-C frame-processor files are added by the Expo config plugin. You can alternatively run `npm run ios`, which downloads/validates assets before the native build.

## Start Metro

From `mobile/`:

```bash
npm start
```

This runs the model manifest/weight verification hook before starting the Expo development server. Launch the installed development build and connect to Metro.

## Typecheck, lint and tests

From repository root:

```bash
npm --prefix mobile run typecheck
npm --prefix mobile run lint
npm --prefix mobile test
```

Each typecheck/test command first runs `models:verify` to generate and check the model digest. Maestro flows are in `mobile/.maestro/`.

## CI and release builds

Branch-only CI runs:
- locked dependency installation, Expo compatibility check, typecheck, ESLint, mobile Jest unit/component tests
- Python ML/repository checks and canonical model integrity
- existing frontend typecheck, Vitest and Vite production build
- Android debug APK build and artifact upload
- iOS Simulator build and artifact upload
- Android emulator Maestro E2E

For a local Android release, configure signing credentials through Android's secure build environment and use the appropriate Gradle release task; do not commit keystores or passwords. For iOS device/release builds, configure certificates and provisioning in Xcode or EAS secrets; do not commit signing material. Release signing and store submission are not configured in this branch.

Physical camera, left/right mapping, low-light, thermal and battery testing must be recorded separately; simulator CI does not prove these behaviours.
