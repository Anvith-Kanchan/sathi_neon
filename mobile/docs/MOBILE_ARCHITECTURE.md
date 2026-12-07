# Mobile Architecture

## Runtime topology

```
VisionCamera native frame
  -> pinned MediaPipe Tasks frame processor (Kotlin / Swift)
     -> Hand Landmarker: up to two 21-point hands + handedness scores
     -> Pose Landmarker: nose + left/right shoulder anchors
  -> native-to-TypeScript landmark adapter
  -> shared FrameLandmarks contract
  -> shared 174-D features / fixed 48-frame sequence
  -> shared temporal FSM
  -> shared PureTsTcnRunner (root model weights)
  -> shared calibrated uncertainty gate
  -> explicit candidate confirmation
  -> shared transcript reducer / constrained phrase composer
  -> native TTS, clipboard and share sheet
```

## Shared product logic

The mobile app imports the existing platform-independent modules instead of maintaining a second classifier:
- `frontend/src/vision/featureExtractor.ts`
- `frontend/src/recognition/tcnInference.ts`
- `frontend/src/recognition/temporalSegmenter.ts`
- `frontend/src/recognition/uncertaintyGate.ts`
- `frontend/src/transcript/transcriptReducer.ts`
- `frontend/src/transcript/phraseComposer.ts`
- `frontend/src/recognition/fingerspellingEngine.ts`
- `frontend/src/data/vocabulary.ts` and `frontend/src/types/asl.ts`

The web UI, DOM webcam controller, browser MediaPipe/WASM loader, browser speech APIs and localStorage/IndexedDB implementation are not imported by the native app.

## Native frame adapter and lifecycle

- Front camera is the default; preview mirroring is display-only.
- iOS front camera handedness and shoulder mapping account for the pinned plugin's pre-mirrored buffer. Android and rear-camera mapping preserve the training convention.
- Unlabelled hands are discarded rather than assigned by array order (which can swap between frames).
- Android camera timestamps are converted from nanoseconds to monotonic milliseconds; a strictly increasing guard prevents duplicate MediaPipe timestamps.
- Only landmark structures and metadata cross the JSI-to-JS boundary. Full camera images are not copied into React state.
- The shared temporal segmenter and TCN run only on the JS side after a native frame is converted to `FrameLandmarks`; inference happens only when the FSM emits `SEGMENT_READY`.
- Camera stop, pause, resume, switch, translator blur and app background reset sequence history and invalidate pending results. Camera capture is never kept active in the background.

## Performance controls

Explicit low-power mode and battery level at or below 20% sample every other camera frame and visibly warn the user that rapid movements can be missed. This is an acquisition-rate trade-off; model class mapping, feature dimensions, calibration and FSM thresholds are not changed. Thermal-state sensing is not currently implemented as a cross-platform feature and requires real-device measurements before adding a portable policy.

## Model integrity

The root `models/` directory is authoritative. The verification script validates:
- ClearSignTCN version, input shape `[1,48,174]`, architecture and temporal dilations
- exact 20-class list and order
- feature schema version/hash
- export parity flag and calibration fields
- provenance flag

It computes a canonical SHA-256 digest of the parsed weight JSON. The app computes the same digest using `js-sha256` before constructing the runner. A mismatch fails closed. Versioned MediaPipe task assets are downloaded at setup/build time and their SHA-256 values are recorded in a local generated asset manifest.

## Model limitation

The current committed ClearSignTCN is explicitly labelled `pipeline_verification_weights` and `is_real_world_asl_trained: false`. The mobile UI keeps this warning visible. A correct pipeline replay is not evidence of real-world signer accuracy.
