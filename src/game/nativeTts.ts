/**
 * Native Android TextToSpeech & SpeechRecognizer bridge helper for Capacitor APKs.
 *
 * Android WebView does NOT provide `window.speechSynthesis` or reliable Web Speech API.
 * When running inside the APK patched with `scripts/patch-android-audio.mjs`:
 * - `window.AndroidTTS` speaks Bengali loudly & clearly through the phone's loudspeaker
 *   (`STREAM_MUSIC` + AudioFocus + Google Speech Services `bn-BD` / `bn-IN` voice selection).
 * - `window.AndroidSpeech` recognizes ANY Bengali sentence spoken by the child via Android's
 *   built-in `SpeechRecognizer` with zero login or backend server required!
 */

interface AndroidTtsBridge {
  speak: (text: string, utteranceId: string, pitch: number, rate: number) => boolean;
  stop: () => void;
  isReady: () => boolean;
  isBengaliAvailable?: () => boolean;
}

interface AndroidSpeechBridge {
  isAvailable: () => boolean;
  startListening: (lang: string) => boolean;
  stopListening: () => void;
}

declare global {
  interface Window {
    AndroidTTS?: AndroidTtsBridge;
    AndroidSpeech?: AndroidSpeechBridge;
    __onAndroidTtsDone?: (utteranceId: string) => void;
    __onAndroidSpeechReady?: () => void;
    __onAndroidSpeechResult?: (text: string) => void;
    __onAndroidSpeechError?: (code: number) => void;
  }
}

const pendingCallbacks = new Map<string, () => void>();
let ttsListenerInstalled = false;
let nextUtteranceId = 1;

function ensureTtsCallback(): void {
  if (ttsListenerInstalled || typeof window === 'undefined') return;
  ttsListenerInstalled = true;
  window.__onAndroidTtsDone = (utteranceId: string) => {
    const cb = pendingCallbacks.get(utteranceId);
    if (cb) {
      pendingCallbacks.delete(utteranceId);
      cb();
    }
  };
}

export function hasAndroidTts(): boolean {
  return typeof window !== 'undefined' && typeof window.AndroidTTS?.speak === 'function';
}

export function isAndroidTtsReady(): boolean {
  if (!hasAndroidTts()) return false;
  if (typeof window.AndroidTTS?.isReady !== 'function') return true;
  try {
    return window.AndroidTTS.isReady();
  } catch {
    return false;
  }
}

export function speakViaAndroidTts(
  text: string,
  opts: { pitch?: number; rate?: number; onDone: () => void }
): boolean {
  if (!hasAndroidTts()) return false;
  ensureTtsCallback();

  const id = `utt_${nextUtteranceId++}`;
  // Natural, warm, crystal-clear Bengali tuning (avoid squeaky distortion on bn-BD/bn-IN voices)
  const pitch = Math.max(0.6, Math.min(1.6, opts.pitch ?? 1.04));
  const rate = Math.max(0.7, Math.min(1.4, opts.rate ?? 0.95));

  let finished = false;
  const doneOnce = () => {
    if (finished) return;
    finished = true;
    window.clearTimeout(guardTimer);
    pendingCallbacks.delete(id);
    opts.onDone();
  };

  // Safety guard so a muted/interrupted OS TTS engine never stalls the queue
  const maxMs = Math.max(4000, Math.min(12000, text.length * 170));
  const guardTimer = window.setTimeout(doneOnce, maxMs);
  pendingCallbacks.set(id, doneOnce);

  try {
    const ok = window.AndroidTTS!.speak(text, id, pitch, rate);
    if (!ok) {
      window.clearTimeout(guardTimer);
      pendingCallbacks.delete(id);
      return false;
    }
    return true;
  } catch {
    window.clearTimeout(guardTimer);
    pendingCallbacks.delete(id);
    return false;
  }
}

export function stopAndroidTts(): void {
  pendingCallbacks.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore
    }
  });
  pendingCallbacks.clear();
  if (hasAndroidTts()) {
    try {
      window.AndroidTTS!.stop();
    } catch {
      // Ignore
    }
  }
}

export function hasAndroidSpeech(): boolean {
  if (typeof window === 'undefined' || typeof window.AndroidSpeech?.startListening !== 'function') {
    return false;
  }
  try {
    return typeof window.AndroidSpeech.isAvailable === 'function'
      ? window.AndroidSpeech.isAvailable()
      : true;
  } catch {
    return false;
  }
}

export interface AndroidSpeechHandlers {
  onReady?: () => void;
  onResult: (transcript: string) => void;
  onError: (code: number) => void;
}

export function startAndroidSpeech(lang: string, handlers: AndroidSpeechHandlers): boolean {
  if (!hasAndroidSpeech()) return false;

  window.__onAndroidSpeechReady = () => {
    handlers.onReady?.();
  };
  window.__onAndroidSpeechResult = (text: string) => {
    handlers.onResult(text);
  };
  window.__onAndroidSpeechError = (code: number) => {
    handlers.onError(code);
  };

  try {
    return window.AndroidSpeech!.startListening(lang || 'bn-BD');
  } catch {
    return false;
  }
}

export function stopAndroidSpeech(): void {
  if (typeof window === 'undefined') return;
  window.__onAndroidSpeechReady = undefined;
  window.__onAndroidSpeechResult = undefined;
  window.__onAndroidSpeechError = undefined;
  if (typeof window.AndroidSpeech?.stopListening === 'function') {
    try {
      window.AndroidSpeech.stopListening();
    } catch {
      // Ignore
    }
  }
}
