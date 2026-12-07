import React, { useEffect, useRef, useState } from 'react';
import { isSpeechInputSupported, SpeechInputController } from '../speech/speechInputController';
import type { PartnerMessage } from '../types/asl';

interface PartnerReplyPanelProps {
  messages: PartnerMessage[];
  onAddMessage: (text: string, inputMethod: 'typed' | 'speech') => void;
  onClearMessages: () => void;
}

export const PartnerReplyPanel: React.FC<PartnerReplyPanelProps> = ({
  messages,
  onAddMessage,
  onClearMessages,
}) => {
  const [draft, setDraft] = useState('');
  const [listening, setListening] = useState(false);
  const [sttNote, setSttNote] = useState('');
  const controllerRef = useRef<SpeechInputController | null>(null);
  const sttSupported = isSpeechInputSupported();

  useEffect(() => {
    controllerRef.current = new SpeechInputController();
    return () => controllerRef.current?.stop();
  }, []);

  const submitTyped = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    onAddMessage(clean, 'typed');
    setDraft('');
  };

  const toggleSpeech = () => {
    if (!controllerRef.current) return;
    if (listening) {
      controllerRef.current.stop();
      setListening(false);
      return;
    }
    setSttNote('');
    const started = controllerRef.current.start(
      (text) => onAddMessage(text, 'speech'),
      () => setListening(false),
      (err) => {
        setListening(false);
        setSttNote(err);
      },
    );
    if (started) setListening(true);
  };

  return (
    <section className="panel" aria-labelledby="partner-heading">
      <div className="panel-header">
        <h2 id="partner-heading" className="panel-title">
          Partner Response (Two-Way Communication)
        </h2>
        {messages.length > 0 && (
          <button type="button" className="btn btn-sm" onClick={onClearMessages}>
            Clear Replies
          </button>
        )}
      </div>

      <form onSubmit={submitTyped} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <label htmlFor="partner-reply-input" className="sr-only">
          Type a response for the signer
        </label>
        <input
          id="partner-reply-input"
          type="text"
          className="input-field"
          style={{ flex: 1, minWidth: '180px' }}
          placeholder="Type a clear reply for the signer (100% local)…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button type="submit" className="btn btn-primary" disabled={!draft.trim()}>
          Display Reply
        </button>
        {sttSupported && (
          <button type="button" className="btn" onClick={toggleSpeech}>
            {listening ? 'Stop Mic' : 'Dictate (Optional)'}
          </button>
        )}
      </form>

      {sttSupported && (
        <p style={{ margin: '6px 0 0', fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
          Privacy note: Typing stays 100% on-device. Optional browser speech dictation may use your browser
          vendor&apos;s speech service.
        </p>
      )}
      {sttNote && (
        <p role="status" style={{ margin: '6px 0 0', fontSize: '0.84rem', color: 'var(--status-caution)' }}>
          {sttNote}
        </p>
      )}

      {messages.length > 0 && (
        <div style={{ marginTop: '12px', display: 'grid', gap: '8px' }} aria-live="polite">
          {messages.slice(-3).map((m) => (
            <div
              key={m.id}
              style={{
                padding: '12px 14px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-subtle)',
                borderLeft: '4px solid var(--accent-primary)',
              }}
            >
              <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{m.text}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                Partner reply ({m.inputMethod}) · {new Date(m.createdAtMs).toLocaleTimeString()}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
