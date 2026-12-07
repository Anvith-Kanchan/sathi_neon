"""Deterministic, cross-platform 174-dim landmark feature extraction for ClearSign.

MUST MATCH frontend/src/vision/featureExtractor.ts within float32 tolerance (<1e-5).
"""
from __future__ import annotations

import hashlib
from dataclasses import dataclass
from typing import Optional, Sequence, Tuple

import numpy as np

SEQUENCE_LENGTH: int = 48
FEATURE_DIM: int = 174
NUM_HAND_LANDMARKS: int = 21
FINGERTIP_INDICES: Tuple[int, ...] = (4, 8, 12, 16, 20)
WRIST_IDX: int = 0
INDEX_MCP_IDX: int = 5
MIDDLE_MCP_IDX: int = 9
PINKY_MCP_IDX: int = 17

MIN_PALM_SCALE: float = 0.03
MIN_SHOULDER_SCALE: float = 0.12
EPS: float = 1e-6

FEATURE_SCHEMA_VERSION: str = "clearsign-landmarks-v1.0-174d-48f"
FEATURE_SCHEMA_HASH: str = hashlib.sha256(
    f"{FEATURE_SCHEMA_VERSION}:T={SEQUENCE_LENGTH}:D={FEATURE_DIM}:tips={FINGERTIP_INDICES}".encode("utf-8")
).hexdigest()[:16]


@dataclass
class FrameLandmarks:
    timestamp_ms: float
    left_hand: Optional[np.ndarray] = None
    right_hand: Optional[np.ndarray] = None
    left_shoulder: Optional[np.ndarray] = None
    right_shoulder: Optional[np.ndarray] = None
    nose: Optional[np.ndarray] = None
    left_score: float = 0.0
    right_score: float = 0.0


def compute_palm_normal(hand: np.ndarray) -> np.ndarray:
    v1 = hand[INDEX_MCP_IDX] - hand[WRIST_IDX]
    v2 = hand[PINKY_MCP_IDX] - hand[WRIST_IDX]
    cross = np.cross(v1, v2)
    norm = float(np.linalg.norm(cross))
    if norm < EPS:
        return np.zeros(3, dtype=np.float32)
    return (cross / norm).astype(np.float32)


def normalize_single_hand(
    hand: Optional[np.ndarray],
    torso_center: np.ndarray,
    shoulder_scale: float,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray, float, Optional[np.ndarray]]:
    if hand is None:
        return (
            np.zeros(NUM_HAND_LANDMARKS * 3, dtype=np.float32),
            np.zeros(3, dtype=np.float32),
            np.zeros(3, dtype=np.float32),
            0.0,
            None,
        )

    h = np.asarray(hand, dtype=np.float32)
    if h.shape != (NUM_HAND_LANDMARKS, 3):
        raise ValueError(f"Expected hand landmark array shape (21, 3), got {h.shape}")

    wrist = h[WRIST_IDX]
    palm_span = float(np.linalg.norm(h[MIDDLE_MCP_IDX] - wrist))
    palm_scale = max(palm_span, MIN_PALM_SCALE)

    rel_joints = np.clip((h - wrist[None, :]) / palm_scale, -6.0, 6.0).astype(np.float32)
    wrist_torso = np.clip((wrist - torso_center) / shoulder_scale, -5.0, 5.0).astype(np.float32)
    palm_normal = compute_palm_normal(h)

    return rel_joints.reshape(-1), wrist_torso, palm_normal, 1.0, rel_joints


def extract_body_anchors(frame: FrameLandmarks) -> Tuple[np.ndarray, float, np.ndarray]:
    if frame.left_shoulder is not None and frame.right_shoulder is not None:
        ls = np.asarray(frame.left_shoulder, dtype=np.float32)
        rs = np.asarray(frame.right_shoulder, dtype=np.float32)
        torso_center = 0.5 * (ls + rs)
        shoulder_scale = max(float(np.linalg.norm(ls - rs)), MIN_SHOULDER_SCALE)
    else:
        torso_center = np.array([0.5, 0.55, 0.0], dtype=np.float32)
        shoulder_scale = 0.30

    if frame.nose is not None:
        nose = np.asarray(frame.nose, dtype=np.float32)
    else:
        nose = torso_center + np.array([0.0, -0.22, 0.0], dtype=np.float32)

    return torso_center.astype(np.float32), float(shoulder_scale), nose.astype(np.float32)


