"""Deterministic synthetic kinematic fixtures for pipeline tests only.

These points are deliberately generated geometry. They are not extracted from
signers, do not represent verified ASL articulation, and must never be used to
claim real-world recognition accuracy.
"""
from __future__ import annotations

from typing import Dict, List, Tuple

import numpy as np

from ml.data.vocab import GLOSS_LIST
from ml.features.landmark_features import (
    FEATURE_DIM,
    SEQUENCE_LENGTH,
    FrameLandmarks,
    extract_sequence_features,
)


def _hand_at(wrist_x: float, wrist_y: float, phase: float, handed: str) -> np.ndarray:
    """Generate one smooth, bounded 21-point hand skeleton for numeric testing."""
    points = np.zeros((21, 3), dtype=np.float32)
    points[0] = (wrist_x, wrist_y, 0.0)

    finger_bases = [
        (-0.075, -0.035),   # thumb
        (-0.040, -0.095),   # index
        (0.000, -0.112),    # middle
        (0.040, -0.095),    # ring
        (0.078, -0.072),    # pinky
    ]
    finger_lengths = [0.075, 0.110, 0.125, 0.108, 0.088]
    mirror = -1.0 if handed == "left" else 1.0
    for finger, ((base_dx, base_dy), length) in enumerate(zip(finger_bases, finger_lengths)):
        # Small deterministic articulation perturbation gives the fixtures a
        # temporal signal while keeping landmarks within a plausible frame.
        curl = 0.45 + 0.20 * np.sin(phase + finger * 0.73)
        dx = base_dx * mirror
        dy = base_dy
        start = 1 + finger * 4
        p0 = np.array([dx * 0.55, dy * 0.55, 0.0], dtype=np.float32)
        direction = np.array([dx * 0.25, -length * curl, 0.0], dtype=np.float32)
        for joint in range(4):
            fraction = (joint + 1) / 4.0
            local = p0 + direction * fraction
            points[start + joint] = np.array([wrist_x, wrist_y, 0.0], dtype=np.float32) + local
    # Slight non-planar depth variation keeps palm-normal arithmetic stable.
    points[:, 2] = (np.arange(21, dtype=np.float32) * 0.0005) + np.sin(phase) * 0.0002
    return points


def generate_verification_sign_frames(
    class_index: int,
    signer_seed: int,
    sample_seed: int,
    num_frames: int = 36,
    oov: bool = False,
) -> List[FrameLandmarks]:
    """Return deterministic FrameLandmarks for the verification pipeline.

    The class index and seeds create stable synthetic patterns. HELLO uses one
    right hand; HELP uses both hands, matching the mask coverage expected by the
    existing feature tests. The generated geometry is only test data.
    """
    if num_frames <= 0:
        raise ValueError("num_frames must be positive")
    if not oov and not 0 <= class_index < len(GLOSS_LIST):
        raise ValueError(f"class_index must be in [0, {len(GLOSS_LIST) - 1}]")

    rng = np.random.default_rng(int(signer_seed) * 1_000_003 + int(sample_seed))
    frames: List[FrameLandmarks] = []

    class_slot = max(0, min(len(GLOSS_LIST) - 1, int(class_index)))
    base_x = 0.34 + (class_slot % 5) * 0.075
    # HELLO is nearer the upper face; PLEASE is lower, preserving the test's
    # location-sensitive feature check without claiming an ASL sign definition.
    base_y = 0.25 + class_slot * 0.022
    signer_dx = float(rng.normal(0.0, 0.004))
    signer_dy = float(rng.normal(0.0, 0.004))
    phase_offset = float(rng.uniform(0.0, 2.0 * np.pi))

    for index in range(num_frames):
        t = index / max(1, num_frames - 1)
        phase = phase_offset + (2.0 * np.pi * (1 + class_slot % 3) * t)
        if oov:
            # Deliberately irregular motion; useful for testing the gate plumbing,
            # not calibrated ground truth for OOV distributions.
            dx = float(rng.normal(0.0, 0.065))
            dy = float(rng.normal(0.0, 0.065))
            wrist_x = float(np.clip(0.5 + dx, 0.18, 0.82))
            wrist_y = float(np.clip(0.48 + dy, 0.18, 0.82))
        else:
            amp = 0.008 + (class_slot % 4) * 0.002
            wrist_x = float(np.clip(base_x + signer_dx + amp * np.sin(phase), 0.12, 0.88))
            wrist_y = float(np.clip(base_y + signer_dy + amp * np.cos(phase * 0.7), 0.12, 0.82))

        left_hand = None
        right_hand = None
        left_score = 0.0
        right_score = 0.0

        if class_slot == 5 and not oov:
            left_hand = _hand_at(
                float(np.clip(wrist_x - 0.13, 0.08, 0.42)),
                wrist_y,
                phase + np.pi * 0.12,
                "left",
            )
            right_hand = _hand_at(
                float(np.clip(wrist_x + 0.13, 0.58, 0.92)),
                wrist_y,
                phase,
                "right",
            )
            left_score, right_score = 0.92, 0.94
        else:
            right_hand = _hand_at(wrist_x, wrist_y, phase, "right")
            right_score = 0.90 + float(rng.uniform(0.0, 0.06))

        shoulders_left = np.array([0.34, 0.54, 0.0], dtype=np.float32)
        shoulders_right = np.array([0.66, 0.54, 0.0], dtype=np.float32)
        nose = np.array([0.5, 0.29, -0.01], dtype=np.float32)
        frames.append(FrameLandmarks(
            timestamp_ms=float(index * 40.0),
            left_hand=left_hand,
            right_hand=right_hand,
            left_shoulder=shoulders_left,
            right_shoulder=shoulders_right,
            nose=nose,
            left_score=left_score,
            right_score=right_score,
        ))
    return frames


