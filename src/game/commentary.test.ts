import test from 'node:test';
import assert from 'node:assert/strict';
import { COMMENTARY_LINES, getPlaceLine, KidCommentary } from './commentary';

interface MockEnvironment {
  restore: () => void;
  playedWav: string[];
  spokenTexts: string[];
  fetchCalls: string[];
}

function setupMockEnv(opts?: {
  fetchImpl?: (text: string) => Promise<{ ok: boolean; status?: number; body: Record<string, unknown> }>;
  allowHtmlAudio?: boolean;
}): MockEnvironment {
  const playedWav: string[] = [];
  const spokenTexts: string[] = [];
  const fetchCalls: string[] = [];

  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevFetch = globalThis.fetch;
  const prevAudio = (globalThis as Record<string, unknown>).Audio;
  const prevUtter = (globalThis as Record<string, unknown>).SpeechSynthesisUtterance;

  const mockSynth = {
    getVoices: () => [{ lang: 'bn-BD' }],
    cancel: () => {},
    speak: (u: { text: string; onend?: () => void }) => {
      spokenTexts.push(u.text);
      setTimeout(() => u.onend?.(), 5);
    },
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  class MockUtterance {
    public text: string;
    public lang = 'bn-BD';
    public voice: unknown = null;
    public pitch = 1;
    public rate = 1;
    public volume = 1;
    public onend: (() => void) | null = null;
    public onerror: (() => void) | null = null;
    constructor(text: string) {
      this.text = text;
    }
  }

  class MockAudio {
    public volume = 1;
    private listeners = new Map<string, () => void>();
    constructor(_src: string) {}
    addEventListener(name: string, fn: () => void) {
      this.listeners.set(name, fn);
    }
    pause() {}
    set src(_v: string) {}
    play() {
      if (opts?.allowHtmlAudio) {
        setTimeout(() => this.listeners.get('ended')?.(), 5);
        return Promise.resolve();
      }
      return Promise.reject(new Error('NotAllowedError'));
    }
  }

  const mockStorage = new Map<string, string>();
  (globalThis as Record<string, unknown>).window = {
    location: { origin: 'http://localhost:3000', protocol: 'http:' },
    localStorage: {
      getItem: (k: string) => mockStorage.get(k) ?? null,
      setItem: (k: string, v: string) => void mockStorage.set(k, v),
      removeItem: (k: string) => void mockStorage.delete(k),
    },
    speechSynthesis: mockSynth,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  };
  (globalThis as Record<string, unknown>).SpeechSynthesisUtterance = MockUtterance;
  (globalThis as Record<string, unknown>).Audio = MockAudio;

  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    const parsed = JSON.parse(String(init?.body ?? '{}')) as { text?: string };
    const text = parsed.text ?? '';
    fetchCalls.push(text);
    const result = opts?.fetchImpl
      ? await opts.fetchImpl(text)
      : { ok: true, status: 200, body: { audio: `WAV_${text}`, mimeType: 'audio/wav' } };
    return {
      ok: result.ok,
      status: result.status ?? (result.ok ? 200 : 500),
      json: async () => result.body,
    } as Response;
  }) as typeof fetch;

  return {
    playedWav,
    spokenTexts,
    fetchCalls,
    restore: () => {
      (globalThis as Record<string, unknown>).window = prevWindow;
      globalThis.fetch = prevFetch;
      (globalThis as Record<string, unknown>).Audio = prevAudio;
      (globalThis as Record<string, unknown>).SpeechSynthesisUtterance = prevUtter;
    },
  };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('getPlaceLine covers Nana Bari milestones accurately', () => {
  assert.match(getPlaceLine('ঝোপখালী', true), /ঝোপখালী/);
  assert.match(getPlaceLine('বেতাগী', true), /বেতাগী/);
  assert.match(getPlaceLine('মোল্লাবাড়ি', true), /মোল্লাবাড়ি/);
  assert.match(getPlaceLine('বাকেরগঞ্জ', false), /বাকেরগঞ্জ/);
});

test('board_save commentary exists and plays audio', async () => {
  const env = setupMockEnv();
  const c = new KidCommentary(undefined, {
    playWavBase64: async (b64, onEnd) => {
      env.playedWav.push(b64);
      setTimeout(onEnd, 5);
      return true;
    },
    stopWav: () => {},
  });

  try {
    const line = c.say('board_save', { force: true });
    assert.ok(line && COMMENTARY_LINES.board_save.includes(line));
    await wait(30);
    assert.equal(env.playedWav.length, 1);
    assert.equal(env.playedWav[0], `WAV_${line}`);
    assert.equal(c.getCaption(), line);
  } finally {
    c.dispose();
    env.restore();
  }
});

