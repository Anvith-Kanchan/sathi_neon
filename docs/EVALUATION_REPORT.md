# Evaluation Report & Verification Diagnostics

> **TRANSPARENCY NOTICE:** The numbers reported below were executed on **deterministic synthetic verification sequences** (`pipeline_verification_weights`) to validate the end-to-end training, baseline comparison, temperature calibration, OOV AUROC, export parity, and latency benchmarking pipeline in this sandbox. **They are NOT real-world ASL accuracy metrics.** Real-world signer-independent accuracy must be measured after training on **ASL Citizen v1.0** using `ml/training/train.py --dataset-dir ...`.

![Verification Diagnostics](assets/verification_diagnostics.png)

## 1. Executed Pipeline Verification Summary
All 3 models (Random Forest baseline, Temporal Pooled MLP baseline, and ClearSignTCN) were trained and evaluated on strictly signer-disjoint verification partitions (`12` train signers, `4` validation signers, `4` held-out test signers; `0` signer overlap verified by assertion).

| Model | Parameters | Held-Out Signer Top-1 (Verif.) | Macro-F1 (Verif.) | Calibration Temp |
| :--- | :---: | :---: | :---: | :---: |
| Random Forest Baseline (`n=150`) | N/A | 1.0000 | 1.0000 | 1.0000 |
| Temporal Pooled MLP Baseline | ~300K | 1.0000 | 1.0000 | 0.2516 |
| **ClearSignTCN (Primary)** | **55,797** | **1.0000** | **1.0000** | **0.2523** |

## 2. Out-of-Vocabulary (OOV) Rejection & Numerical Parity
* **OOV Test Samples:** `60` unknown motion trajectories from held-out signers.
* **OOV Separation AUROC (Max Calibrated Prob):** `1.0000`
* **OOV Separation AUROC (Normalized Entropy):** `1.0000`
* **PyTorch → Exported JSON Parity Check:** `max_abs_diff = 3.56e-05` (strict threshold `< 1e-4`, **PASSED**).

## 3. Measured CPU Inference Latency
* **PyTorch CPU (`ClearSignTCN`, single window `1×48×174`):** `p50 = 1.698 ms`, `p95 = 12.407 ms`
* **Pure NumPy Reference Forward Pass:** `p50 = 12.087 ms`

## 4. Real-World Evaluation Protocol (When Training on ASL Citizen v1.0)
When you run `ml/training/train.py --dataset-dir ml/data/processed/asl_citizen_20`, `models/evaluation_report.json` automatically populates:
* Official held-out signer **Top-1, Top-3, Top-5 accuracy**, **Macro-F1**, **Weighted-F1**, and **20×20 Confusion Matrix**.
* **Per-class precision, recall, F1, and support** across all 20 signs.
* **Expected Calibration Error (ECE)** before vs. after validation temperature scaling.
* **OOV AUROC** when held-out unseen ASL glosses are supplied in `oov_test.npz`.
