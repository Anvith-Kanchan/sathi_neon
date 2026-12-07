"""ClearSignTCN: Lightweight Multi-Scale Dilated Depthwise-Separable Temporal ConvNet."""
from __future__ import annotations

import torch
import torch.nn as nn
import torch.nn.functional as F


class DilatedSepConvBlock(nn.Module):
    def __init__(self, channels: int, kernel_size: int = 5, dilation: int = 1, dropout: float = 0.15) -> None:
        super().__init__()
        padding = ((kernel_size - 1) * dilation) // 2
        self.depthwise = nn.Conv1d(
            channels, channels, kernel_size=kernel_size, padding=padding,
            dilation=dilation, groups=channels, bias=True,
        )
        self.pointwise = nn.Conv1d(channels, channels, kernel_size=1, bias=True)
        self.norm = nn.LayerNorm(channels)
        self.dropout = nn.Dropout(dropout)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        residual = x
        h = self.depthwise(x)
        h = self.pointwise(h)
        h = self.norm(h.transpose(1, 2)).transpose(1, 2)
        h = F.gelu(h)
        h = self.dropout(h)
        return residual + h


class ClearSignTCN(nn.Module):
    def __init__(
        self,
        input_dim: int = 174,
        hidden_dim: int = 96,
        num_classes: int = 20,
        dilations: tuple[int, ...] = (1, 2, 4),
        kernel_size: int = 5,
        dropout: float = 0.20,
    ) -> None:
        super().__init__()
        self.input_dim = input_dim
        self.hidden_dim = hidden_dim
        self.num_classes = num_classes
        self.dilations = dilations
        self.kernel_size = kernel_size

        self.stem_linear = nn.Linear(input_dim, hidden_dim)
        self.stem_norm = nn.LayerNorm(hidden_dim)
        self.stem_dropout = nn.Dropout(dropout * 0.75)

        self.blocks = nn.ModuleList([
            DilatedSepConvBlock(hidden_dim, kernel_size=kernel_size, dilation=d, dropout=dropout)
            for d in dilations
        ])

        self.attn_proj = nn.Linear(hidden_dim, hidden_dim // 2)
        self.attn_score = nn.Linear(hidden_dim // 2, 1)

        self.head_dropout = nn.Dropout(dropout)
        self.classifier = nn.Linear(hidden_dim * 2, num_classes)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        h = self.stem_linear(x)
        h = self.stem_norm(h)
        h = F.gelu(h)
        h = self.stem_dropout(h)

        h_ct = h.transpose(1, 2)
        for block in self.blocks:
            h_ct = block(h_ct)

        h_tc = h_ct.transpose(1, 2)
        attn_logits = self.attn_score(torch.tanh(self.attn_proj(h_tc)))
        attn_weights = torch.softmax(attn_logits, dim=1)
        attn_pool = (h_tc * attn_weights).sum(dim=1)
        max_pool = h_tc.amax(dim=1)

        pooled = torch.cat([attn_pool, max_pool], dim=1)
        return self.classifier(self.head_dropout(pooled))
