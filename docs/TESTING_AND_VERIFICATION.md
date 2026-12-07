# Testing & Verification Matrix

## 1. Automated Python ML Test Suite (`ml/tests/`) — 16 Tests
Run via `python3 -m unittest discover -s ml/tests -v`:
* `test_features.py` (6 tests): 174-D output shape/dtype/NaN safety, empty sequence handling, two-hand distinct slots, one-hand zero-masking without dropping the active hand, anatomical mirroring swap, and vertical location preservation (forehead vs chest).
* `test_dataset_leakage.py` (4 tests): ASL Citizen gloss variant normalization, valid signer-disjoint summary, hard `ValueError` on record-level signer overlap, hard `ValueError` on array-level signer overlap.
* `test_temporal_segmenter.py` (2 tests): Full `IDLE -> SIGNING -> SEGMENT_READY -> COOLDOWN` lifecycle with duplicate suppression, and edge-clipping tracking-quality penalty.
* `test_models_calibration.py` (3 tests): `ClearSignTCN` & `TemporalPooledMLP` I/O shapes, 4-way uncertainty gate decisions (`CONFIDENT`, `LOW_TRACKING_QUALITY`, `UNCERTAIN`), and validation temperature optimization.
* `test_export_parity.py` (1 test): PyTorch `ClearSignTCN` vs reloaded exported JSON weights forward pass numerical parity (`max_abs_diff < 1e-4`).

## 2. Automated Frontend Tests (`frontend/tests/`)
Run via `cd frontend && npm run test` (Vitest + React Testing Library) and `npm run test:e2e` (Playwright):
* `tests/unit/featureExtractor.test.ts`: Validates exact `(48 × 174)` Float32 feature extraction and missing-hand masking in TypeScript.
* `tests/unit/uncertaintyGate.test.ts`: Validates confident acceptance, low-tracking abstention, and uniform/OOV abstention.
* `tests/unit/transcriptAndFingerspelling.test.ts`: Validates editable transcript reducer, undo stack, constrained rule-based phrase composer, and fingerspelling hold/duplicate suppression.
* `tests/components/CandidatePanel.test.tsx`: Verifies explicit confirmation click is required before committing recognized signs.
* `tests/e2e/app.spec.ts`: Full Playwright E2E flow verifying camera-off default, Sample Replay `HELP`, confirmation into transcript, partner two-way reply, high-contrast toggle, and navigation across all 4 tabs.
* `tests/e2e/capture_screenshots.spec.ts`: Automated desktop, high-contrast, vocabulary, and mobile viewport screenshot capture.

## 3. Repository Integrity Gate (`scripts/verify_repo.py`)
Run via `python3 scripts/verify_repo.py` to confirm required files, JSON integrity, Python-to-manifest schema hash match, model artifact sync between `models/` and `frontend/public/models/`, absence of secrets/raw videos, and passing Python ML tests.
