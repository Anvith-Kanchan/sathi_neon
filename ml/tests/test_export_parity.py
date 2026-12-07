import json
import tempfile
import unittest
from pathlib import Path
import numpy as np
import torch
from ml.data.vocab import GLOSS_LIST
from ml.export.export_model import export_clearsign_model, numpy_tcn_forward
from ml.features.landmark_features import FEATURE_DIM, SEQUENCE_LENGTH
from ml.models.calibration import UncertaintyThresholds
from ml.models.temporal_tcn import ClearSignTCN


class TestExportAndNumericalParity(unittest.TestCase):
    def test_pytorch_to_exported_json_parity(self):
        torch.manual_seed(0)
        model = ClearSignTCN(input_dim=FEATURE_DIM, hidden_dim=64, num_classes=len(GLOSS_LIST))
        model.eval()
        with tempfile.TemporaryDirectory() as tmp:
            out_dir = Path(tmp)
            manifest = export_clearsign_model(
                model=model, output_dir=out_dir, class_names=GLOSS_LIST,
                thresholds=UncertaintyThresholds(), training_provenance="pipeline_verification_weights",
                evaluation_summary={},
            )
            self.assertTrue(manifest["parity_check"]["passed"])
            self.assertLess(manifest["parity_check"]["max_abs_diff"], 1e-4)

            weights = json.loads((out_dir / "clearsign_tcn_v1.weights.json").read_text(encoding="utf-8"))
            x = np.random.default_rng(42).normal(size=(SEQUENCE_LENGTH, FEATURE_DIM)).astype(np.float32)
            with torch.no_grad():
                pt_out = model(torch.from_numpy(x[None, :, :])).numpy()[0]
            np_out = numpy_tcn_forward(x, weights)
            np.testing.assert_allclose(pt_out, np_out, atol=1e-4)
