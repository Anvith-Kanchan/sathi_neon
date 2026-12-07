import type { TranscriptToken } from '../types/asl';

export interface TranscriptState {
  tokens: TranscriptToken[];
  history: TranscriptToken[][];
}

export type TranscriptAction =
  | { type: 'APPEND'; token: TranscriptToken }
  | { type: 'EDIT'; id: string; gloss: string; englishLabel: string }
  | { type: 'DELETE'; id: string }
  | { type: 'UNDO' }
  | { type: 'CLEAR' };

export const INITIAL_TRANSCRIPT_STATE: TranscriptState = {
  tokens: [],
  history: [],
};

export function transcriptReducer(
  state: TranscriptState,
  action: TranscriptAction,
): TranscriptState {
  switch (action.type) {
    case 'APPEND':
      return {
        tokens: [...state.tokens, action.token],
        history: [...state.history.slice(-24), state.tokens],
      };
    case 'EDIT':
      return {
        tokens: state.tokens.map((t) =>
          t.id === action.id
            ? { ...t, gloss: action.gloss.toUpperCase(), englishLabel: action.englishLabel, source: 'manual-correction' }
            : t,
        ),
        history: [...state.history.slice(-24), state.tokens],
      };
    case 'DELETE':
      return {
        tokens: state.tokens.filter((t) => t.id !== action.id),
        history: [...state.history.slice(-24), state.tokens],
      };
    case 'UNDO': {
      if (state.history.length === 0) return state;
      const previous = state.history[state.history.length - 1];
      return {
        tokens: previous,
        history: state.history.slice(0, -1),
      };
    }
    case 'CLEAR':
      if (state.tokens.length === 0) return state;
      return {
        tokens: [],
        history: [...state.history.slice(-24), state.tokens],
      };
    default:
      return state;
  }
}

export function formatTranscriptExport(tokens: TranscriptToken[], readableText: string): string {
  const lines = [
    'ClearSign Conversation Transcript Export',
    `Exported: ${new Date().toISOString()}`,
    '',
    'Confirmed ASL Gloss Sequence:',
    tokens.map((t) => t.gloss).join(' '),
    '',
    'Readable Text:',
    readableText,
    '',
    'Note: Generated locally on device. ClearSign is an isolated-sign communication assistant.',
  ];
  return lines.join('\n');
}
