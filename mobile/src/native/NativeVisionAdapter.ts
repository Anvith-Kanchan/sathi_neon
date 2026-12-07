import type { FrameLandmarks } from '../../../frontend/src/types/asl';

export type NativeCameraState =
  | 'idle' | 'requesting' | 'ready' | 'streaming' | 'paused'
  | 'permission-denied' | 'unavailable' | 'interrupted' | 'error';

export interface NativeFrameResult {
  /** Monotonic session timestamp in milliseconds. */
  timestampMs: number;
  /** Anatomical (not preview-mirrored) handedness. */
  landmarks: FrameLandmarks;
  /** Frame sequence number for stale/out-of-order rejection. */
  sequence: number;
}

export interface NativeVisionAdapter {
  initialize(): Promise<void>;
  start(onFrame: (frame: NativeFrameResult) => void, onError: (error: Error) => void): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  stop(): Promise<void>;
  dispose(): Promise<void>;
}

/**
 * Contract only: implement with a verified native MediaPipe Tasks integration.
 * Never route HTMLVideoElement frames or browser WASM objects through React Native.
 */
export const FRAME_CONTRACT = {
  hands: 2,
  landmarksPerHand: 21,
  inputShape: [1, 48, 174] as const,
  featureSchema: 'clearsign-landmarks-v1.0-174d-48f'
};
