"""Temporal sign boundary segmentation and duplicate suppression FSM."""
from __future__ import annotations

from dataclasses import dataclass
from typing import List, Optional

import numpy as np

from ml.features.landmark_features import FrameLandmarks, WRIST_IDX


@dataclass
class SegmenterConfig:
    start_motion_threshold: float = 0.018
    end_motion_threshold: float = 0.010
    start_consecutive_frames: int = 3
    end_consecutive_frames: int = 7
    min_sign_frames: int = 12
    max_sign_frames: int = 75
    max_tracking_drop_frames: int = 5
    min_tracking_quality: float = 0.45
    cooldown_ms: float = 1100.0
    pre_roll_frames: int = 4


@dataclass
class SegmentEvent:
    state: str
    tracking_quality: float
    motion_energy: float
    segment_frames: Optional[List[FrameLandmarks]] = None
    reason: Optional[str] = None


def compute_frame_tracking_quality(frame: FrameLandmarks) -> float:
    scores: List[float] = []
    edge_penalty = 0.0
    for hand, score in ((frame.left_hand, frame.left_score), (frame.right_hand, frame.right_score)):
        if hand is not None:
            h = np.asarray(hand, dtype=np.float32)
            base_score = float(score) if score > 0 else 0.85
            scores.append(min(max(base_score, 0.0), 1.0))
            xy = h[:, :2]
            if np.any(xy < 0.02) or np.any(xy > 0.98):
                edge_penalty += 0.15

    if not scores:
        return 0.0

    pose_bonus = 0.10 if (frame.left_shoulder is not None and frame.right_shoulder is not None) else 0.0
    raw = (sum(scores) / len(scores)) * 0.90 + pose_bonus - edge_penalty
    return float(min(max(raw, 0.0), 1.0))


class TemporalSignSegmenter:
    def __init__(self, config: Optional[SegmenterConfig] = None) -> None:
        self.cfg = config or SegmenterConfig()
        self.reset()

    def reset(self) -> None:
        self.state: str = "IDLE"
        self._prev_left_wrist: Optional[np.ndarray] = None
        self._prev_right_wrist: Optional[np.ndarray] = None
        self._pre_roll: List[FrameLandmarks] = []
        self._active_frames: List[FrameLandmarks] = []
        self._high_motion_streak: int = 0
        self._low_motion_streak: int = 0
        self._drop_streak: int = 0
        self._cooldown_until_ms: float = 0.0

    def _compute_motion(self, frame: FrameLandmarks) -> float:
        deltas: List[float] = []
        if frame.left_hand is not None:
            lw = np.asarray(frame.left_hand, dtype=np.float32)[WRIST_IDX]
            if self._prev_left_wrist is not None:
                deltas.append(float(np.linalg.norm(lw - self._prev_left_wrist)))
            self._prev_left_wrist = lw
        else:
            self._prev_left_wrist = None

        if frame.right_hand is not None:
            rw = np.asarray(frame.right_hand, dtype=np.float32)[WRIST_IDX]
            if self._prev_right_wrist is not None:
                deltas.append(float(np.linalg.norm(rw - self._prev_right_wrist)))
            self._prev_right_wrist = rw
        else:
            self._prev_right_wrist = None

        return max(deltas) if deltas else 0.0

    def push_frame(self, frame: FrameLandmarks) -> SegmentEvent:
        quality = compute_frame_tracking_quality(frame)
        motion = self._compute_motion(frame)
        has_hand = (frame.left_hand is not None) or (frame.right_hand is not None)

        if self.state == "COOLDOWN":
            if frame.timestamp_ms < self._cooldown_until_ms:
                return SegmentEvent("COOLDOWN", quality, motion, reason="Cooldown active to prevent duplicates")
            if motion < self.cfg.start_motion_threshold or not has_hand:
                self.state = "IDLE"
                self._high_motion_streak = 0
            else:
                return SegmentEvent("COOLDOWN", quality, motion, reason="Waiting for gesture release")

        if self.state == "IDLE":
            self._pre_roll.append(frame)
            if len(self._pre_roll) > self.cfg.pre_roll_frames:
                self._pre_roll.pop(0)

            if has_hand and quality >= self.cfg.min_tracking_quality and motion >= self.cfg.start_motion_threshold:
                self._high_motion_streak += 1
            else:
                self._high_motion_streak = 0

            if self._high_motion_streak >= self.cfg.start_consecutive_frames:
                self.state = "SIGNING"
                self._active_frames = list(self._pre_roll)
                self._low_motion_streak = 0
                self._drop_streak = 0
                return SegmentEvent("SIGNING", quality, motion, reason="Sign onset detected")

            return SegmentEvent("IDLE", quality, motion)

        if not has_hand or quality < 0.20:
            self._drop_streak += 1
            if self._drop_streak > self.cfg.max_tracking_drop_frames:
                if len(self._active_frames) >= self.cfg.min_sign_frames:
                    seg = list(self._active_frames)
                    self._active_frames.clear()
                    self.state = "COOLDOWN"
                    self._cooldown_until_ms = frame.timestamp_ms + self.cfg.cooldown_ms
                    return SegmentEvent("SEGMENT_READY", quality, motion, segment_frames=seg, reason="Hand exited after sign")
                self._active_frames.clear()
                self.state = "IDLE"
                self._high_motion_streak = 0
                return SegmentEvent("TRACKING_LOST", quality, motion, reason="Tracking lost during short gesture")
        else:
            self._drop_streak = 0
            self._active_frames.append(frame)

        if motion <= self.cfg.end_motion_threshold:
            self._low_motion_streak += 1
        else:
            self._low_motion_streak = 0

        reached_end = self._low_motion_streak >= self.cfg.end_consecutive_frames
        reached_max = len(self._active_frames) >= self.cfg.max_sign_frames

        if reached_end or reached_max:
            seg = list(self._active_frames)
            self._active_frames.clear()
            self._high_motion_streak = 0
            self._low_motion_streak = 0

            if len(seg) < self.cfg.min_sign_frames:
                self.state = "IDLE"
                return SegmentEvent("IDLE", quality, motion, reason="Ignored transient jitter below minimum duration")

            self.state = "COOLDOWN"
            self._cooldown_until_ms = frame.timestamp_ms + self.cfg.cooldown_ms
            return SegmentEvent(
                "SEGMENT_READY",
                quality,
                motion,
                segment_frames=seg,
                reason="Max window reached" if reached_max else "Sign completion detected",
            )

        return SegmentEvent("SIGNING", quality, motion)
