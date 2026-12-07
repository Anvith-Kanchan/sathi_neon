/**
 * Pure Float32Array ClearSignTCN browser inference engine.
 * Exact numerical parity (< 1e-4) with PyTorch ClearSignTCN & ml/export/export_model.py.
 */
import { FEATURE_DIM, SEQUENCE_LENGTH } from '../vision/featureExtractor';

export interface TcnWeightsJson {
  architecture: string;
  version: string;
  input_dim: number;
  hidden_dim: number;
  num_classes: number;
  kernel_size: number;
  dilations: number[];
  [key: string]: unknown;
}

interface ParsedBlock {
  dilation: number;
  kernelSize: number;
  dwWeight: Float32Array; // (C, K)
  dwBias: Float32Array;   // (C)
  pwWeight: Float32Array; // (C, C)
  pwBias: Float32Array;   // (C)
  normWeight: Float32Array;
  normBias: Float32Array;
}

function erfApprox(x: number): number {
  // Abramowitz & Stegun 7.1.26 (max error 1.5e-7)
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1.0 / (1.0 + 0.3275911 * ax);
  const y =
    1.0 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

function geluExact(x: number): number {
  return 0.5 * x * (1.0 + erfApprox(x * Math.SQRT1_2));
}

function flatten2D(arr: number[][]): Float32Array {
  const rows = arr.length;
  const cols = arr[0].length;
  const out = new Float32Array(rows * cols);
  for (let r = 0; r < rows; r++) {
    const row = arr[r];
    for (let c = 0; c < cols; c++) out[r * cols + c] = row[c];
  }
  return out;
}

function layerNormInPlace(
  buf: Float32Array,
  T: number,
  C: number,
  weight: Float32Array,
  bias: Float32Array,
  eps = 1e-5,
): void {
  for (let t = 0; t < T; t++) {
    const base = t * C;
    let sum = 0;
    for (let c = 0; c < C; c++) sum += buf[base + c];
    const mean = sum / C;
    let varSum = 0;
    for (let c = 0; c < C; c++) {
      const d = buf[base + c] - mean;
      varSum += d * d;
    }
    const invStd = 1.0 / Math.sqrt(varSum / C + eps);
    for (let c = 0; c < C; c++) {
      buf[base + c] = (buf[base + c] - mean) * invStd * weight[c] + bias[c];
    }
  }
}

export class PureTsTcnRunner {
  private readonly C: number;
  private readonly D: number;
  private readonly numClasses: number;
  private readonly attnDim: number;

  private readonly stemW: Float32Array;
  private readonly stemB: Float32Array;
  private readonly stemNormW: Float32Array;
  private readonly stemNormB: Float32Array;
  private readonly blocks: ParsedBlock[];
  private readonly attnProjW: Float32Array;
  private readonly attnProjB: Float32Array;
  private readonly attnScoreW: Float32Array;
  private readonly attnScoreB: Float32Array;
  private readonly clsW: Float32Array;
  private readonly clsB: Float32Array;

  constructor(weights: TcnWeightsJson) {
    this.D = weights.input_dim;
    this.C = weights.hidden_dim;
    this.numClasses = weights.num_classes;
    const attnProjArr = weights['attn_proj.weight'] as number[][];
    this.attnDim = attnProjArr.length;

    this.stemW = flatten2D(weights['stem_linear.weight'] as number[][]);
    this.stemB = Float32Array.from(weights['stem_linear.bias'] as number[]);
    this.stemNormW = Float32Array.from(weights['stem_norm.weight'] as number[]);
    this.stemNormB = Float32Array.from(weights['stem_norm.bias'] as number[]);

    this.blocks = weights.dilations.map((d, idx) => {
      const prefix = `blocks.${idx}`;
      const dwRaw = weights[`${prefix}.depthwise.weight`] as number[][][];
      const K = dwRaw[0][0].length;
      const dwWeight = new Float32Array(this.C * K);
      for (let c = 0; c < this.C; c++) {
        for (let k = 0; k < K; k++) dwWeight[c * K + k] = dwRaw[c][0][k];
      }
      const pwRaw = weights[`${prefix}.pointwise.weight`] as number[][][];
      const pwWeight = new Float32Array(this.C * this.C);
      for (let oc = 0; oc < this.C; oc++) {
        for (let ic = 0; ic < this.C; ic++) pwWeight[oc * this.C + ic] = pwRaw[oc][ic][0];
      }

      return {
        dilation: d,
        kernelSize: K,
        dwWeight,
        dwBias: Float32Array.from(weights[`${prefix}.depthwise.bias`] as number[]),
        pwWeight,
        pwBias: Float32Array.from(weights[`${prefix}.pointwise.bias`] as number[]),
        normWeight: Float32Array.from(weights[`${prefix}.norm.weight`] as number[]),
        normBias: Float32Array.from(weights[`${prefix}.norm.bias`] as number[]),
      };
    });

    this.attnProjW = flatten2D(attnProjArr);
    this.attnProjB = Float32Array.from(weights['attn_proj.bias'] as number[]);
    this.attnScoreW = flatten2D(weights['attn_score.weight'] as number[][]);
    this.attnScoreB = Float32Array.from(weights['attn_score.bias'] as number[]);
    this.clsW = flatten2D(weights['classifier.weight'] as number[][]);
    this.clsB = Float32Array.from(weights['classifier.bias'] as number[]);
  }

  public predictLogits(features: Float32Array, T: number = SEQUENCE_LENGTH): Float32Array {
    if (features.length !== T * this.D || this.D !== FEATURE_DIM) {
      throw new Error(`Expected input length ${T * this.D}, received ${features.length}`);
    }
    const C = this.C;
    const D = this.D;

    // 1. Stem: Linear -> LayerNorm -> GELU -> (T, C)
    const hTC = new Float32Array(T * C);
    for (let t = 0; t < T; t++) {
      const inBase = t * D;
      const outBase = t * C;
      for (let c = 0; c < C; c++) {
        const wBase = c * D;
        let acc = this.stemB[c];
        for (let d = 0; d < D; d++) acc += features[inBase + d] * this.stemW[wBase + d];
        hTC[outBase + c] = acc;
      }
    }
    layerNormInPlace(hTC, T, C, this.stemNormW, this.stemNormB);
    for (let i = 0; i < hTC.length; i++) hTC[i] = geluExact(hTC[i]);

    // 2. Residual dilated depthwise-separable temporal Conv1d blocks
    const dwOut = new Float32Array(T * C);
    const pwOut = new Float32Array(T * C);

    for (const blk of this.blocks) {
      const K = blk.kernelSize;
      const pad = ((K - 1) * blk.dilation) >> 1;

      for (let t = 0; t < T; t++) {
        const outBase = t * C;
        for (let c = 0; c < C; c++) {
          let acc = blk.dwBias[c];
          const wBase = c * K;
          for (let k = 0; k < K; k++) {
            const srcT = t + k * blk.dilation - pad;
            if (srcT >= 0 && srcT < T) {
              acc += hTC[srcT * C + c] * blk.dwWeight[wBase + k];
            }
          }
          dwOut[outBase + c] = acc;
        }
      }

      for (let t = 0; t < T; t++) {
        const inBase = t * C;
        const outBase = t * C;
        for (let oc = 0; oc < C; oc++) {
          let acc = blk.pwBias[oc];
          const wBase = oc * C;
          for (let ic = 0; ic < C; ic++) acc += dwOut[inBase + ic] * blk.pwWeight[wBase + ic];
          pwOut[outBase + oc] = acc;
        }
      }

      layerNormInPlace(pwOut, T, C, blk.normWeight, blk.normBias);
      for (let i = 0; i < hTC.length; i++) {
        hTC[i] = hTC[i] + geluExact(pwOut[i]);
      }
    }

    // 3. Temporal attention pooling + max pooling
    const attnLogits = new Float32Array(T);
    let maxAttn = -Infinity;
    for (let t = 0; t < T; t++) {
      const base = t * C;
      let score = this.attnScoreB[0];
      for (let a = 0; a < this.attnDim; a++) {
        let proj = this.attnProjB[a];
        const wBase = a * C;
        for (let c = 0; c < C; c++) proj += hTC[base + c] * this.attnProjW[wBase + c];
        score += Math.tanh(proj) * this.attnScoreW[a];
      }
      attnLogits[t] = score;
      if (score > maxAttn) maxAttn = score;
    }

    let expSum = 0;
    const attnWeights = new Float32Array(T);
    for (let t = 0; t < T; t++) {
      const e = Math.exp(attnLogits[t] - maxAttn);
      attnWeights[t] = e;
      expSum += e;
    }

    const pooled = new Float32Array(C * 2);
    for (let c = 0; c < C; c++) pooled[C + c] = -Infinity;

    for (let t = 0; t < T; t++) {
      const w = attnWeights[t] / expSum;
      const base = t * C;
      for (let c = 0; c < C; c++) {
        const v = hTC[base + c];
        pooled[c] += v * w;
        if (v > pooled[C + c]) pooled[C + c] = v;
      }
    }

    // 4. Classifier head
    const logits = new Float32Array(this.numClasses);
    const dim2 = C * 2;
    for (let cls = 0; cls < this.numClasses; cls++) {
      let acc = this.clsB[cls];
      const wBase = cls * dim2;
      for (let i = 0; i < dim2; i++) acc += pooled[i] * this.clsW[wBase + i];
      logits[cls] = acc;
    }
    return logits;
  }
}
