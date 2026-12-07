import React, { useState } from 'react';
import { CORE_VOCABULARY, glossToEnglish } from '../data/vocabulary';
import type { RecognitionDecision } from '../types/asl';

interface CandidatePanelProps {
  decision: RecognitionDecision | null;
  isSigning: boolean;
  onConfirm: (gloss: string, englishLabel: string, confidence?: number, isCorrection?: boolean) => void;
  onDismiss: () => void;
}

export const CandidatePanel: React.FC<CandidatePanelProps> = ({
  decision,
  isSigning,
  onConfirm,
  onDismiss,
}) => {
  const [manualGloss, setManualGloss] = useState<string>(CORE_VOCABULARY[0].gloss);

  if (!decision) {
    return (
      <section className="panel" aria-labelledby="candidate-heading">
        <div className="panel-header">
          <h2 id="candidate-heading" className="panel-title">
            Current Sign Candidate
          </h2>
          <span className={`status-pill ${isSigning ? 'ok' : ''}`}>
            {isSigning ? 'Recording sign window…' : 'Ready for sign'}
          </span>
        </div>
        <p style={{ margin: 0, color: 'var(--ink-secondary)', fontSize: '0.92rem' }}>
          Perform an isolated ASL sign in front of the camera—or run a Sample Replay fixture—to inspect
          calibrated top-3 predictions. Nothing is added to your transcript or spoken aloud until you confirm.
        </p>
      </section>
    );
  }

  const top1 = decision.candidates[0];
  const isConfident = decision.status === 'CONFIDENT';
  const statusLabel: Record<RecognitionDecision['status'], string> = {
    CONFIDENT: 'Confident match — review & confirm',
    AMBIGUOUS: 'Ambiguous — choose intended sign',
    UNCERTAIN: 'Uncertain / possibly outside vocabulary',
    LOW_TRACKING_QUALITY: 'Low tracking quality — abstained',
  };

  return (
    <section className="panel" aria-labelledby="candidate-heading" aria-live="polite">
      <div className="panel-header">
        <h2 id="candidate-heading" className="panel-title">
          Current Sign Candidate
        </h2>
        <span className={`status-pill ${isConfident ? 'ok' : 'caution'}`}>
          {statusLabel[decision.status]}
        </span>
      </div>

      <div className={`candidate-box ${isConfident ? '' : 'uncertain'}`}>
        {isConfident && top1 ? (
          <>
            <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', fontWeight: 600 }}>
              TOP RECOGNIZED SIGN ({decision.source === 'sample-replay' ? 'Sample Replay' : 'Live Webcam'})
            </div>
            <div className="candidate-main-gloss">
              {top1.englishLabel}{' '}
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.95rem', fontWeight: 600 }}>
                [{top1.gloss}]
              </span>
            </div>
            <div style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)' }}>
              Calibrated confidence: <strong>{(top1.probability * 100).toFixed(1)}%</strong> · Margin:{' '}
              <strong>{(decision.margin * 100).toFixed(1)}%</strong> · Inference:{' '}
              <strong>{decision.inferenceMs.toFixed(1)} ms</strong>
            </div>
            <div className="controls-row">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onConfirm(top1.gloss, top1.englishLabel, top1.probability, false)}
              >
                Confirm &amp; Add to Transcript
              </button>
              <button type="button" className="btn" onClick={onDismiss}>
                Try Again / Dismiss
              </button>
            </div>
          </>
        ) : (
          <>
            <div style={{ fontWeight: 700, marginBottom: '4px' }}>Abstained — Confirmation Required</div>
            <p style={{ margin: '0 0 8px', fontSize: '0.9rem' }}>{decision.reason}</p>
            <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
              Top-1 prob: {(decision.top1Prob * 100).toFixed(1)}% · Norm. entropy:{' '}
              {decision.normEntropy.toFixed(2)} · Tracking: {(decision.trackingQuality * 100).toFixed(0)}%
            </div>
            <div className="controls-row">
              <button type="button" className="btn" onClick={onDismiss}>
                Try Again
              </button>
            </div>
          </>
        )}

        <div style={{ marginTop: '12px' }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
            TOP-3 CALIBRATED CANDIDATES
          </div>
          <ul className="candidate-list">
            {decision.candidates.map((cand) => (
              <li key={cand.gloss} className="candidate-item">
                <span>
                  <strong>{cand.englishLabel}</strong>{' '}
                  <code style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}>{cand.gloss}</code>{' '}
                  <span style={{ color: 'var(--ink-secondary)', fontSize: '0.84rem' }}>
                    ({(cand.probability * 100).toFixed(1)}%)
                  </span>
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onConfirm(cand.gloss, cand.englishLabel, cand.probability, !isConfident)}
                >
                  Use
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="controls-row" style={{ marginTop: '12px' }}>
        <label htmlFor="manual-correction-select" style={{ fontSize: '0.85rem', fontWeight: 600 }}>
          Or correct manually:
        </label>
        <select
          id="manual-correction-select"
          className="select-field"
          value={manualGloss}
          onChange={(e) => setManualGloss(e.target.value)}
        >
          {CORE_VOCABULARY.map((item) => (
            <option key={item.gloss} value={item.gloss}>
              {item.englishLabel} ({item.gloss})
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => onConfirm(manualGloss, glossToEnglish(manualGloss), undefined, true)}
        >
          Add Correction
        </button>
      </div>
    </section>
  );
};
