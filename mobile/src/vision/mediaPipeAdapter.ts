import { Platform } from 'react-native';
import type { FrameLandmarks, Vec3 } from '../../../frontend/src/types/asl';

export interface MediaPipeLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface MediaPipeHandResult {
  landmarks: MediaPipeLandmark[];
  handedness: 'Left' | 'Right' | '';
  score?: number;
}

export interface MediaPipeFrameResult {
  pose: MediaPipeLandmark[];
  hands: MediaPipeHandResult[];
}

export type CameraPosition = 'front' | 'back';

function portraitPoint(point: MediaPipeLandmark): Vec3 {
  // Matches the pinned native plugin's documented raw-sensor transforms:
  // iOS: 90-degree transpose; Android: transpose plus the CameraX Y flip.
  return Platform.OS === 'android'
    ? [point.y, 1 - point.x, point.z]
    : [point.y, point.x, point.z];
}

function anatomicalHandedness(
  label: MediaPipeHandResult['handedness'],
  cameraPosition: CameraPosition,
): 'left' | 'right' | null {
  if (label !== 'Left' && label !== 'Right') return null;
  // The pinned plugin documents the iOS front camera buffer as pre-mirrored.
  // Its left/right labels are inverted relative to the unmirrored web training
  // input; the rear camera and Android buffers are not pre-mirrored.
  const invert = Platform.OS === 'ios' && cameraPosition === 'front';
  const resolved = invert ? (label === 'Left' ? 'Right' : 'Left') : label;
  return resolved === 'Left' ? 'left' : 'right';
}

export function mapMediaPipeFrame(
  result: MediaPipeFrameResult | null | undefined,
  timestamp: number,
  sequence: number,
  cameraPosition: CameraPosition,
): FrameLandmarks & { sequence: number } {
  const empty = (): FrameLandmarks & { sequence: number } => ({
    timestampMs: timestamp,
    leftHand: null,
    rightHand: null,
    leftShoulder: null,
    rightShoulder: null,
    nose: null,
    leftScore: 0,
    rightScore: 0,
    sequence,
  });

  if (!result || !Array.isArray(result.pose) || result.pose.length < 13) return empty();

  // The iOS front-camera image is mirrored by the OS. Swap shoulder anchors
  // at the same time as hand labels so the shared feature extractor always
  // receives anatomical left/right. Preview mirroring is applied separately.
  const iosFront = Platform.OS === 'ios' && cameraPosition === 'front';
  const leftShoulderIndex = iosFront ? 12 : 11;
  const rightShoulderIndex = iosFront ? 11 : 12;
  const frame = empty();
  frame.nose = portraitPoint(result.pose[0]);
  frame.leftShoulder = portraitPoint(result.pose[leftShoulderIndex]);
  frame.rightShoulder = portraitPoint(result.pose[rightShoulderIndex]);

  for (const hand of result.hands ?? []) {
    if (!Array.isArray(hand.landmarks) || hand.landmarks.length !== 21) continue;
    const side = anatomicalHandedness(hand.handedness, cameraPosition);
    // Never assign an unlabelled hand based on array order: MediaPipe may
    // reorder detections from frame to frame and that would corrupt anatomy.
    if (!side) continue;

    const score = Math.min(1, Math.max(0, hand.score ?? 0.8));
    const points = hand.landmarks.map(portraitPoint);
    if (side === 'left' && score >= frame.leftScore) {
      frame.leftHand = points;
      frame.leftScore = score;
    }
    if (side === 'right' && score >= frame.rightScore) {
      frame.rightHand = points;
      frame.rightScore = score;
    }
  }

  return frame;
}

export function normalizeNativeTimestamp(rawTimestamp: number): number {
  // VisionCamera v4 frames expose nanoseconds on Android and milliseconds on iOS.
  return Platform.OS === 'android' ? rawTimestamp / 1_000_000 : rawTimestamp;
}
