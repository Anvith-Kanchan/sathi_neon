"""Validation temperature scaling & calibrated uncertainty/OOV abstention gate."""
from __future__ import annotations

from dataclasses import dataclass
from typing import List, Tuple

import numpy as np
from scipy.optimize import minimize_scalar


def softmax_np(logits: np.ndarray, temperature: float = 1.0) -> np.ndarray:
    scaled = logits / max(float(temperature), 1e-4)
    shifted = scaled - np.max(scaled, axis=-1, keepdims=True)
    exp = np.exp(shifted)
    return exp / np.sum(exp, axis=-1, keepdims=True)


def normalized_entropy(probs: np.ndarray) -> np.ndarray:
    num_classes = probs.shape[-1]
    clipped = np.clip(probs, 1e-12, 1.0)
    ent = -np.sum(clipped * np.log(clipped), axis=-1)
    return ent / np.log(float(num_classes))


def fit_temperature(val_logits: np.ndarray, val_labels: np.ndarray) -> float:
    def nll(temp: float) -> float:
        probs = softmax_np(val_logits, temperature=temp)
        idx = np.arange(len(val_labels))
        p_true = np.clip(probs[idx, val_labels], 1e-12, 1.0)
        return float(-np.mean(np.log(p_true)))

    res = minimize_scalar(nll, bounds=(0.25, 5.0), method="bounded")
    return float(res.x) if res.success else 1.0


@dataclass
class UncertaintyThresholds:
    temperature: float = 1.0
    min_confidence: float = 0.60
    max_normalized_entropy: float = 0.65
    min_margin: float = 0.12
    min_tracking_quality: float = 0.55


@dataclass
class RecognitionDecision:
    status: str
    top_k: List[Tuple[int, str, float]]
    top1_prob: float
    margin: float
    norm_entropy: float
    tracking_quality: float
    reason: str


def apply_uncertainty_gate(
    logits: np.ndarray,
    class_names: List[str],
    tracking_quality: float,
    thresholds: UncertaintyThresholds,
    top_k_count: int = 3,
) -> RecognitionDecision:
    probs = softmax_np(logits.reshape(1, -1), temperature=thresholds.temperature)[0]
    ent = float(normalized_entropy(probs))
    order = np.argsort(-probs)
    top_k = [(int(idx), class_names[int(idx)], float(probs[int(idx)])) for idx in order[:top_k_count]]
    top1_prob = float(probs[order[0]])
    top2_prob = float(probs[order[1]]) if len(order) > 1 else 0.0
    margin = top1_prob - top2_prob

    if tracking_quality < thresholds.min_tracking_quality:
        return RecognitionDecision(
            status="LOW_TRACKING_QUALITY",
            top_k=top_k,
            top1_prob=top1_prob,
            margin=margin,
            norm_entropy=ent,
            tracking_quality=tracking_quality,
            reason=f"Tracking quality ({tracking_quality:.2f}) below minimum ({thresholds.min_tracking_quality:.2f}). Adjust framing or lighting.",
        )

    if top1_prob < thresholds.min_confidence or ent > thresholds.max_normalized_entropy:
        return RecognitionDecision(
            status="UNCERTAIN",
            top_k=top_k,
            top1_prob=top1_prob,
            margin=margin,
            norm_entropy=ent,
            tracking_quality=tracking_quality,
            reason="Prediction confidence is too low or sign may be outside the 20-sign vocabulary.",
        )

    if margin < thresholds.min_margin:
        return RecognitionDecision(
            status="AMBIGUOUS",
            top_k=top_k,
            top1_prob=top1_prob,
            margin=margin,
            norm_entropy=ent,
            tracking_quality=tracking_quality,
            reason="Multiple candidate signs are close in probability; please choose or try again.",
        )

    return RecognitionDecision(
        status="CONFIDENT",
        top_k=top_k,
        top1_prob=top1_prob,
        margin=margin,
        norm_entropy=ent,
        tracking_quality=tracking_quality,
        reason="Prediction passed calibrated confidence, entropy, margin, and tracking checks.",
    )