def extract_static_frame_features(frame: FrameLandmarks) -> Tuple[np.ndarray, Optional[np.ndarray], Optional[np.ndarray]]:
    torso_center, shoulder_scale, nose = extract_body_anchors(frame)

    l_joints, l_wrist_t, l_norm, l_mask, l_3d = normalize_single_hand(
        frame.left_hand, torso_center, shoulder_scale
    )
    r_joints, r_wrist_t, r_norm, r_mask, r_3d = normalize_single_hand(
        frame.right_hand, torso_center, shoulder_scale
    )

    if l_mask > 0.5 and r_mask > 0.5:
        l_w = np.asarray(frame.left_hand, dtype=np.float32)[WRIST_IDX]
        r_w = np.asarray(frame.right_hand, dtype=np.float32)[WRIST_IDX]
        inter_vec = np.clip((r_w - l_w) / shoulder_scale, -5.0, 5.0).astype(np.float32)
        inter_dist = np.float32(np.linalg.norm(inter_vec))
    else:
        inter_vec = np.zeros(3, dtype=np.float32)
        inter_dist = np.float32(0.0)

    if l_mask > 0.5:
        l_w = np.asarray(frame.left_hand, dtype=np.float32)[WRIST_IDX]
        l_nose = np.clip((l_w - nose) / shoulder_scale, -5.0, 5.0).astype(np.float32)
    else:
        l_nose = np.zeros(3, dtype=np.float32)

    if r_mask > 0.5:
        r_w = np.asarray(frame.right_hand, dtype=np.float32)[WRIST_IDX]
        r_nose = np.clip((r_w - nose) / shoulder_scale, -5.0, 5.0).astype(np.float32)
    else:
        r_nose = np.zeros(3, dtype=np.float32)

    static_vec = np.concatenate([
        l_joints, l_wrist_t, l_norm, np.array([l_mask], dtype=np.float32),
        r_joints, r_wrist_t, r_norm, np.array([r_mask], dtype=np.float32),
        inter_vec, np.array([inter_dist], dtype=np.float32),
        l_nose, r_nose,
    ]).astype(np.float32)

    return static_vec, l_3d, r_3d


def resample_sequence(features: np.ndarray, target_len: int = SEQUENCE_LENGTH) -> np.ndarray:
    n, d = features.shape
    if n == 0:
        return np.zeros((target_len, d), dtype=np.float32)
    if n == 1:
        return np.repeat(features, target_len, axis=0).astype(np.float32)
    if n == target_len:
        return features.astype(np.float32, copy=True)

    src_x = np.linspace(0.0, 1.0, num=n, dtype=np.float32)
    dst_x = np.linspace(0.0, 1.0, num=target_len, dtype=np.float32)
    out = np.empty((target_len, d), dtype=np.float32)
    for col in range(d):
        out[:, col] = np.interp(dst_x, src_x, features[:, col])

    out[:, 69] = (out[:, 69] >= 0.5).astype(np.float32)
    out[:, 139] = (out[:, 139] >= 0.5).astype(np.float32)
    return out


