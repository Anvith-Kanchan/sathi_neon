"""Automated ClearSign repository integrity, schema parity, and hygiene verifier."""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from ml.features.landmark_features import FEATURE_DIM, FEATURE_SCHEMA_HASH, SEQUENCE_LENGTH


REQUIRED_FILES = [
    "README.md",
    "LICENSE",
    ".gitignore",
    ".env.example",
    "package.json",
    "vercel.json",
    "netlify.toml",
    ".github/workflows/ci.yml",
    "frontend/package.json",
    "frontend/tsconfig.json",
    "frontend/vite.config.ts",
    "frontend/index.html",
    "frontend/src/App.tsx",
    "frontend/src/vision/featureExtractor.ts",
    "frontend/src/recognition/tcnInference.ts",
    "frontend/src/recognition/onnxInference.ts",
    "frontend/src/recognition/uncertaintyGate.ts",
    "frontend/public/models/model_manifest.json",
    "frontend/public/models/clearsign_tcn_v1.weights.json",
    "frontend/public/samples/sample_help.json",
    "frontend/public/samples/sample_water.json",
    "frontend/public/samples/sample_thankyou.json",
    "frontend/public/samples/sample_unknown_oov.json",
    "models/model_manifest.json",
    "models/clearsign_tcn_v1.weights.json",
    "models/evaluation_report.json",
    "docs/PRODUCT_SPEC.md",
    "docs/ARCHITECTURE.md",
    "docs/DATASET_ATTRIBUTION.md",
    "docs/MODEL_CARD.md",
    "docs/EVALUATION_REPORT.md",
    "docs/PRIVACY_AND_SECURITY.md",
    "docs/ACCESSIBILITY_CHECKLIST.md",
    "docs/TESTING_AND_VERIFICATION.md",
    "docs/DEPLOYMENT.md",
    "docs/assets/architecture_diagram.png",
    "docs/assets/verification_diagnostics.png",
]


def main() -> None:
    errors = []

    for rel in REQUIRED_FILES:
        if not (ROOT / rel).exists():
            errors.append(f"Missing required file: {rel}")

    # Verify JSON files parse cleanly
    json_files = [
        "package.json",
        "vercel.json",
        "frontend/package.json",
        "frontend/tsconfig.json",
        "models/model_manifest.json",
        "models/clearsign_tcn_v1.weights.json",
        "models/evaluation_report.json",
        "frontend/public/models/model_manifest.json",
        "frontend/public/samples/sample_help.json",
        "frontend/public/samples/sample_water.json",
        "frontend/public/samples/sample_thankyou.json",
        "frontend/public/samples/sample_unknown_oov.json",
    ]
    for jf in json_files:
        try:
            json.loads((ROOT / jf).read_text(encoding="utf-8"))
        except Exception as exc:
            errors.append(f"Invalid JSON in {jf}: {exc}")

    # Verify feature schema hash and model sync
    m_root = json.loads((ROOT / "models/model_manifest.json").read_text(encoding="utf-8"))
    m_front = json.loads((ROOT / "frontend/public/models/model_manifest.json").read_text(encoding="utf-8"))
    if m_root != m_front:
        errors.append("Model manifest drift between models/ and frontend/public/models/")
    if m_root.get("feature_schema_hash") != FEATURE_SCHEMA_HASH:
        errors.append(f"Feature schema hash mismatch: manifest={m_root.get('feature_schema_hash')} vs code={FEATURE_SCHEMA_HASH}")
    if m_root.get("input_shape") != [1, SEQUENCE_LENGTH, FEATURE_DIM]:
        errors.append(f"Input shape mismatch: {m_root.get('input_shape')}")
    if not m_root.get("parity_check", {}).get("passed"):
        errors.append("Model export parity check is not marked passed")

    # Ensure no raw media or secret files exist in repo
    forbidden_exts = {".mp4", ".mov", ".avi", ".mkv", ".pem", ".key"}
    for p in ROOT.rglob("*"):
        if p.is_file() and p.suffix.lower() in forbidden_exts:
            errors.append(f"Forbidden raw media or key file found: {p.relative_to(ROOT)}")

    # Run Python ML unit tests
    res = subprocess.run(
        [sys.executable, "-m", "unittest", "discover", "-s", "ml/tests", "-v"],
        cwd=str(ROOT), capture_output=True, text=True,
    )
    if res.returncode != 0:
        errors.append(f"Python ML test suite failed:\n{res.stderr}")

    if errors:
        print("REPOSITORY VERIFICATION FAILED:")
        for e in errors:
            print(" -", e)
        sys.exit(1)

    print("ALL CLEARSIGN REPOSITORY VERIFICATION CHECKS PASSED.")


if __name__ == "__main__":
    main()
