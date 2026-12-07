import { describe, expect, it } from 'vitest';
import { CORE_VOCABULARY } from '../../src/data/vocabulary';
import { evaluateUncertaintyGate } from '../../src/recognition/uncertaintyGate';

const CLASSES = CORE_VOCABULARY.map((v) => v.gloss);
const CAL = {
  temperature: 1.0,
  min_confidence: 0.6,
  max_normalized_entropy: 0.65,
  min_margin: 0.12,
  min_tracking_quality: 0.55,
};

describe('uncertaintyGate', () => {
  it('accepts confident high-tracking predictions', () => {
    const logits = new Float32Array(20);
    logits[5] = 6.5;
    const dec = evaluateUncertaintyGate(logits, CLASSES, 0.9, CAL, 3.2, 'sample-replay');
    expect(dec.status).toBe('CONFIDENT');
    expect(dec.candidates[0].gloss).toBe('HELP');
  });

  it('abstains when tracking quality is low', () => {
    const logits = new Float32Array(20);
    logits[5] = 6.5;
    const dec = evaluateUncertaintyGate(logits, CLASSES, 0.3, CAL, 3.2, 'live-webcam');
    expect(dec.status).toBe('LOW_TRACKING_QUALITY');
  });

  it('abstains on uniform/OOV logits', () => {
    const logits = new Float32Array(20);
    const dec = evaluateUncertaintyGate(logits, CLASSES, 0.9, CAL, 3.2, 'live-webcam');
    expect(dec.status).toBe('UNCERTAIN');
  });
});
