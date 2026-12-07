import type { ModelManifest } from '../../frontend/src/types/asl';

export const EXPECTED_MODEL_INPUT = [1, 48, 174] as const;
export const EXPECTED_CLASS_COUNT = 20;

export function validateMobileManifest(value: unknown): asserts value is ModelManifest {
  if (!value || typeof value !== 'object') throw new Error('Model manifest is missing or malformed.');
  const manifest = value as Partial<ModelManifest>;
  if (manifest.model_name !== 'ClearSignTCN') throw new Error('Unexpected model name.');
  if (JSON.stringify(manifest.input_shape) !== JSON.stringify(EXPECTED_MODEL_INPUT)) {
    throw new Error('Model input shape does not match [1, 48, 174].');
  }
  if (manifest.num_classes !== EXPECTED_CLASS_COUNT || manifest.classes?.length !== EXPECTED_CLASS_COUNT) {
    throw new Error('Model class count must be exactly 20.');
  }
  if (!manifest.feature_schema_version || !manifest.feature_schema_hash) {
    throw new Error('Feature schema metadata is missing.');
  }
  if (!manifest.artifacts?.weights_json) throw new Error('Model weights artifact is not declared.');
  if (manifest.training_provenance === 'pipeline_verification_weights' || manifest.is_real_world_asl_trained === false) {
    // Valid for pipeline demos, but the UI must expose the warning. It is not release-quality ASL recognition.
  }
}
