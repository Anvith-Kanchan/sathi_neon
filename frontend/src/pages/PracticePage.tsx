import React, { useState } from 'react';
import { CORE_VOCABULARY } from '../data/vocabulary';
import type { RecognitionDecision } from '../types/asl';

interface PracticePageProps {
  lastDecision: RecognitionDecision | null;
  onJumpToTranslator: () => void;
}

export const PracticePage: React.FC<PracticePageProps> = ({ lastDecision, onJumpToTranslator }) => {
  const [targetGloss, setTargetGloss] = useState<string>('HELP');
  const target = CORE_VOCABULARY.find((v) => v.gloss === targetGloss) ?? CORE_VOCABULARY[0];

  const topMatch = lastDecision?.candidates[0];
  const matchedTarget =
    lastDecision !== null &&
    lastDecision.status === 'CONFIDENT' &&
    topMatch?.gloss === target.gloss;

  return (
    <div className="translator-grid">
      <section className="panel">
        <h2 className="panel-title">Guided Practice Mode</h2>
        <p style={{ margin: '6px 0 12px', fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
          Select a target sign from the supported 20-sign vocabulary, review its anatomical framing cues, and
          practice in the Live Translator. ClearSign provides transparent model-score feedback rather than
          claiming clinical ASL fluency grading.
        </p>

        <label htmlFor="practice-sign-select" style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>
          Target Sign:
        </label>
        <select
          id="practice-sign-select"
          className="select-field"
          style={{ width: '100%' }}
          value={targetGloss}
          onChange={(e) => setTargetGloss(e.target.value)}
        >
          {CORE_VOCABULARY.map((item) => (
            <option key={item.gloss} value={item.gloss}>
              {item.englishLabel} ({item.gloss}) — {item.handednessType}
            </option>
          ))}
        </select>

        <div
          style={{
            marginTop: '14px',
            padding: '14px',
            background: 'var(--bg-subtle)',
            borderRadius: 'var(--radius-sm)',
          }}
        >
          <div style={{ fontSize: '1.25rem', fontWeight: 800 }}>
            {target.englishLabel} <code>[{target.gloss}]</code>
          </div>
          <p style={{ margin: '8px 0' }}>{target.briefDescription}</p>
          <ul style={{ margin: '8px 0 0', paddingLeft: '18px', fontSize: '0.88rem' }}>
            <li>
              <strong>Handedness:</strong> {target.handednessType}
            </li>
            <li>
              <strong>Primary Location:</strong> {target.primaryLocation}
            </li>
            <li>
              <strong>Motion Type:</strong> {target.motionType}
            </li>
          </ul>
        </div>

        <div className="controls-row">
          <button type="button" className="btn btn-primary" onClick={onJumpToTranslator}>
            Practice in Live Translator
          </button>
        </div>
      </section>

      <section className="panel">
        <h2 className="panel-title">Latest Attempt Feedback</h2>
        {!lastDecision ? (
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem' }}>
            No recognition attempt recorded yet in this session. Perform the target sign (or run a Sample
            Replay) in the Translator tab to see calibrated alignment feedback here.
          </p>
        ) : (
          <div>
            <div className={`status-pill ${matchedTarget ? 'ok' : 'caution'}`} style={{ marginBottom: '10px' }}>
              {matchedTarget
                ? `Matched target: ${target.gloss}`
                : `Latest status: ${lastDecision.status} (Top-1: ${topMatch?.gloss ?? 'none'})`}
            </div>
            <p style={{ fontSize: '0.9rem', margin: '0 0 10px' }}>
              Tracking Quality: <strong>{Math.round(lastDecision.trackingQuality * 100)}%</strong> · Normalized
              Entropy: <strong>{lastDecision.normEntropy.toFixed(2)}</strong>
            </p>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
              TOP-3 PREDICTIONS FOR LAST ATTEMPT
            </div>
            <ul className="candidate-list">
              {lastDecision.candidates.map((c) => (
                <li key={c.gloss} className="candidate-item">
                  <span>
                    <strong>{c.englishLabel}</strong> <code>{c.gloss}</code>
                  </span>
                  <span>{(c.probability * 100).toFixed(1)}%</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
};
