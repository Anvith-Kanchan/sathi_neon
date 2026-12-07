import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const models = path.resolve(root, '..', 'models');
const manifestPath = path.join(models, 'model_manifest.json');
const weightsPath = path.join(models, 'clearsign_tcn_v1.weights.json');

const manifestBuffer = await readFile(manifestPath);
const weightsBuffer = await readFile(weightsPath);
const manifest = JSON.parse(manifestBuffer.toString('utf8'));
const weights = JSON.parse(weightsBuffer.toString('utf8'));
const weightSha256 = createHash('sha256').update(weightsBuffer).digest('hex');

const fail = (message) => { throw new Error(`ClearSign model validation failed: ${message}`); };

if (manifest.model_name !== 'ClearSignTCN' || manifest.model_version !== '1.0.0') fail('unexpected model identity');
if (JSON.stringify(manifest.input_shape) !== JSON.stringify([1, 48, 174])) fail('input must be [1,48,174]');
if (manifest.num_classes !== 20 || !Array.isArray(manifest.classes) || manifest.classes.length !== 20) fail('class count must be 20');
if (new Set(manifest.classes).size !== 20) fail('class labels must be unique');
if (manifest.feature_schema_version !== 'clearsign-landmarks-v1.0-174d-48f') fail('feature schema version mismatch');
if (manifest.feature_schema_hash !== 'cba92111057baff2') fail('feature schema hash mismatch');
if (manifest.parity_check?.passed !== true) fail('export parity check is not passed');
if (weights.architecture !== manifest.model_name || weights.version !== manifest.model_version) fail('weight architecture/version mismatch');
if (weights.input_dim !== 174 || weights.hidden_dim !== 96 || weights.num_classes !== 20) fail('TCN dimensions mismatch');
if (weights.kernel_size !== 5 || JSON.stringify(weights.dilations) !== JSON.stringify([1, 2, 4])) fail('TCN temporal blocks mismatch');
if (manifest.training_provenance !== 'pipeline_verification_weights' || manifest.is_real_world_asl_trained !== false) {
  fail('this branch expects the current verification-only model; review the app disclosure before changing provenance');
}

const classesFromReadme = [
  'HELLO','THANKYOU','PLEASE','YES','NO','HELP','WATER','FOOD','DOCTOR','BATHROOM',
  'HOME','STOP','NEED','WANT','GOOD','SORRY','WAIT','MORE','PAIN','UNDERSTAND',
];
if (JSON.stringify(manifest.classes) !== JSON.stringify(classesFromReadme)) fail('canonical 20-sign class order changed');

console.log(JSON.stringify({
  model: manifest.model_name,
  version: manifest.model_version,
  inputShape: manifest.input_shape,
  classCount: manifest.num_classes,
  featureSchema: manifest.feature_schema_version,
  weightsBytes: (await stat(weightsPath)).size,
  weightsSha256: weightSha256,
  trainingProvenance: manifest.training_provenance,
  realWorldAslTrained: manifest.is_real_world_asl_trained,
}, null, 2));
