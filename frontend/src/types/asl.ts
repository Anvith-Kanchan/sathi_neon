export type Vec3 = [number, number, number];

export interface FrameLandmarks {
  timestampMs: number;
  leftHand: Vec3[] | null;
  rightHand: Vec3[] | null;
  leftShoulder: Vec3 | null;
  rightShoulder: Vec3 | null;
  nose: Vec3 | null;
  leftScore: number;
  rightScore: number;
}

export type SegmentState = 'IDLE' | 'SIGNING' | 'SEGMENT_READY' | 'TRACKING_LOST' | 'COOLDOWN';

export interface SegmentEvent {
  state: SegmentState;
  trackingQuality: number;
  motionEnergy: number;
  segmentFrames: FrameLandmarks[] | null;
  reason?: string;
}

export type DecisionStatus = 'CONFIDENT' | 'AMBIGUOUS' | 'UNCERTAIN' | 'LOW_TRACKING_QUALITY';

export interface RankedCandidate {
  classIndex: number;
  gloss: string;
  englishLabel: string;
  probability: number;
}

export interface RecognitionDecision {
  id: string;
  timestampMs: number;
  status: DecisionStatus;
  candidates: RankedCandidate[];
  top1Prob: number;
  margin: number;
  normEntropy: number;
  trackingQuality: number;
  inferenceMs: number;
  source: 'live-webcam' | 'sample-replay';
  reason: string;
}

export interface CalibrationConfig {
  temperature: number;
  min_confidence: number;
  max_normalized_entropy: number;
  min_margin: number;
  min_tracking_quality: number;
}

export interface ModelManifest {
  model_name: string;
  model_version: string;
  exported_utc: string;
  training_provenance: string;
  is_real_world_asl_trained: boolean;
  honesty_notice: string;
  feature_schema_version: string;
  feature_schema_hash: string;
  input_shape: [number, number, number];
  num_classes: number;
  classes: string[];
  artifacts: { weights_json: string; onnx: string | null };
  calibration: CalibrationConfig;
  parity_check: { max_abs_diff: number; tolerance: number; passed: boolean };
  evaluation_summary: Record<string, unknown>;
}

export interface SignVocabItem {
  index: number;
  gloss: string;
  englishLabel: string;
  category: string;
  /** 'not-documented' means this repository does not contain a verified hand configuration. */
  handednessType: 'one-handed' | 'two-handed-symmetric' | 'two-handed-asymmetric' | 'not-documented';
  primaryLocation: string;
  motionType: 'dynamic' | 'repeated' | 'directional' | 'not-documented';
  briefDescription: string;
}

export interface TranscriptToken {
  id: string;
  gloss: string;
  englishLabel: string;
  confirmedAtMs: number;
  source: 'recognition' | 'manual-correction' | 'fingerspelling';
  confidence?: number;
}

export interface PartnerMessage {
  id: string;
  text: string;
  createdAtMs: number;
  inputMethod: 'typed' | 'speech';
}

export interface SampleReplayFixture {
  fixture_id: string;
  is_sample_replay_fixture: boolean;
  intended_gloss: string;
  is_oov: boolean;
  description: string;
  frames: FrameLandmarks[];
}

export interface PerformanceMetrics {
  fps: number;
  landmarkMs: number;
  inferenceMs: number;
  trackingQuality: number;
  leftHandDetected: boolean;
  rightHandDetected: boolean;
  poseDetected: boolean;
}
