import unittest
import numpy as np
from ml.features.landmark_features import FrameLandmarks
from ml.preprocessing.temporal_segmenter import SegmenterConfig, TemporalSignSegmenter, compute_frame_tracking_quality


def _hand_at(x: float, y: float) -> np.ndarray:
    pts = np.zeros((21, 3), dtype=np.float32)
    pts[:, 0] = x
    pts[:, 1] = y
    pts[9, 1] = y - 0.08
    return pts


class TestTemporalSegmenter(unittest.TestCase):
    def test_segment_lifecycle_and_cooldown_duplicate_suppression(self):
        seg = TemporalSignSegmenter(SegmenterConfig(cooldown_ms=1000.0))
        emitted = []
        ts = 0.0
        for _ in range(5):
            ev = seg.push_frame(FrameLandmarks(ts, right_hand=_hand_at(0.5, 0.5), right_score=0.9))
            self.assertEqual(ev.state, "IDLE")
            ts += 40.0
        for i in range(18):
            ev = seg.push_frame(FrameLandmarks(ts, right_hand=_hand_at(0.5 + 0.025 * i * (-1) ** (i // 6), 0.5), right_score=0.92))
            if ev.state == "SEGMENT_READY":
                emitted.append(ev)
            ts += 40.0
        for _ in range(10):
            ev = seg.push_frame(FrameLandmarks(ts, right_hand=_hand_at(0.55, 0.5), right_score=0.92))
            if ev.state == "SEGMENT_READY":
                emitted.append(ev)
            ts += 40.0

        self.assertEqual(len(emitted), 1)
        self.assertGreaterEqual(len(emitted[0].segment_frames), 12)
        ev_after = seg.push_frame(FrameLandmarks(ts, right_hand=_hand_at(0.55, 0.5), right_score=0.92))
        self.assertEqual(ev_after.state, "COOLDOWN")

    def test_tracking_quality_penalizes_edge_clipping(self):
        good = FrameLandmarks(0.0, right_hand=_hand_at(0.5, 0.5), right_score=0.9,
                              left_shoulder=np.array([0.3, 0.6, 0.0], dtype=np.float32),
                              right_shoulder=np.array([0.7, 0.6, 0.0], dtype=np.float32))
        clipped = FrameLandmarks(0.0, right_hand=_hand_at(0.005, 0.5), right_score=0.9)
        self.assertGreater(compute_frame_tracking_quality(good), compute_frame_tracking_quality(clipped))
