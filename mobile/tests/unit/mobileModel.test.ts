import type { ModelManifest } from '../../../frontend/src/types/asl';
import manifest from '../../../models/model_manifest.json';
import {
  createMobileRecognitionEngine,
  isVerificationOnlyModel,
} from '../../src/recognition/mobileModel';
import { SAMPLE_FIXTURES } from '../../src/recognition/sampleFixtures';

describe('mobile ClearSign inference contract', () => {
  it('preserves the committed verification-only model disclosure', () => {
    expect(manifest.input_shape).toEqual([1, 48, 174]);
    expect(manifest.num_classes).toBe(20);
    expect(manifest.classes).toHaveLength(20);
    expect(manifest.training_provenance).toBe('pipeline_verification_weights');
    expect(manifest.is_real_world_asl_trained).toBe(false);
    expect(isVerificationOnlyModel(manifest as unknown as ModelManifest)).toBe(true);
  });

  it('loads the actual committed TCN and predicts a sample fixture without fake sign mappings', () => {
    const engine = createMobileRecognitionEngine();
    const result = engine.predict(SAMPLE_FIXTURES.help.frames, 'sample-replay');
    expect(result.source).toBe('sample-replay');
    expect(result.candidates).toHaveLength(3);
    expect(result.candidates.every((candidate) => manifest.classes.includes(candidate.gloss))).toBe(true);
    expect(result.candidates[0].probability).toBeGreaterThanOrEqual(0);
    expect(result.candidates[0].probability).toBeLessThanOrEqual(1);
  });

  it('runs the OOV fixture through the same uncertainty gate', () => {
    const engine = createMobileRecognitionEngine();
    const result = engine.predict(SAMPLE_FIXTURES.oov.frames, 'sample-replay');
    expect(result.source).toBe('sample-replay');
    expect(['CONFIDENT', 'AMBIGUOUS', 'UNCERTAIN', 'LOW_TRACKING_QUALITY']).toContain(result.status);
  });
});
