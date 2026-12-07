"""Reproducible training, baseline comparison, calibration, evaluation, and export pipeline."""
from __future__ import annotations

import argparse
import json
import shutil
from pathlib import Path
from typing import Dict, Tuple

import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, TensorDataset

from ml.data.dataset_schema import assert_signer_arrays_disjoint
from ml.data.verification_generator import build_verification_dataset, generate_verification_sign_frames
from ml.data.vocab import GLOSS_LIST
from ml.evaluation.metrics import benchmark_callable_latency_ms, evaluate_predictions
from ml.export.export_model import export_clearsign_model, numpy_tcn_forward
from ml.features.landmark_features import FEATURE_DIM, SEQUENCE_LENGTH
from ml.models.baselines import (
    TemporalPooledMLP,
    extract_temporal_summary_features,
    train_random_forest_baseline,
)
from ml.models.calibration import UncertaintyThresholds, fit_temperature
from ml.models.temporal_tcn import ClearSignTCN


def set_deterministic_seed(seed: int = 42) -> None:
    np.random.seed(seed)
    torch.manual_seed(seed)


def load_processed_splits(dataset_dir: Path) -> Dict[str, Dict[str, np.ndarray]]:
    splits: Dict[str, Dict[str, np.ndarray]] = {}
    for name in ("train", "val", "test"):
        p = dataset_dir / f"{name}.npz"
        if not p.exists():
            raise FileNotFoundError(f"Processed split not found: {p}")
        data = np.load(p, allow_pickle=True)
        splits[name] = {"X": data["X"], "y": data["y"], "signer_ids": data["signer_ids"]}

    oov_path = dataset_dir / "oov_test.npz"
    if oov_path.exists():
        data = np.load(oov_path, allow_pickle=True)
        splits["oov_test"] = {"X": data["X"], "y": data["y"], "signer_ids": data["signer_ids"]}
    return splits


def train_torch_model(
    model: nn.Module,
    X_train: np.ndarray,
    y_train: np.ndarray,
    X_val: np.ndarray,
    y_val: np.ndarray,
    epochs: int = 30,
    batch_size: int = 32,
    lr: float = 2e-3,
    weight_decay: float = 1e-3,
    device: str = "cpu",
) -> Tuple[nn.Module, Dict[str, list]]:
    model = model.to(device)
    ds = TensorDataset(torch.from_numpy(X_train), torch.from_numpy(y_train))
    loader = DataLoader(ds, batch_size=batch_size, shuffle=True)

    criterion = nn.CrossEntropyLoss(label_smoothing=0.05)
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=weight_decay)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=max(1, epochs))

    best_val_loss = float("inf")
    best_state = None
    history = {"train_loss": [], "val_loss": [], "val_acc": []}

    X_val_t = torch.from_numpy(X_val).to(device)
    y_val_t = torch.from_numpy(y_val).to(device)

    for _ in range(epochs):
        model.train()
        running_loss = 0.0
        for bx, by in loader:
            bx, by = bx.to(device), by.to(device)
            noise = torch.randn_like(bx) * 0.015
            optimizer.zero_grad()
            logits = model(bx + noise)
            loss = criterion(logits, by)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
            optimizer.step()
            running_loss += float(loss.item()) * len(bx)
        scheduler.step()

        model.eval()
        with torch.no_grad():
            val_logits = model(X_val_t)
            val_loss = float(nn.CrossEntropyLoss()(val_logits, y_val_t).item())
            val_acc = float((val_logits.argmax(dim=1) == y_val_t).float().mean().item())

        history["train_loss"].append(round(running_loss / max(1, len(X_train)), 4))
        history["val_loss"].append(round(val_loss, 4))
        history["val_acc"].append(round(val_acc, 4))

        if val_loss < best_val_loss:
            best_val_loss = val_loss
            best_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}

    if best_state is not None:
        model.load_state_dict(best_state)
    return model, history


