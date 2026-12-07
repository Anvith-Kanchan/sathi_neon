import React, { useRef, useState } from 'react';
import { FingerspellingBuffer } from '../recognition/fingerspellingEngine';

interface FingerspellingPanelProps {
  onCommitWordToTranscript: (word: string) => void;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export const FingerspellingPanel: React.FC<FingerspellingPanelProps> = ({
  onCommitWordToTranscript,
}) => {
  const bufferRef = useRef<FingerspellingBuffer>(new FingerspellingBuffer(650, 1100));
  const [state, setState] = useState(() => bufferRef.current.getState());

  const handleLetter = (letter: string) => {
    setState(bufferRef.current.appendManualLetter(letter));
  };

  const handleBackspace = () => {
    setState(bufferRef.current.backspace());
  };

  const handleCommit = () => {
    const committed = bufferRef.current.commitWord();
    setState(bufferRef.current.getState());
    if (committed) onCommitWordToTranscript(committed);
  };

  return (
    <section className="panel" aria-labelledby="fingerspelling-heading">
      <div className="panel-header">
        <h2 id="fingerspelling-heading" className="panel-title">
          Fingerspelling Mode (Separate from Isolated Word Signs)
        </h2>
        <span className="status-pill">Names &amp; Out-of-Vocabulary Words</span>
      </div>

      <p style={{ margin: '0 0 10px', fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
        Fingerspelling is kept architecturally separate from isolated sign recognition so proper nouns and
        out-of-vocabulary terms do not collide with the 20-sign classifier. Letters J and Z require motion
        trajectories; use the quick letter pad below whenever camera letter classification is unavailable.
      </p>

      <div
        style={{
          padding: '12px',
          background: 'var(--bg-subtle)',
          borderRadius: 'var(--radius-sm)',
          fontFamily: 'var(--font-mono)',
          fontSize: '1.35rem',
          fontWeight: 800,
          minHeight: '52px',
          letterSpacing: '0.12em',
        }}
        aria-live="polite"
      >
        {state.currentWord || <span style={{ color: 'var(--ink-secondary)', fontWeight: 500, fontSize: '0.95rem', letterSpacing: 'normal' }}>Build a spelled word…</span>}
      </div>

      <div className="controls-row">
        <button type="button" className="btn btn-primary" disabled={!state.currentWord} onClick={handleCommit}>
          Add Word to Transcript
        </button>
        <button type="button" className="btn" disabled={!state.currentWord} onClick={handleBackspace}>
          Backspace
        </button>
        <button
          type="button"
          className="btn"
          disabled={!state.currentWord && state.committedWords.length === 0}
          onClick={() => setState(bufferRef.current.clearAll())}
        >
          Clear
        </button>
      </div>

      <div
        style={{
          marginTop: '12px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(42px, 1fr))',
          gap: '6px',
        }}
        role="group"
        aria-label="Fingerspelling letter input pad"
      >
        {ALPHABET.map((ch) => (
          <button
            key={ch}
            type="button"
            className="btn btn-sm"
            style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}
            onClick={() => handleLetter(ch)}
          >
            {ch}
          </button>
        ))}
      </div>
    </section>
  );
};
