import unittest
import numpy as np
import torch
from ml.data.vocab import GLOSS_LIST
from ml.features.landmark_features import FEATURE_DIM, SEQUENCE_LENGTH
from ml.models.baselines import TemporalPooledMLP
from ml.models.calibration import UncertaintyThresholds, apply_uncertainty_gate, fit_temperature
from ml.models.temporal_tcn import ClearSignTCN


class TestModelsAndCalibration(unittest.TestCase):
    def test_tcn_and_mlp_io_shapes(self):
        x = torch.randn(4, SEQUENCE_LENGTH, FEATURE_DIM)
        tcn = ClearSignTCN(input_dim=FEATURE_DIM, hidden_dim=96, num_classes=len(GLOSS_LIST))
        mlp = TemporalPooledMLP(feature_dim=FEATURE_DIM, num_classes=len(GLOSS_LIST))
        self.assertEqual(tuple(tcn(x).shape), (4, len(GLOSS_LIST)))
        self.assertEqual(tuple(mlp(x).shape), (4, len(GLOSS_LIST)))

    def test_uncertainty_gate_decisions(self):
        thr = UncertaintyThresholds(temperature=1.0, min_confidence=0.60, max_normalized_entropy=0.65, min_margin=0.12, min_tracking_quality=0.55)
        logits_conf = np.zeros(len(GLOSS_LIST), dtype=np.float32)
        logits_conf[5] = 6.0
        d1 = apply_uncertainty_gate(logits_conf, GLOSS_LIST, tracking_quality=0.85, thresholds=thr)
        self.assertEqual(d1.status, "CONFIDENT")
        self.assertEqual(d1.top_k[0][1], "HELP")

        d2 = apply_uncertainty_gate(logits_conf, GLOSS_LIST, tracking_quality=0.30, thresholds=thr)
        self.assertEqual(d2.status, "LOW_TRACKING_QUALITY")

        logits_flat = np.zeros(len(GLOSS_LIST), dtype=np.float32)
        d3 = apply_uncertainty_gate(logits_flat, GLOSS_LIST, tracking_quality=0.90, thresholds=thr)
        self.assertEqual(d3.status, "UNCERTAIN")

    def test_temperature_fitting(self):
        rng = np.random.default_rng(7)
        labels = rng.integers(0, 20, size=100)
        logits = rng.normal(0.0, 2.5, size=(100, 20)).astype(np.float32)
        for i, y in enumerate(labels):
            logits[i, y] += 4.0
        temp = fit_temperature(logits, labels)
        self.assertGreater(temp, 0.25)
        self.assertLess(temp, 5.0)
