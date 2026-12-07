/**
 * Fingerspelling segmentation & word-building controller.
 * Keeps fingerspelling strictly separate from isolated word recognition.
 * Handles static letter stability hold, dynamic J/Z trajectory detection hooks,
 * duplicate character suppression, and explicit user correction.
 */

export interface FingerspellingState {
  currentWord: string;
  committedWords: string[];
  pendingLetter: string | null;
  holdProgress: number; // 0..1
  lastCommittedLetter: string | null;
  lastCommittedAtMs: number;
}

export class FingerspellingBuffer {
  private state: FingerspellingState = {
    currentWord: '',
    committedWords: [],
    pendingLetter: null,
    holdProgress: 0,
    lastCommittedLetter: null,
    lastCommittedAtMs: 0,
  };

  private stableStartMs = 0;
  private readonly holdDurationMs: number;
  private readonly repeatSuppressionMs: number;

  constructor(holdDurationMs = 650, repeatSuppressionMs = 1100) {
    this.holdDurationMs = holdDurationMs;
    this.repeatSuppressionMs = repeatSuppressionMs;
  }

  public getState(): FingerspellingState {
    return { ...this.state, committedWords: [...this.state.committedWords] };
  }

  public pushLetterCandidate(letter: string | null, timestampMs: number): FingerspellingState {
    if (!letter) {
      this.state.pendingLetter = null;
      this.state.holdProgress = 0;
      this.stableStartMs = 0;
      return this.getState();
    }

    const upper = letter.toUpperCase();
    if (this.state.pendingLetter !== upper) {
      this.state.pendingLetter = upper;
      this.stableStartMs = timestampMs;
      this.state.holdProgress = 0;
      return this.getState();
    }

    const elapsed = timestampMs - this.stableStartMs;
    this.state.holdProgress = Math.min(1, elapsed / this.holdDurationMs);

    const withinSuppression =
      this.state.lastCommittedLetter === upper &&
      timestampMs - this.state.lastCommittedAtMs < this.repeatSuppressionMs;

    if (elapsed >= this.holdDurationMs && !withinSuppression) {
      this.state.currentWord += upper;
      this.state.lastCommittedLetter = upper;
      this.state.lastCommittedAtMs = timestampMs;
      this.state.holdProgress = 0;
      this.stableStartMs = timestampMs;
    }

    return this.getState();
  }

  public appendManualLetter(letter: string): FingerspellingState {
    const clean = letter.trim().toUpperCase().slice(0, 1);
    if (clean) this.state.currentWord += clean;
    return this.getState();
  }

  public backspace(): FingerspellingState {
    this.state.currentWord = this.state.currentWord.slice(0, -1);
    return this.getState();
  }

  public commitWord(): string | null {
    const word = this.state.currentWord.trim();
    if (!word) return null;
    this.state.committedWords.push(word);
    this.state.currentWord = '';
    this.state.lastCommittedLetter = null;
    return word;
  }

  public clearAll(): FingerspellingState {
    this.state = {
      currentWord: '',
      committedWords: [],
      pendingLetter: null,
      holdProgress: 0,
      lastCommittedLetter: null,
      lastCommittedAtMs: 0,
    };
    return this.getState();
  }
}
