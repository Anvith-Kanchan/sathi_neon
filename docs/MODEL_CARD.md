# Model Card — ClearSignTCN (v1.0.0)

## Model Overview
* **Architecture:** Multi-Scale Dilated Depthwise-Separable Temporal Convolutional Network with Attention + Max Pooling (`ClearSignTCN`).
* **Parameters:** 55,797 trainable float32 parameters.
* **Input Tensor:** `[batch, 48, 174]` float32 normalized two-hand + upper-body spatial/kinematic landmark sequence.
* **Output Tensor:** `[batch, 20]` unnormalized class logits over the 20-sign Core Vocabulary.
* **Feature Schema Hash:** `cba92111057baff2` (`clearsign-landmarks-v1.0-174d-48f`).

## Provenance Status of Shipped Weights
* **Current Bundled Artifact (`models/clearsign_tcn_v1.weights.json`):** `pipeline_verification_weights` (`is_real_world_asl_trained: false`).
* **Why:** Raw ASL Citizen v1.0 videos cannot be redistributed in this repository. The bundled weights verify numerical parity (`max_abs_diff = 3.56e-05 < 1e-4`), latency (`1.698 ms` PyTorch CPU p50), calibration gating, and UI replay flows.
* **Production Upgrade Path:** Running `ml/data/prepare_asl_citizen.py` followed by `ml/training/train.py --dataset-dir ...` automatically updates `training_provenance` to `"asl_citizen_v1"`, sets `is_real_world_asl_trained: true`, and clears the verification warning banner in the UI.

## Uncertainty & Abstention Calibration
Predictions are temperature-scaled (`T = 0.2523` fitted on held-out signer validation NLL) and passed through a 4-condition safety gate (`ml/models/calibration.py` & `frontend/src/recognition/uncertaintyGate.ts`):
1. `tracking_quality < 0.55` → `LOW_TRACKING_QUALITY` (abstain)
2. `top1_prob < 0.60` OR `normalized_entropy > 0.65` → `UNCERTAIN` (abstain / likely OOV)
3. `(top1_prob - top2_prob) < 0.12` → `AMBIGUOUS` (require explicit disambiguation)
4. Otherwise → `CONFIDENT` (still requires explicit user confirmation before transcript commit or TTS).

## Known Limitations & Risks
* **No Non-Manual Markers:** Facial expressions, eyebrow raises, head shakes, and mouthing are excluded in v1.0, so grammatical polar questions and adverbial modifiers are not captured.
* **Occlusion & Lighting Sensitivity:** Severe backlighting, motion blur, or hands leaving frame edges degrade MediaPipe landmarks and trigger low-tracking abstention.
* **Regional & Community Variation:** ASL exhibits lexical variation across regions, age groups, and communities (including Black ASL). Models trained on any single dataset may show uneven accuracy across dialectal variants.
* **Left-Handed vs Right-Handed Signers:** Mirroring augmentation (`mirror_frame_landmarks`) is provided in `ml/features/landmark_features.py` to support left-dominant signers during real-world training.
