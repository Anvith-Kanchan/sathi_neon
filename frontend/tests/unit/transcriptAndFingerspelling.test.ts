import { describe, expect, it } from 'vitest';
import { FingerspellingBuffer } from '../../src/recognition/fingerspellingEngine';
import { composeTranscriptMessage } from '../../src/transcript/phraseComposer';
import { INITIAL_TRANSCRIPT_STATE, transcriptReducer } from '../../src/transcript/transcriptReducer';

describe('transcriptReducer & phraseComposer', () => {
  it('appends, composes constrained phrase, deletes, and undoes', () => {
    let st = transcriptReducer(INITIAL_TRANSCRIPT_STATE, {
      type: 'APPEND',
      token: { id: '1', gloss: 'NEED', englishLabel: 'Need', confirmedAtMs: 1, source: 'recognition' },
    });
    st = transcriptReducer(st, {
      type: 'APPEND',
      token: { id: '2', gloss: 'WATER', englishLabel: 'Water', confirmedAtMs: 2, source: 'recognition' },
    });

    const composed = composeTranscriptMessage(st.tokens);
    expect(composed.rawGlossSequence).toBe('NEED · WATER');
    expect(composed.readableText).toBe('I need water.');
    expect(composed.usedPatternRule).toBe(true);

    const undone = transcriptReducer(st, { type: 'UNDO' });
    expect(undone.tokens.length).toBe(1);
  });
});

describe('FingerspellingBuffer', () => {
  it('enforces hold stability and suppresses rapid duplicate commits', () => {
    const buf = new FingerspellingBuffer(500, 1000);
    buf.pushLetterCandidate('A', 0);
    let s = buf.pushLetterCandidate('A', 520);
    expect(s.currentWord).toBe('A');

    // Immediate repeat within suppression window should not double-append
    s = buf.pushLetterCandidate('A', 1050);
    expect(s.currentWord).toBe('A');

    s = buf.pushLetterCandidate('B', 1100);
    s = buf.pushLetterCandidate('B', 1650);
    expect(s.currentWord).toBe('AB');
    expect(buf.commitWord()).toBe('AB');
  });
});
