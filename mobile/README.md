# ClearSign Mobile

Native Android and iOS companion application for ClearSign. The existing browser app remains under `frontend/`; it is not embedded in a WebView and its UI is not replaced.

## Stack

- Expo SDK 58, React Native 0.88.1, React 19.3, TypeScript
- Expo Router native navigation and development builds (Expo Go is not supported for the custom frame processor)
- VisionCamera 4.7.3 for native camera capture and frame processing
- Pinned native MediaPipe Tasks Vision processor (Kotlin + Swift/Objective-C) for two hands and pose
- Existing shared TypeScript 174-D feature extraction, 48-frame temporal segmenter, PureTsTcnRunner, calibrated uncertainty gate, transcript reducer, phrase composer and manual fingerspelling buffer
- Native speech output, optional on-device partner dictation, haptics, keep-awake, battery-aware frame sampling and native share sheet

## Important model notice

The repository manifest identifies the committed TCN weights as `pipeline_verification_weights` and `is_real_world_asl_trained: false`. They are synthetic verification weights, not proven real-world ASL-trained weights. The translator keeps this warning visible. Sample replay runs the real TCN and tests the software path; it is not a real signer or a recognition accuracy test. Do not rely on this build for emergency, medical or other high-stakes communication.

## Native vision

The app uses the same model and 20-class ordering as the web app. Android and iOS native MediaPipe frame processing emits two labelled hand landmark arrays (21 points each), handedness confidence, pose nose/shoulder anchors and timestamps. A platform adapter converts these into the shared `FrameLandmarks` contract. Live inference runs only after the existing FSM emits `SEGMENT_READY`; no prediction is appended or spoken until a person confirms it.

The native frame processor is vendored at a pinned upstream commit; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and [docs/NATIVE_MEDIAPIPE_IMPLEMENTATION.md](docs/NATIVE_MEDIAPIPE_IMPLEMENTATION.md). The plugin's published validation matrix is older than this app's SDK 58 / RN 0.88 target, so the branch CI build and subsequent physical-device matrix are required gates. A successful simulator build does not certify live two-hand recognition on phones.

## Prerequisites

- Node.js 22.13.0 or newer in the Node 22 line
- npm
- Android Studio, Android SDK API 37 and JDK 17 for Android
- macOS with Xcode 26 and CocoaPods for local iOS builds
- Physical Android/iOS devices for camera, orientation, microphone and accessibility verification

## Install and run

From repository root:

```bash
cd mobile
npm ci
npm run models:verify
npm run models:download
npx expo prebuild --clean
```

`models:verify` validates the canonical manifest and TCN architecture, generates the expected canonical SHA-256, and the app checks that digest before creating the inference engine. `models:download` downloads versioned MediaPipe task assets for native packaging and records their SHA-256 values. The TCN weight file itself remains in the root `models/` directory; it is not copied or forked.

Android from `mobile/`:

```bash
npx expo run:android
```

iOS from `mobile/` on macOS:

```bash
npx expo run:ios
```

Start Metro from `mobile/`:

```bash
npm start
```

The `npm start`, `npm run typecheck` and `npm test` lifecycle hooks run the model verification script first. Use a custom development build because the native MediaPipe frame processor is not available in Expo Go.

## Tests

From repository root, after `npm ci` in `mobile/`:

```bash
npm --prefix mobile run typecheck
npm --prefix mobile run lint
npm --prefix mobile test
```

Maestro E2E flows are under `mobile/.maestro/`. The branch-only GitHub Actions workflow runs mobile checks, Python ML tests, existing web regressions, Android/iOS simulator builds and Android emulator E2E. It does not replace physical camera/device validation.

## Privacy and limitations

- Camera permission is requested only after Start; capture stops on screen exit/background/interruption.
- Raw video and landmarks are not uploaded; inference uses the local model.
- Optional dictation requests microphone permission only when tapped and requires the device on-device speech recognizer. If offline English is unavailable, use typing; the app does not fall back to a cloud recognizer.
- Transcripts are in memory for the current app session; preferences are local and clearable.
- Low-battery/explicit power-save mode samples every other camera frame and warns that fast movements may be missed.
- A portable thermal-state controller and physical battery/thermal benchmarks have not yet been validated.
- The existing project does not provide a live webcam A–Z fingerspelling classifier. Mobile fingerspelling remains a clearly labelled manual A–Z pad.
