import type { FrameLandmarks, SegmentEvent, SegmentState, Vec3 } from '../types/asl';

export interface SegmenterConfig {
  startMotionThreshold: number;
  endMotionThreshold: number;
  startConsecutiveFrames: number;
  endConsecutiveFrames: number;
  minSignFrames: number;
  maxSignFrames: number;
  maxTrackingDropFrames: number;
  minTrackingQuality: number;
  cooldownMs: number;
  preRollFrames: number;
}

export const DEFAULT_SEGMENTER_CONFIG: SegmenterConfig = {
  startMotionThreshold: 0.018,
  endMotionThreshold: 0.01,
  startConsecutiveFrames: 3,
  endConsecutiveFrames: 7,
  minSignFrames: 12,
  maxSignFrames: 75,
  maxTrackingDropFrames: 5,
  minTrackingQuality: 0.45,
  cooldownMs: 1100,
  preRollFrames: 4,
};

function dist3(a: Vec3, b: Vec3): number {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  const dz = a[2] - b[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export function computeFrameTrackingQuality(frame: FrameLandmarks): number {
  const scores: number[] = [];
  let edgePenalty = 0;

  const inspect = (hand: Vec3[] | null, score: number) => {
    if (!hand) return;
    const base = score > 0 ? score : 0.85;
    scores.push(Math.min(Math.max(base, 0), 1));
    const clipped = hand.some((pt) => pt[0] < 0.02 || pt[0] > 0.98 || pt[1] < 0.02 || pt[1] > 0.98);
    if (clipped) edgePenalty += 0.15;
  };

  inspect(frame.leftHand, frame.leftScore);
  inspect(frame.rightHand, frame.rightScore);
  if (scores.length === 0) return 0;

  const meanScore = scores.reduce((a, b) => a + b, 0) / scores.length;
  const poseBonus = frame.leftShoulder && frame.rightShoulder ? 0.1 : 0;
  return Math.min(Math.max(meanScore * 0.9 + poseBonus - edgePenalty, 0), 1);
}

export class TemporalSignSegmenter {
  private readonly cfg: SegmenterConfig;
  private state: SegmentState = 'IDLE';
  private prevLeftWrist: Vec3 | null = null;
  private prevRightWrist: Vec3 | null = null;
  private preRoll: FrameLandmarks[] = [];
  private activeFrames: FrameLandmarks[] = [];
  private highMotionStreak = 0;
  private lowMotionStreak = 0;
  private dropStreak = 0;
  private cooldownUntilMs = 0;

  constructor(config: Partial<SegmenterConfig> = {}) {
    this.cfg = { ...DEFAULT_SEGMENTER_CONFIG, ...config };
  }

  public reset(): void {
    this.state = 'IDLE';
    this.prevLeftWrist = null;
    this.prevRightWrist = null;
    this.preRoll = [];
    this.activeFrames = [];
    this.highMotionStreak = 0;
    this.lowMotionStreak = 0;
    this.dropStreak = 0;
    this.cooldownUntilMs = 0;
  }

  private computeMotion(frame: FrameLandmarks): number {
    let maxDelta = 0;
    if (frame.leftHand) {
      const lw = frame.leftHand[0];
      if (this.prevLeftWrist) maxDelta = Math.max(maxDelta, dist3(lw, this.prevLeftWrist));
      this.prevLeftWrist = lw;
    } else {
      this.prevLeftWrist = null;
    }

    if (frame.rightHand) {
      const rw = frame.rightHand[0];
      if (this.prevRightWrist) maxDelta = Math.max(maxDelta, dist3(rw, this.prevRightWrist));
      this.prevRightWrist = rw;
    } else {
      this.prevRightWrist = null;
    }
    return maxDelta;
  }

  public pushFrame(frame: FrameLandmarks): SegmentEvent {
    const quality = computeFrameTrackingQuality(frame);
    const motion = this.computeMotion(frame);
    const hasHand = frame.leftHand !== null || frame.rightHand !== null;

    if (this.state === 'COOLDOWN') {
      if (frame.timestampMs < this.cooldownUntilMs) {
        return { state: 'COOLDOWN', trackingQuality: quality, motionEnergy: motion, segmentFrames: null, reason: 'Cooldown active to prevent duplicates' };
      }
      if (motion < this.cfg.startMotionThreshold || !hasHand) {
        this.state = 'IDLE';
        this.highMotionStreak = 0;
      } else {
        return { state: 'COOLDOWN', trackingQuality: quality, motionEnergy: motion, segmentFrames: null, reason: 'Waiting for gesture release' };
      }
    }

    if (this.state === 'IDLE') {
      this.preRoll.push(frame);
      if (this.preRoll.length > this.cfg.preRollFrames) this.preRoll.shift();

      if (hasHand && quality >= this.cfg.minTrackingQuality && motion >= this.cfg.startMotionThreshold) {
        this.highMotionStreak += 1;
      } else {
        this.highMotionStreak = 0;
      }

      if (this.highMotionStreak >= this.cfg.startConsecutiveFrames) {
        this.state = 'SIGNING';
        this.activeFrames = [...this.preRoll];
        this.lowMotionStreak = 0;
        this.dropStreak = 0;
        return { state: 'SIGNING', trackingQuality: quality, motionEnergy: motion, segmentFrames: null, reason: 'Sign onset detected' };
      }

      return { state: 'IDLE', trackingQuality: quality, motionEnergy: motion, segmentFrames: null };
    }

    if (!hasHand || quality < 0.2) {
      this.dropStreak += 1;
      if (this.dropStreak > this.cfg.maxTrackingDropFrames) {
        if (this.activeFrames.length >= this.cfg.minSignFrames) {
          const seg = [...this.activeFrames];
          this.activeFrames = [];
          this.state = 'COOLDOWN';
          this.cooldownUntilMs = frame.timestampMs + this.cfg.cooldownMs;
          return { state: 'SEGMENT_READY', trackingQuality: quality, motionEnergy: motion, segmentFrames: seg, reason: 'Hand exited after sign' };
        }
        this.activeFrames = [];
        this.state = 'IDLE';
        this.highMotionStreak = 0;
        return { state: 'TRACKING_LOST', trackingQuality: quality, motionEnergy: motion, segmentFrames: null, reason: 'Tracking lost during short gesture' };
      }
    } else {
      this.dropStreak = 0;
      this.activeFrames.push(frame);
    }

    if (motion <= this.cfg.endMotionThreshold) {
      this.lowMotionStreak += 1;
    } else {
      this.lowMotionStreak = 0;
    }

    const reachedEnd = this.lowMotionStreak >= this.cfg.endConsecutiveFrames;
    const reachedMax = this.activeFrames.length >= this.cfg.maxSignFrames;

    if (reachedEnd || reachedMax) {
      const seg = [...this.activeFrames];
      this.activeFrames = [];
      this.highMotionStreak = 0;
      this.lowMotionStreak = 0;

      if (seg.length < this.cfg.minSignFrames) {
        this.state = 'IDLE';
        return { state: 'IDLE', trackingQuality: quality, motionEnergy: motion, segmentFrames: null, reason: 'Ignored transient jitter' };
      }

      this.state = 'COOLDOWN';
      this.cooldownUntilMs = frame.timestampMs + this.cfg.cooldownMs;
      return {
        state: 'SEGMENT_READY',
        trackingQuality: quality,
        motionEnergy: motion,
        segmentFrames: seg,
        reason: reachedMax ? 'Max window reached' : 'Sign completion detected',
      };
    }

    return { state: 'SIGNING', trackingQuality: quality, motionEnergy: motion, segmentFrames: null };
  }
}
