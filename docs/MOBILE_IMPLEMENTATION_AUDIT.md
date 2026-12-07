# Mobile Implementation Audit

**Audited baseline:** `master` at `56414bd5c5bd26980fd7d3a283cd149b347f1194` (2026-12-07).

## Executive summary

The existing repository contains a functioning browser-first ClearSign architecture: React 18 + TypeScript + Vite; MediaPipe Tasks Vision browser HandLandmarker and PoseLandmarker; a deterministic feature extractor; a temporal FSM; pure TypeScript Float32 TCN inference with optional ONNX Runtime Web; calibrated abstention; transcript/phrase composition; manual fingerspelling; browser TTS and optional browser speech recognition.

Mobile should be a separate Expo/React Native application in `mobile/`. Do not embed the website in a WebView and do not port the browser app wholesale.

## Reusable contracts and logic

| Existing component | Mobile approach |
|---|---|
| `frontend/src/types/asl.ts` | Preserve FrameLandmarks, manifest, decision, transcript and vocabulary contracts in a mobile-safe core package/module; avoid browser-only type imports |
| `frontend/src/vision/featureExtractor.ts` | Reuse its pure numerical implementation after checking imports and parity; add fixtures to compare outputs |
| `frontend/src/recognition/tcnInference.ts` | Reuse PureTsTcnRunner (pure typed-array math); verify performance and numerical parity on devices |
| `frontend/src/recognition/temporalSegmenter.ts` | Reuse FSM and quality calculation; validate frame-rate sensitivity on mobile |
| `frontend/src/recognition/uncertaintyGate.ts` | Reuse calibration, entropy, margin, candidate sorting and abstention |
| `frontend/src/transcript/transcriptReducer.ts` | Reuse reducer semantics; replace browser timestamp/export dependencies only through adapters if needed |
| `frontend/src/transcript/phraseComposer.ts` | Reuse constrained rule-based phrase view without claiming general ASL grammar translation |
| `frontend/src/recognition/fingerspellingEngine.ts` | Reuse manual letter buffer; current project does not implement a complete live webcam alphabet classifier |
| Vocabulary | Preserve exact 20 glosses and indices from the canonical vocabulary/model manifest |

## Existing model contract and provenance

The checked-in model manifest declares:
- Model: ClearSignTCN 1.0.0
- Input: `[1, 48, 174]`
- 20 output classes in manifest order
- Feature schema: `clearsign-landmarks-v1.0-174d-48f`
- Calibration: temperature 0.2523; minimum confidence 0.60; maximum normalized entropy 0.65; minimum margin 0.12; minimum tracking quality 0.55
- Provenance: `pipeline_verification_weights`
- `is_real_world_asl_trained: false`

The mobile UI must clearly identify these as synthetic pipeline-verification weights. No recognition accuracy claim is justified for real-world ASL until properly trained and evaluated weights and evidence exist.

The canonical manifest and weights live under root `models/`; mobile must not fork or silently mutate this source. Use a deterministic asset sync/checksum process if bundling requires a copy.

## Browser-only code and required adapters

1. `mediapipeTracker.ts` imports `@mediapipe/tasks-vision`, WASM resolver and remote model URLs; accepts `HTMLVideoElement`; runs synchronous browser `detectForVideo`. It is not a native camera frame processor.
2. `webcamController.ts` depends on `navigator.mediaDevices`, `MediaStream`, `HTMLVideoElement`, browser permissions and DOM video playback.
3. `onnxInference.ts` fetches manifest/model assets by URL and uses `onnxruntime-web`; it needs a local asset loader and mobile inference selection.
4. `localPreferences.ts` uses `window.localStorage/sessionStorage` and IndexedDB. Replace with a small native local persistence adapter.
5. `ttsController.ts` relies on `window.speechSynthesis` and `SpeechSynthesisUtterance`. Replace with native speech.
6. `speechInputController.ts` uses browser SpeechRecognition; mobile dictation must be a separately permissioned native adapter and clearly disclose any remote speech processing.
7. `App.tsx` and visual components are DOM/React web UI and should not be imported into React Native.

## Native camera and vision design

Use a native camera/frame pipeline (not an HTML video element). It must provide the logical `FrameLandmarks` structure consumed by shared code:
- Two anatomical hands, each 21 XYZ landmarks
- Handedness labels and confidence scores
- Nose and left/right shoulder pose anchors
- Monotonic timestamp in milliseconds

Run frame processing off the React render path. Do not place per-frame images or large landmark arrays in React state. Limit JS bridge traffic to landmarks/metadata at a controlled inference cadence. Serialize inference requests or discard stale results. Camera switch, rotation, interruption and background transitions must reset segment history before new frames enter the FSM.

### MediaPipe compatibility gate

The current dependency is the web package `@mediapipe/tasks-vision@1.3.0`; it is not evidence of a React Native native SDK. Before adopting a native wrapper, verify official Android and iOS task support, model asset/licence, package maintenance, Expo config plugin requirements, supported architecture and frame format. Implement Android Kotlin and iOS Swift bridges if no compatible maintained RN wrapper meets the requirements. Do not pretend the browser SDK is native-compatible.

## Important correctness checks before shipping

- The existing TS feature extractor and Python reference must be compared on identical deterministic fixtures.
- Preserve unmirrored anatomical coordinates for inference; preview mirroring is display-only.
- Verify handedness under front/rear camera and device rotation.
- Pose anchors are cached on every third browser frame today; stale or missing anchors must be handled consistently.
- Current FSM thresholds include frame-count thresholds; mobile FPS variation requires measurement and documented configuration rather than silent semantic changes.
- Current inference method should be tested for overlapping requests and stale result ordering.
- Manifest, feature hash/schema, dimensions, class order and local weight asset integrity must be validated before enabling recognition.

## Functionality to preserve

- 20-sign isolated recognition and candidate ranking/alternatives
- uncertainty abstention and explicit confirm/reject/correct
- confirmed transcript with source metadata, edit/delete/undo/clear
- constrained phrase composer with raw glosses always visible
- native speech output only for confirmed text
- typed partner replies; optional explicit dictation
- separate manual A-Z fingerspelling input
- vocabulary and practice screens
- privacy/model provenance disclosures and local data deletion

## Files and CI

- Existing web app and `.github/workflows/ci.yml` are out of scope and remain unchanged.
- New mobile-only workflow: `.github/workflows/mobile-ci.yml`, branch-filtered to `feature/clearsign-mobile-app` plus optional manual dispatch.
- Workflow availability for pull requests targeting default branch is not assumed; document this branch-specific constraint.
- Physical camera/hand tracking cannot be certified by a simulator CI job.

## Audit limitations

The repository was inspected through GitHub's API. No local checkout, `git status`, local Android SDK, Xcode, simulator, or physical device was available through that remote inspection. Therefore no local build, test, or device performance result is claimed by this audit.
