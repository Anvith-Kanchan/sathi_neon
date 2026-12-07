import React, { useState } from 'react';
import { clearAllLocalData } from '../storage/localPreferences';
import type { ModelManifest } from '../types/asl';

interface PrivacyModelPageProps {
  manifest: ModelManifest | null;
  engineBackend: string;
  onDataCleared: () => void;
}

export const PrivacyModelPage: React.FC<PrivacyModelPageProps> = ({
  manifest,
  engineBackend,
  onDataCleared,
}) => {
  const [clearedMsg, setClearedMsg] = useState('');

  const handleClear = async () => {
    await clearAllLocalData();
    onDataCleared();
    setClearedMsg('All local preferences, session transcripts, and IndexedDB caches have been cleared.');
  };

  return (
    <div className="translator-grid">
      <section className="panel">
        <h2 className="panel-title">Privacy Architecture &amp; Data Controls</h2>
        <ul style={{ paddingLeft: '18px', fontSize: '0.92rem' }}>
          <li>
            <strong>100% On-Device Video Processing:</strong> Webcam frames stay strictly inside browser
            memory. ClearSign makes zero network requests containing camera images, video streams, or landmark
            tensors.
          </li>
          <li>
            <strong>Explicit Camera Control:</strong> The webcam is never activated on page load. You can
            pause or terminate all active MediaStream tracks at any moment.
          </li>
          <li>
            <strong>Explicit Confirmation Before Voice Output:</strong> ClearSign never auto-speaks uncertain
            or unconfirmed sign guesses.
          </li>
          <li>
            <strong>Transparent Optional Speech Input:</strong> Partner typed replies remain 100% local.
            Optional browser SpeechRecognition is only invoked if clicked and may use browser-vendor speech
            servers.
          </li>
        </ul>

        <div className="controls-row">
          <button type="button" className="btn btn-danger" onClick={handleClear}>
            Clear All Local Data &amp; Preferences
          </button>
        </div>
        {clearedMsg && (
          <p role="status" style={{ marginTop: '8px', color: 'var(--status-ok)', fontSize: '0.88rem' }}>
            {clearedMsg}
          </p>
        )}
      </section>

      <section className="panel">
        <h2 className="panel-title">Loaded Model Card &amp; Provenance</h2>
        {!manifest ? (
          <p style={{ color: 'var(--ink-secondary)' }}>Loading model manifest…</p>
        ) : (
          <div style={{ fontSize: '0.9rem', display: 'grid', gap: '8px' }}>
            <div>
              <strong>Model:</strong> {manifest.model_name} v{manifest.model_version} ({engineBackend})
            </div>
            <div>
              <strong>Training Provenance:</strong>{' '}
              <span className={`status-pill ${manifest.is_real_world_asl_trained ? 'ok' : 'caution'}`}>
                {manifest.training_provenance}
              </span>
            </div>
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--status-caution-soft)',
                color: 'var(--status-caution)',
                fontSize: '0.85rem',
              }}
            >
              {manifest.honesty_notice}
            </div>
            <div>
              <strong>Feature Contract:</strong> <code>{manifest.feature_schema_version}</code> (hash:{' '}
              <code>{manifest.feature_schema_hash}</code>)
            </div>
            <div>
              <strong>Input Shape:</strong> <code>{JSON.stringify(manifest.input_shape)}</code> ·{' '}
              <strong>Classes:</strong> {manifest.num_classes}
            </div>
            <div>
              <strong>Calibration Gate:</strong> Temp={manifest.calibration.temperature}, MinConf=
              {manifest.calibration.min_confidence}, MaxNormEntropy=
              {manifest.calibration.max_normalized_entropy}, MinMargin={manifest.calibration.min_margin},
              MinTracking={manifest.calibration.min_tracking_quality}
            </div>
            <div>
              <strong>Export Parity Verification:</strong> Max abs diff ={' '}
              <code>{manifest.parity_check.max_abs_diff}</code> (tolerance{' '}
              <code>{manifest.parity_check.tolerance}</code>) —{' '}
              <strong>{manifest.parity_check.passed ? 'PASSED' : 'FAILED'}</strong>
            </div>
            <div>
              <strong>Important Linguistic Limitation:</strong> ClearSign v1.0 recognizes isolated ASL lexical
              signs only. It does not claim full continuous ASL grammar translation, non-manual facial grammar
              (eyebrow/head-tilt markers), or medical/legal interpreter replacement.
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
