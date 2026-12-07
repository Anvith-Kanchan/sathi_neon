import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  Camera,
  VisionCameraProxy,
  useCameraDevice,
  useCameraPermission,
  useFrameProcessor,
} from 'react-native-vision-camera';
import { useRunOnJS } from 'react-native-worklets-core';
import type { FrameLandmarks } from '../../../frontend/src/types/asl';
import {
  mapMediaPipeFrame,
  normalizeNativeTimestamp,
  type CameraPosition,
  type MediaPipeFrameResult,
} from '../vision/mediaPipeAdapter';
import { theme } from '../theme';

const poseLandmarkerPlugin = VisionCameraProxy.initFrameProcessorPlugin('poseLandmarker', {});

interface ClearSignCameraProps {
  showLandmarks: boolean;
  onFrame: (frame: FrameLandmarks & { sequence: number }) => void;
  onReset: (reason: string) => void;
  onError: (message: string) => void;
  lowPower?: boolean;
  canStart?: boolean;
  onActiveChange?: (active: boolean) => void;
  onPausedChange?: (paused: boolean) => void;
}

export function ClearSignCamera({ showLandmarks, onFrame, onReset, onError, lowPower = false, canStart = true, onActiveChange, onPausedChange }: ClearSignCameraProps) {
  const [position, setPosition] = useState<CameraPosition>('front');
  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [permissionRequested, setPermissionRequested] = useState(false);
  const [hasNativePlugin, setHasNativePlugin] = useState(Boolean(poseLandmarkerPlugin));
  const [overlayFrame, setOverlayFrame] = useState<FrameLandmarks | null>(null);
  const { hasPermission, requestPermission } = useCameraPermission();
  const device = useCameraDevice(position);
  const activeRef = useRef(false);
  const positionRef = useRef<CameraPosition>(position);
  const sequenceRef = useRef(0);
  const lastTimestampRef = useRef(0);
  const lastOverlayUpdateRef = useRef(0);
  const restartAfterSwitchRef = useRef(false);
  const frameBucketWidth = Platform.OS === 'android' ? 33_333_333 : 33;

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    positionRef.current = position;
  }, [position]);

  useEffect(() => {
    if (!poseLandmarkerPlugin) {
      setHasNativePlugin(false);
      onError('The native MediaPipe frame processor is not registered. Rebuild the development client after running Expo prebuild.');
    }
  }, [onError]);

  const handleNativeFrame = useCallback((raw: MediaPipeFrameResult | null, rawTimestamp: number) => {
    if (!activeRef.current) return;
    const timestamp = normalizeNativeTimestamp(rawTimestamp);
    const monotonicTimestamp = Math.max(timestamp, lastTimestampRef.current + 1);
    lastTimestampRef.current = monotonicTimestamp;
    sequenceRef.current += 1;

    const mapped = mapMediaPipeFrame(
      raw,
      monotonicTimestamp,
      sequenceRef.current,
      positionRef.current,
    );
    onFrame(mapped);

    const now = Date.now();
    if (showLandmarks && now - lastOverlayUpdateRef.current >= 120) {
      lastOverlayUpdateRef.current = now;
      setOverlayFrame(mapped);
    }
  }, [onFrame, showLandmarks]);

  const onFrameJS = useRunOnJS(handleNativeFrame, [handleNativeFrame]);
  const frameProcessor = useFrameProcessor((frame) => {
    'worklet';
    if (!poseLandmarkerPlugin) return;
    // Explicit low-power mode samples every other camera frame. The UI warns
    // that fast hand motion may be missed; the classifier/FSM semantics are
    // not retuned to hide the reduced temporal resolution.
    if (lowPower && Math.floor(frame.timestamp / frameBucketWidth) % 2 !== 0) return;
    const result = poseLandmarkerPlugin.call(frame) as MediaPipeFrameResult | undefined;
    onFrameJS(result ?? null, frame.timestamp);
  }, [frameBucketWidth, lowPower, onFrameJS]);

  const stop = useCallback((reason = 'camera stopped') => {
    activeRef.current = false;
    setActive(false);
    setPaused(false);
    onPausedChange?.(false);
    onActiveChange?.(false);
    setOverlayFrame(null);
    sequenceRef.current = 0;
    lastTimestampRef.current = 0;
    onReset(reason);
  }, [onActiveChange, onPausedChange, onReset]);

  const start = useCallback(async () => {
    setPermissionRequested(true);
    if (!poseLandmarkerPlugin) {
      onError('The native MediaPipe module is missing. Build a custom development client; Expo Go cannot load this native module.');
      return;
    }
    if (!hasPermission) {
      const granted = await requestPermission();
      if (!granted) {
        onError('Camera permission was not granted. You can still use vocabulary, guided practice and sample replay.');
        return;
      }
    }
    if (!device) {
      onError('No compatible camera is available on this device.');
      return;
    }
    sequenceRef.current = 0;
    lastTimestampRef.current = 0;
    onReset('new camera session');
    activeRef.current = true;
    setActive(true);
    setPaused(false);
    onPausedChange?.(false);
    onActiveChange?.(true);
    onError('');
  }, [device, hasPermission, onActiveChange, onError, onPausedChange, onReset, requestPermission]);

  const pause = useCallback(() => {
    if (!active || paused) return;
    activeRef.current = false;
    setPaused(true);
    setOverlayFrame(null);
    onActiveChange?.(false);
    onPausedChange?.(true);
    onReset('tracking paused');
  }, [active, onActiveChange, onPausedChange, onReset, paused]);

  const resume = useCallback(() => {
    if (!active || !paused || !device) return;
    sequenceRef.current = 0;
    lastTimestampRef.current = 0;
    onReset('tracking resumed');
    activeRef.current = true;
    setPaused(false);
    onPausedChange?.(false);
    onActiveChange?.(true);
    onError('');
  }, [active, device, onActiveChange, onError, onPausedChange, onReset, paused]);

  const switchCamera = useCallback(() => {
    const wasActive = activeRef.current;
    const next = positionRef.current === 'front' ? 'back' : 'front';
    restartAfterSwitchRef.current = wasActive;
    stop('camera switched');
    setPosition(next);
  }, [stop]);

  useEffect(() => {
    if (!restartAfterSwitchRef.current || !device) return;
    restartAfterSwitchRef.current = false;
    void start();
  }, [device, start]);

  useFocusEffect(useCallback(() => {
    return () => stop('translator screen left');
  }, [stop]));

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active' && activeRef.current) {
        stop('app entered background or was interrupted');
      }
    });
    return () => subscription.remove();
  }, [stop]);

  const hasCameraPermission = hasPermission;
  const cameraVisible = active && !paused && hasCameraPermission && Boolean(device) && hasNativePlugin;

  return (
    <View style={styles.container}>
      <View style={styles.preview}>
        {cameraVisible && device ? (
          <>
            <View style={[styles.cameraLayer, position === 'front' && styles.mirroredPreview]}>
              <Camera
                style={StyleSheet.absoluteFill}
                device={device}
                isActive={cameraVisible}
                pixelFormat="rgb"
                frameProcessor={frameProcessor}
                onError={(error) => {
                  stop('camera error');
                  onError(error.message || 'The camera encountered an error.');
                }}
              />
            </View>
            <View pointerEvents="none" style={styles.framingGuide}>
              <View style={styles.guideTopLeft} />
              <View style={styles.guideTopRight} />
              <View style={styles.guideBottomLeft} />
              <View style={styles.guideBottomRight} />
              {showLandmarks && overlayFrame && (
                <View style={StyleSheet.absoluteFill}>
                  {[...(overlayFrame.leftHand ?? []), ...(overlayFrame.rightHand ?? [])].map((point, index) => {
                    const x = position === 'front' ? 1 - point[0] : point[0];
                    return (
                      <View
                        key={index}
                        style={[styles.landmarkDot, { left: `${x * 100}%`, top: `${point[1] * 100}%` }]}
                      />
                    );
                  })}
                </View>
              )}
            </View>
            <View style={styles.liveLabel}><View style={styles.liveDot} /><Text style={styles.liveText}>ON-DEVICE TRACKING</Text></View>
          </>
        ) : (
          <View style={styles.placeholder}>
            <Text style={styles.cameraGlyph}>◉</Text>
            <Text style={styles.placeholderTitle}>{!hasNativePlugin ? 'Native vision module unavailable' : !hasPermission ? 'Camera permission required' : !device ? 'Camera unavailable' : paused ? 'Tracking paused' : 'Camera is off'}</Text>
            <Text style={styles.placeholderText}>
              {permissionRequested && !hasPermission
                ? 'Enable camera access in system settings or continue with sample replay.'
                : paused ? 'Camera capture is paused. Resume when you are ready to sign again.' : 'Live camera access starts only when you press Start. Video frames remain on this device.'}
            </Text>
            {permissionRequested && !hasPermission && (
              <Pressable onPress={() => void Linking.openSettings()} accessibilityRole="button" style={styles.settingsLink}>
                <Text style={styles.settingsLinkText}>Open system settings</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>
      <View style={styles.controls}>
        {!active ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Start live camera translation"
            style={[styles.primaryButton, !canStart && styles.disabledButton]}
            disabled={!canStart}
            onPress={() => void start()}
          >
            <Text style={styles.primaryButtonText}>Start camera</Text>
          </Pressable>
        ) : (
          <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={paused ? 'Resume camera tracking' : 'Pause camera tracking'}
            style={styles.secondaryButton}
            onPress={paused ? resume : pause}
          >
            <Text style={styles.secondaryButtonText}>{paused ? 'Resume tracking' : 'Pause tracking'}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Stop camera and tracking"
            style={styles.stopButton}
            onPress={() => stop()}
          >
            <Text style={styles.stopButtonText}>Stop camera</Text>
          </Pressable>
          </>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Switch to ${position === 'front' ? 'rear' : 'front'} camera`}
          style={styles.secondaryButton}
          onPress={switchCamera}
        >
          <Text style={styles.secondaryButtonText}>{position === 'front' ? 'Use rear camera' : 'Use front camera'}</Text>
        </Pressable>
      </View>
      {lowPower && active ? <Text style={styles.lowPowerText}>Power saver is processing every other camera frame. Fast hand movements may be missed; turn it off for best tracking.</Text> : null}
      <Text style={styles.privacyText}>Camera runs only on this screen while active. Moving away or backgrounding the app stops capture.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  preview: { height: 320, borderRadius: 22, backgroundColor: '#1F2928', overflow: 'hidden', position: 'relative' },
  cameraLayer: { ...StyleSheet.absoluteFillObject },
  mirroredPreview: { transform: [{ scaleX: -1 }] },
  framingGuide: { ...StyleSheet.absoluteFillObject, margin: 26, borderColor: 'rgba(207,236,226,0.6)', borderWidth: 1, borderRadius: 18 },
  guideTopLeft: { position: 'absolute', top: -2, left: -2, width: 30, height: 30, borderTopWidth: 4, borderLeftWidth: 4, borderColor: '#78D5C5', borderTopLeftRadius: 8 },
  guideTopRight: { position: 'absolute', top: -2, right: -2, width: 30, height: 30, borderTopWidth: 4, borderRightWidth: 4, borderColor: '#78D5C5', borderTopRightRadius: 8 },
  guideBottomLeft: { position: 'absolute', bottom: -2, left: -2, width: 30, height: 30, borderBottomWidth: 4, borderLeftWidth: 4, borderColor: '#78D5C5', borderBottomLeftRadius: 8 },
  guideBottomRight: { position: 'absolute', bottom: -2, right: -2, width: 30, height: 30, borderBottomWidth: 4, borderRightWidth: 4, borderColor: '#78D5C5', borderBottomRightRadius: 8 },
  landmarkDot: { position: 'absolute', width: 5, height: 5, marginLeft: -2.5, marginTop: -2.5, borderRadius: 3, backgroundColor: '#73DACA', borderWidth: 1, borderColor: '#153E3A' },
  liveLabel: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 20, backgroundColor: 'rgba(18,30,28,0.82)' },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#59D5B3' },
  liveText: { color: '#E9FFF8', fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  placeholder: { flex: 1, padding: 28, alignItems: 'center', justifyContent: 'center', gap: 10 },
  cameraGlyph: { color: '#8CB8B0', fontSize: 34 },
  placeholderTitle: { color: '#F4F4EE', fontSize: 17, fontWeight: '800', textAlign: 'center' },
  placeholderText: { color: '#B7C7C2', fontSize: 13, lineHeight: 19, textAlign: 'center', maxWidth: 300 },
  settingsLink: { padding: 10 },
  settingsLinkText: { color: '#8CE1D2', fontSize: 13, fontWeight: '800' },
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  primaryButton: { flex: 1, minWidth: 130, backgroundColor: theme.colors.teal, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  primaryButtonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  stopButton: { flex: 1, minWidth: 130, backgroundColor: '#F6E7E4', borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  stopButtonText: { color: '#963E35', fontWeight: '800', fontSize: 14 },
  secondaryButton: { borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 14, alignItems: 'center' },
  secondaryButtonText: { color: theme.colors.ink, fontWeight: '700', fontSize: 12 },
  privacyText: { color: theme.colors.muted, fontSize: 11, lineHeight: 16 },
  disabledButton: { opacity: 0.4 },
  lowPowerText: { color: '#875B18', backgroundColor: '#F7EBD5', borderRadius: 10, padding: 10, fontSize: 11, lineHeight: 16 },
});
