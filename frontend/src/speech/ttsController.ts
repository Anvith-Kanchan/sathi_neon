export interface VoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function listSpeechVoices(): VoiceOption[] {
  if (!isSpeechSynthesisSupported()) return [];
  return window.speechSynthesis.getVoices().map((v) => ({
    voiceURI: v.voiceURI,
    name: v.name,
    lang: v.lang,
  }));
}

export function speakConfirmedText(
  text: string,
  options: {
    voiceURI?: string;
    rate?: number;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (msg: string) => void;
  } = {},
): boolean {
  const clean = text.trim();
  if (!clean) return false;
  if (!isSpeechSynthesisSupported()) {
    options.onError?.('Speech synthesis is unavailable in this browser.');
    return false;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(clean);
  utterance.rate = Math.min(Math.max(options.rate ?? 1.0, 0.5), 1.8);

  if (options.voiceURI) {
    const match = window.speechSynthesis.getVoices().find((v) => v.voiceURI === options.voiceURI);
    if (match) utterance.voice = match;
  }

  utterance.onstart = () => options.onStart?.();
  utterance.onend = () => options.onEnd?.();
  utterance.onerror = () => options.onError?.('Unable to speak message using selected browser voice.');

  window.speechSynthesis.speak(utterance);
  return true;
}

export function stopSpeaking(): void {
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
  }
}
