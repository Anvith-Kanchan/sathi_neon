import React from 'react';
import type { CameraDeviceOption, CameraStatus } from '../camera/webcamController';
import type { PerformanceMetrics, SegmentState } from '../types/asl';

export interface ReplayFixtureOption {
  id: string;
  label: string;
  url: string;
}

export const SAMPLE_REPLAY_OPTIONS: ReplayFixtureOption[] = [
  { id: 'help', label: 'Replay: HELP (2-hand)', url: '/samples/sample_help.json' },
  { id: 'water', label: 'Replay: WATER (1-hand chin)', url: '/samples/sample_water.json' },
  { id: 'thankyou', label: 'Replay: THANKYOU (1-hand)', url: '/samples/sample_thankyou.json' },
  { id: 'oov', label: 'Replay: Unknown Motion (OOV Gate)', url: '/samples/sample_unknown_oov.json' },
];

interface CameraStageProps {
  videoRef: React.RefObject<HTMLVideoElement>;
  canvasRef: React.RefObject<HTMLCanvasElement>;
  cameraStatus: CameraStatus;
  cameraError: string | null;
  devices: CameraDeviceOption[];
  selectedDeviceId: string;
  segmentState: SegmentState;
  showLandmarksOverlay: boolean;
  isReplayingSample: boolean;
  metrics: PerformanceMetrics;
  engineReady: boolean;
  engineBackend: string;
  onStartCamera: () => void;
  onPauseToggle: () => void;
  onStopCamera: () => void;
  onSelectDevice: (deviceId: string) => void;
  onToggleOverlay: (show: boolean) => void;
  onRunSampleReplay: (url: string) => void;
}

export const CameraStage: React.FC<CameraStageProps> = ({
  videoRef,
  canvasRef,
  cameraStatus,
  cameraError,
  devices,
  selectedDeviceId,
  segmentState,
  showLandmarksOverlay,
  isReplayingSample,
  metrics,
  engineReady,
  engineBackend,
  onStartCamera,
  onPauseToggle,
  onStopCamera,
  onSelectDevice,
  onToggleOverlay,
  onRunSampleReplay,
}) => {
  const isLive = cameraStatus === 'active' || cameraStatus === 'paused';

  return (
    <section className="panel" aria-labelledby="camera-stage-heading">
      <div className="panel-header">
        <h2 id="camera-stage-heading" className="panel-title">
          Live Signing Capture (100% On-Device)
        </h2>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <span className={`status-pill ${cameraStatus === 'active' ? 'active' : ''}`}>
            {cameraStatus === 'active'
              ? '● CAMERA ACTIVE (LOCAL)'
              : cameraStatus === 'paused'
                ? 'CAMERA PAUSED'
                : isReplayingSample
                  ? 'SAMPLE REPLAY ACTIVE'
                  : 'CAMERA OFF'}
          </span>
          <span className="status-pill">{segmentState}</span>
        </div>
      </div>

      <div className="camera-stage">
        <video ref={videoRef} className="camera-video" playsInline muted aria-label="Local webcam preview" />
        <canvas
          ref={canvasRef}
          width={640}
          height={480}
          className="camera-canvas"
          style={{ display: showLandmarksOverlay || isReplayingSample ? 'block' : 'none' }}
          aria-hidden="true"
        />

        {!isLive && !isReplayingSample && (
          <div className="camera-placeholder">
            <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>
              Camera is off until you explicitly start it
            </div>
            <p style={{ margin: 0, maxWidth: '420px', fontSize: '0.88rem', opacity: 0.88 }}>
              Raw video frames never leave your browser. All landmark tracking and temporal sign
              classification execute locally.
            </p>
            {cameraError && (
              <p
                role="alert"
                style={{
                  margin: 0,
                  padding: '8px 12px',
                  borderRadius: '6px',
                  background: '#3d1510',
                  color: '#ffd6d1',
                  fontSize: '0.86rem',
                }}
              >
                {cameraError}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="controls-row">
        {!isLive ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={!engineReady || cameraStatus === 'requesting'}
            onClick={onStartCamera}
          >
            {cameraStatus === 'requesting' ? 'Starting Camera…' : 'Start Camera'}
          </button>
        ) : (
          <>
            <button type="button" className="btn" onClick={onPauseToggle}>
              {cameraStatus === 'paused' ? 'Resume Tracking' : 'Pause Tracking'}
            </button>
            <button type="button" className="btn btn-danger" onClick={onStopCamera}>
              Stop Camera
            </button>
          </>
        )}

        {devices.length > 1 && (
          <select
            aria-label="Select webcam device"
            className="select-field"
            value={selectedDeviceId}
            onChange={(e) => onSelectDevice(e.target.value)}
          >
            {devices.map((d) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label}
              </option>
            ))}
          </select>
        )}

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem' }}>
          <input
            type="checkbox"
            checked={showLandmarksOverlay}
            onChange={(e) => onToggleOverlay(e.target.checked)}
          />
          Show hand landmarks
        </label>
      </div>

      <div
        style={{
          marginTop: '12px',
          paddingTop: '10px',
          borderTop: '1px solid var(--border-subtle)',
        }}
      >
        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: '6px' }}>
          NO-WEBCAM VERIFICATION REPLAY (RUNS REAL FEATURE EXTRACTOR + MODEL + GATE):
        </div>
        <div className="controls-row" style={{ marginTop: 0 }}>
          {SAMPLE_REPLAY_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className="btn btn-sm"
              disabled={!engineReady || isReplayingSample}
              onClick={() => onRunSampleReplay(opt.url)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="telemetry-strip" aria-label="Live tracking and inference metrics">
        <div>
          <span className="telemetry-label">Tracking Quality</span>
          <span className="telemetry-value">{Math.round(metrics.trackingQuality * 100)}%</span>
        </div>
        <div>
          <span className="telemetry-label">Hands Visible</span>
          <span className="telemetry-value">
            {metrics.leftHandDetected ? 'L' : '–'} / {metrics.rightHandDetected ? 'R' : '–'}
          </span>
        </div>
        <div>
          <span className="telemetry-label">Pipeline FPS</span>
          <span className="telemetry-value">{metrics.fps.toFixed(0)}</span>
        </div>
        <div>
          <span className="telemetry-label">Inference</span>
          <span className="telemetry-value">{metrics.inferenceMs.toFixed(1)} ms</span>
        </div>
        <div>
          <span className="telemetry-label">Runtime</span>
          <span className="telemetry-value" style={{ fontSize: '0.75rem' }}>
            {engineBackend}
          </span>
        </div>
      </div>
    </section>
  );
};
