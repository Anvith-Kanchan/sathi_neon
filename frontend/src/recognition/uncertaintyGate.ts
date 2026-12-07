import { glossToEnglish } from '../data/vocabulary';
import type { CalibrationConfig, RankedCandidate, RecognitionDecision } from '../types/asl';

export function softmaxTemperature(logits: Float32Array | number[], temperature: number): Float32Array {
  const t = Math.max(temperature, 1e-4);
  const n = logits.length;
  const scaled = new Float32Array(n);
  let maxV = -Infinity;
  for (let i = 0; i < n; i++) {
    const v = logits[i] / t;
    scaled[i] = v;
    if (v > maxV) maxV = v;
  }
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const e = Math.exp(scaled[i] - maxV);
    scaled[i] = e;
    sum += e;
  }
  for (let i = 0; i < n; i++) scaled[i] /= sum;
  return scaled;
}

export function computeNormalizedEntropy(probs: Float32Array): number {
  let ent = 0;
  for (let i = 0; i < probs.length; i++) {
    const p = Math.max(probs[i], 1e-12);
    ent -= p * Math.log(p);
  }
  return ent / Math.log(probs.length);
}

export function evaluateUncertaintyGate(
  logits: Float32Array,
  classNames: string[],
  trackingQuality: number,
  calibration: CalibrationConfig,
  inferenceMs: number,
  source: 'live-webcam' | 'sample-replay',
  topK = 3,
): RecognitionDecision {
  const probs = softmaxTemperature(logits, calibration.temperature);
  const normEntropy = computeNormalizedEntropy(probs);

  const ranked: RankedCandidate[] = Array.from(probs)
    .map((probability, classIndex) => ({
      classIndex,
      gloss: classNames[classIndex] ?? `CLASS_${classIndex}`,
      englishLabel: glossToEnglish(classNames[classIndex] ?? ''),
      probability,
    }))
    .sort((a, b) => b.probability - a.probability);

  const candidates = ranked.slice(0, topK);
  const top1Prob = candidates[0]?.probability ?? 0;
  const top2Prob = candidates[1]?.probability ?? 0;
  const margin = top1Prob - top2Prob;

  const base = {
    id: `dec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestampMs: Date.now(),
    candidates,
    top1Prob,
    margin,
    normEntropy,
    trackingQuality,
    inferenceMs,
    source,
  };

  if (trackingQuality < calibration.min_tracking_quality) {
    return {
      ...base,
      status: 'LOW_TRACKING_QUALITY',
      reason:
        'Hand tracking quality was too low to interpret this sign reliably. Center both hands in good lighting and try again.',
    };
  }

  if (top1Prob < calibration.min_confidence || normEntropy > calibration.max_normalized_entropy) {
    return {
      ...base,
      status: 'UNCERTAIN',
      reason:
        'Recognition confidence was too low—this sign may be unclear or outside the 20-sign vocabulary. Please try again or pick a candidate below.',
    };
  }

  if (margin < calibration.min_margin) {
    return {
      ...base,
      status: 'AMBIGUOUS',
      reason: 'Two or more supported signs had similar scores. Select the intended sign or try again.',
    };
  }

  return {
    ...base,
    status: 'CONFIDENT',
    reason: 'Prediction passed calibrated confidence, entropy, margin, and tracking quality checks.',
  };
}
