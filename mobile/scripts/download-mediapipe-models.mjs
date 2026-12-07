import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const outputDir = path.join(root, 'assets', 'models');

const assets = [
  {
    file: 'pose_landmarker_lite.task',
    url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
    minBytes: 4_000_000,
  },
  {
    file: 'hand_landmarker.task',
    url: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
    minBytes: 3_000_000,
  },
];

async function download(asset) {
  const destination = path.join(outputDir, asset.file);
  const response = await fetch(asset.url, { redirect: 'follow' });
  if (!response.ok) {
    throw new Error(`Unable to download ${asset.file}: HTTP ${response.status} from ${asset.url}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.byteLength < asset.minBytes) {
    throw new Error(`${asset.file} is unexpectedly small (${buffer.byteLength} bytes); refusing to package it.`);
  }
  const sha256 = createHash('sha256').update(buffer).digest('hex');
  await writeFile(destination, buffer);
  return { file: asset.file, url: asset.url, bytes: buffer.byteLength, sha256 };
}

await mkdir(outputDir, { recursive: true });
const results = [];
for (const asset of assets) results.push(await download(asset));

const sourceManifest = JSON.parse(
  await readFile(path.resolve(root, '..', 'models', 'model_manifest.json'), 'utf8'),
);
const weightsPath = path.resolve(root, '..', 'models', 'clearsign_tcn_v1.weights.json');
const weightsBuffer = await readFile(weightsPath);
const weightsJson = JSON.parse(weightsBuffer.toString('utf8'));
const weightsSha256 = createHash('sha256').update(weightsBuffer).digest('hex');
if (weightsJson.architecture !== sourceManifest.model_name ||
    weightsJson.version !== sourceManifest.model_version ||
    weightsJson.input_dim !== 174 ||
    weightsJson.num_classes !== 20 ||
    weightsJson.hidden_dim !== 96) {
  throw new Error('The bundled ClearSign TCN weights do not match the checked-in model manifest.');
}
if (JSON.stringify(sourceManifest.input_shape) !== JSON.stringify([1, 48, 174]) ||
    sourceManifest.classes?.length !== 20 ||
    sourceManifest.parity_check?.passed !== true) {
  throw new Error('ClearSign model manifest failed the mobile packaging contract.');
}
if (sourceManifest.training_provenance !== 'pipeline_verification_weights' ||
    sourceManifest.is_real_world_asl_trained !== false) {
  throw new Error('The expected verification-only model provenance has changed. Review the mobile disclosure before continuing.');
}
const integrity = {
  schema: 1,
  generatedAt: new Date().toISOString(),
  assets: results,
  clearsignModel: {
    weightsFile: 'models/clearsign_tcn_v1.weights.json',
    weightsBytes: weightsBuffer.byteLength,
    weightsSha256,
    modelName: sourceManifest.model_name,
    modelVersion: sourceManifest.model_version,
    inputShape: sourceManifest.input_shape,
    classCount: sourceManifest.num_classes,
    classes: sourceManifest.classes,
    featureSchemaVersion: sourceManifest.feature_schema_version,
    featureSchemaHash: sourceManifest.feature_schema_hash,
    trainingProvenance: sourceManifest.training_provenance,
    isRealWorldAslTrained: sourceManifest.is_real_world_asl_trained,
  },
};
await writeFile(path.join(outputDir, 'SHA256SUMS.json'), JSON.stringify(integrity, null, 2) + '\n');
console.log(JSON.stringify(results, null, 2));
