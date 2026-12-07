import manifestJson from '../../../models/model_manifest.json';
import weightsJson from '../../../models/clearsign_tcn_v1.weights.json';
import type {
  FrameLandmarks,
  ModelManifest,
  RecognitionDecision,
} from '../../../frontend/src/types/asl';
import { CORE_VOCABULARY } from '../../../frontend/src/data/vocabulary';
import { PureTsTcnRunner, type TcnWeightsJson } from '../../../frontend/src/recognition/tcnInference';
import { computeFrameTrackingQuality } from '../../../frontend/src/recognition/temporalSegmenter';
import { evaluateUncertaintyGate } from '../../../frontend/src/recognition/uncertaintyGate';
import { extractSequenceFeatures, SEQUENCE_LENGTH } from '../../../frontend/src/vision/featureExtractor';
import { validateMobileManifest } from '../core/modelManifest';
import { sha256 } from 'js-sha256';
import { stableJsonStringify } from '../core/stableJson';
import { EXPECTED_WEIGHTS_CANONICAL_SHA256 } from '../generated/modelIntegrity';

export type RecognitionSource = 'live-webcam' | 'sample-replay';

export interface MobileRecognitionEngine {
  manifest: ModelManifest;
  predict(frames: FrameLandmarks[], source: RecognitionSource): RecognitionDecision;
}

export function createMobileRecognitionEngine(): MobileRecognitionEngine {
  const manifest = manifestJson as unknown as ModelManifest;
  validateMobileManifest(manifest);

  if (CORE_VOCABULARY.length !== manifest.num_classes ||
      CORE_VOCABULARY.some((item, index) => item.gloss !== manifest.classes[index] || item.index !== index)) {
    throw new Error('Vocabulary order does not match the model manifest. Recognition has been disabled.');
  }

  const weights = weightsJson as TcnWeightsJson;
  const actualWeightsDigest = sha256(stableJsonStringify(weightsJson));
  if (actualWeightsDigest !== EXPECTED_WEIGHTS_CANONICAL_SHA256) {
    throw new Error('ClearSign TCN weight integrity check failed. Re-run npm run models:verify and reinstall the app.');
  }
  if (
    weights.architecture !== manifest.model_name ||
    weights.version !== manifest.model_version ||
    weights.input_dim !== 174 ||
    weights.hidden_dim !== 96 ||
    weights.num_classes !== manifest.num_classes ||
    weights.kernel_size !== 5 ||
    JSON.stringify(weights.dilations) !== JSON.stringify([1, 2, 4])
  ) {
    throw new Error('TCN weight architecture, version or dimensions do not match the ClearSign model contract.');
  }
  const runner = new PureTsTcnRunner(weights);

  return {
    manifest,
    predict(frames, source) {
      if (!frames.length) throw new Error('Cannot infer from an empty landmark sequence.');
      const startedAt = Date.now();
      const trackingQuality =
        frames.reduce((sum, frame) => sum + computeFrameTrackingQuality(frame), 0) / frames.length;
      const features = extractSequenceFeatures(frames, SEQUENCE_LENGTH);
      const logits = runner.predictLogits(features, SEQUENCE_LENGTH);
      const inferenceMs = Math.max(0, Date.now() - startedAt);
      return evaluateUncertaintyGate(
        logits,
        manifest.classes,
        trackingQuality,
        manifest.calibration,
        inferenceMs,
        source,
      );
    },
  };
}

export function isVerificationOnlyModel(manifest: ModelManifest): boolean {
  return manifest.training_provenance === 'pipeline_verification_weights' ||
    manifest.is_real_world_asl_trained === false;
}
