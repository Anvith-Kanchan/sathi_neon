/**
 * Deterministic 174-dimensional landmark feature extractor.
 * EXACT PARITY CONTRACT with ml/features/landmark_features.py (clearsign-landmarks-v1.0-174d-48f).
 */
import type { FrameLandmarks, Vec3 } from '../types/asl';

export const SEQUENCE_LENGTH = 48;
export const FEATURE_DIM = 174;
export const STATIC_DIM = 150;
export const NUM_HAND_LANDMARKS = 21;
export const FINGERTIP_INDICES = [4, 8, 12, 16, 20] as const;

const WRIST_IDX = 0;
const INDEX_MCP_IDX = 5;
const MIDDLE_MCP_IDX = 9;
const PINKY_MCP_IDX = 17;
const MIN_PALM_SCALE = 0.03;
const MIN_SHOULDER_SCALE = 0.12;
const EPS = 1e-6;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function norm3(x: number, y: number, z: number): number {
  return Math.sqrt(x * x + y * y + z * z);
}

function computePalmNormal(hand: Vec3[]): Vec3 {
  const w = hand[WRIST_IDX];
  const i = hand[INDEX_MCP_IDX];
  const p = hand[PINKY_MCP_IDX];
  const v1x = i[0] - w[0];
  const v1y = i[1] - w[1];
  const v1z = i[2] - w[2];
  const v2x = p[0] - w[0];
  const v2y = p[1] - w[1];
  const v2z = p[2] - w[2];

  const cx = v1y * v2z - v1z * v2y;
  const cy = v1z * v2x - v1x * v2z;
  const cz = v1x * v2y - v1y * v2x;
  const n = norm3(cx, cy, cz);
  if (n < EPS) return [0, 0, 0];
  return [cx / n, cy / n, cz / n];
}

function extractBodyAnchors(frame: FrameLandmarks): {
  torsoCenter: Vec3;
  shoulderScale: number;
  nose: Vec3;
} {
  let torsoCenter: Vec3;
  let shoulderScale: number;

  if (frame.leftShoulder && frame.rightShoulder) {
    const ls = frame.leftShoulder;
    const rs = frame.rightShoulder;
    torsoCenter = [(ls[0] + rs[0]) * 0.5, (ls[1] + rs[1]) * 0.5, (ls[2] + rs[2]) * 0.5];
    shoulderScale = Math.max(norm3(ls[0] - rs[0], ls[1] - rs[1], ls[2] - rs[2]), MIN_SHOULDER_SCALE);
  } else {
    torsoCenter = [0.5, 0.55, 0.0];
    shoulderScale = 0.3;
  }

  const nose: Vec3 = frame.nose
    ? [frame.nose[0], frame.nose[1], frame.nose[2]]
    : [torsoCenter[0], torsoCenter[1] - 0.22, torsoCenter[2]];

  return { torsoCenter, shoulderScale, nose };
}

function writeSingleHand(
  out: Float32Array,
  offset: number,
  hand: Vec3[] | null,
  torsoCenter: Vec3,
  shoulderScale: number,
): number {
  if (!hand || hand.length !== NUM_HAND_LANDMARKS) {
    out.fill(0, offset, offset + 70);
    return 0;
  }

  const wrist = hand[WRIST_IDX];
  const mid = hand[MIDDLE_MCP_IDX];
  const palmSpan = norm3(mid[0] - wrist[0], mid[1] - wrist[1], mid[2] - wrist[2]);
  const palmScale = Math.max(palmSpan, MIN_PALM_SCALE);

  let ptr = offset;
  for (let j = 0; j < NUM_HAND_LANDMARKS; j++) {
    const pt = hand[j];
    out[ptr++] = clamp((pt[0] - wrist[0]) / palmScale, -6, 6);
    out[ptr++] = clamp((pt[1] - wrist[1]) / palmScale, -6, 6);
    out[ptr++] = clamp((pt[2] - wrist[2]) / palmScale, -6, 6);
  }

  out[ptr++] = clamp((wrist[0] - torsoCenter[0]) / shoulderScale, -5, 5);
  out[ptr++] = clamp((wrist[1] - torsoCenter[1]) / shoulderScale, -5, 5);
  out[ptr++] = clamp((wrist[2] - torsoCenter[2]) / shoulderScale, -5, 5);

  const normal = computePalmNormal(hand);
  out[ptr++] = normal[0];
  out[ptr++] = normal[1];
  out[ptr++] = normal[2];
  out[ptr] = 1.0;
  return 1.0;
}

export function extractStaticFrameFeatures(frame: FrameLandmarks): Float32Array {
  const vec = new Float32Array(STATIC_DIM);
  const { torsoCenter, shoulderScale, nose } = extractBodyAnchors(frame);

  const lMask = writeSingleHand(vec, 0, frame.leftHand, torsoCenter, shoulderScale);
  const rMask = writeSingleHand(vec, 70, frame.rightHand, torsoCenter, shoulderScale);

  if (lMask > 0.5 && rMask > 0.5 && frame.leftHand && frame.rightHand) {
    const lw = frame.leftHand[WRIST_IDX];
    const rw = frame.rightHand[WRIST_IDX];
    const vx = clamp((rw[0] - lw[0]) / shoulderScale, -5, 5);
    const vy = clamp((rw[1] - lw[1]) / shoulderScale, -5, 5);
    const vz = clamp((rw[2] - lw[2]) / shoulderScale, -5, 5);
    vec[140] = vx;
    vec[141] = vy;
    vec[142] = vz;
    vec[143] = norm3(vx, vy, vz);
  }

  if (lMask > 0.5 && frame.leftHand) {
    const lw = frame.leftHand[WRIST_IDX];
    vec[144] = clamp((lw[0] - nose[0]) / shoulderScale, -5, 5);
    vec[145] = clamp((lw[1] - nose[1]) / shoulderScale, -5, 5);
    vec[146] = clamp((lw[2] - nose[2]) / shoulderScale, -5, 5);
  }

  if (rMask > 0.5 && frame.rightHand) {
    const rw = frame.rightHand[WRIST_IDX];
    vec[147] = clamp((rw[0] - nose[0]) / shoulderScale, -5, 5);
    vec[148] = clamp((rw[1] - nose[1]) / shoulderScale, -5, 5);
    vec[149] = clamp((rw[2] - nose[2]) / shoulderScale, -5, 5);
  }

  return vec;
}

