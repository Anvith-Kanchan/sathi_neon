# Third-party notices

## react-native-mediapipe-pose-plugin native frame processor

- Upstream: https://github.com/munishbp/react-native-mediapipe-pose-plugin
- Pinned upstream commit: `962f9f54e947d56ba83dcec44d0558a36e2f1253`
- Files adapted and vendored under `modules/mediapipe-native/`
- License: MIT; see `modules/mediapipe-native/LICENSE`
- Adaptations: Android package namespace changed to `org.clearsign.mobile.vision`; iOS generated Swift header changed to `ClearSign-Swift.h`; pose task filename uses `pose_landmarker_lite.task` rather than the upstream full model.
- The plugin's upstream device validation was performed on RN 0.81.5 / Expo SDK 54 and Pixel 7 / iPhone 16 Pro Max. ClearSign's SDK 58 / RN 0.88 integration is a separate validation target and is not assumed proven.

## Google MediaPipe Tasks and model assets

- Native SDKs: Android MediaPipe Tasks Vision from Google's Maven artifact `com.google.mediapipe:tasks-vision`; iOS MediaPipe Tasks Vision from Google's Swift Package `https://github.com/google-ai-edge/mediapipe`, product `MediaPipeTasksVision`, version floor 1.3.0. React Native CocoaPods dependencies are still installed by `pod install`, but MediaPipe itself is added through Swift Package Manager.
- Hand and Pose task model files are downloaded from versioned Google MediaPipe model asset URLs by `scripts/download-mediapipe-models.mjs`.
- Model terms/licences and model card references are documented by Google MediaPipe. Do not distribute modified model files without observing their upstream terms.
