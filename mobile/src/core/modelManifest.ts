import type { ModelManifest } from '../../../frontend/src/types/asl';

export const EXPECTED_MODEL_INPUT = [1, 48, 174] as const;
export const EXPECTED_CLASS_COUNT = 20;
export const EXPECTED_FEATURE_SCHEMA = 'clearsign-landmarks-v1.0-174d-48f';
export const EXPECTED_FEATURE_HASH = 'cba92111057baff2';

export function validateMobileManifest(value: unknown): asserts value is ModelManifest {
  if (!value || typeof value !== 'object') {
    throw new Error('Model manifest is missing or malformed.');
  }
  const manifest = value as Partial<ModelManifest>;
  if (manifest.model_name !== 'ClearSignTCN' || !manifest.model_version) {
    throw new Error('Unexpected ClearSign model identity or version.');
  }
  if (JSON.stringify(manifest.input_shape) !== JSON.stringify(EXPECTED_MODEL_INPUT)) {
    throw new Error('Model input shape does not match [1,48,174].');
  }
  if (manifest.num_classes !== EXPECTED_CLASS_COUNT ||
      manifest.classes?.length !== EXPECTED_CLASS_COUNT ||
      new Set(manifest.classes).size !== EXPECTED_CLASS_COUNT) {
    throw new Error('Model must contain exactly 20 unique class labels.');
  }
  if (!manifest.feature_schema_version || !manifest.feature_schema_hash ||
      manifest.feature_schema_version !== EXPECTED_FEATURE_SCHEMA ||
      manifest.feature_schema_hash !== EXPECTED_FEATURE_HASH) {
    throw new Error('Feature schema version/hash does not match the canonical ClearSign 174-D schema.');
  }
  if (!manifest.artifacts?.weights_json) {
    throw new Error('Model weights asset is not declared.');
  }
  if (manifest.parity_check?.passed !== true) {
    throw new Error('The model export parity check is not marked as passed.');
  }
  const calibration = manifest.calibration;
  if (!calibration ||
      !Number.isFinite(calibration.temperature) || calibration.temperature <= 0 ||
      !Number.isFinite(calibration.min_confidence) ||
      !Number.isFinite(calibration.max_normalized_entropy) ||
      !Number.isFinite(calibration.min_margin) ||
      !Number.isFinite(calibration.min_tracking_quality)) {
    throw new Error('Model calibration is missing or invalid.');
  }
  if (typeof manifest.training_provenance !== 'string' ||
      typeof manifest.is_real_world_asl_trained !== 'boolean' ||
      typeof manifest.honesty_notice !== 'string') {
    throw new Error('Model training provenance must be explicitly declared.');
  }
}
