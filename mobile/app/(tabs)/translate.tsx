import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AccessibilityInfo,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as Battery from 'expo-battery';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { FrameLandmarks, TranscriptToken } from '../../../frontend/src/types/asl';
import { TemporalSignSegmenter } from '../../../frontend/src/recognition/temporalSegmenter';
import type { SegmentState } from '../../../frontend/src/types/asl';
import { ClearSignCamera } from '../../src/components/ClearSignCamera';
import { CandidatePanel } from '../../src/components/CandidatePanel';
import { TranscriptSection } from '../../src/components/TranscriptSection';
import { ManualFingerspelling } from '../../src/components/ManualFingerspelling';
import { PartnerReplyPanel } from '../../src/components/PartnerReplyPanel';
import { createMobileRecognitionEngine, isVerificationOnlyModel, type MobileRecognitionEngine } from '../../src/recognition/mobileModel';
import { runSampleFixture, SAMPLE_FIXTURE_LABELS, type SampleFixtureId } from '../../src/recognition/sampleFixtures';
import { useAppSettings } from '../../src/storage/settings';
import { useClearSignSession } from '../../src/session/SessionContext';
import { theme } from '../../src/theme';

const INITIAL_METRICS = {
  fps: 0,
  trackingQuality: 0,
  leftHandDetected: false,
  rightHandDetected: false,
  poseDetected: false,
};

const sampleIds: SampleFixtureId[] = ['help', 'water', 'thankyou', 'oov'];
let mobileEngineCache: MobileRecognitionEngine | null = null;