def export_sample_replay_fixtures(samples_dir: Path) -> None:
    samples_dir.mkdir(parents=True, exist_ok=True)
    fixtures = [
        ("sample_help.json", 5, "HELP", False, "Two-handed asymmetric sign (verification replay fixture)"),
        ("sample_water.json", 6, "WATER", False, "One-handed chin-location sign (verification replay fixture)"),
        ("sample_thankyou.json", 1, "THANKYOU", False, "One-handed directional chin sign (verification replay fixture)"),
        ("sample_unknown_oov.json", 0, "UNKNOWN_OOV", True, "Out-of-vocabulary unknown motion (abstention test fixture)"),
    ]
    for fname, cls_idx, label, is_oov, note in fixtures:
        frames = generate_verification_sign_frames(
            class_index=cls_idx, signer_seed=99, sample_seed=777 + cls_idx, num_frames=36, oov=is_oov
        )
        payload = {
            "fixture_id": fname.replace(".json", ""),
            "is_sample_replay_fixture": True,
            "intended_gloss": label,
            "is_oov": is_oov,
            "description": note,
            "frames": [
                {
                    "timestampMs": f.timestamp_ms,
                    "leftHand": f.left_hand.tolist() if f.left_hand is not None else None,
                    "rightHand": f.right_hand.tolist() if f.right_hand is not None else None,
                    "leftShoulder": f.left_shoulder.tolist() if f.left_shoulder is not None else None,
                    "rightShoulder": f.right_shoulder.tolist() if f.right_shoulder is not None else None,
                    "nose": f.nose.tolist() if f.nose is not None else None,
                    "leftScore": f.left_score,
                    "rightScore": f.right_score,
                }
                for f in frames
            ],
        }
        (samples_dir / fname).write_text(json.dumps(payload), encoding="utf-8")


def run_pipeline(
    splits: Dict[str, Dict[str, np.ndarray]],
    output_dir: Path,
    frontend_models_dir: Path,
    frontend_samples_dir: Path,
    training_provenance: str,
    epochs: int = 24,
    seed: int = 42,
) -> Dict[str, object]:
    set_deterministic_seed(seed)

    assert_signer_arrays_disjoint(
        splits["train"]["signer_ids"],
        splits["val"]["signer_ids"],
        splits["test"]["signer_ids"],
    )

    X_train, y_train = splits["train"]["X"], splits["train"]["y"]
    X_val, y_val = splits["val"]["X"], splits["val"]["y"]
    X_test, y_test = splits["test"]["X"], splits["test"]["y"]
    s_test = splits["test"]["signer_ids"]
    X_oov = splits["oov_test"]["X"] if "oov_test" in splits else None

    rf = train_random_forest_baseline(X_train, y_train, n_estimators=150, seed=seed)
    rf_test_probs = rf.predict_proba(extract_temporal_summary_features(X_test))
    rf_test_logits = np.log(np.clip(rf_test_probs, 1e-6, 1.0))
    rf_eval = evaluate_predictions(rf_test_logits, y_test, GLOSS_LIST, s_test, temperature=1.0)

    mlp = TemporalPooledMLP(feature_dim=FEATURE_DIM, num_classes=len(GLOSS_LIST))
    mlp, _ = train_torch_model(mlp, X_train, y_train, X_val, y_val, epochs=epochs, lr=2e-3)
    mlp.eval()
    with torch.no_grad():
        mlp_val_logits = mlp(torch.from_numpy(X_val)).numpy()
        mlp_test_logits = mlp(torch.from_numpy(X_test)).numpy()
    mlp_temp = fit_temperature(mlp_val_logits, y_val)
    mlp_eval = evaluate_predictions(mlp_test_logits, y_test, GLOSS_LIST, s_test, temperature=mlp_temp)

    tcn = ClearSignTCN(input_dim=FEATURE_DIM, hidden_dim=96, num_classes=len(GLOSS_LIST), dilations=(1, 2, 4))
    tcn, tcn_history = train_torch_model(tcn, X_train, y_train, X_val, y_val, epochs=epochs, lr=2.5e-3)
    tcn.eval()
    with torch.no_grad():
        tcn_val_logits = tcn(torch.from_numpy(X_val)).numpy()
        tcn_test_logits = tcn(torch.from_numpy(X_test)).numpy()
        tcn_oov_logits = tcn(torch.from_numpy(X_oov)).numpy() if X_oov is not None else None

    tcn_temp = fit_temperature(tcn_val_logits, y_val)
    tcn_eval = evaluate_predictions(
        tcn_test_logits, y_test, GLOSS_LIST, s_test, temperature=tcn_temp, oov_logits=tcn_oov_logits
    )

    sample_pt = torch.from_numpy(X_test[:1])
    pt_latency = benchmark_callable_latency_ms(lambda inp: tcn(inp), sample_pt, warmup=10, runs=80)

    thresholds = UncertaintyThresholds(
        temperature=tcn_temp,
        min_confidence=0.60,
        max_normalized_entropy=0.65,
        min_margin=0.12,
        min_tracking_quality=0.55,
    )

    eval_summary = {
        "training_provenance": training_provenance,
        "signer_independent": True,
        "baselines": {
            "random_forest": {"top1_accuracy": rf_eval["top1_accuracy"], "macro_f1": rf_eval["macro_f1"]},
            "temporal_pooled_mlp": {"top1_accuracy": mlp_eval["top1_accuracy"], "macro_f1": mlp_eval["macro_f1"]},
        },
        "clearsign_tcn": {
            "top1_accuracy": tcn_eval["top1_accuracy"],
            "top3_accuracy": tcn_eval["top3_accuracy"],
            "top5_accuracy": tcn_eval["top5_accuracy"],
            "macro_f1": tcn_eval["macro_f1"],
            "ece_before_calibration": tcn_eval["ece_before_calibration"],
            "ece_after_calibration": tcn_eval["ece_after_calibration"],
            "oov_evaluation": tcn_eval.get("oov_evaluation"),
            "pytorch_cpu_latency": pt_latency,
        },
    }

    manifest = export_clearsign_model(
        model=tcn,
        output_dir=output_dir,
        class_names=GLOSS_LIST,
        thresholds=thresholds,
        training_provenance=training_provenance,
        evaluation_summary=eval_summary,
    )

    weights_obj = json.loads((output_dir / "clearsign_tcn_v1.weights.json").read_text(encoding="utf-8"))
    np_latency = benchmark_callable_latency_ms(lambda inp: numpy_tcn_forward(inp, weights_obj), X_test[0], warmup=5, runs=40)
    manifest["evaluation_summary"]["clearsign_tcn"]["reference_numpy_latency"] = np_latency
    (output_dir / "model_manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    full_report = {
        "training_provenance": training_provenance,
        "parameter_count": int(sum(p.numel() for p in tcn.parameters())),
        "tcn_history": tcn_history,
        "random_forest_baseline": rf_eval,
        "mlp_baseline": mlp_eval,
        "clearsign_tcn": tcn_eval,
        "pytorch_cpu_latency": pt_latency,
        "reference_numpy_latency": np_latency,
        "parity_check": manifest["parity_check"],
    }
    (output_dir / "evaluation_report.json").write_text(json.dumps(full_report, indent=2) + "\n", encoding="utf-8")

    frontend_models_dir.mkdir(parents=True, exist_ok=True)
    for fname in ("model_manifest.json", "clearsign_tcn_v1.weights.json", "clearsign_tcn_v1.onnx"):
        src = output_dir / fname
        if src.exists():
            shutil.copy2(src, frontend_models_dir / fname)

    export_sample_replay_fixtures(frontend_samples_dir)
    return full_report


