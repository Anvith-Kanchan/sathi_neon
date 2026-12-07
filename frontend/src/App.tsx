import React, { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { WebcamController, type CameraDeviceOption, type CameraStatus } from './camera/webcamController';
import { CameraStage } from './components/CameraStage';
import { CandidatePanel } from './components/CandidatePanel';
import { FingerspellingPanel } from './components/FingerspellingPanel';
import { PartnerReplyPanel } from './components/PartnerReplyPanel';
import { TranscriptPanel } from './components/TranscriptPanel';
import { PracticePage } from './pages/PracticePage';
import { PrivacyModelPage } from './pages/PrivacyModelPage';
import { VocabularyPage } from './pages/VocabularyPage';
import { loadRecognitionEngine, type LoadedRecognitionEngine } from './recognition/onnxInference';
import {
  computeFrameTrackingQuality,
  TemporalSignSegmenter,
} from './recognition/temporalSegmenter';
import { evaluateUncertaintyGate } from './recognition/uncertaintyGate';
import {
  DEFAULT_PREFERENCES,
  loadLocalPreferences,
  saveLocalPreferences,
  type UserPreferences,
} from './storage/localPreferences';
import { INITIAL_TRANSCRIPT_STATE, transcriptReducer } from './transcript/transcriptReducer';
import type {
  FrameLandmarks,
  PartnerMessage,
  PerformanceMetrics,
  RecognitionDecision,
  SampleReplayFixture,
  SegmentState,
} from './types/asl';
import { extractSequenceFeatures, SEQUENCE_LENGTH } from './vision/featureExtractor';
import { MediaPipeTracker } from './vision/mediapipeTracker';
import { renderLandmarkOverlay } from './vision/overlayRenderer';

type NavTab = 'translator' | 'vocabulary' | 'practice' | 'privacy';

const INITIAL_METRICS: PerformanceMetrics = {
  fps: 0,
  landmarkMs: 0,
  inferenceMs: 0,
  trackingQuality: 0,
  leftHandDetected: false,
  rightHandDetected: false,
  poseDetected: false,
};

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavTab>('translator');
  const [prefs, setPrefs] = useState<UserPreferences>(() => loadLocalPreferences());
  const [showFingerspelling, setShowFingerspelling] = useState(false);

  const [engine, setEngine] = useState<LoadedRecognitionEngine | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [devices, setDevices] = useState<CameraDeviceOption[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [segmentState, setSegmentState] = useState<SegmentState>('IDLE');
  const [isReplayingSample, setIsReplayingSample] = useState(false);
  const [metrics, setMetrics] = useState<PerformanceMetrics>(INITIAL_METRICS);

  const [pendingDecision, setPendingDecision] = useState<RecognitionDecision | null>(null);
  const [transcriptState, dispatchTranscript] = useReducer(transcriptReducer, INITIAL_TRANSCRIPT_STATE);
  const [partnerMessages, setPartnerMessages] = useState<PartnerMessage[]>([]);
  const [partnerFullScreenText, setPartnerFullScreenText] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const webcamRef = useRef<WebcamController>(new WebcamController());
  const trackerRef = useRef<MediaPipeTracker>(new MediaPipeTracker());
  const segmenterRef = useRef<TemporalSignSegmenter>(new TemporalSignSegmenter());
  const rafRef = useRef<number | null>(null);
  const pausedRef = useRef<boolean>(false);

  // Sync high-contrast attribute and localStorage preferences
  useEffect(() => {
    document.documentElement.setAttribute('data-contrast', prefs.highContrast ? 'high' : 'normal');
    saveLocalPreferences(prefs);
  }, [prefs]);

  // Load model manifest + weights once on mount
  useEffect(() => {
    let active = true;
    loadRecognitionEngine()
      .then((loaded) => {
        if (active) setEngine(loaded);
      })
      .catch((err: unknown) => {
        if (active) setEngineError(err instanceof Error ? err.message : 'Failed to load local ASL model.');
      });

    return () => {
      active = false;
    };
  }, []);

  // Cleanup camera and trackers on unmount
  useEffect(() => {
    const webcam = webcamRef.current;
    const tracker = trackerRef.current;
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      webcam.stop();
      tracker.dispose();
    };
  }, []);

  const runSegmentInference = useCallback(
    async (frames: FrameLandmarks[], source: 'live-webcam' | 'sample-replay') => {
      if (!engine) return;
      const qualities = frames.map((f) => computeFrameTrackingQuality(f));
      const meanQuality =
        qualities.length > 0 ? qualities.reduce((a, b) => a + b, 0) / qualities.length : 0;

      const featureSeq = extractSequenceFeatures(frames, SEQUENCE_LENGTH);
      const { logits, inferenceMs } = await engine.predict(featureSeq);
      const decision = evaluateUncertaintyGate(
        logits,
        engine.manifest.classes,
        meanQuality,
        engine.manifest.calibration,
        inferenceMs,
        source,
      );

      setMetrics((prev) => ({ ...prev, inferenceMs, trackingQuality: meanQuality }));
      setPendingDecision(decision);
    },
    [engine],
  );

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    pausedRef.current = false;
    webcamRef.current.stop(videoRef.current);
    segmenterRef.current.reset();
    setCameraStatus('idle');
    setSegmentState('IDLE');
    if (canvasRef.current) {
      renderLandmarkOverlay(canvasRef.current, null, false);
    }
  }, []);

  const startDetectionLoop = useCallback(() => {
    let lastFrameTs = performance.now();
    let fpsSmooth = 25;

    const tick = (nowMs: number) => {
      if (!webcamRef.current.isActive()) return;
      rafRef.current = requestAnimationFrame(tick);

      if (pausedRef.current) return;
      const videoEl = videoRef.current;
      const canvasEl = canvasRef.current;
      if (!videoEl) return;

      const dt = Math.max(1, nowMs - lastFrameTs);
      lastFrameTs = nowMs;
      fpsSmooth = fpsSmooth * 0.85 + (1000 / dt) * 0.15;

      const t0 = performance.now();
      const frame = trackerRef.current.detect(videoEl, nowMs);
      const landmarkMs = performance.now() - t0;

      if (!frame) return;

      if (canvasEl && prefs.showLandmarksOverlay) {
        renderLandmarkOverlay(canvasEl, frame, false);
      }

      const ev = segmenterRef.current.pushFrame(frame);
      setSegmentState(ev.state);
      setMetrics((prev) => ({
        ...prev,
        fps: fpsSmooth,
        landmarkMs,
        trackingQuality: ev.trackingQuality,
        leftHandDetected: frame.leftHand !== null,
        rightHandDetected: frame.rightHand !== null,
        poseDetected: frame.leftShoulder !== null && frame.rightShoulder !== null,
      }));

      if (ev.state === 'SEGMENT_READY' && ev.segmentFrames) {
        void runSegmentInference(ev.segmentFrames, 'live-webcam');
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [prefs.showLandmarksOverlay, runSegmentInference]);

  const handleStartCamera = async (deviceIdOverride?: string) => {
    if (!videoRef.current) return;
    setCameraError(null);
    setCameraStatus('requesting');

    const res = await webcamRef.current.start(videoRef.current, deviceIdOverride || selectedDeviceId || undefined);
    if (!res.ok) {
      setCameraStatus(res.status);
      setCameraError(res.message);
      return;
    }

    const list = await webcamRef.current.listVideoDevices();
    setDevices(list);
    if (!selectedDeviceId && list.length > 0) setSelectedDeviceId(list[0].deviceId);

    try {
      await trackerRef.current.initialize();
    } catch (err: unknown) {
      setCameraError(
        err instanceof Error
          ? `MediaPipe vision runtime failed to initialize: ${err.message}`
          : 'Unable to initialize MediaPipe hand tracking.',
      );
      stopCamera();
      return;
    }

    pausedRef.current = false;
    segmenterRef.current.reset();
    setCameraStatus('active');
    startDetectionLoop();
  };

  const handlePauseToggle = () => {
    if (cameraStatus === 'active') {
      pausedRef.current = true;
      setCameraStatus('paused');
    } else if (cameraStatus === 'paused') {
      pausedRef.current = false;
      setCameraStatus('active');
    }
  };

  const handleRunSampleReplay = async (url: string) => {
    if (!engine) return;
    stopCamera();
    setIsReplayingSample(true);
    setSegmentState('SIGNING');

    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`Failed to load sample fixture (${resp.status})`);
      const fixture = (await resp.json()) as SampleReplayFixture;

      for (let i = 0; i < fixture.frames.length; i += 2) {
        const fr = fixture.frames[i];
        if (canvasRef.current) renderLandmarkOverlay(canvasRef.current, fr, true);
        setMetrics((prev) => ({
          ...prev,
          fps: 25,
          trackingQuality: computeFrameTrackingQuality(fr),
          leftHandDetected: fr.leftHand !== null,
          rightHandDetected: fr.rightHand !== null,
          poseDetected: fr.leftShoulder !== null && fr.rightShoulder !== null,
        }));
        await new Promise((r) => setTimeout(r, 24));
      }

      setSegmentState('SEGMENT_READY');
      await runSegmentInference(fixture.frames, 'sample-replay');
    } catch (err: unknown) {
      setCameraError(err instanceof Error ? err.message : 'Sample replay failed.');
    } finally {
      setIsReplayingSample(false);
      setSegmentState('IDLE');
    }
  };

  const handleConfirmSign = (
    gloss: string,
    englishLabel: string,
    confidence?: number,
    isCorrection?: boolean,
  ) => {
    dispatchTranscript({
      type: 'APPEND',
      token: {
        id: `tok_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        gloss,
        englishLabel,
        confirmedAtMs: Date.now(),
        source: isCorrection ? 'manual-correction' : 'recognition',
        confidence,
      },
    });
    setPendingDecision(null);
  };

  const handleAddFingerspelledWord = (word: string) => {
    dispatchTranscript({
      type: 'APPEND',
      token: {
        id: `fs_${Date.now()}`,
        gloss: word.toUpperCase(),
        englishLabel: word,
        confirmedAtMs: Date.now(),
        source: 'fingerspelling',
      },
    });
  };

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="top-bar">
        <div className="brand-group">
          <div className="brand-mark" aria-hidden="true">
            CS
          </div>
          <div>
            <h1 className="brand-title">ClearSign</h1>
            <p className="brand-subtitle">Local-First ASL Communication Assistant (v1.0)</p>
          </div>
        </div>

        <nav className="nav-tabs" aria-label="Primary sections">
          {(
            [
              ['translator', 'Live Translator'],
              ['vocabulary', 'Vocabulary (20)'],
              ['practice', 'Practice Mode'],
              ['privacy', 'Privacy & Model'],
            ] as Array<[NavTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className="nav-tab"
              aria-current={activeTab === id ? 'page' : undefined}
              onClick={() => setActiveTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="utility-actions">
          <button
            type="button"
            className="btn btn-sm"
            aria-pressed={prefs.highContrast}
            onClick={() => setPrefs((p) => ({ ...p, highContrast: !p.highContrast }))}
          >
            {prefs.highContrast ? 'Standard Contrast' : 'High Contrast'}
          </button>
        </div>
      </header>

      {engine && !engine.manifest.is_real_world_asl_trained && (
        <div className="honesty-banner" role="note">
          <span>
            <strong>Verification Weights Loaded:</strong> This build includes deterministic pipeline
            verification weights so you can test tracking, segmentation, uncertainty abstention, and voice
            output end-to-end. For real-world ASL accuracy, train on ASL Citizen v1.0 using{' '}
            <code>ml/training/train.py</code>.
          </span>
          <button type="button" className="btn btn-sm" onClick={() => setActiveTab('privacy')}>
            Model Details
          </button>
        </div>
      )}

      {engineError && (
        <div className="honesty-banner" role="alert">
          <span>Model loading error: {engineError}</span>
        </div>
      )}

      <main id="main-content" className="workspace-main">
        {activeTab === 'translator' && (
          <div className="translator-grid">
            <div>
              <CameraStage
                videoRef={videoRef}
                canvasRef={canvasRef}
                cameraStatus={cameraStatus}
                cameraError={cameraError}
                devices={devices}
                selectedDeviceId={selectedDeviceId}
                segmentState={segmentState}
                showLandmarksOverlay={prefs.showLandmarksOverlay}
                isReplayingSample={isReplayingSample}
                metrics={metrics}
                engineReady={engine !== null}
                engineBackend={engine?.backend ?? 'loading…'}
                onStartCamera={() => void handleStartCamera()}
                onPauseToggle={handlePauseToggle}
                onStopCamera={stopCamera}
                onSelectDevice={(id) => {
                  setSelectedDeviceId(id);
                  if (cameraStatus === 'active') void handleStartCamera(id);
                }}
                onToggleOverlay={(show) => setPrefs((p) => ({ ...p, showLandmarksOverlay: show }))}
                onRunSampleReplay={(url) => void handleRunSampleReplay(url)}
              />

              <div style={{ marginTop: '14px' }}>
                <button
                  type="button"
                  className="btn"
                  aria-expanded={showFingerspelling}
                  onClick={() => setShowFingerspelling((v) => !v)}
                >
                  {showFingerspelling ? 'Hide Fingerspelling Panel' : 'Open Fingerspelling Mode (A–Z)'}
                </button>
              </div>

              {showFingerspelling && (
                <div style={{ marginTop: '14px' }}>
                  <FingerspellingPanel onCommitWordToTranscript={handleAddFingerspelledWord} />
                </div>
              )}
            </div>

            <div>
              <CandidatePanel
                decision={pendingDecision}
                isSigning={segmentState === 'SIGNING'}
                onConfirm={handleConfirmSign}
                onDismiss={() => setPendingDecision(null)}
              />

              <TranscriptPanel
                tokens={transcriptState.tokens}
                canUndo={transcriptState.history.length > 0}
                showPhraseView={prefs.showPhraseView}
                speechRate={prefs.speechRate}
                selectedVoiceURI={prefs.selectedVoiceURI}
                onTogglePhraseView={(v) => setPrefs((p) => ({ ...p, showPhraseView: v }))}
                onSpeechRateChange={(rate) => setPrefs((p) => ({ ...p, speechRate: rate }))}
                onVoiceChange={(uri) => setPrefs((p) => ({ ...p, selectedVoiceURI: uri }))}
                onDeleteToken={(id) => dispatchTranscript({ type: 'DELETE', id })}
                onUndo={() => dispatchTranscript({ type: 'UNDO' })}
                onClear={() => dispatchTranscript({ type: 'CLEAR' })}
                onOpenPartnerDisplay={(text) => setPartnerFullScreenText(text)}
              />

              <PartnerReplyPanel
                messages={partnerMessages}
                onAddMessage={(text, inputMethod) =>
                  setPartnerMessages((prev) => [
                    ...prev,
                    { id: `pm_${Date.now()}`, text, createdAtMs: Date.now(), inputMethod },
                  ])
                }
                onClearMessages={() => setPartnerMessages([])}
              />
            </div>
          </div>
        )}

        {activeTab === 'vocabulary' && <VocabularyPage />}

        {activeTab === 'practice' && (
          <PracticePage
            lastDecision={pendingDecision}
            onJumpToTranslator={() => setActiveTab('translator')}
          />
        )}

        {activeTab === 'privacy' && (
          <PrivacyModelPage
            manifest={engine?.manifest ?? null}
            engineBackend={engine?.backend ?? 'loading…'}
            onDataCleared={() => {
              setPrefs({ ...DEFAULT_PREFERENCES });
              dispatchTranscript({ type: 'CLEAR' });
              setPartnerMessages([]);
            }}
          />
        )}
      </main>

      {partnerFullScreenText && (
        <div
          className="partner-display-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Full-screen partner display"
        >
          <div className="partner-display-text">{partnerFullScreenText}</div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setPartnerFullScreenText(null)}
          >
            Close Full-Screen Display
          </button>
        </div>
      )}
    </div>
  );
};
