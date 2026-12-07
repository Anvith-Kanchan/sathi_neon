import { glossToEnglish } from '../data/vocabulary';
import type { TranscriptToken } from '../types/asl';

/**
 * Constrained, transparent rule-based phrase view over confirmed ASL glosses.
 * IMPORTANT: Never invents missing words, never calls an LLM to guess intent,
 * and always leaves the raw confirmed gloss sequence visible alongside it.
 */
const CONSTRAINED_PATTERNS: Array<{ glosses: string[]; phrase: string }> = [
  { glosses: ['NEED', 'HELP'], phrase: 'I need help.' },
  { glosses: ['NEED', 'WATER'], phrase: 'I need water.' },
  { glosses: ['NEED', 'DOCTOR'], phrase: 'I need a doctor.' },
  { glosses: ['NEED', 'BATHROOM'], phrase: 'I need the bathroom.' },
  { glosses: ['WANT', 'WATER'], phrase: 'I want water.' },
  { glosses: ['WANT', 'FOOD'], phrase: 'I want food.' },
  { glosses: ['WANT', 'HOME'], phrase: 'I want to go home.' },
  { glosses: ['HELLO', 'HELP', 'PLEASE'], phrase: 'Hello, help please.' },
  { glosses: ['WAIT', 'PLEASE'], phrase: 'Please wait.' },
  { glosses: ['STOP', 'PLEASE'], phrase: 'Please stop.' },
  { glosses: ['MORE', 'WATER', 'PLEASE'], phrase: 'More water, please.' },
  { glosses: ['MORE', 'FOOD', 'PLEASE'], phrase: 'More food, please.' },
];

export interface ComposedPhraseResult {
  rawGlossSequence: string;
  readableText: string;
  usedPatternRule: boolean;
}

export function composeTranscriptMessage(tokens: TranscriptToken[]): ComposedPhraseResult {
  if (tokens.length === 0) {
    return { rawGlossSequence: '', readableText: '', usedPatternRule: false };
  }

  const glosses = tokens.map((t) => t.gloss.toUpperCase());
  const rawGlossSequence = glosses.join(' · ');

  for (const rule of CONSTRAINED_PATTERNS) {
    if (
      rule.glosses.length === glosses.length &&
      rule.glosses.every((g, idx) => g === glosses[idx])
    ) {
      return { rawGlossSequence, readableText: rule.phrase, usedPatternRule: true };
    }
  }

  const words = tokens.map((t) => (t.source === 'fingerspelling' ? t.gloss : glossToEnglish(t.gloss)));
  return {
    rawGlossSequence,
    readableText: words.join(' '),
    usedPatternRule: false,
  };
}
