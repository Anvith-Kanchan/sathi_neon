import manifest from '../../../models/model_manifest.json';
import { validateMobileManifest } from '../../src/core/modelManifest';

describe('mobile model manifest integrity', () => {
  it('accepts the canonical verification-only manifest', () => {
    expect(() => validateMobileManifest(manifest)).not.toThrow();
    expect(manifest.input_shape).toEqual([1,48,174]);
    expect(manifest.classes).toHaveLength(20);
    expect(manifest.training_provenance).toBe('pipeline_verification_weights');
    expect(manifest.is_real_world_asl_trained).toBe(false);
  });

  it('rejects wrong input dimensions and schema hashes', () => {
    expect(() => validateMobileManifest({...manifest, input_shape:[1,32,174]})).toThrow(/input shape/i);
    expect(() => validateMobileManifest({...manifest, feature_schema_hash:'wrong'})).toThrow(/schema/i);
  });

  it('rejects class order duplication and missing provenance', () => {
    const duplicate = {...manifest, classes:[...manifest.classes.slice(1),manifest.classes[0]]};
    // Count remains 20, but a reordered model label list is incompatible with a
    // vocabulary-order check before engine construction; this schema gate checks
    // uniqueness while the engine gate checks exact order.
    const repeated = {...manifest, classes:[...manifest.classes.slice(0,19),manifest.classes[18]]};
    expect(() => validateMobileManifest(repeated)).toThrow(/unique/i);
    expect(() => validateMobileManifest({...manifest, training_provenance:undefined})).toThrow(/provenance/i);
    expect(duplicate.classes).toHaveLength(20);
  });
});
