import unittest
from ml.data.dataset_schema import (
    SampleRecord,
    assert_signer_arrays_disjoint,
    assert_signer_independent_splits,
    normalize_gloss,
    summarize_splits,
)


class TestDatasetLeakageAndMapping(unittest.TestCase):
    def test_gloss_normalization_handles_variants(self):
        self.assertEqual(normalize_gloss("WATER1"), "WATER")
        self.assertEqual(normalize_gloss("thank you"), "THANKYOU")
        self.assertEqual(normalize_gloss("EAT2"), "FOOD")
        self.assertIsNone(normalize_gloss("NONEXISTENT_GLOSS"))

    def test_valid_signer_independent_splits_pass(self):
        splits = {
            "train": [SampleRecord("s1", "P01", "HELLO", 0, "train", "a.mp4")],
            "val": [SampleRecord("s2", "P02", "HELLO", 0, "val", "b.mp4")],
            "test": [SampleRecord("s3", "P03", "HELLO", 0, "test", "c.mp4")],
        }
        summary = summarize_splits(splits)
        self.assertTrue(summary["signer_independent"])
        self.assertEqual(summary["splits"]["test"]["num_unique_signers"], 1)

    def test_signer_overlap_raises_value_error(self):
        splits = {
            "train": [SampleRecord("s1", "P01", "HELLO", 0, "train", "a.mp4")],
            "val": [SampleRecord("s2", "P02", "HELLO", 0, "val", "b.mp4")],
            "test": [SampleRecord("s3", "P01", "HELLO", 0, "test", "c.mp4")],
        }
        with self.assertRaises(ValueError):
            assert_signer_independent_splits(splits)

    def test_array_leakage_raises_value_error(self):
        with self.assertRaises(ValueError):
            assert_signer_arrays_disjoint(["P01", "P02"], ["P03"], ["P02", "P04"])
