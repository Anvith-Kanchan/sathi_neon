"""Export ClearSignTCN to portable browser inference artefacts and verify numerical parity."""
from __future__ import annotations

import datetime
import json
from pathlib import Path
from typing import Dict, List

import numpy as np
import torch

from ml.features.landmark_features import (
    FEATURE_DIM,
    FEATURE_SCHEMA_HASH,
    FEATURE_SCHEMA_VERSION,
    SEQUENCE_LENGTH,
)
from ml.models.calibration import UncertaintyThresholds
from ml.models.temporal_tcn import ClearSignTCN


def _gelu_exact_np(x: np.ndarray) -> np.ndarray:
    from scipy.special import erf
    return (0.5 * x * (1.0 + erf(x / np.sqrt(2.0)))).astype(np.float32)


def _layernorm_np(x: np.ndarray, weight: np.ndarray, bias: np.ndarray, eps: float = 1e-5) -> np.ndarray:
    mean = np.mean(x, axis=-1, keepdims=True)
    var = np.var(x, axis=-1, keepdims=True)
    normed = (x - mean) / np.sqrt(var + eps)
    return (normed * weight + bias).astype(np.float32)


def _conv1d_depthwise_np(
    x: np.ndarray, weight: np.ndarray, bias: np.ndarray, dilation: int
) -> np.ndarray:
    C, T = x.shape
    K = weight.shape[2]
    pad = ((K - 1) * dilation) // 2
    padded = np.pad(x, ((0, 0), (pad, pad)), mode="constant", constant_values=0.0)
    out = np.zeros((C, T), dtype=np.float32)
    for k in range(K):
        offset = k * dilation
        out += weight[:, 0, k][:, None] * padded[:, offset : offset + T]
    out += bias[:, None]
    return out


def numpy_tcn_forward(x_seq: np.ndarray, weights: Dict[str, object]) -> np.ndarray:
    w = lambda key: np.asarray(weights[key], dtype=np.float32)

    h = x_seq @ w("stem_linear.weight").T + w("stem_linear.bias")
    h = _layernorm_np(h, w("stem_norm.weight"), w("stem_norm.bias"))
    h = _gelu_exact_np(h)

    h_ct = h.T
    dilations = weights["dilations"]
    for idx, d in enumerate(dilations):
        prefix = f"blocks.{idx}"
        res = h_ct
        z = _conv1d_depthwise_np(h_ct, w(f"{prefix}.depthwise.weight"), w(f"{prefix}.depthwise.bias"), int(d))
        pw_w = w(f"{prefix}.pointwise.weight")[:, :, 0]
        z = pw_w @ z + w(f"{prefix}.pointwise.bias")[:, None]
        z_tc = _layernorm_np(z.T, w(f"{prefix}.norm.weight"), w(f"{prefix}.norm.bias"))
        z_ct = _gelu_exact_np(z_tc).T
        h_ct = res + z_ct

    h_tc = h_ct.T
    attn_h = np.tanh(h_tc @ w("attn_proj.weight").T + w("attn_proj.bias"))
    attn_logits = attn_h @ w("attn_score.weight").T + w("attn_score.bias")
    attn_shift = attn_logits - np.max(attn_logits, axis=0, keepdims=True)
    attn_exp = np.exp(attn_shift)
    attn_weights = attn_exp / np.sum(attn_exp, axis=0, keepdims=True)

    attn_pool = np.sum(h_tc * attn_weights, axis=0)
    max_pool = np.max(h_tc, axis=0)
    pooled = np.concatenate([attn_pool, max_pool], axis=0)
    logits = pooled @ w("classifier.weight").T + w("classifier.bias")
    return logits.astype(np.float32)


