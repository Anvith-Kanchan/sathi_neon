# Mobile Architecture

## Target topology

```
Native Camera (Android / iOS)
    -> frame processor (native execution context)
    -> MediaPipe Hand Landmarker (up to 2 hands)
    -> MediaPipe Pose Landmarker (nose + shoulders; throttled/cached)
    -> Native landmark adapter
    -> FrameLandmarks (existing logical contract)
    -> shared 174-D features (48 frames)
    -> shared ClearSignTCN Float32 inference
    -> existing calibrated uncertainty gate
    -> explicit candidate confirmation
    -> transcript reducer + constrained phrase composer
    -> native TTS / native share sheet
```

## Layer responsibilities

- **Presentation:** Expo Router and React Native components. Render meaningful state transitions, not per-frame state.
- **Application orchestration:** Permission/camera lifecycle, recognition session generation, stale-result cancellation and controlled inference cadence.
- **Vision adapter:** Native frame capture and MediaPipe task invocation. Own native resources and return only landmarks plus timestamps/scores.
- **Core:** Pure TS feature extraction, temporal FSM, TCN, uncertainty gate, phrase composer and fingerspelling logic. Keep browser globals outside this layer.
- **Platform adapters:** Camera, haptics, keep-awake, speech, sharing, accessibility announcements and secure/local preferences.
- **Assets:** One authoritative root `models/` source; deterministic sync and hash check if the mobile packager needs an app asset copy.

## Session and ordering invariants

1. Request camera permission only after an explicit Start action.
2. A new camera/session generation invalidates all previous in-flight frames and predictions.
3. Frames enter one ordered bounded queue; no unbounded work queue.
4. Camera switch, orientation change, background, interruption and stop reset temporal segmenter and sequence buffers.
5. No candidate is appended or spoken until explicit confirmation.
6. Low quality, OOV, high entropy or insufficient margin causes abstention, not a guess.
7. Video frames never cross the device boundary; do not add analytics/telemetry.

## Native vision decision

Do not use the browser MediaPipe package as a stand-in. Confirm compatible native MediaPipe Tasks APIs and frame processing integration for both platforms before implementing a bridge. Use Kotlin/Swift modules if the Expo-compatible package layer cannot guarantee task support and stable handedness.

## Model integrity gate

Validate manifest fields, exact `[1,48,174]` shape, 20 class order, feature schema/version/hash, provenance and asset checksum before making translation available. Show a persistent pipeline-verification warning until real-world weights exist.

## Privacy boundaries

Camera capture and landmarks remain local. Dictation is off until user action and must disclose whether OS speech recognition sends audio to a service. Transcripts remain ephemeral/local by default; clearing data must remove local app state and persisted records. No API keys, hidden recording, remote inference or silent telemetry.
