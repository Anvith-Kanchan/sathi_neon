import unittest
import numpy as np
from ml.features.landmark_features import FEATURE_DIM, SEQUENCE_LENGTH, extract_sequence_features, mirror_frame_landmarks
from ml.data.verification_generator import generate_verification_sign_frames


class TestLandmarkFeatures(unittest.TestCase):
    def test_output_shape_and_dtype(self):
        frames = generate_verification_sign_frames(class_index=5, signer_seed=1, sample_seed=1, num_frames=30)
        seq = extract_sequence_features(frames, target_len=SEQUENCE_LENGTH)
        self.assertEqual(seq.shape, (SEQUENCE_LENGTH, FEATURE_DIM))
        self.assertEqual(seq.dtype, np.float32)
        self.assertFalse(np.isnan(seq).any())
        self.assertFalse(np.isinf(seq).any())

    def test_empty_sequence_returns_zeros(self):
        seq = extract_sequence_features([], target_len=SEQUENCE_LENGTH)
        self.assertEqual(seq.shape, (SEQUENCE_LENGTH, FEATURE_DIM))
        self.assertEqual(float(np.abs(seq).sum()), 0.0)

    def test_both_hands_occupy_distinct_slots(self):
        frames = generate_verification_sign_frames(class_index=5, signer_seed=2, sample_seed=2, num_frames=20)
        seq = extract_sequence_features(frames)
        self.assertTrue(np.all(seq[:, 69] == 1.0))
        self.assertTrue(np.all(seq[:, 139] == 1.0))
        self.assertTrue(np.all(seq[:, 173] == 1.0))
        self.assertTrue(np.all(seq[:, 143] > 0.0))

    def test_missing_left_hand_zeros_left_slot_without_discarding_right(self):
        frames = generate_verification_sign_frames(class_index=0, signer_seed=3, sample_seed=3, num_frames=20)
        seq = extract_sequence_features(frames)
        self.assertTrue(np.all(seq[:, 69] == 0.0))
        self.assertTrue(np.all(seq[:, 0:69] == 0.0))
        self.assertTrue(np.all(seq[:, 139] == 1.0))
        self.assertTrue(np.all(seq[:, 173] == 0.0))

    def test_mirroring_swaps_anatomical_slots_and_flips_x(self):
        frames = generate_verification_sign_frames(class_index=0, signer_seed=4, sample_seed=4, num_frames=10)
        mirrored = [mirror_frame_landmarks(f) for f in frames]
        self.assertIsNotNone(mirrored[0].left_hand)
        self.assertIsNone(mirrored[0].right_hand)
        np.testing.assert_allclose(mirrored[0].left_hand[:, 0], 1.0 - frames[0].right_hand[:, 0], atol=1e-5)

    def test_location_preservation_forehead_vs_chest(self):
        f_hello = generate_verification_sign_frames(class_index=0, signer_seed=1, sample_seed=10, num_frames=24)
        f_please = generate_verification_sign_frames(class_index=2, signer_seed=1, sample_seed=11, num_frames=24)
        s_hello = extract_sequence_features(f_hello)
        s_please = extract_sequence_features(f_please)
        self.assertLess(float(s_hello[:, 134].mean()), float(s_please[:, 134].mean()))
