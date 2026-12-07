# System Architecture & Cross-Platform Feature Parity Contract

![ClearSign Architecture Diagram](assets/architecture_diagram.png)

## 1. End-to-End Local-First Pipeline
ClearSign cleanly decouples **offline reproducible ML training (Python / PyTorch)** from **zero-server browser inference (TypeScript / ONNX Runtime Web / Float32Array TCN)**.

1. **Webcam Input (`frontend/src/camera/webcamController.ts`)**: Captures `640×480 @ 25–30 FPS` unmirrored video for MediaPipe so anatomical Left/Right handedness stays consistent with ASL Citizen training videos (CSS mirrors the visual preview for ergonomic self-view).
2. **On-Device Landmark Extraction (`frontend/src/vision/mediapipeTracker.ts`)**:
   * `HandLandmarker` (`numHands=2`, GPU delegate when available) runs every frame.
   * `PoseLandmarker Lite` runs every 3rd frame (cached anchors for nose, left shoulder, right shoulder) to preserve real-time FPS on standard laptops.
3. **Temporal Sign Boundary Segmentation (`temporalSegmenter.ts` / `temporal_segmenter.py`)**:
   * 5-state FSM: `IDLE` → `SIGNING` → `SEGMENT_READY` → `COOLDOWN` (plus `TRACKING_LOST` recovery).
   * Enforces minimum sign duration (`12 frames`), maximum window (`75 frames`), pre-roll context (`4 frames`), and post-emission cooldown (`1100 ms`) to eliminate duplicate triggers.
4. **Canonical 174-D Feature Representation (`featureExtractor.ts` ↔ `landmark_features.py`)**:
   * Schema Version: `clearsign-landmarks-v1.0-174d-48f`
   * Schema SHA-256 Prefix: `cba92111057baff2`
   * Fixed resampled sequence length: `T = 48` frames, `D = 174` float32 features per frame.

## 2. Exact 174-Dimensional Feature Layout

| Slice | Dims | Content | Normalization |
| :--- | :---: | :--- | :--- |
| `[0:63]` | 63 | Left hand 21 landmarks `(x, y, z)` | Wrist-centered, divided by `max(palm_span, 0.03)`, clipped `[-6, 6]` |
| `[63:66]` | 3 | Left wrist relative to torso midpoint | Divided by `max(shoulder_width, 0.12)`, clipped `[-5, 5]` |
| `[66:69]` | 3 | Left palm unit normal `(index_mcp - wrist) × (pinky_mcp - wrist)` | Unit length L2 normalized |
| `[69]` | 1 | Left hand presence mask | Binary `(0.0, 1.0)` |
| `[70:133]` | 63 | Right hand 21 landmarks `(x, y, z)` | Wrist-centered, palm-scale normalized |
| `[133:136]` | 3 | Right wrist relative to torso midpoint | Shoulder-scale normalized (preserves forehead vs chin vs chest location!) |
| `[136:139]` | 3 | Right palm unit normal | Unit length L2 normalized |
| `[139]` | 1 | Right hand presence mask | Binary `(0.0, 1.0)` |
| `[140:144]` | 4 | Inter-hand wrist vector `(r - l)/s` + Euclidean distance | Zeroed when `< 2` hands present |
| `[144:150]` | 6 | Left & Right wrist vectors relative to nose anchor | Shoulder-scale normalized (disambiguates mouth/chin/forehead signs) |
| `[150:162]` | 12 | Left & Right wrist 3D velocity & acceleration | First/second finite differences masked by presence, clipped `[-3, 3]` |
| `[162:172]` | 10 | Left & Right 5 fingertip speeds `(idx 4, 8, 12, 16, 20)` | Euclidean step displacement in palm-normalized coords |
| `[172]` | 1 | Inter-hand distance velocity | Masked by both-hands presence |
| `[173]` | 1 | Both-hands simultaneous visibility mask | Binary `(0.0, 1.0)` |

## 3. Model Architecture & Runtime Fallback
* **ClearSignTCN (`ml/models/temporal_tcn.py`)**: `Linear(174→96) + LayerNorm + GELU` stem → 3 residual dilated depthwise-separable Conv1d blocks (`kernel_size=5`, `dilations=(1, 2, 4)`) → temporal attention pooling concatenated with global max pooling (`192-D`) → `Linear(192→20)`. Total parameters: **55,797**.
* **Browser Runtime (`onnxInference.ts`)**: Loads ONNX Runtime Web WASM when `clearsign_tcn_v1.onnx` is present in `model_manifest.json`, and seamlessly falls back to `PureTsTcnRunner` (`tcnInference.ts`), a zero-dependency exact-parity Float32Array implementation verified to `< 3.56e-05` max absolute error against PyTorch.