def build_verification_dataset(
    num_signers_per_split: int = 2,
    samples_per_signer_per_class: int = 2,
    num_frames: int = 36,
    seed: int = 42,
) -> Dict[str, Dict[str, np.ndarray]]:
    """Build small signer-disjoint arrays for pipeline smoke tests only."""
    if num_signers_per_split <= 0 or samples_per_signer_per_class <= 0:
        raise ValueError("Signer and sample counts must be positive")
    rng = np.random.default_rng(seed)
    result: Dict[str, Dict[str, np.ndarray]] = {}
    for split_index, split_name in enumerate(("train", "val", "test")):
        sequences = []
        labels = []
        signer_ids = []
        for signer_index in range(num_signers_per_split):
            signer = f"verification-{split_name}-{signer_index}"
            for class_index in range(len(GLOSS_LIST)):
                for sample_index in range(samples_per_signer_per_class):
                    sample_seed = int(rng.integers(0, 2**31 - 1))
                    frames = generate_verification_sign_frames(
                        class_index=class_index,
                        signer_seed=seed + signer_index + split_index * 100,
                        sample_seed=sample_seed,
                        num_frames=num_frames,
                    )
                    sequences.append(extract_sequence_features(frames, target_len=SEQUENCE_LENGTH))
                    labels.append(class_index)
                    signer_ids.append(signer)
        result[split_name] = {
            "X": np.stack(sequences).astype(np.float32),
            "y": np.asarray(labels, dtype=np.int64),
            "signer_ids": np.asarray(signer_ids),
        }
    # OOV records are not included in the supervised label space.
    oov_sequences = []
    for sample_index in range(max(8, samples_per_signer_per_class * 4)):
        frames = generate_verification_sign_frames(
            class_index=0,
            signer_seed=seed + 999,
            sample_seed=sample_index + seed,
            num_frames=num_frames,
            oov=True,
        )
        oov_sequences.append(extract_sequence_features(frames, target_len=SEQUENCE_LENGTH))
    result["oov_test"] = {
        "X": np.stack(oov_sequences).astype(np.float32),
        "y": np.full(len(oov_sequences), -1, dtype=np.int64),
        "signer_ids": np.full(len(oov_sequences), "verification-oov", dtype=object),
    }
    return result