function resampleStaticSequence(rows: Float32Array[], targetLen: number): Float32Array {
  const n = rows.length;
  const out = new Float32Array(targetLen * STATIC_DIM);
  if (n === 0) return out;
  if (n === 1) {
    for (let t = 0; t < targetLen; t++) out.set(rows[0], t * STATIC_DIM);
    return out;
  }
  if (n === targetLen) {
    for (let t = 0; t < targetLen; t++) out.set(rows[t], t * STATIC_DIM);
    return out;
  }

  for (let t = 0; t < targetLen; t++) {
    const pos = (t * (n - 1)) / (targetLen - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(n - 1, lo + 1);
    const alpha = pos - lo;
    const rowLo = rows[lo];
    const rowHi = rows[hi];
    const base = t * STATIC_DIM;
    for (let c = 0; c < STATIC_DIM; c++) {
      out[base + c] = rowLo[c] * (1 - alpha) + rowHi[c] * alpha;
    }
    out[base + 69] = out[base + 69] >= 0.5 ? 1.0 : 0.0;
    out[base + 139] = out[base + 139] >= 0.5 ? 1.0 : 0.0;
  }
  return out;
}

/**
 * Returns flattened Float32Array of shape (targetLen * 174).
 */
export function extractSequenceFeatures(
  frames: FrameLandmarks[],
  targetLen: number = SEQUENCE_LENGTH,
): Float32Array {
  const full = new Float32Array(targetLen * FEATURE_DIM);
  if (frames.length === 0) return full;

  const staticRows = frames.map((f) => extractStaticFrameFeatures(f));
  const resampled = resampleStaticSequence(staticRows, targetLen);

  // Copy static slice [0..149] into each frame row [0..173]
  for (let t = 0; t < targetLen; t++) {
    full.set(resampled.subarray(t * STATIC_DIM, (t + 1) * STATIC_DIM), t * FEATURE_DIM);
  }

  // Compute temporal kinematics [150..173]
  for (let t = 0; t < targetLen; t++) {
    const cur = t * FEATURE_DIM;
    const lMask = full[cur + 69] > 0.5;
    const rMask = full[cur + 139] > 0.5;
    const both = lMask && rMask;
    full[cur + 173] = both ? 1.0 : 0.0;

    if (t >= 1) {
      const prev = (t - 1) * FEATURE_DIM;
      const prevL = full[prev + 69] > 0.5;
      const prevR = full[prev + 139] > 0.5;

      if (lMask && prevL) {
        full[cur + 150] = clamp(full[cur + 63] - full[prev + 63], -3, 3);
        full[cur + 151] = clamp(full[cur + 64] - full[prev + 64], -3, 3);
        full[cur + 152] = clamp(full[cur + 65] - full[prev + 65], -3, 3);
        for (let k = 0; k < FINGERTIP_INDICES.length; k++) {
          const j = FINGERTIP_INDICES[k] * 3;
          const dx = full[cur + j] - full[prev + j];
          const dy = full[cur + j + 1] - full[prev + j + 1];
          const dz = full[cur + j + 2] - full[prev + j + 2];
          full[cur + 162 + k] = clamp(norm3(dx, dy, dz), 0, 4);
        }
      }

      if (rMask && prevR) {
        full[cur + 156] = clamp(full[cur + 133] - full[prev + 133], -3, 3);
        full[cur + 157] = clamp(full[cur + 134] - full[prev + 134], -3, 3);
        full[cur + 158] = clamp(full[cur + 135] - full[prev + 135], -3, 3);
        for (let k = 0; k < FINGERTIP_INDICES.length; k++) {
          const j = 70 + FINGERTIP_INDICES[k] * 3;
          const dx = full[cur + j] - full[prev + j];
          const dy = full[cur + j + 1] - full[prev + j + 1];
          const dz = full[cur + j + 2] - full[prev + j + 2];
          full[cur + 167 + k] = clamp(norm3(dx, dy, dz), 0, 4);
        }
      }

      if (both && prevL && prevR) {
        full[cur + 172] = clamp(full[cur + 143] - full[prev + 143], -3, 3);
      }
    }

    if (t >= 2) {
      const prev = (t - 1) * FEATURE_DIM;
      const prev2 = (t - 2) * FEATURE_DIM;
      if (lMask && full[prev + 69] > 0.5 && full[prev2 + 69] > 0.5) {
        full[cur + 153] = clamp(full[cur + 150] - full[prev + 150], -3, 3);
        full[cur + 154] = clamp(full[cur + 151] - full[prev + 151], -3, 3);
        full[cur + 155] = clamp(full[cur + 152] - full[prev + 152], -3, 3);
      }
      if (rMask && full[prev + 139] > 0.5 && full[prev2 + 139] > 0.5) {
        full[cur + 159] = clamp(full[cur + 156] - full[prev + 156], -3, 3);
        full[cur + 160] = clamp(full[cur + 157] - full[prev + 157], -3, 3);
        full[cur + 161] = clamp(full[cur + 158] - full[prev + 158], -3, 3);
      }
    }
  }

  return full;
}
