import * as ort from 'onnxruntime-web';
import type { ModelManifest } from '../types/asl';
import { FEATURE_DIM, SEQUENCE_LENGTH } from '../vision/featureExtractor';
import { PureTsTcnRunner, type TcnWeightsJson } from './tcnInference';

export interface LoadedRecognitionEngine {
  manifest: ModelManifest;
  backend: 'onnxruntime-web-wasm' | 'clearsign-pure-ts-float32';
  predict: (sequenceFeatures: Float32Array) => Promise<{ logits: Float32Array; inferenceMs: number }>;
  dispose: () => void;
}

export async function loadRecognitionEngine(
  manifestUrl = import.meta.env.VITE_MODEL_MANIFEST_URL || '/models/model_manifest.json',
): Promise<LoadedRecognitionEngine> {
  const manifestResp = await fetch(manifestUrl);
  if (!manifestResp.ok) {
    throw new Error(`Failed to fetch model manifest from ${manifestUrl} (${manifestResp.status})`);
  }
  const manifest = (await manifestResp.json()) as ModelManifest;
  const baseDir = manifestUrl.slice(0, manifestUrl.lastIndexOf('/') + 1);

  // Prefer ONNX Runtime Web WASM if an exported .onnx artifact exists in manifest
  if (manifest.artifacts.onnx) {
    try {
      const onnxUrl = `${baseDir}${manifest.artifacts.onnx}`;
      const session = await ort.InferenceSession.create(onnxUrl, {
        executionProviders: ['wasm'],
      });
      return {
        manifest,
        backend: 'onnxruntime-web-wasm',
        predict: async (sequenceFeatures: Float32Array) => {
          const t0 = performance.now();
          const tensor = new ort.Tensor('float32', sequenceFeatures, [1, SEQUENCE_LENGTH, FEATURE_DIM]);
          const outputMap = await session.run({ landmarks: tensor });
          const logits = outputMap.logits.data as Float32Array;
          return { logits: new Float32Array(logits), inferenceMs: performance.now() - t0 };
        },
        dispose: () => {
          void session.release();
        },
      };
    } catch {
      // Fall through gracefully to exact parity Float32 TS runner
    }
  }

  const weightsUrl = `${baseDir}${manifest.artifacts.weights_json}`;
  const weightsResp = await fetch(weightsUrl);
  if (!weightsResp.ok) {
    throw new Error(`Failed to fetch model weights from ${weightsUrl} (${weightsResp.status})`);
  }
  const weightsJson = (await weightsResp.json()) as TcnWeightsJson;
  const runner = new PureTsTcnRunner(weightsJson);

  return {
    manifest,
    backend: 'clearsign-pure-ts-float32',
    predict: async (sequenceFeatures: Float32Array) => {
      const t0 = performance.now();
      const logits = runner.predictLogits(sequenceFeatures, SEQUENCE_LENGTH);
      return { logits, inferenceMs: performance.now() - t0 };
    },
    dispose: () => {
      // No unmanaged native buffers to free
    },
  };
}