export default function TranslatorScreen() {
  const router = useRouter();
  const { settings } = useAppSettings();
  const { lastDecision, setLastDecision, transcript, dispatchTranscript } = useClearSignSession();
  const [engine, setEngine] = useState<MobileRecognitionEngine | null>(mobileEngineCache);
  const [engineError, setEngineError] = useState('');
  const [cameraError, setCameraError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraPaused, setCameraPaused] = useState(false);
  const [batteryLow, setBatteryLow] = useState(false);
  const [segmentState, setSegmentState] = useState<SegmentState>('IDLE');
  const [metrics, setMetrics] = useState(INITIAL_METRICS);
  const [showManual, setShowManual] = useState(false);
  const [runningSample, setRunningSample] = useState<SampleFixtureId | null>(null);
  const [sampleMessage, setSampleMessage] = useState('');
    const [inferenceBusy, setInferenceBusy] = useState(false);

  const segmenterRef = useRef(new TemporalSignSegmenter());
  const generationRef = useRef(0);
  const lastSequenceRef = useRef(0);
  const inferenceBusyRef = useRef(false);
  const lastMetricsUpdateRef = useRef(0);
  const lastTimestampRef = useRef(0);
  const cameraActiveRef = useRef(false);
  const notifyCameraActive = useCallback((active: boolean) => {
    cameraActiveRef.current = active;
    setCameraActive(active);
  }, []);
  const lastAnnouncedDecisionRef = useRef<string | null>(null);
  const lowPowerActive = settings.lowPowerMode || batteryLow;

  useEffect(() => {
    if (mobileEngineCache) {
      setEngine(mobileEngineCache);
      return;
    }
    let mounted = true;
    try {
      const loaded = createMobileRecognitionEngine();
      mobileEngineCache = loaded;
      if (mounted) setEngine(loaded);
    } catch (error) {
      if (mounted) setEngineError(error instanceof Error ? error.message : 'The local ClearSign model failed to load.');
    }
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    let mounted = true;
    void Battery.getBatteryLevelAsync().then((level) => {
      if (mounted) setBatteryLow(level >= 0 && level <= 0.2);
    }).catch(() => undefined);
    const subscription = Battery.addBatteryLevelListener(({ batteryLevel }) => {
      setBatteryLow(batteryLevel >= 0 && batteryLevel <= 0.2);
    });
    return () => { mounted = false; subscription.remove(); };
  }, []);

  useEffect(() => {
    cameraActiveRef.current = cameraActive;
    if (cameraActive && settings.keepScreenAwake) {
      void activateKeepAwakeAsync('clearsign-active-translation');
    } else {
      void deactivateKeepAwake('clearsign-active-translation');
    }
    return () => { void deactivateKeepAwake('clearsign-active-translation'); };
  }, [cameraActive, settings.keepScreenAwake]);

  useEffect(() => {
    if (!lastDecision || lastAnnouncedDecisionRef.current === lastDecision.id) return;
    lastAnnouncedDecisionRef.current = lastDecision.id;
    AccessibilityInfo.announceForAccessibility(
      lastDecision.status === 'CONFIDENT'
        ? `Candidate ready: ${lastDecision.candidates[0]?.englishLabel ?? 'supported sign'}. Review and confirm.`
        : `Recognition uncertain. ${lastDecision.reason}`,
    );
  }, [lastDecision?.id]);

  useEffect(() => {
    if (!settings.haptics || !lastDecision) return;
    const kind = lastDecision.status === 'CONFIDENT'
      ? Haptics.NotificationFeedbackType.Success
      : Haptics.NotificationFeedbackType.Warning;
    void Haptics.notificationAsync(kind).catch(() => undefined);
  }, [lastDecision?.id, settings.haptics]);

  const resetRecognition = useCallback((reason: string) => {
    generationRef.current += 1;
    lastSequenceRef.current = 0;
    lastTimestampRef.current = 0;
    inferenceBusyRef.current = false;
    setInferenceBusy(false);
    segmenterRef.current.reset();
    setSegmentState('IDLE');
    setLastDecision(null);
    setMetrics(INITIAL_METRICS);
    if (reason) setSampleMessage(reason === 'new camera session' ? '' : reason);
  }, [setLastDecision]);

  const onNativeFrame = useCallback((frame: FrameLandmarks & { sequence: number }) => {
    if (!cameraActiveRef.current || !engine) return;
    if (frame.sequence <= lastSequenceRef.current) return;
    lastSequenceRef.current = frame.sequence;

    const event = segmenterRef.current.pushFrame(frame);
    const now = Date.now();
    if (now - lastMetricsUpdateRef.current >= 250) {
      const delta = lastTimestampRef.current ? Math.max(1, frame.timestampMs - lastTimestampRef.current) : 40;
      lastTimestampRef.current = frame.timestampMs;
      lastMetricsUpdateRef.current = now;
      setMetrics({
        fps: Math.min(60, 1000 / delta),
        trackingQuality: event.trackingQuality,
        leftHandDetected: Boolean(frame.leftHand),
        rightHandDetected: Boolean(frame.rightHand),
        poseDetected: Boolean(frame.leftShoulder && frame.rightShoulder && frame.nose),
      });
      setSegmentState(event.state);
    }

    if (event.state !== 'SEGMENT_READY' || !event.segmentFrames || inferenceBusyRef.current) return;
    const sessionGeneration = generationRef.current;
    const sequenceAtInference = frame.sequence;
    inferenceBusyRef.current = true;
    setInferenceBusy(true);
    setSegmentState('SEGMENT_READY');

    // Prediction is synchronous in the current pure TS TCN. It executes only
    // after the original segmenter emitted a completed segment, never on every frame.
    try {
      const decision = engine.predict(event.segmentFrames, 'live-webcam');
      if (generationRef.current !== sessionGeneration || sequenceAtInference !== lastSequenceRef.current) return;
      setLastDecision(decision);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    } catch (error) {
      setCameraError(error instanceof Error ? error.message : 'The local model could not process this sign.');
    } finally {
      inferenceBusyRef.current = false;
      setInferenceBusy(false);
    }
  }, [engine, setLastDecision]);

  const handleDecision = useCallback((
    gloss: string,
    englishLabel: string,
    confidence?: number,
    isCorrection = false,
  ) => {
    const token: TranscriptToken = {
      id: `tok_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      gloss,
      englishLabel,
      confirmedAtMs: Date.now(),
      source: isCorrection ? 'manual-correction' : 'recognition',
      confidence: isCorrection ? undefined : confidence,
    };
    dispatchTranscript({ type: 'APPEND', token });
    setLastDecision(null);
    if (settings.haptics) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  }, [dispatchTranscript, setLastDecision, settings.haptics]);

  const commitFingerspelledWord = useCallback((word: string) => {
    dispatchTranscript({
      type: 'APPEND',
      token: {
        id: `fs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        gloss: word.toUpperCase(),
        englishLabel: word,
        confirmedAtMs: Date.now(),
        source: 'fingerspelling',
      },
    });
  }, [dispatchTranscript]);

  const runSample = useCallback(async (id: SampleFixtureId) => {
    if (!engine) return;
    generationRef.current += 1;
    setRunningSample(id);
    setSampleMessage('');
    setCameraError('');
    setLastDecision(null);
    resetRecognition('');
    try {
      const result = await runSampleFixture(id, engine);
      if (cameraActiveRef.current || cameraPaused) throw new Error('Resume or stop the live camera before running sample replay.');
      setLastDecision(result.decision);
      setSampleMessage(`${SAMPLE_FIXTURE_LABELS[id]} sample completed using local ClearSignTCN inference.`);
      setSegmentState('IDLE');
      setMetrics({
        fps: 0,
        trackingQuality: result.decision.trackingQuality,
        leftHandDetected: result.fixture.frames.some((frame) => Boolean(frame.leftHand)),
        rightHandDetected: result.fixture.frames.some((frame) => Boolean(frame.rightHand)),
        poseDetected: result.fixture.frames.some((frame) => Boolean(frame.leftShoulder && frame.rightShoulder)),
      });
    } catch (error) {
      setCameraError(error instanceof Error ? error.message : 'Sample replay failed.');
    } finally {
      setRunningSample(null);
    }
  }, [cameraPaused, engine, resetRecognition, setLastDecision]);

  const onCameraError = useCallback((message: string) => {
    setCameraError(message);
    if (message) {
      generationRef.current += 1;
      segmenterRef.current.reset();
      if (settings.haptics) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
    }
  }, [settings.haptics]);

  const verificationOnly = engine ? isVerificationOnlyModel(engine.manifest) : true;
  const stateLabel = cameraActive
    ? segmentState === 'SIGNING' ? 'SIGNING' : segmentState === 'COOLDOWN' ? 'COOLDOWN' : segmentState
    : cameraPaused ? 'PAUSED' : 'CAMERA OFF';

  return (
    <SafeAreaView style={[styles.safe, settings.highContrast && styles.highContrastPage]} edges={['top','left','right']}>
      <ScrollView style={[styles.page, settings.highContrast && styles.highContrastPage]} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.topBar}>
          <View style={styles.brandGroup}>
            <View style={styles.mark}><Text style={styles.markText}>CS</Text></View>
            <View><Text style={styles.brand}>ClearSign</Text><Text style={styles.brandSub}>LOCAL-FIRST COMMUNICATION</Text></View>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Open settings" onPress={() => router.push('/settings')} style={styles.settingsButton}><Text style={styles.settingsGlyph}>⚙</Text></Pressable>
        </View>

        <View style={styles.headingRow}>
          <View style={{ flex: 1 }}><Text style={styles.pageTitle}>Live translator</Text><Text style={styles.subtitle}>Make a sign, review the candidate, then confirm.</Text></View>
          <View style={[styles.statePill, settings.highContrast && styles.highContrastBorder]}><View style={[styles.stateDot, cameraActive && styles.stateDotActive]} /><Text style={styles.stateText}>{stateLabel}</Text></View>
        </View>

        {batteryLow && cameraActive && !settings.lowPowerMode ? <View style={styles.powerNotice}><Text style={styles.powerNoticeText}>Battery is below 20%. Power-saving frame sampling is enabled; fast hand movements may be missed.</Text></View> : null}
        {verificationOnly ? <View style={styles.warning}>
          <Text style={styles.warningTitle}>Verification model · not ASL validated</Text>
          <Text style={styles.warningBody}>The installed TCN weights are synthetic pipeline-verification weights. Sample replay proves the code path runs; it does not prove real-world ASL recognition accuracy.</Text>
        </View> : null}

        {!engine && !engineError ? <View style={styles.loadingCard}><ActivityIndicator color={theme.colors.teal} /><Text style={styles.loadingText}>Loading local ClearSignTCN weights…</Text></View> : null}
        {engineError ? <View style={styles.errorCard}><Text style={styles.errorTitle}>Model unavailable</Text><Text style={styles.errorText}>{engineError}</Text></View> : null}

        <ClearSignCamera
          showLandmarks={settings.showLandmarks}
          lowPower={lowPowerActive}
          canStart={Boolean(engine)}
          onFrame={onNativeFrame}
          onReset={resetRecognition}
          onError={onCameraError}
          onActiveChange={notifyCameraActive}
          onPausedChange={setCameraPaused}
        />

        <View style={styles.trackingCard}>
          <View style={styles.trackingHead}><Text style={styles.sectionTitle}>TRACKING STATUS</Text><Text style={styles.quality}>{Math.round(metrics.trackingQuality * 100)}% quality</Text></View>
          <View style={styles.visibilityRow}>
            <Visibility label="LEFT HAND" visible={metrics.leftHandDetected} />
            <Visibility label="RIGHT HAND" visible={metrics.rightHandDetected} />
            <Visibility label="POSE" visible={metrics.poseDetected} />
          </View>
          <View style={styles.trackingFooter}>
            <Text style={styles.metric}>FPS {metrics.fps.toFixed(0)}</Text>
            <Text style={styles.metric}>{inferenceBusy ? 'RUNNING INFERENCE' : 'MODEL READY'}</Text>
            <Text style={styles.metric}>{lowPowerActive ? 'LOW POWER' : 'NORMAL'}</Text>
          </View>
          {cameraActive && !metrics.leftHandDetected && !metrics.rightHandDetected
            ? <Text style={styles.guidance}>Keep both hands and upper body in view, with clear lighting and some space around your hands.</Text>
            : null}
        </View>

        {cameraError ? <View style={styles.errorCard}><Text style={styles.errorText}>{cameraError}</Text></View> : null}

        <CandidatePanel
          highContrast={settings.highContrast}
          decision={lastDecision}
          onConfirm={handleDecision}
          onDismiss={() => setLastDecision(null)}
        />

        <View style={styles.sampleCard}>
          <View style={styles.sampleHeader}><Text style={styles.sectionTitle}>TEST THE PIPELINE</Text><Text style={styles.sampleTag}>NO CAMERA REQUIRED</Text></View>
          <Text style={styles.sampleDescription}>Run the original deterministic landmark fixtures through the same feature extractor, TCN and uncertainty gate. These are software fixtures, not real signing videos.</Text>
          <View style={styles.sampleButtons}>
            {sampleIds.map((id) => <Pressable
              key={id}
              accessibilityRole="button"
              disabled={!engine || cameraActive || cameraPaused || Boolean(runningSample)}
              onPress={() => void runSample(id)}
              style={[styles.sampleButton, (!engine || cameraActive || cameraPaused || Boolean(runningSample)) && styles.disabled]}
            >
              <Text style={styles.sampleButtonText}>{runningSample === id ? 'Running…' : SAMPLE_FIXTURE_LABELS[id]}</Text>
            </Pressable>)}
          </View>
          {sampleMessage ? <Text style={styles.sampleMessage}>{sampleMessage}</Text> : null}
        </View>

        <View style={styles.sectionRow}>
          <View style={{ flex: 1 }}><Text style={styles.sectionTitle}>FINGERSPELLING</Text><Text style={styles.subtitle}>Manual A–Z pad, separate from sign recognition.</Text></View>
          <Pressable accessibilityRole="switch" accessibilityState={{ checked: showManual }} onPress={() => setShowManual((v) => !v)}><Text style={styles.toggle}>{showManual ? 'Hide' : 'Open'}</Text></Pressable>
        </View>
        {showManual ? <ManualFingerspelling onCommitWord={commitFingerspelledWord} /> : null}

        <TranscriptSection
          highContrast={settings.highContrast}
          tokens={transcript.tokens}
          canUndo={transcript.history.length > 0}
          speechRate={settings.speechRate}
          speechVoiceIdentifier={settings.speechVoiceIdentifier}
          onDelete={(id) => dispatchTranscript({ type: 'DELETE', id })}
          onEdit={(id, gloss, englishLabel) => dispatchTranscript({ type: 'EDIT', id, gloss, englishLabel })}
          onUndo={() => dispatchTranscript({ type: 'UNDO' })}
          onClear={() => dispatchTranscript({ type: 'CLEAR' })}
        />

        <View style={styles.partnerHeader}><View style={{ flex: 1 }}><Text style={styles.sectionTitle}>TWO-WAY COMMUNICATION</Text><Text style={styles.subtitle}>Type a reply for the signer.</Text></View></View>
        <PartnerReplyPanel highContrast={settings.highContrast} onDisplay={(text) => { router.push({ pathname: '/partner-display', params: { text } }); }} />

        <View style={styles.bottomNote}><Text style={styles.bottomNoteText}>ClearSign supports 20 isolated ASL glosses. It is not a continuous ASL grammar translator or a substitute for a qualified interpreter in high-stakes communication.</Text></View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Visibility({ label, visible }: { label: string; visible: boolean }) {
  return <View style={styles.visibilityItem}><View style={[styles.visibilityDot, visible && styles.visibilityOn]} /><Text style={styles.visibilityLabel}>{label}</Text><Text style={[styles.visibilityValue, visible && styles.visibleText]}>{visible ? 'VISIBLE' : 'NOT SEEN'}</Text></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.background },
  page: { flex: 1, backgroundColor: theme.colors.background },
  content: { padding: 18, paddingBottom: 36, gap: 14 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brandGroup: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mark: { width: 38, height: 38, borderRadius: 12, backgroundColor: theme.colors.ink, alignItems: 'center', justifyContent: 'center' },
  markText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  brand: { color: theme.colors.ink, fontSize: 19, fontWeight: '900' },
  brandSub: { color: theme.colors.muted, fontSize: 8, letterSpacing: 1.1, fontWeight: '800' },
  settingsButton: { width: 40, height: 40, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  settingsGlyph: { color: theme.colors.ink, fontSize: 19 },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pageTitle: { color: theme.colors.ink, fontSize: 27, fontWeight: '900', letterSpacing: -0.6 },
  subtitle: { color: theme.colors.muted, fontSize: 11, lineHeight: 16 },
  statePill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 20, paddingHorizontal: 9, paddingVertical: 7 },
  stateDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#B1BDB8' },
  stateDotActive: { backgroundColor: theme.colors.teal },
  stateText: { color: theme.colors.ink, fontSize: 8, fontWeight: '900' },
  warning: { padding: 13, borderRadius: 12, backgroundColor: '#F7EBD5', borderLeftWidth: 4, borderLeftColor: theme.colors.amber, gap: 4 },
  warningTitle: { color: '#714D13', fontSize: 12, fontWeight: '900' },
  warningBody: { color: '#604C2E', fontSize: 10, lineHeight: 16 },
  loadingCard: { backgroundColor: theme.colors.surface, borderRadius: 12, padding: 12, flexDirection: 'row', gap: 9, alignItems: 'center' },
  loadingText: { color: theme.colors.muted, fontSize: 11 },
  highContrastPage: { backgroundColor: '#FFFFFF' },
  highContrastBorder: { borderColor: '#000000', borderWidth: 2 },
  powerNotice: { backgroundColor: '#F7EBD5', borderRadius: 10, padding: 10 },
  powerNoticeText: { color: '#56380D', fontWeight: '800', fontSize: 10, lineHeight: 15 },
  trackingCard: { backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 14, padding: 13, gap: 10 },
  trackingHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { color: theme.colors.ink, fontSize: 10, fontWeight: '900', letterSpacing: 1.1 },
  quality: { color: theme.colors.teal, fontSize: 11, fontWeight: '900' },
  visibilityRow: { gap: 7 },
  visibilityItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  visibilityDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#B9C3BF' },
  visibilityOn: { backgroundColor: '#2C9678' },
  visibilityLabel: { flex: 1, fontSize: 9, fontWeight: '900', color: theme.colors.muted, letterSpacing: 0.5 },
  visibilityValue: { color: '#929D98', fontSize: 9, fontWeight: '800' },
  visibleText: { color: theme.colors.teal },
  trackingFooter: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: theme.colors.border, paddingTop: 9 },
  metric: { color: theme.colors.muted, fontSize: 8, fontWeight: '900', letterSpacing: 0.4 },
  guidance: { color: '#78581E', backgroundColor: '#F8EFD9', borderRadius: 9, padding: 9, fontSize: 10, lineHeight: 15 },
  errorCard: { backgroundColor: '#FFF0EE', borderWidth: 1, borderColor: '#E7C1BA', borderRadius: 12, padding: 12, gap: 4 },
  errorTitle: { color: theme.colors.danger, fontSize: 12, fontWeight: '900' },
  errorText: { color: '#8D3D35', fontSize: 11, lineHeight: 17 },
  sampleCard: { backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border, padding: 14, borderRadius: 14, gap: 9 },
  sampleHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  sampleTag: { color: theme.colors.teal, fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  sampleDescription: { color: theme.colors.muted, fontSize: 10, lineHeight: 15 },
  sampleButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sampleButton: { paddingHorizontal: 10, paddingVertical: 9, backgroundColor: theme.colors.ink, borderRadius: 9 },
  sampleButtonText: { color: '#FFFFFF', fontSize: 9, fontWeight: '800' },
  sampleMessage: { fontSize: 10, color: theme.colors.tealDark, fontWeight: '700' },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  toggle: { color: theme.colors.teal, fontSize: 11, fontWeight: '900' },
  partnerHeader: { flexDirection: 'row', alignItems: 'center' },
  bottomNote: { paddingHorizontal: 5, paddingTop: 4 },
  bottomNoteText: { fontSize: 9, color: theme.colors.muted, lineHeight: 14, textAlign: 'center' },
  disabled: { opacity: 0.35 },
});
