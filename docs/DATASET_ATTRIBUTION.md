# Dataset Attribution, Licensing & Signer-Split Policy

## 1. Target Production Dataset: Microsoft Research ASL Citizen v1.0
ClearSign's 20-class vocabulary and preprocessing pipeline (`ml/data/prepare_asl_citizen.py`) are built directly around the official **ASL Citizen v1.0** dataset:

* **Citation:** Aashaka Desai, Lauren Berger, Fyodor O. Minakov, Vanessa Milan, Chinmay Singh, Kriston Pumphrey, Richard E. Ladner, Hal Daumé III, Alex X. Lu, Naomi Caselli, and Danielle Bragg. *"ASL Citizen: A Community-Sourced Dataset for Advancing Isolated Sign Language Recognition."* NeurIPS 2023 Datasets and Benchmarks Track.
* **Source:** [Microsoft Research ASL Citizen Download](https://www.microsoft.com/en-us/download/details.aspx?id=105253)
* **Composition:** ~83,399 isolated ASL sign videos recorded by **52 Deaf/hard-of-hearing community signers** in diverse real-world home environments across 2,731 distinct glosses.
* **License:** Governed by the **Microsoft Research Data License** (non-commercial research use unless separate commercial licensing is obtained from Microsoft Research). ClearSign's MIT license applies **only** to ClearSign source code and does not supersede ASL Citizen dataset terms.

## 2. Strict Signer-Independent Split Policy (Zero Leakage)
Random frame-level or clip-level splitting causes severe signer-identity memorization and inflates test accuracy artificially. ClearSign enforces strict **signer-disjoint train / val / test partitions**:

* `ml/data/dataset_schema.py` consumes official ASL Citizen `splits/train.csv`, `splits/val.csv`, and `splits/test.csv`.
* `assert_signer_independent_splits()` and `assert_signer_arrays_disjoint()` raise a hard `ValueError` during both preprocessing and training if **even a single `Participant ID`** overlaps across train, validation, or test splits.
* Automated regression tests in `ml/tests/test_dataset_leakage.py` verify that signer overlap always triggers an exception.

## 3. Pipeline Verification Fixtures Notice
Because raw ASL Citizen `.mp4` videos are multi-gigabyte externally licensed archives not committed to Git (blocked by `.gitignore`), ClearSign includes a deterministic synthetic kinematic generator (`ml/data/verification_generator.py`) used **strictly** to verify:
1. 174-D feature extraction and Python/TypeScript parity,
2. Signer-disjoint split validation,
3. Training convergence, temperature calibration, and OOV gate mechanics, and
4. Browser end-to-end Sample Replay UI workflows.

**Synthetic verification metrics are NEVER represented as real-world ASL accuracy.**
