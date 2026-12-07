"""Baseline models for ClearSign: Temporal Statistical Random Forest & Pooled MLP."""
from __future__ import annotations

import numpy as np
import torch
import torch.nn as nn
from sklearn.ensemble import RandomForestClassifier


def extract_temporal_summary_features(X: np.ndarray) -> np.ndarray:
    return np.concatenate([
        X.mean(axis=1),
        X.std(axis=1),
        X.min(axis=1),
        X.max(axis=1),
        X[:, 0, :],
        X[:, -1, :],
    ], axis=1).astype(np.float32)


def train_random_forest_baseline(
    X_train: np.ndarray,
    y_train: np.ndarray,
    n_estimators: int = 150,
    seed: int = 42,
) -> RandomForestClassifier:
    feats = extract_temporal_summary_features(X_train)
    clf = RandomForestClassifier(
        n_estimators=n_estimators,
        class_weight="balanced",
        random_state=seed,
        n_jobs=-1,
    )
    clf.fit(feats, y_train)
    return clf


class TemporalPooledMLP(nn.Module):
    def __init__(self, feature_dim: int = 174, num_classes: int = 20, dropout: float = 0.30) -> None:
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(feature_dim * 6, 256),
            nn.LayerNorm(256),
            nn.GELU(),
            nn.Dropout(dropout),
            nn.Linear(256, 128),
            nn.LayerNorm(128),
            nn.GELU(),
            nn.Dropout(dropout),
            nn.Linear(128, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        summary = torch.cat([
            x.mean(dim=1),
            x.std(dim=1, unbiased=False),
            x.amin(dim=1),
            x.amax(dim=1),
            x[:, 0, :],
            x[:, -1, :],
        ], dim=1)
        return self.net(summary)