def extract_sequence_features(
    frames: Sequence[FrameLandmarks],
    target_len: int = SEQUENCE_LENGTH,
) -> np.ndarray:
    if len(frames) == 0:
        return np.zeros((target_len, FEATURE_DIM), dtype=np.float32)

    static_rows = [extract_static_frame_features(f)[0] for f in frames]
    static_seq = np.stack(static_rows, axis=0)
    resampled = resample_sequence(static_seq, target_len=target_len)

    T = target_len
    kinematics = np.zeros((T, 24), dtype=np.float32)

    l_wrist = resampled[:, 63:66]
    l_mask = resampled[:, 69]
    r_wrist = resampled[:, 133:136]
    r_mask = resampled[:, 139]
    inter_dist = resampled[:, 143]

    l_vel = np.zeros((T, 3), dtype=np.float32)
    r_vel = np.zeros((T, 3), dtype=np.float32)
    l_acc = np.zeros((T, 3), dtype=np.float32)
    r_acc = np.zeros((T, 3), dtype=np.float32)

    for t in range(1, T):
        if l_mask[t] > 0.5 and l_mask[t - 1] > 0.5:
            l_vel[t] = l_wrist[t] - l_wrist[t - 1]
        if r_mask[t] > 0.5 and r_mask[t - 1] > 0.5:
            r_vel[t] = r_wrist[t] - r_wrist[t - 1]

    for t in range(2, T):
        if l_mask[t] > 0.5 and l_mask[t - 1] > 0.5 and l_mask[t - 2] > 0.5:
            l_acc[t] = l_vel[t] - l_vel[t - 1]
        if r_mask[t] > 0.5 and r_mask[t - 1] > 0.5 and r_mask[t - 2] > 0.5:
            r_acc[t] = r_vel[t] - r_vel[t - 1]

    l_joints_seq = resampled[:, 0:63].reshape(T, 21, 3)
    r_joints_seq = resampled[:, 70:133].reshape(T, 21, 3)
    l_tip_speed = np.zeros((T, 5), dtype=np.float32)
    r_tip_speed = np.zeros((T, 5), dtype=np.float32)

    for t in range(1, T):
        if l_mask[t] > 0.5 and l_mask[t - 1] > 0.5:
            for k, tip_idx in enumerate(FINGERTIP_INDICES):
                l_tip_speed[t, k] = float(np.linalg.norm(l_joints_seq[t, tip_idx] - l_joints_seq[t - 1, tip_idx]))
        if r_mask[t] > 0.5 and r_mask[t - 1] > 0.5:
            for k, tip_idx in enumerate(FINGERTIP_INDICES):
                r_tip_speed[t, k] = float(np.linalg.norm(r_joints_seq[t, tip_idx] - r_joints_seq[t - 1, tip_idx]))

    both_mask = ((l_mask > 0.5) & (r_mask > 0.5)).astype(np.float32)
    inter_vel = np.zeros(T, dtype=np.float32)
    for t in range(1, T):
        if both_mask[t] > 0.5 and both_mask[t - 1] > 0.5:
            inter_vel[t] = inter_dist[t] - inter_dist[t - 1]

    kinematics[:, 0:3] = np.clip(l_vel, -3.0, 3.0)
    kinematics[:, 3:6] = np.clip(l_acc, -3.0, 3.0)
    kinematics[:, 6:9] = np.clip(r_vel, -3.0, 3.0)
    kinematics[:, 9:12] = np.clip(r_acc, -3.0, 3.0)
    kinematics[:, 12:17] = np.clip(l_tip_speed, 0.0, 4.0)
    kinematics[:, 17:22] = np.clip(r_tip_speed, 0.0, 4.0)
    kinematics[:, 22] = np.clip(inter_vel, -3.0, 3.0)
    kinematics[:, 23] = both_mask

    full = np.concatenate([resampled, kinematics], axis=1).astype(np.float32)
    assert full.shape == (target_len, FEATURE_DIM), f"Unexpected shape {full.shape}"
    return full


def mirror_frame_landmarks(frame: FrameLandmarks) -> FrameLandmarks:
    def flip_arr(arr: Optional[np.ndarray]) -> Optional[np.ndarray]:
        if arr is None:
            return None
        out = np.array(arr, dtype=np.float32, copy=True)
        out[..., 0] = 1.0 - out[..., 0]
        return out

    return FrameLandmarks(
        timestamp_ms=frame.timestamp_ms,
        left_hand=flip_arr(frame.right_hand),
        right_hand=flip_arr(frame.left_hand),
        left_shoulder=flip_arr(frame.right_shoulder),
        right_shoulder=flip_arr(frame.left_shoulder),
        nose=flip_arr(frame.nose),
        left_score=frame.right_score,
        right_score=frame.left_score,
    )