def export_clearsign_model(
    model: ClearSignTCN,
    output_dir: Path,
    class_names: List[str],
    thresholds: UncertaintyThresholds,
    training_provenance: str,
    evaluation_summary: Dict[str, object],
    model_version: str = "1.0.0",
) -> Dict[str, object]:
    model.eval()
    output_dir.mkdir(parents=True, exist_ok=True)

    weights_payload: Dict[str, object] = {
        "architecture": "ClearSignTCN",
        "version": model_version,
        "input_dim": model.input_dim,
        "hidden_dim": model.hidden_dim,
        "num_classes": model.num_classes,
        "kernel_size": model.kernel_size,
        "dilations": list(model.dilations),
    }
    state = model.state_dict()
    for name, tensor in state.items():
        arr = np.round(tensor.detach().cpu().numpy().astype(np.float32), 6)
        weights_payload[name] = arr.tolist()

    weights_path = output_dir / "clearsign_tcn_v1.weights.json"
    weights_path.write_text(json.dumps(weights_payload), encoding="utf-8")

    onnx_exported = False
    onnx_path = output_dir / "clearsign_tcn_v1.onnx"
    try:
        import onnx  # noqa: F401
        dummy = torch.zeros((1, SEQUENCE_LENGTH, FEATURE_DIM), dtype=torch.float32)
        torch.onnx.export(
            model, dummy, str(onnx_path), export_params=True, opset_version=17,
            do_constant_folding=True, input_names=["landmarks"], output_names=["logits"],
            dynamic_axes={"landmarks": {0: "batch_size"}, "logits": {0: "batch_size"}},
        )
        onnx_exported = True
    except ImportError:
        onnx_exported = False

    rng = np.random.default_rng(12345)
    test_batch = rng.normal(0.0, 0.5, size=(5, SEQUENCE_LENGTH, FEATURE_DIM)).astype(np.float32)
    with torch.no_grad():
        pt_logits = model(torch.from_numpy(test_batch)).cpu().numpy()

    reloaded_weights = json.loads(weights_path.read_text(encoding="utf-8"))
    np_logits = np.stack([numpy_tcn_forward(test_batch[i], reloaded_weights) for i in range(len(test_batch))], axis=0)
    max_abs_diff = float(np.max(np.abs(pt_logits - np_logits)))
    if max_abs_diff > 1e-4:
        raise RuntimeError(f"Parity check FAILED: max_abs_diff={max_abs_diff}")

    manifest = {
        "model_name": "ClearSignTCN",
        "model_version": model_version,
        "exported_utc": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "training_provenance": training_provenance,
        "is_real_world_asl_trained": training_provenance == "asl_citizen_v1",
        "honesty_notice": (
            "Trained on official ASL Citizen v1.0 signer-independent splits."
            if training_provenance == "asl_citizen_v1"
            else "PIPELINE VERIFICATION WEIGHTS ONLY: Trained on synthetic kinematic verification sequences "
                 "because raw ASL Citizen videos were not present in the build sandbox. Do NOT interpret "
                 "predictions from these weights as real-world ASL accuracy. Run ml/training/train.py on "
                 "ASL Citizen v1.0 to produce production weights."
        ),
        "feature_schema_version": FEATURE_SCHEMA_VERSION,
        "feature_schema_hash": FEATURE_SCHEMA_HASH,
        "input_shape": [1, SEQUENCE_LENGTH, FEATURE_DIM],
        "num_classes": len(class_names),
        "classes": class_names,
        "artifacts": {
            "weights_json": "clearsign_tcn_v1.weights.json",
            "onnx": "clearsign_tcn_v1.onnx" if onnx_exported else None,
        },
        "calibration": {
            "temperature": round(float(thresholds.temperature), 4),
            "min_confidence": thresholds.min_confidence,
            "max_normalized_entropy": thresholds.max_normalized_entropy,
            "min_margin": thresholds.min_margin,
            "min_tracking_quality": thresholds.min_tracking_quality,
        },
        "parity_check": {
            "max_abs_diff": round(max_abs_diff, 7),
            "tolerance": 1e-4,
            "passed": True,
        },
        "evaluation_summary": evaluation_summary,
    }
    manifest_path = output_dir / "model_manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest
