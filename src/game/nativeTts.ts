/**
 * Native Android MediaPlayer, TextToSpeech & SpeechRecognizer bridge helpers for Capacitor APKs.
 *
 * Android WebView does NOT provide `window.speechSynthesis`, and many phones lack offline
 * Bengali (`bn-BD`) TextToSpeech packs. Inside the patched APK:
 * - `window.AndroidAudio` plays bundled real Bengali kid-voice MP3 files straight from
 *   APK assets (`public/voice/*.mp3`) using native `MediaPlayer` on `STREAM_MUSIC`!
 * - `window.AndroidTTS` speaks dynamic Bengali replies loudly via Google Speech Services.
 * - `window.AndroidSpeech` recognizes ANY Bengali sentence spoken via `SpeechRecognizer`.
 */

interface AndroidAudioBridge {
  playAsset: (fileName: string, playbackId: string) => boolean;
  stop: () => void;
}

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
    AndroidAudio?: AndroidAudioBridge;
    AndroidTTS?: AndroidTtsBridge;
    AndroidSpeech?: AndroidSpeechBridge;
    __onAndroidAudioDone?: (playbackId: string) => void;
    __onAndroidTtsDone?: (utteranceId: string) => void;
    __onAndroidSpeechReady?: () => void;
    __onAndroidSpeechResult?: (text: string) => void;
    __onAndroidSpeechError?: (code: number) => void;
  }
}

const pendingAudioCallbacks = new Map<string, () => void>();
let audioListenerInstalled = false;
let nextAudioId = 1;

const pendingCallbacks = new Map<string, () => void>();
let ttsListenerInstalled = false;
let nextUtteranceId = 1;

function ensureAudioCallback(): void {
  if (audioListenerInstalled || typeof window === 'undefined') return;
  audioListenerInstalled = true;
  window.__onAndroidAudioDone = (playbackId: string) => {
    const cb = pendingAudioCallbacks.get(playbackId);
    if (cb) {
      pendingAudioCallbacks.delete(playbackId);
      cb();
    }
  };
}

export function hasAndroidAudio(): boolean {
  return typeof window !== 'undefined' && typeof window.AndroidAudio?.playAsset === 'function';
}

export function playViaAndroidAudio(fileName: string, onDone: () => void): boolean {
  if (!hasAndroidAudio() || !/^[a-zA-Z0-9_.-]+$/.test(fileName)) return false;
  ensureAudioCallback();

  const id = `aud_${nextAudioId++}`;
  let finished = false;
  const doneOnce = () => {
    if (finished) return;
    finished = true;
    window.clearTimeout(guardTimer);
    pendingAudioCallbacks.delete(id);
    onDone();
  };

  const guardTimer = window.setTimeout(doneOnce, 9500);
  pendingAudioCallbacks.set(id, doneOnce);

  try {
    const ok = window.AndroidAudio!.playAsset(fileName, id);
    if (!ok) {
      window.clearTimeout(guardTimer);
      pendingAudioCallbacks.delete(id);
      return false;
    }
    return true;
  } catch {
    window.clearTimeout(guardTimer);
    pendingAudioCallbacks.delete(id);
    return false;
  }
}

export function stopAndroidAudio(): void {
  pendingAudioCallbacks.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore
    }
  });
  pendingAudioCallbacks.clear();
  if (hasAndroidAudio()) {
    try {
      window.AndroidAudio!.stop();
    } catch {
      // Ignore
    }
  }
}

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

export function isAndroidBengaliTtsAvailable(): boolean {
  if (!hasAndroidTts() || !isAndroidTtsReady()) return false;
  if (typeof window.AndroidTTS?.isBengaliAvailable !== 'function') return true;
  try {
    return window.AndroidTTS.isBengaliAvailable();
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
