# ClearSign — Local-First ASL Sign Language to Text & Voice Communication Assistant

**ClearSign (v1.0)** is an open-source, privacy-preserving, browser-native **American Sign Language (ASL) isolated-sign communication assistant**. It tracks two hands and upper-body pose anchors locally in the browser using MediaPipe Tasks Vision, segments dynamic signs via a deterministic temporal state machine, classifies **20 core ASL lexical signs** using a compact multi-scale Temporal Convolutional Network (**ClearSignTCN**, 55,797 parameters), gates predictions through a calibrated uncertainty/OOV abstention filter, and supports **explicit user confirmation**, editable transcripts, Web Speech TTS output, full-screen partner display, and two-way typed/dictated partner replies.

![ClearSign System Architecture](docs/assets/architecture_diagram.png)

---

## Core Design Principles & Linguistic Honesty

1. **Scoped, Honest Capabilities:** ClearSign v1.0 recognizes **20 isolated ASL lexical signs** aligned with official **Microsoft Research ASL Citizen v1.0** glosses (`HELLO`, `THANKYOU`, `PLEASE`, `YES`, `NO`, `HELP`, `WATER`, `FOOD`, `DOCTOR`, `BATHROOM`, `HOME`, `STOP`, `NEED`, `WANT`, `GOOD`, `SORRY`, `WAIT`, `MORE`, `PAIN`, `UNDERSTAND`). It does **not** claim continuous ASL grammar translation, non-manual facial grammar (eyebrow/head-tilt markers), or medical/legal interpreter replacement.
2. **100% On-Device Video Processing:** Raw webcam frames never leave browser memory. Zero video uploads, zero telemetry, zero external inference servers.
3. **Human-in-the-Loop Confirmation:** Every sign passes through a calibrated confidence, normalized entropy, margin, and tracking-quality gate. ClearSign **never** auto-speaks unconfirmed or uncertain guesses.
4. **Transparent Provenance:** The repository ships with deterministic **pipeline verification weights** (`training_provenance: "pipeline_verification_weights"`) so you can test the full browser tracking, segmentation, TCN inference, uncertainty gate, Sample Replay, and TTS pipeline immediately without raw ASL videos. To train production real-world ASL weights, download **ASL Citizen v1.0** and run `ml/data/prepare_asl_citizen.py` + `ml/training/train.py`.

---

## Repository Layout

```text
clearsign/
├── frontend/                     # React 18 + TypeScript + Vite local-first web app
│   ├── public/models/            # Model manifest + exported Float32 TCN weights (ONNX-ready)
│   ├── public/samples/           # 4 no-webcam Sample Replay fixtures (HELP, WATER, THANKYOU, OOV)
│   ├── src/
│   │   ├── camera/               # Explicit WebcamController (permission, device switch, stop)
│   │   ├── vision/               # MediaPipe Hand+Pose tracker, 174-D parity extractor, overlay
│   │   ├── recognition/          # Temporal FSM, PureTsTcnRunner, ONNX Runtime Web, Uncertainty Gate, Fingerspelling
│   │   ├── transcript/           # Editable transcript reducer + constrained rule-based phrase view
│   │   ├── speech/               # Web Speech TTS + optional partner SpeechRecognition
│   │   ├── storage/              # Local preferences & one-click Clear All Local Data
│   │   ├── components/           # CameraStage, CandidatePanel, TranscriptPanel, PartnerReplyPanel, FingerspellingPanel
│   │   └── pages/                # VocabularyPage, PracticePage, PrivacyModelPage
│   └── tests/                    # Vitest unit/component tests + Playwright E2E & screenshot specs
├── ml/                           # Reproducible Python / PyTorch ML pipeline
│   ├── data/                     # 20-sign vocab, ASL Citizen loader, signer-leakage guards, verification generator
│   ├── features/                 # Canonical 174-D landmark feature extractor (exact parity with TS)
│   ├── preprocessing/            # TemporalSignSegmenter & tracking quality metrics
│   ├── models/                   # RandomForest & PooledMLP baselines, ClearSignTCN, temperature calibration
│   ├── evaluation/               # Signer-independent accuracy, macro-F1, ECE, OOV AUROC, latency benchmarks
│   ├── export/                   # PyTorch -> JSON/ONNX exporter with automated <1e-4 numerical parity test
│   ├── training/                 # End-to-end training & export CLI (`train.py`)
│   └── tests/                    # 16 unittest suites (features, leakage, segmenter, calibration, parity)
├── models/                       # Exported manifest, weights, and evaluation report
├── docs/                         # 9 engineering, ethics, privacy, accessibility & deployment documents
├── scripts/verify_repo.py        # Automated integrity, schema parity & security check script
└── .github/workflows/ci.yml      # GitHub Actions CI for Python ML tests + Frontend build/tests
```

---

## Quick Start

### 1. Run the Frontend Web App Locally
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. You can test immediately **without a webcam** using the **Sample Replay** buttons (`HELP`, `WATER`, `THANKYOU`, `Unknown Motion OOV`), or click **Start Camera** to test live MediaPipe hand + pose tracking.

### 2. Run Verification & Test Suites
```bash
# Python ML tests (16 tests: features, leakage guards, segmenter, calibration, PyTorch-to-export parity)
python3 -m unittest discover -s ml/tests -v

# Repository integrity & schema verification
python3 scripts/verify_repo.py

# Frontend typecheck, unit/component tests, and production build
cd frontend
npm run typecheck
npm run test
npm run build
```

### 3. Train Production Weights on Microsoft Research ASL Citizen v1.0
```bash
pip install -r ml/requirements.txt

# 1. Extract 174-D landmark sequences from official signer-disjoint ASL Citizen v1.0 splits
python3 -m ml.data.prepare_asl_citizen \
  --dataset-root /path/to/ASL_Citizen \
  --output-dir ml/data/processed/asl_citizen_20 \
  --hand-model /path/to/hand_landmarker.task \
  --pose-model /path/to/pose_landmarker_lite.task

# 2. Train RF + MLP baselines and ClearSignTCN, calibrate temperature, evaluate, and export
python3 -m ml.training.train \
  --dataset-dir ml/data/processed/asl_citizen_20 \
  --epochs 60
```

---

## Documentation Index

* [Product Specification & User Flows](docs/PRODUCT_SPEC.md)
* [System Architecture & Feature Parity Contract](docs/ARCHITECTURE.md)
* [Dataset Attribution, Licensing & Signer-Split Policy](docs/DATASET_ATTRIBUTION.md)
* [Model Card (ClearSignTCN v1.0)](docs/MODEL_CARD.md)
* [Evaluation Report & Verification Diagnostics](docs/EVALUATION_REPORT.md)
* [Privacy, Security & Threat Model](docs/PRIVACY_AND_SECURITY.md)
* [WCAG 2.2 AA Accessibility Checklist](docs/ACCESSIBILITY_CHECKLIST.md)
* [Testing & Verification Matrix](docs/TESTING_AND_VERIFICATION.md)
* [Deployment Guide (Vercel, Netlify, Docker/Static)](docs/DEPLOYMENT.md)
