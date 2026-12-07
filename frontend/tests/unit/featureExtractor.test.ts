import { describe, expect, it } from 'vitest';
import { extractSequenceFeatures, FEATURE_DIM, SEQUENCE_LENGTH } from '../../src/vision/featureExtractor';
import type { FrameLandmarks, Vec3 } from '../../src/types/asl';

function makeHand(wx: number, wy: number): Vec3[] {
  return Array.from({ length: 21 }, (_, idx) => [wx + idx * 0.002, wy - idx * 0.004, 0] as Vec3);
}

describe('featureExtractor (174-D parity contract)', () => {
  it('returns exact (48 * 174) Float32Array without NaNs', () => {
    const frames: FrameLandmarks[] = Array.from({ length: 24 }, (_, i) => ({
      timestampMs: i * 40,
      leftHand: makeHand(0.35, 0.55 - i * 0.003),
      rightHand: makeHand(0.65, 0.55 - i * 0.003),
      leftShoulder: [0.35, 0.6, 0],
      rightShoulder: [0.65, 0.6, 0],
      nose: [0.5, 0.36, 0],
      leftScore: 0.9,
      rightScore: 0.92,
    }));

    const out = extractSequenceFeatures(frames, SEQUENCE_LENGTH);
    expect(out.length).toBe(SEQUENCE_LENGTH * FEATURE_DIM);
    for (let i = 0; i < out.length; i++) {
      expect(Number.isFinite(out[i])).toBe(true);
    }
    // Check both-hands mask at dim 173
    expect(out[173]).toBe(1.0);
  });

  it('zeros missing left hand slot while keeping right hand features intact', () => {
    const frames: FrameLandmarks[] = [
      {
        timestampMs: 0,
        leftHand: null,
        rightHand: makeHand(0.6, 0.5),
        leftShoulder: [0.35, 0.6, 0],
        rightShoulder: [0.65, 0.6, 0],
        nose: [0.5, 0.36, 0],
        leftScore: 0,
        rightScore: 0.9,
      },
    ];
    const out = extractSequenceFeatures(frames, SEQUENCE_LENGTH);
    expect(out[69]).toBe(0);
    expect(out[139]).toBe(1);
    expect(out[173]).toBe(0);
  });
});
