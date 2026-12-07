/**
 * Optional browser SpeechRecognition helper for the non-signing partner.
 * Always optional—typed input is the default 100% local fallback.
 * Privacy note: Chromium's Web SpeechRecognition may route audio to Google speech servers.
 */

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  const ctor = (w.SpeechRecognition || w.webkitSpeechRecognition) as
    | (new () => BrowserSpeechRecognition)
    | undefined;
  return ctor ?? null;
}

export function isSpeechInputSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export class SpeechInputController {
  private rec: BrowserSpeechRecognition | null = null;

  public start(
    onTranscript: (text: string) => void,
    onEnd: () => void,
    onError: (msg: string) => void,
  ): boolean {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      onError('Browser speech recognition is unavailable. Use typed text entry instead.');
      return false;
    }

    this.stop();
    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (ev) => {
      const lastIdx = ev.results.length - 1;
      const text = ev.results[lastIdx]?.[0]?.transcript?.trim() ?? '';
      if (text) onTranscript(text);
    };
    rec.onerror = (ev) => {
      onError(`Speech recognition error (${ev.error}). You can continue by typing.`);
    };
    rec.onend = () => {
      this.rec = null;
      onEnd();
    };

    try {
      rec.start();
      this.rec = rec;
      return true;
    } catch {
      onError('Could not start microphone speech recognition.');
      return false;
    }
  }

  public stop(): void {
    if (this.rec) {
      try {
        this.rec.stop();
      } catch {
        // Ignore already-stopped errors
      }
      this.rec = null;
    }
  }
}
