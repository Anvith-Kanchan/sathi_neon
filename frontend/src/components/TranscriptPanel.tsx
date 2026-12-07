import React, { useEffect, useState } from 'react';
import { composeTranscriptMessage } from '../transcript/phraseComposer';
import { formatTranscriptExport } from '../transcript/transcriptReducer';
import {
  isSpeechSynthesisSupported,
  listSpeechVoices,
  speakConfirmedText,
  stopSpeaking,
  type VoiceOption,
} from '../speech/ttsController';
import type { TranscriptToken } from '../types/asl';

interface TranscriptPanelProps {
  tokens: TranscriptToken[];
  canUndo: boolean;
  showPhraseView: boolean;
  speechRate: number;
  selectedVoiceURI: string;
  onTogglePhraseView: (enabled: boolean) => void;
  onSpeechRateChange: (rate: number) => void;
  onVoiceChange: (uri: string) => void;
  onDeleteToken: (id: string) => void;
  onUndo: () => void;
  onClear: () => void;
  onOpenPartnerDisplay: (text: string) => void;
}

export const TranscriptPanel: React.FC<TranscriptPanelProps> = ({
  tokens,
  canUndo,
  showPhraseView,
  speechRate,
  selectedVoiceURI,
  onTogglePhraseView,
  onSpeechRateChange,
  onVoiceChange,
  onDeleteToken,
  onUndo,
  onClear,
  onOpenPartnerDisplay,
}) => {
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string>('');

  const composed = composeTranscriptMessage(tokens);
  const speakableText = showPhraseView ? composed.readableText : tokens.map((t) => t.englishLabel).join(' ');

  useEffect(() => {
    const refresh = () => setVoices(listSpeechVoices());
    refresh();
    if (isSpeechSynthesisSupported()) {
      window.speechSynthesis.addEventListener?.('voiceschanged', refresh);
      return () => window.speechSynthesis.removeEventListener?.('voiceschanged', refresh);
    }
    return undefined;
  }, []);

  const handleSpeak = () => {
    setFeedbackMsg('');
    speakConfirmedText(speakableText, {
      rate: speechRate,
      voiceURI: selectedVoiceURI || undefined,
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
      onError: (msg) => {
        setIsSpeaking(false);
        setFeedbackMsg(msg);
      },
    });
  };

  const handleCopy = async () => {
    if (!speakableText) return;
    try {
      await navigator.clipboard.writeText(speakableText);
      setFeedbackMsg('Copied confirmed message to clipboard.');
    } catch {
      setFeedbackMsg('Clipboard permission unavailable in this browser context.');
    }
  };

  const handleExport = () => {
    if (tokens.length === 0) return;
    const text = formatTranscriptExport(tokens, speakableText);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clearsign-transcript-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedbackMsg('Exported transcript locally as .txt.');
  };

  return (
    <section className="panel" aria-labelledby="transcript-heading">
      <div className="panel-header">
        <h2 id="transcript-heading" className="panel-title">
          Confirmed Transcript &amp; Voice Output
        </h2>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem' }}>
          <input
            type="checkbox"
            checked={showPhraseView}
            onChange={(e) => onTogglePhraseView(e.target.checked)}
          />
          Rule-based phrase view
        </label>
      </div>

      <div className="transcript-tokens" aria-label="Confirmed ASL gloss tokens">
        {tokens.length === 0 ? (
          <span style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem' }}>
            No confirmed signs yet. Confirmed signs appear here as editable tokens.
          </span>
        ) : (
          tokens.map((tok) => (
            <span key={tok.id} className="token-chip">
              <span>{tok.gloss}</span>
              <button
                type="button"
                aria-label={`Remove ${tok.gloss}`}
                onClick={() => onDeleteToken(tok.id)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--status-active)',
                  cursor: 'pointer',
                  fontWeight: 800,
                  padding: '0 2px',
                }}
              >
                ×
              </button>
            </span>
          ))
        )}
      </div>

      {tokens.length > 0 && (
        <div className="readable-output" aria-live="polite">
          <div style={{ fontSize: '0.74rem', textTransform: 'uppercase', color: 'var(--ink-secondary)' }}>
            {showPhraseView && composed.usedPatternRule
              ? 'Constrained Phrase View (Raw Glosses Preserved Above)'
              : 'Confirmed Message Text'}
          </div>
          <div>{speakableText}</div>
        </div>
      )}

      <div className="controls-row">
        <button
          type="button"
          className="btn btn-primary"
          disabled={!speakableText || !isSpeechSynthesisSupported()}
          onClick={handleSpeak}
        >
          {isSpeaking ? 'Speaking…' : 'Speak Confirmed Message'}
        </button>
        {isSpeaking && (
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              stopSpeaking();
              setIsSpeaking(false);
            }}
          >
            Stop Voice
          </button>
        )}
        <button
          type="button"
          className="btn"
          disabled={!speakableText}
          onClick={() => onOpenPartnerDisplay(speakableText)}
        >
          Full-Screen Display
        </button>
      </div>

      <div className="controls-row">
        <button type="button" className="btn btn-sm" disabled={!canUndo} onClick={onUndo}>
          Undo
        </button>
        <button type="button" className="btn btn-sm" disabled={tokens.length === 0} onClick={onClear}>
          Clear
        </button>
        <button type="button" className="btn btn-sm" disabled={!speakableText} onClick={handleCopy}>
          Copy Text
        </button>
        <button type="button" className="btn btn-sm" disabled={tokens.length === 0} onClick={handleExport}>
          Export .txt
        </button>
      </div>

      <div className="controls-row" style={{ marginTop: '12px', fontSize: '0.84rem' }}>
        <label htmlFor="tts-rate-slider">
          Voice speed: <strong>{speechRate.toFixed(1)}×</strong>
        </label>
        <input
          id="tts-rate-slider"
          type="range"
          min={0.6}
          max={1.5}
          step={0.1}
          value={speechRate}
          onChange={(e) => onSpeechRateChange(parseFloat(e.target.value))}
        />
        {voices.length > 0 && (
          <select
            aria-label="Speech synthesis voice"
            className="select-field"
            style={{ maxWidth: '210px' }}
            value={selectedVoiceURI}
            onChange={(e) => onVoiceChange(e.target.value)}
          >
            <option value="">Default browser voice</option>
            {voices.slice(0, 20).map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {v.name} ({v.lang})
              </option>
            ))}
          </select>
        )}
      </div>

      {feedbackMsg && (
        <p role="status" style={{ margin: '8px 0 0', fontSize: '0.84rem', color: 'var(--accent-primary)' }}>
          {feedbackMsg}
        </p>
      )}
    </section>
  );
};
