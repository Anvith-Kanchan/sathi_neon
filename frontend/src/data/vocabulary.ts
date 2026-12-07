import type { SignVocabItem } from '../types/asl';

/**
 * Human-readable labels for the canonical 20 model classes.
 *
 * The source snapshot audited for this branch referenced this module from
 * uncertaintyGate.ts, CandidatePanel.tsx, VocabularyPage.tsx and PracticePage.tsx
 * but did not contain the file. This minimal source repair restores those
 * imports without inventing ASL hand shapes, locations or motion descriptions.
 * Those fields are explicitly marked not-documented until an authoritative,
 * reviewed vocabulary reference is added.
 */
const labels: ReadonlyArray<readonly [string, string]> = [
  ['HELLO', 'Hello'],
  ['THANKYOU', 'Thank you'],
  ['PLEASE', 'Please'],
  ['YES', 'Yes'],
  ['NO', 'No'],
  ['HELP', 'Help'],
  ['WATER', 'Water'],
  ['FOOD', 'Food'],
  ['DOCTOR', 'Doctor'],
  ['BATHROOM', 'Bathroom'],
  ['HOME', 'Home'],
  ['STOP', 'Stop'],
  ['NEED', 'Need'],
  ['WANT', 'Want'],
  ['GOOD', 'Good'],
  ['SORRY', 'Sorry'],
  ['WAIT', 'Wait'],
  ['MORE', 'More'],
  ['PAIN', 'Pain'],
  ['UNDERSTAND', 'Understand'],
];

export const CORE_VOCABULARY: SignVocabItem[] = labels.map(([gloss, englishLabel], index) => ({
  index,
  gloss,
  englishLabel,
  category: 'Core vocabulary',
  handednessType: 'not-documented',
  primaryLocation: 'Not documented in this repository snapshot',
  motionType: 'not-documented',
  briefDescription:
    'This gloss is part of the supported model vocabulary. A verified sign description is not included in the checked-in source.',
}));

const ENGLISH_BY_GLOSS = new Map(labels);

export function glossToEnglish(gloss: string): string {
  const clean = gloss.trim().toUpperCase();
  return ENGLISH_BY_GLOSS.get(clean) ?? clean.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}
