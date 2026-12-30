/**
 * Native Android TextToSpeech bridge helper for Capacitor APKs.
 *
 * Android WebView does NOT provide `window.speechSynthesis`. When running inside
 * the APK patched with `scripts/patch-android-audio.mjs`, `window.AndroidTTS`
 * connects directly to the phone's built-in Android TextToSpeech service (bn-BD / bn-IN),
 * speaking Bengali loudly & instantly even offline or when cloud TTS quota is exhausted.
 */

interface AndroidTtsBridge {
  speak: (text: string, utteranceId: string, pitch: number, rate: number) => boolean;
  stop: () => void;
  isReady: () => boolean;
}

declare global {
  interface Window {
    AndroidTTS?: AndroidTtsBridge;
    __onAndroidTtsDone?: (utteranceId: string) => void;
  }
}

const pendingCallbacks = new Map<string, () => void>();
let listenerInstalled = false;
let nextUtteranceId = 1;

function ensureGlobalCallback(): void {
  if (listenerInstalled || typeof window === 'undefined') return;
  listenerInstalled = true;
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

export function speakViaAndroidTts(
  text: string,
  opts: { pitch?: number; rate?: number; onDone: () => void }
): boolean {
  if (!hasAndroidTts()) return false;
  ensureGlobalCallback();

  const id = `utt_${nextUtteranceId++}`;
  const pitch = Math.max(0.5, Math.min(2.0, opts.pitch ?? 1.18));
  const rate = Math.max(0.6, Math.min(1.8, opts.rate ?? 1.02));

  let finished = false;
  const doneOnce = () => {
    if (finished) return;
    finished = true;
    window.clearTimeout(guardTimer);
    pendingCallbacks.delete(id);
    opts.onDone();
  };

  // Safety guard so a muted/interrupted OS TTS engine never stalls the queue
  const maxMs = Math.max(3500, Math.min(10000, text.length * 150));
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
