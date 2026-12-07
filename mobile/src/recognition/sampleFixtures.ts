import type { SampleReplayFixture } from '../../../frontend/src/types/asl';
import help from '../../../frontend/public/samples/sample_help.json';
import water from '../../../frontend/public/samples/sample_water.json';
import thankyou from '../../../frontend/public/samples/sample_thankyou.json';
import unknown from '../../../frontend/public/samples/sample_unknown_oov.json';
import type { MobileRecognitionEngine } from './mobileModel';

export type SampleFixtureId = 'help' | 'water' | 'thankyou' | 'oov';

export const SAMPLE_FIXTURES: Record<SampleFixtureId, SampleReplayFixture> = {
  help: help as SampleReplayFixture,
  water: water as SampleReplayFixture,
  thankyou: thankyou as SampleReplayFixture,
  oov: unknown as SampleReplayFixture,
};

export const SAMPLE_FIXTURE_LABELS: Record<SampleFixtureId, string> = {
  help: 'HELP',
  water: 'WATER',
  thankyou: 'THANK YOU',
  oov: 'Unknown motion (OOV)',
};

export async function runSampleFixture(
  id: SampleFixtureId,
  engine: MobileRecognitionEngine,
  onProgress?: (progress: number) => void,
) {
  const fixture = SAMPLE_FIXTURES[id];
  if (!fixture.is_sample_replay_fixture || !Array.isArray(fixture.frames) || fixture.frames.length === 0) {
    throw new Error(`The ${id} sample replay fixture is missing or invalid.`);
  }

  // Match the web sample-replay contract: show a light progress indicator,
  // then infer from the complete deterministic fixture with the real TCN.
  for (let index = 0; index < fixture.frames.length; index += 2) {
    onProgress?.(Math.min(0.95, (index + 1) / fixture.frames.length));
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  const decision = engine.predict(fixture.frames, 'sample-replay');
  onProgress?.(1);
  return { decision, fixture };
}