test('gameover commentary plays audio even while buddy suppression is active', async () => {
  const env = setupMockEnv();
  const c = new KidCommentary(undefined, {
    playWavBase64: async (b64, onEnd) => {
      env.playedWav.push(b64);
      setTimeout(onEnd, 5);
      return true;
    },
    stopWav: () => {},
  });

  try {
    c.setSuppressed(true);
    assert.equal(c.say('jump', { force: true }), null);
    const overLine = c.say('gameover', { force: true });
    assert.ok(overLine);
    await wait(30);
    assert.equal(env.playedWav.length, 1);
    assert.equal(env.playedWav[0], `WAV_${overLine}`);
  } finally {
    c.dispose();
    env.restore();
  }
});

test('quotaLimited response falls back immediately to Bengali device voice without silent caption', async () => {
  const env = setupMockEnv({
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      body: { audio: null, mimeType: null, quotaLimited: true },
    }),
  });
  const c = new KidCommentary(undefined, {
    playWavBase64: async () => false,
    stopWav: () => {},
  });

  try {
    const line = c.say('start', { force: true });
    assert.ok(line);
    await wait(40);
    assert.equal(env.spokenTexts.length, 1);
    assert.equal(env.spokenTexts[0], line);
  } finally {
    c.dispose();
    env.restore();
  }
});

test('autoplay-blocked WAV buffers and plays immediately on unlockAndFlush()', async () => {
  const env = setupMockEnv({ allowHtmlAudio: false });
  let unlocked = false;
  const c = new KidCommentary(undefined, {
    playWavBase64: async (b64, onEnd) => {
      if (!unlocked) return false;
      env.playedWav.push(b64);
      setTimeout(onEnd, 5);
      return true;
    },
    stopWav: () => {},
  });

  try {
    const line = c.say('start', { force: true });
    assert.ok(line);
    await wait(40);
    assert.equal(env.playedWav.length, 0);
    unlocked = true;
    c.unlockAndFlush();
    await wait(40);
    assert.equal(env.playedWav.length, 1);
    assert.equal(env.playedWav[0], `WAV_${line}`);
  } finally {
    c.dispose();
    env.restore();
  }
});

test('native window.AndroidTTS bridge speaks Bengali commentary inside APK even without speechSynthesis', async () => {
  const env = setupMockEnv({
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      body: { audio: null, mimeType: null, quotaLimited: true },
    }),
  });
  const spokenNative: string[] = [];
  const win = (globalThis as Record<string, unknown>).window as Record<string, unknown>;
  delete win.speechSynthesis;
  win.AndroidTTS = {
    isReady: () => true,
    speak: (text: string, id: string) => {
      spokenNative.push(text);
      setTimeout(() => {
        const cb = win.__onAndroidTtsDone as ((uttId: string) => void) | undefined;
        cb?.(id);
      }, 5);
      return true;
    },
    stop: () => {},
  };

  const c = new KidCommentary(undefined, {
    playWavBase64: async () => false,
    stopWav: () => {},
  });

  try {
    const line = c.say('start', { force: true });
    assert.ok(line);
    await wait(40);
    assert.equal(spokenNative.length, 1);
    assert.equal(spokenNative[0], line);
    assert.equal(c.getVoiceError(), null);
  } finally {
    c.dispose();
    env.restore();
  }
});

test('bundled Bengali MP3 plays via native window.AndroidAudio even with zero TTS and zero internet', async () => {
  const env = setupMockEnv({
    fetchImpl: async () => {
      throw new Error('offline');
    },
  });
  const playedAssets: string[] = [];
  const win = (globalThis as Record<string, unknown>).window as Record<string, unknown>;
  delete win.speechSynthesis;
  win.AndroidAudio = {
    playAsset: (fileName: string, id: string) => {
      playedAssets.push(fileName);
      setTimeout(() => {
        const cb = win.__onAndroidAudioDone as ((playId: string) => void) | undefined;
        cb?.(id);
      }, 5);
      return true;
    },
    stop: () => {},
  };

  const c = new KidCommentary(undefined, {
    playWavBase64: async () => false,
    stopWav: () => {},
  });

  try {
    const line = c.say('start', { force: true });
    assert.ok(line);
    await wait(40);
    assert.equal(playedAssets.length, 1);
    assert.match(playedAssets[0], /^start_[01]\.mp3$/);
  } finally {
    c.dispose();
    env.restore();
  }
});