def main() -> None:
    parser = argparse.ArgumentParser(description="Train, evaluate, calibrate, and export ClearSign models.")
    parser.add_argument("--dataset-dir", type=Path, default=None)
    parser.add_argument("--pipeline-verification", action="store_true")
    parser.add_argument("--output-dir", type=Path, default=Path("models"))
    parser.add_argument("--frontend-models-dir", type=Path, default=Path("frontend/public/models"))
    parser.add_argument("--frontend-samples-dir", type=Path, default=Path("frontend/public/samples"))
    parser.add_argument("--epochs", type=int, default=24)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    if args.dataset_dir is not None:
        splits = load_processed_splits(args.dataset_dir)
        provenance = "asl_citizen_v1"
    elif args.pipeline_verification:
        splits = build_verification_dataset()
        provenance = "pipeline_verification_weights"
    else:
        raise SystemExit("Specify either --dataset-dir <path> or --pipeline-verification.")

    report = run_pipeline(
        splits=splits,
        output_dir=args.output_dir,
        frontend_models_dir=args.frontend_models_dir,
        frontend_samples_dir=args.frontend_samples_dir,
        training_provenance=provenance,
        epochs=args.epochs,
        seed=args.seed,
    )
    print(json.dumps({
        "training_provenance": report["training_provenance"],
        "parameter_count": report["parameter_count"],
        "tcn_top1": report["clearsign_tcn"]["top1_accuracy"],
        "tcn_macro_f1": report["clearsign_tcn"]["macro_f1"],
        "oov": report["clearsign_tcn"].get("oov_evaluation"),
        "parity": report["parity_check"],
        "pytorch_latency_ms": report["pytorch_cpu_latency"],
        "numpy_latency_ms": report["reference_numpy_latency"],
    }, indent=2))


if __name__ == "__main__":
    main()
