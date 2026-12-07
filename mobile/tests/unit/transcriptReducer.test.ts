import {
  INITIAL_TRANSCRIPT_STATE,
  transcriptReducer,
} from '../../../frontend/src/transcript/transcriptReducer';
import { composeTranscriptMessage } from '../../../frontend/src/transcript/phraseComposer';
import { FingerspellingBuffer } from '../../../frontend/src/recognition/fingerspellingEngine';

describe('shared transcript and manual fingerspelling logic in mobile', () => {
  it('preserves the confirmed raw gloss sequence and constrained phrase rule', () => {
    let state = transcriptReducer(INITIAL_TRANSCRIPT_STATE, {
      type: 'APPEND',
      token: { id: '1', gloss: 'NEED', englishLabel: 'Need', confirmedAtMs: 1, source: 'recognition' },
    });
    state = transcriptReducer(state, {
      type: 'APPEND',
      token: { id: '2', gloss: 'WATER', englishLabel: 'Water', confirmedAtMs: 2, source: 'recognition' },
    });
    const message = composeTranscriptMessage(state.tokens);
    expect(message.rawGlossSequence).toBe('NEED · WATER');
    expect(message.readableText).toBe('I need water.');
    expect(message.usedPatternRule).toBe(true);
  });

  it('supports edit, delete and undo through the canonical reducer', () => {
    let state = transcriptReducer(INITIAL_TRANSCRIPT_STATE, {
      type: 'APPEND',
      token: { id: '1', gloss: 'HELLO', englishLabel: 'Hello', confirmedAtMs: 1, source: 'recognition' },
    });
    state = transcriptReducer(state, { type: 'EDIT', id: '1', gloss: 'THANKYOU', englishLabel: 'Thank you' });
    expect(state.tokens[0].source).toBe('manual-correction');
    state = transcriptReducer(state, { type: 'DELETE', id: '1' });
    expect(state.tokens).toHaveLength(0);
    state = transcriptReducer(state, { type: 'UNDO' });
    expect(state.tokens[0].gloss).toBe('THANKYOU');
  });

  it('keeps manual alphabet input separate and builds words', () => {
    const buffer = new FingerspellingBuffer();
    buffer.appendManualLetter('c');
    buffer.appendManualLetter('a');
    buffer.appendManualLetter('t');
    expect(buffer.commitWord()).toBe('CAT');
  });
});
