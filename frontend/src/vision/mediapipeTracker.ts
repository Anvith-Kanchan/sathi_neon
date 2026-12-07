import { FilesetResolver, HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { FrameLandmarks, Vec3 } from '../types/asl';

const DEFAULT_WASM_BASE =
  import.meta.env.VITE_MEDIAPIPE_WASM_BASE ||
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm';
const DEFAULT_HAND_MODEL =
  import.meta.env.VITE_HAND_LANDMARKER_MODEL ||
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const DEFAULT_POSE_MODEL =
  import.meta.env.VITE_POSE_LANDMARKER_MODEL ||
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

export class MediaPipeTracker {
  private handLandmarker: HandLandmarker | null = null;
  private poseLandmarker: PoseLandmarker | null = null;
  private lastTimestampMs = -1;
  private frameCounter = 0;
  private cachedPose: { leftShoulder: Vec3 | null; rightShoulder: Vec3 | null; nose: Vec3 | null } = {
    leftShoulder: null,
    rightShoulder: null,
    nose: null,
  };

  public async initialize(): Promise<void> {
    if (this.handLandmarker && this.poseLandmarker) return;

    const vision = await FilesetResolver.forVisionTasks(DEFAULT_WASM_BASE);
    this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: DEFAULT_HAND_MODEL,
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.45,
      minHandPresenceConfidence: 0.45,
      minTrackingConfidence: 0.45,
    });

    this.poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: DEFAULT_POSE_MODEL,
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: 0.45,
      minPosePresenceConfidence: 0.45,
      minTrackingConfidence: 0.45,
    });
  }

  /**
   * Process unmirrored video frame so anatomical Left/Right handedness matches training data.
   * Pose anchors run every 3rd frame to keep laptop CPU/GPU load low.
   */
  public detect(videoEl: HTMLVideoElement, nowMs: number): FrameLandmarks | null {
    if (!this.handLandmarker || !this.poseLandmarker) return null;
    if (videoEl.readyState < 2 || videoEl.videoWidth === 0) return null;

    const ts = nowMs > this.lastTimestampMs ? nowMs : this.lastTimestampMs + 1;
    this.lastTimestampMs = ts;

    const handResult = this.handLandmarker.detectForVideo(videoEl, ts);

    if (this.frameCounter % 3 === 0) {
      const poseResult = this.poseLandmarker.detectForVideo(videoEl, ts);
      const plm = poseResult.landmarks?.[0];
      if (plm && plm.length > 12) {
        this.cachedPose = {
          nose: [plm[0].x, plm[0].y, plm[0].z],
          leftShoulder: [plm[11].x, plm[11].y, plm[11].z],
          rightShoulder: [plm[12].x, plm[12].y, plm[12].z],
        };
      }
    }
    this.frameCounter += 1;

    let leftHand: Vec3[] | null = null;
    let rightHand: Vec3[] | null = null;
    let leftScore = 0;
    let rightScore = 0;

    if (handResult.landmarks && handResult.handedness) {
      for (let i = 0; i < handResult.landmarks.length; i++) {
        const lm = handResult.landmarks[i];
        const cat = handResult.handedness[i]?.[0];
        if (!cat) continue;
        const label = (cat.categoryName || '').toLowerCase();
        const score = cat.score ?? 0.8;
        const pts: Vec3[] = lm.map((p) => [p.x, p.y, p.z]);

        if (label === 'left' && score >= leftScore) {
          leftHand = pts;
          leftScore = score;
        } else if (label === 'right' && score >= rightScore) {
          rightHand = pts;
          rightScore = score;
        }
      }
    }

    return {
      timestampMs: ts,
      leftHand,
      rightHand,
      leftShoulder: this.cachedPose.leftShoulder,
      rightShoulder: this.cachedPose.rightShoulder,
      nose: this.cachedPose.nose,
      leftScore,
      rightScore,
    };
  }

  public dispose(): void {
    this.handLandmarker?.close();
    this.poseLandmarker?.close();
    this.handLandmarker = null;
    this.poseLandmarker = null;
  }
}
