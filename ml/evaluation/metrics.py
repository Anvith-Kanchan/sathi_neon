"""Comprehensive signer-independent evaluation metrics, ECE, OOV AUROC, and latency."""
from __future__ import annotations

import time
from typing import Dict, List, Optional

import numpy as np
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_recall_fscore_support,
    roc_auc_score,
)

from ml.models.calibration import normalized_entropy, softmax_np


def compute_ece(probs: np.ndarray, labels: np.ndarray, n_bins: int = 10) -> float:
    confidences = np.max(probs, axis=1)
    predictions = np.argmax(probs, axis=1)
    accuracies = (predictions == labels).astype(np.float64)

    bin_edges = np.linspace(0.0, 1.0, n_bins + 1)
    ece = 0.0
    n = len(labels)
    if n == 0:
        return 0.0

    for i in range(n_bins):
        lo, hi = bin_edges[i], bin_edges[i + 1]
        mask = (confidences > lo) & (confidences <= hi) if i > 0 else (confidences >= lo) & (confidences <= hi)
        if np.any(mask):
            bin_acc = float(np.mean(accuracies[mask]))
            bin_conf = float(np.mean(confidences[mask]))
            ece += (float(np.sum(mask)) / n) * abs(bin_acc - bin_conf)
    return float(ece)


def top_k_accuracy(probs: np.ndarray, labels: np.ndarray, k: int) -> float:
    k_eff = min(k, probs.shape[1])
    top_k_idx = np.argsort(-probs, axis=1)[:, :k_eff]
    matches = np.any(top_k_idx == labels[:, None], axis=1)
    return float(np.mean(matches))


def evaluate_predictions(
    logits: np.ndarray,
    labels: np.ndarray,
    class_names: List[str],
    signer_ids: np.ndarray,
    temperature: float = 1.0,
    oov_logits: Optional[np.ndarray] = None,
) -> Dict[str, object]:
    probs_raw = softmax_np(logits, temperature=1.0)
    probs = softmax_np(logits, temperature=temperature)
    preds = np.argmax(probs, axis=1)

    prec, rec, f1, supp = precision_recall_fscore_support(
        labels, preds, labels=list(range(len(class_names))), zero_division=0
    )

    per_class = {}
    for idx, name in enumerate(class_names):
        per_class[name] = {
            "precision": round(float(prec[idx]), 4),
            "recall": round(float(rec[idx]), 4),
            "f1": round(float(f1[idx]), 4),
            "support": int(supp[idx]),
        }

    cm = confusion_matrix(labels, preds, labels=list(range(len(class_names))))

    report: Dict[str, object] = {
        "num_samples": int(len(labels)),
        "num_classes": int(len(class_names)),
        "num_unique_signers": int(len(set(str(s) for s in signer_ids))),
        "temperature": round(float(temperature), 4),
        "top1_accuracy": round(float(accuracy_score(labels, preds)), 4),
        "top3_accuracy": round(top_k_accuracy(probs, labels, 3), 4),
        "top5_accuracy": round(top_k_accuracy(probs, labels, 5), 4),
        "macro_f1": round(float(f1_score(labels, preds, average="macro", zero_division=0)), 4),
        "weighted_f1": round(float(f1_score(labels, preds, average="weighted", zero_division=0)), 4),
        "ece_before_calibration": round(compute_ece(probs_raw, labels), 4),
        "ece_after_calibration": round(compute_ece(probs, labels), 4),
        "per_class": per_class,
        "confusion_matrix": cm.tolist(),
    }

    if oov_logits is not None and len(oov_logits) > 0:
        oov_probs = softmax_np(oov_logits, temperature=temperature)
        id_conf = np.max(probs, axis=1)
        oov_conf = np.max(oov_probs, axis=1)
        y_bin = np.concatenate([np.ones(len(id_conf)), np.zeros(len(oov_conf))])
        scores = np.concatenate([id_conf, oov_conf])
        auroc_conf = float(roc_auc_score(y_bin, scores))

        id_neg_ent = 1.0 - normalized_entropy(probs)
        oov_neg_ent = 1.0 - normalized_entropy(oov_probs)
        auroc_ent = float(roc_auc_score(y_bin, np.concatenate([id_neg_ent, oov_neg_ent])))

        report["oov_evaluation"] = {
            "num_oov_samples": int(len(oov_logits)),
            "mean_id_top1_confidence": round(float(np.mean(id_conf)), 4),
            "mean_oov_top1_confidence": round(float(np.mean(oov_conf)), 4),
            "oov_auroc_max_prob": round(auroc_conf, 4),
            "oov_auroc_entropy": round(auroc_ent, 4),
        }

    return report


def benchmark_callable_latency_ms(fn, sample_input, warmup: int = 10, runs: int = 80) -> Dict[str, float]:
    for _ in range(warmup):
        fn(sample_input)
    times = []
    for _ in range(runs):
        t0 = time.perf_counter()
        fn(sample_input)
        times.append((time.perf_counter() - t0) * 1000.0)
    arr = np.array(times, dtype=np.float64)
    return {
        "p50_ms": round(float(np.percentile(arr, 50)), 3),
        "p95_ms": round(float(np.percentile(arr, 95)), 3),
        "p99_ms": round(float(np.percentile(arr, 99)), 3),
        "mean_ms": round(float(np.mean(arr)), 3),
    }
