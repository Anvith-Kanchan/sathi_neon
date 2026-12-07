"""Small schema and signer-disjoint split guards used by ClearSign ML tooling."""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Dict, Iterable, List, Mapping, Sequence


@dataclass(frozen=True)
class SampleRecord:
    sample_id: str
    signer_id: str
    gloss: str
    label: int
    split: str
    video_path: str


# Microsoft ASL Citizen gloss aliases used by existing ClearSign class labels.
# Only unambiguous normalization aliases are accepted; unknown labels return None.
_GLOSS_ALIASES = {
    "EAT": "FOOD",
    "THANK YOU": "THANKYOU",
    "THANK-YOU": "THANKYOU",
    "WATER": "WATER",
    "WATER1": "WATER",
    "EAT2": "FOOD",
}


def normalize_gloss(value: str) -> str | None:
    clean = re.sub(r"[^A-Z0-9 ]+", "", str(value).strip().upper())
    clean = re.sub(r"\s+", " ", clean)
    compact = clean.replace(" ", "")
    if compact in {
        "HELLO", "THANKYOU", "PLEASE", "YES", "NO", "HELP", "WATER",
        "FOOD", "DOCTOR", "BATHROOM", "HOME", "STOP", "NEED", "WANT",
        "GOOD", "SORRY", "WAIT", "MORE", "PAIN", "UNDERSTAND",
    }:
        return compact
    return _GLOSS_ALIASES.get(clean) or _GLOSS_ALIASES.get(compact)


def _signer_ids(records: Iterable[SampleRecord]) -> set[str]:
    return {record.signer_id for record in records}


def assert_signer_arrays_disjoint(
    train_signers: Sequence[str],
    val_signers: Sequence[str],
    test_signers: Sequence[str],
) -> None:
    train = set(map(str, train_signers))
    val = set(map(str, val_signers))
    test = set(map(str, test_signers))
    intersections = {
        "train/val": train & val,
        "train/test": train & test,
        "val/test": val & test,
    }
    overlaps = {name: sorted(values) for name, values in intersections.items() if values}
    if overlaps:
        raise ValueError(f"Signer leakage across dataset splits: {overlaps}")


def assert_signer_independent_splits(splits: Mapping[str, Sequence[SampleRecord]]) -> None:
    assert_signer_arrays_disjoint(
        [record.signer_id for record in splits.get("train", [])],
        [record.signer_id for record in splits.get("val", [])],
        [record.signer_id for record in splits.get("test", [])],
    )


def summarize_splits(splits: Mapping[str, Sequence[SampleRecord]]) -> dict:
    assert_signer_independent_splits(splits)
    summary = {}
    for name in ("train", "val", "test"):
        records = list(splits.get(name, []))
        summary[name] = {
            "num_samples": len(records),
            "num_unique_signers": len(_signer_ids(records)),
            "num_classes": len({record.label for record in records}),
        }
    return {
        "signer_independent": True,
        "splits": summary,
    }
