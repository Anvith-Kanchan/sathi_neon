import { Platform } from 'react-native';
import { mapMediaPipeFrame, normalizeNativeTimestamp } from '../../src/vision/mediaPipeAdapter';

const pose = Array.from({ length: 33 }, (_, index) => ({
  x: index / 100,
  y: (index + 1) / 100,
  z: index / 1000,
  visibility: 0.95,
}));
const hand = (offset: number) => Array.from({ length: 21 }, (_, index) => ({
  x: 0.2 + offset + index / 1000,
  y: 0.4 + index / 1000,
  z: index / 10000,
}));

describe('native MediaPipe landmark adapter', () => {
  it('maps 33 pose anchors and two anatomical hands into FrameLandmarks', () => {
    const leftLabel = Platform.OS === 'ios' ? 'Right' : 'Left';
    const rightLabel = Platform.OS === 'ios' ? 'Left' : 'Right';
    const result = mapMediaPipeFrame({
      pose,
      hands: [
        { landmarks: hand(0), handedness: leftLabel, score: 0.91 },
        { landmarks: hand(0.3), handedness: rightLabel, score: 0.88 },
      ],
    }, 1234, 7, 'front');

    expect(result.sequence).toBe(7);
    expect(result.timestampMs).toBe(1234);
    expect(result.leftHand).toHaveLength(21);
    expect(result.rightHand).toHaveLength(21);
    expect(result.leftScore).toBeCloseTo(0.91);
    expect(result.rightScore).toBeCloseTo(0.88);
    expect(result.nose).not.toBeNull();
    expect(result.leftShoulder).not.toBeNull();
    expect(result.rightShoulder).not.toBeNull();
  });

  it('does not guess handedness when MediaPipe omits the label', () => {
    const result = mapMediaPipeFrame({
      pose,
      hands: [{ landmarks: hand(0), handedness: '', score: 0.99 }],
    }, 100, 1, 'front');
    expect(result.leftHand).toBeNull();
    expect(result.rightHand).toBeNull();
  });

  it('rejects malformed pose and hand landmark shapes', () => {
    const result = mapMediaPipeFrame({
      pose: pose.slice(0, 3),
      hands: [{ landmarks: hand(0).slice(0, 20), handedness: 'Left', score: 0.8 }],
    }, 200, 2, 'front');
    expect(result.nose).toBeNull();
    expect(result.leftHand).toBeNull();
    expect(result.rightHand).toBeNull();
  });

  it('converts CameraX nanoseconds to milliseconds only on Android', () => {
    const converted = normalizeNativeTimestamp(120_000_000);
    expect(converted).toBe(Platform.OS === 'android' ? 120 : 120_000_000);
  });
});
