# Native MediaPipe implementation

This branch uses the official native MediaPipe Tasks APIs, not `@mediapipe/tasks-vision` in a WebView. Official platform setup references: Android Maven `com.google.mediapipe:tasks-vision`; iOS SPM package `https://github.com/google-ai-edge/mediapipe`, product `MediaPipeTasksVision` (current guide baseline 1.3.0). See the linked docs in the architecture note.

Android Tasks documentation requires minSdk 28 and describes live camera inputs, model assets in `src/main/assets`, and background executor processing. iOS Tasks documentation supports iOS 15+ and requires 64-bit device/Apple Silicon simulator builds, package product `MediaPipeTasksVision`, and model resources in the app target.

The app's native adapter must produce up to two anatomical hands (21 x/y/z landmarks each), left/right confidence, nose and shoulder pose anchors, monotonic frame timestamps and original unmirrored coordinates. Preview mirroring must never change classifier inputs.

Do not claim native recognition is complete until both hand and pose task results are delivered to the shared `FrameLandmarks` contract and camera permission/lifecycle tests pass on devices. Avoid one-JS-event-per-camera-frame if this creates backpressure; use a bounded latest-frame policy and session sequence IDs.

The Android and iOS native task APIs are proven to exist in official documentation; the Expo bridge packaging and exact task/model binaries still need a reproducible native build verification. Do not bundle downloaded model files without recording a pinned source version, SHA-256 and licence.
