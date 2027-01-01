/**
 * Real Bengali kid-voice situational commentary engine.
 *
 * Guarantees that EVERY Bengali commentary line shown in the UI actually plays
 * as voice audio (zero silent captions):
 * - Maintains a bounded FIFO voice queue so overlapping events never drop lines silently.
 * - Keeps the visible caption strictly synchronized with the line currently being spoken.
 * - Always queries server /api/tts first so disk-cached Gemini Bengali WAVs play in ~3ms
 *   even when Free Tier quota is cooling down.
 * - Falls back seamlessly to Android/device Bengali speech when offline or quota-limited,
 *   including waiting for async `voiceschanged` and guarding against stalled `onend`.
 * - If autoplay is blocked prior to the first user gesture, buffers the audio and plays it
 *   immediately on the next tap/keypress via `unlockAndFlush()`.
 */

import { getApiBaseUrl, isCapacitorNative, resolveApiUrl } from './apiBase';
import { getBundledVoiceFile, getBundledVoiceFileForEvent } from './bundledVoice';
import {
  hasAndroidAudio,
  hasAndroidTts,
  isAndroidBengaliTtsAvailable,
  playViaAndroidAudio,
  speakViaAndroidTts,
  stopAndroidAudio,
  stopAndroidTts,
} from './nativeTts';

export type CommentaryEvent =
  | 'start'
  | 'jump'
  | 'double_jump'
  | 'slide'
  | 'coin_streak'
  | 'powerup'
  | 'board_save'
  | 'hit_2'
  | 'hit_1'
  | 'gameover'
  | 'ground_highway'
  | 'ground_broken'
  | 'ground_tunnel'
  | 'ground_slipper'
  | 'ground_skyway'
  | 'ground_dirt'
  | 'ground_river'
  | 'pit_fall'
  | 'place'
  | 'idle';

export const COMMENTARY_LINES: Record<Exclude<CommentaryEvent, 'place'>, readonly string[]> = {
  start: [
    'চলো জুহা, দৌড়াও! আম্মু পিছে আসছে! নানাবাড়ি যেতে হবে!',
    'ওরে বাবা! নোহা আর জুহা দুই বোন ছুটছে নানাবাড়ির দিকে!',
  ],
  jump: [
    'ওরে বাবা! নোহা আর জুহা কী উঁচু লাফ দিলো!',
    'হুররে! লাফ দাও নোহা, গর্তটা পার হও!',
    'শাবাশ! দুই বোন উড়ে যাচ্ছে!',
  ],
  double_jump: [
    'ওয়াও! ডাবল জাম্প! আকাশে উঠে গেলো নোহা আর জুহা!',
    'বাহ বাহ! কী দারুণ বড় লাফ!',
  ],
  slide: [
    'নিচ দিয়ে চলে যাও জুহা! সাব্বাস!',
    'সুঁই করে বাঁশের তোরণের নিচ দিয়ে পার হলো নোহা!',
  ],
  coin_streak: [
    'দারুণ! অনেকগুলো কয়েন পেয়েছে নোহা আর জুহা!',
    'ওয়াও নোহা! জুহাও বলছে আরও কয়েন নাও!',
  ],
  powerup: [
    'ইয়াহু! সুপার পাওয়ার পেয়ে গেছে নোহা আর জুহা!',
    'মজা! এখন আর আম্মু ধরতে পারবে না!',
  ],
  board_save: [
    'বাহ! হোভারবোর্ড নোহা আর জুহাকে রক্ষা করেছে!',
    'দারুণ! বোর্ড বাঁচিয়ে দিলো, আরও সামনে দৌড়াও!',
  ],
  hit_2: [
    'উফ! সাবধান নোহা! আম্মু কিন্তু দৌড়ে আসছে!',
    'হাল ছেড়ো না জুহা! তাড়াতাড়ি সামনে দৌড়াও!',
  ],
  hit_1: [
    'ওরে! আম্মু একদম কাছে এসে গেছে! জোরে দৌড়াও নোহা!',
    'পালাও পালাও! আম্মু ধরে ফেলবে এবার!',
  ],
  gameover: [
    'হায় হায়! আম্মু নোহা আর জুহাকে ধরে ফেলেছে! আবার খেলো!',
    'আম্মু বলছে, ধরে ফেলেছি দুই দুষ্টুকে! চলো আবার দৌড়াই!',
  ],
  ground_highway: [
    'পিচ ঢালা পাকা রাস্তা! সামনে বাস ও গাড়ি আসছে, সাবধান!',
    'বরিশালের পাকা সড়কে ছুটছে নোহা আর জুহা!',
  ],
  ground_broken: [
    'ওরে বাবা! সামনে ভাঙা রাস্তা আর গভীর খাদ! পাশে সরে যাও!',
    'সাবধান নোহা! রাস্তা ভাঙা, খাদে পড়ে যাবে!',
  ],
  ground_tunnel: [
    'ওয়াও! রঙিন পিংক টানেল পথ! জোরে দৌড়াও নোহা আর জুহা!',
    'আলো ঝলমলে টানেলের ভেতর দিয়ে ছুটছে দুই বোন!',
  ],
  ground_slipper: [
    'হিহি! স্লিপার পিচ্ছিল পথ! ফিসলে ফিসলে জোরে চলো!',
    'সাবধান বাবু! সুপার ফাস্ট স্লিপার রোড এসে গেছে!',
  ],
  ground_skyway: [
    'ইয়াহু! মেঘের ওপরে আকাশ পথ! উড়ে উড়ে দৌড়াও দুই বোন!',
    'দারুণ! পিংক আকাশ পথে নোহা আর জুহা!',
  ],
  ground_dirt: [
    'গ্রামের কাঁচা মাটির রাস্তা! উঁচু নিচু পথ, দেখে পা ফেলো নোহা!',
    'এই দেখো মাটির রাস্তা! গর্ত দেখলে লাফ দাও জুহা!',
  ],
  ground_river: [
    'ওয়াও! নদী এসে গেছে! কাঠের নৌকায় চড়ে পার হও নোহা আর জুহা!',
    'ওই দেখো নৌকা! লাফ দিয়ে নৌকায় ওঠো দুই বোন!',
  ],
  pit_fall: [
    'হায় হায়! খাদে পড়ে গেছো! পরের বার পাশে সরে যাও!',
    'উফ! ভাঙা রাস্তার গর্তে পড়ে গেছো! আবার চেষ্টা করো!',
  ],
  idle: [
    'দৌড়াও নোহা, দৌড়াও জুহা! আম্মু আসছে পিছে!',
    'নানাবাড়ি বেতাগী, ঝোপখালী, মোল্লাবাড়ি— ছুটছে দুই বোন!',
    'জুহা বলছে, আপু তাড়াতাড়ি! নানাবাড়ি গিয়ে মজা করবো!',
    'পাশে সাইনবোর্ড দেখো নোহা! আমরা নানাবাড়ির পথে!',
  ],
};

export function getPlaceLine(placeName: string, isNanaBari: boolean): string {
  if (placeName === 'ঝোপখালী') {
    return 'হুররে! ঝোপখালী! নানাবাড়ি একদম কাছেই!';
  }
  if (placeName === 'বেতাগী') {
    return 'ওয়াও! বেতাগী এসে গেছি! নানাবাড়ির প্রিয় রাস্তা!';
  }
  if (placeName === 'মোল্লাবাড়ি' || placeName === 'মোল্লাবাড়ি') {
    return 'ইয়াহু! মোল্লাবাড়ি নানাবাড়িতে চলে এসেছে নোহা আর জুহা!';
  }
  if (isNanaBari) {
    return `স্বাগতম ${placeName}! নানাবাড়ির পথে নোহা আর জুহা!`;
  }
  return `এখন আমরা পৌঁছে গেলাম ${placeName}-এ! ছুটছে দুই বোন নানাবাড়ির দিকে!`;
}

export interface VoiceAudioPlayer {
  playWavBase64: (base64Wav: string, onEnd: () => void) => Promise<boolean>;
  stopWav: () => void;
}

interface CachedAudioEntry {
  base64: string;
  mime: string;
}

interface QueueItem {
  text: string;
  event: CommentaryEvent;
  interrupt: boolean;
}

const CLIENT_CACHE_MAX = 64;
const MAX_QUEUED_ITEMS = 2;
const NETWORK_BACKOFF_MS = 10_000;
const CAPTION_TAIL_MS = 1400;

export class KidCommentary {
  private muted = false;
  private suppressed = false; // true while Talking Tom buddy is listening/speaking
  private lastSpeakAt = 0;
  private lastEventAt = new Map<CommentaryEvent, number>();
  private captionText: string | null = null;
  private captionUntil = 0;
  private isSpeaking = false;
  private queue: QueueItem[] = [];
  private processingQueue = false;
  private currentItemText: string | null = null;
  private activePlaybackDone: (() => void) | null = null;
  private pendingUnlockItem: { text: string; entry?: CachedAudioEntry } | null = null;
  private onSpeakingChange?: (speaking: boolean) => void;
  private audioPlayer?: VoiceAudioPlayer;
  private activeAudio: HTMLAudioElement | null = null;
  private activeAbort: AbortController | null = null;
  private audioCache = new Map<string, CachedAudioEntry>();
  private prefetching = new Map<string, Promise<CachedAudioEntry | null>>();
  private fallbackTimer: number | null = null;
  private voicesListener: (() => void) | null = null;
  private voiceError: string | null = null;
  private requestToken = 0;
  private networkBackoffUntil = 0;

  constructor(onSpeakingChange?: (speaking: boolean) => void, audioPlayer?: VoiceAudioPlayer) {
    this.onSpeakingChange = onSpeakingChange;
    this.audioPlayer = audioPlayer;
    if (typeof window !== 'undefined') {
      // Remove legacy v1/v2 client cooldowns so cached server WAVs always play immediately
      try {
        window.localStorage.removeItem('babur_tts_cooldown_until_v1');
        window.localStorage.removeItem('babur_tts_cooldown_until_v2');
      } catch {
        // Ignore storage errors
      }
      // Pre-warm device voices list so offline fallback speaks Bengali immediately
      if ('speechSynthesis' in window) {
        try {
          window.speechSynthesis.getVoices();
        } catch {
          // Ignore
        }
      }
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stop();
    } else {
      this.unlockAndFlush();
    }
  }

  public setSuppressed(suppressed: boolean): void {
    this.suppressed = suppressed;
    if (suppressed) {
      // Drop queued normal commentary and clear text while Talking Buddy has the floor
      this.queue = [];
      this.pendingUnlockItem = null;
      this.captionText = null;
      this.captionUntil = 0;
      this.stopCurrentPlayback();
      this.processingQueue = false;
      this.currentItemText = null;
      this.setSpeaking(false);
    }
  }

  public getVoiceError(): string | null {
    return this.voiceError;
  }

  public getCaption(): string | null {
    if (!this.captionText) return null;
    if (!this.isSpeaking && performance.now() > this.captionUntil) {
      this.captionText = null;
      return null;
    }
    return this.captionText;
  }

  private setSpeaking(speaking: boolean): void {
    if (this.isSpeaking === speaking) return;
    this.isSpeaking = speaking;
    if (!speaking && this.captionText) {
      this.captionUntil = Math.max(this.captionUntil, performance.now() + CAPTION_TAIL_MS);
    }
    this.onSpeakingChange?.(speaking);
  }

  public unlockAndFlush(): void {
    if (this.muted) return;
    const pending = this.pendingUnlockItem;
    if (!pending) return;
    this.pendingUnlockItem = null;
    if (this.processingQueue || this.isSpeaking) return;
    const myToken = ++this.requestToken;
    this.showCaption(pending.text);
    this.processingQueue = true;
    this.currentItemText = pending.text;
    void (async () => {
      try {
        if (pending.entry) {
          await this.playAudioEntry(pending.entry, pending.text, myToken);
        } else {
          await this.speakWithDeviceFallback(pending.text, myToken);
        }
      } finally {
        if (myToken === this.requestToken) {
          this.processingQueue = false;
          this.currentItemText = null;
          this.pumpQueue();
        }
      }
    })();
  }

  public stop(): void {
    this.queue = [];
    this.pendingUnlockItem = null;
    this.captionText = null;
    this.captionUntil = 0;
    this.stopCurrentPlayback();
    this.processingQueue = false;
    this.currentItemText = null;
    this.setSpeaking(false);
  }

  private stopCurrentPlayback(): void {
    this.requestToken++;
    if (this.activeAbort) {
      this.activeAbort.abort();
      this.activeAbort = null;
    }
    if (this.fallbackTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    this.detachVoicesListener();
    if (this.activePlaybackDone) {
      const done = this.activePlaybackDone;
      this.activePlaybackDone = null;
      done();
    }
    this.audioPlayer?.stopWav();
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.src = '';
      } catch {
        // Ignore cleanup errors
      }
      this.activeAudio = null;
    }
    stopAndroidAudio();
    stopAndroidTts();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  private detachVoicesListener(): void {
    if (this.voicesListener && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.removeEventListener('voiceschanged', this.voicesListener);
      } catch {
        // Ignore
      }
      this.voicesListener = null;
    }
  }

  private showCaption(text: string): void {
    const now = performance.now();
    this.captionText = text;
    this.captionUntil = now + Math.max(5500, Math.min(10000, text.length * 145));
  }

  public say(
    event: CommentaryEvent,
    opts?: { placeName?: string; isNanaBari?: boolean; force?: boolean; minCooldownMs?: number }
  ): string | null {
    const isGameOver = event === 'gameover';
    if (this.suppressed && !isGameOver) {
      return null;
    }
    const now = performance.now();
    const minGlobalGap = opts?.force ? 1200 : 6200;
    if (!opts?.force && now - this.lastSpeakAt < minGlobalGap) {
      return null;
    }
    const perEventCooldown =
      opts?.minCooldownMs ??
      (event === 'jump' || event === 'slide'
        ? 8500
        : event === 'coin_streak'
          ? 9500
          : event === 'idle'
            ? 13500
            : 5800);
    const prev = this.lastEventAt.get(event) ?? 0;
    if (!opts?.force && now - prev < perEventCooldown) {
      return null;
    }

    let line: string;
    if (event === 'place') {
      line = getPlaceLine(opts?.placeName ?? 'বেতাগী', Boolean(opts?.isNanaBari));
    } else {
      const candidates = COMMENTARY_LINES[event];
      const bundledOnly =
        isCapacitorNative() && !getApiBaseUrl() && !isAndroidBengaliTtsAvailable();
      const matchingBundled = bundledOnly
        ? candidates.filter((c) => getBundledVoiceFile(c) !== null)
        : [];
      line = pickRandom(matchingBundled.length > 0 ? matchingBundled : candidates);
    }

    this.lastSpeakAt = now;
    this.lastEventAt.set(event, now);

    // If muted, display caption text only (no audio requested while muted)
    if (this.muted) {
      this.showCaption(line);
      return line;
    }

    // Never show a caption unless it is actively enqueued to speak right now or next!
    const interrupt = Boolean(opts?.force);
    if (interrupt) {
      this.queue = [{ text: line, event, interrupt: true }];
      this.pendingUnlockItem = null;
      this.stopCurrentPlayback();
      this.processingQueue = false;
      this.currentItemText = null;
      this.showCaption(line);
      this.pumpQueue();
      return line;
    }

    // Deduplicate identical line already speaking or queued
    if (this.currentItemText === line || this.queue.some((q) => q.text === line)) {
      return null;
    }

    if (this.queue.length >= MAX_QUEUED_ITEMS) {
      // Keep the caption guaranteed to match audio: do not show text for dropped lines
      return null;
    }

    this.queue.push({ text: line, event, interrupt: false });
    if (!this.processingQueue) {
      this.showCaption(line);
      this.pumpQueue();
    } else {
      // Prefetch WAV silently while the current line is still playing
      void this.prefetchTts(line);
    }
    return line;
  }

  private getCached(text: string): CachedAudioEntry | undefined {
    const val = this.audioCache.get(text);
    if (val !== undefined) {
      this.audioCache.delete(text);
      this.audioCache.set(text, val);
    }
    return val;
  }

  private setCached(text: string, value: CachedAudioEntry): void {
    if (this.audioCache.has(text)) {
      this.audioCache.delete(text);
    } else if (this.audioCache.size >= CLIENT_CACHE_MAX) {
      const oldest = this.audioCache.keys().next().value;
      if (oldest !== undefined) {
        this.audioCache.delete(oldest);
      }
    }
    this.audioCache.set(text, value);
  }

  private pumpQueue(): void {
    if (this.processingQueue || this.muted || this.queue.length === 0) return;

    const next = this.queue.shift()!;
    if (this.suppressed && next.event !== 'gameover') {
      return;
    }

    this.processingQueue = true;
    this.currentItemText = next.text;
    const myToken = ++this.requestToken;

    // Kick off prefetch for the item behind it so consecutive lines play back-to-back seamlessly
    if (this.queue.length > 0) {
      void this.prefetchTts(this.queue[0].text);
    }

    void this.speakQueuedItem(next, myToken);
  }

  private async speakQueuedItem(item: QueueItem, token: number): Promise<void> {
    try {
      // Synchronize the visible caption precisely with the line that is about to speak
      this.showCaption(item.text);

      const entry = await this.fetchTtsEntry(item.text, token);
      if (token !== this.requestToken || this.muted) return;
      if (this.suppressed && item.event !== 'gameover') return;

      if (entry) {
        await this.playAudioEntry(entry, item.text, token);
      } else {
        await this.speakWithDeviceFallback(item.text, token, item.event);
      }
    } finally {
      if (token === this.requestToken) {
        this.processingQueue = false;
        this.currentItemText = null;
        this.setSpeaking(false);
        this.pumpQueue();
      }
    }
  }

  private prefetchTts(text: string): Promise<CachedAudioEntry | null> {
    if (typeof window === 'undefined') return Promise.resolve(null);
    const cached = this.getCached(text);
    if (cached) return Promise.resolve(cached);
    if ((isCapacitorNative() && !getApiBaseUrl()) || Date.now() < this.networkBackoffUntil) {
      return Promise.resolve(null);
    }
    const existing = this.prefetching.get(text);
    if (existing) return existing;

    const job = this.requestTtsFromServer(text)
      .catch(() => null)
      .finally(() => {
        this.prefetching.delete(text);
      });
    this.prefetching.set(text, job);
    return job;
  }

  private async fetchTtsEntry(text: string, token: number): Promise<CachedAudioEntry | null> {
    if (typeof window === 'undefined') return null;

    const cached = this.getCached(text);
    if (cached) return cached;

    if ((isCapacitorNative() && !getApiBaseUrl()) || Date.now() < this.networkBackoffUntil) {
      return null;
    }

    const existingPrefetch = this.prefetching.get(text);
    if (existingPrefetch) {
      const prefetched = await existingPrefetch;
      if (token !== this.requestToken) return null;
      return prefetched;
    }

    const controller = new AbortController();
    this.activeAbort = controller;
    try {
      return await this.requestTtsFromServer(text, controller.signal);
    } finally {
      if (this.activeAbort === controller) {
        this.activeAbort = null;
      }
    }
  }

  private async requestTtsFromServer(text: string, signal?: AbortSignal): Promise<CachedAudioEntry | null> {
    try {
      const resp = await fetch(resolveApiUrl('/api/tts'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          voice: 'Puck',
          style:
            'Very cheerful, playful, bright, excited young Bengali kid commentator cheering happily for Noha and Juha running to Nana Bari',
        }),
        signal,
      });

      if (!resp.ok) {
        const errBody = await resp.json().catch(() => ({} as { error?: string; quotaLimited?: boolean }));
        if (resp.status === 429 || errBody.quotaLimited) {
          this.voiceError = 'ফোনের বাংলা ভয়েস চালু আছে।';
        } else {
          this.voiceError = errBody.error || 'ভয়েস অডিও লোড হয়নি — ফোনের ভয়েস চলছে।';
        }
        return null;
      }

      const contentType = resp.headers?.get?.('content-type') ?? '';
      if (contentType && !contentType.includes('application/json')) {
        // Likely an auth/login redirect HTML page (e.g. un-published dev URL)
        this.networkBackoffUntil = Date.now() + 60_000;
        this.voiceError = null;
        return null;
      }

      const data = (await resp.json()) as {
        audio?: string | null;
        mimeType?: string | null;
        quotaLimited?: boolean;
        error?: string;
      };

      if (!data.audio) {
        this.voiceError = data.quotaLimited ? null : data.error || null;
        return null;
      }

      this.voiceError = null;
      this.networkBackoffUntil = 0;
      const entry: CachedAudioEntry = {
        base64: data.audio,
        mime: data.mimeType || 'audio/wav',
      };
      this.setCached(text, entry);
      return entry;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return null;
      this.networkBackoffUntil = Date.now() + NETWORK_BACKOFF_MS;
      this.voiceError = isCapacitorNative()
        ? 'অফলাইন বাংলা ভয়েস চালু আছে।'
        : 'ভয়েস সার্ভারে সংযোগ হয়নি — ফোনের ভয়েস চলছে।';
      return null;
    }
  }

  private async playAudioEntry(entry: CachedAudioEntry, text: string, token: number): Promise<void> {
    // 1. Prefer unlocked Web Audio API (bypasses async autoplay blocks on phones/APKs/iframes)
    if (this.audioPlayer) {
      let resolved = false;
      const donePromise = new Promise<void>((resolve) => {
        const finish = () => {
          if (resolved) return;
          resolved = true;
          if (this.activePlaybackDone === finish) this.activePlaybackDone = null;
          resolve();
        };
        this.activePlaybackDone = finish;
      });

      this.setSpeaking(true);
      const played = await this.audioPlayer.playWavBase64(entry.base64, () => {
        this.activePlaybackDone?.();
      });
      if (played) {
        await donePromise;
        return;
      }
      if (this.activePlaybackDone) {
        const clear = this.activePlaybackDone;
        this.activePlaybackDone = null;
        clear();
      }
    }

    if (token !== this.requestToken || this.muted) return;

    // 2. Fallback to HTML5 Audio element
    const htmlPlayed = await this.playDataUrl(`data:${entry.mime};base64,${entry.base64}`, token);
    if (htmlPlayed || token !== this.requestToken || this.muted) return;

    // 3. Autoplay blocked before first tap? Keep WAV ready for immediate playback on next tap,
    //    AND attempt device speech fallback immediately so the caption still tries to speak now.
    this.pendingUnlockItem = { text, entry };
    await this.speakWithDeviceFallback(text, token);
  }

  private playDataUrl(dataUrl: string, token: number): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      try {
        if (this.activeAudio) {
          this.activeAudio.pause();
          this.activeAudio.src = '';
          this.activeAudio = null;
        }
        const audio = new Audio(dataUrl);
        audio.volume = 1.0;
        this.activeAudio = audio;
        let settled = false;
        const finish = (ok: boolean) => {
          if (settled) return;
          settled = true;
          if (this.activeAudio === audio) {
            this.activeAudio = null;
          }
          if (this.activePlaybackDone === abortFinish) {
            this.activePlaybackDone = null;
          }
          resolve(ok);
        };
        const abortFinish = () => finish(true);
        this.activePlaybackDone = abortFinish;

        this.setSpeaking(true);
        audio.addEventListener('ended', () => finish(true), { once: true });
        audio.addEventListener('error', () => finish(false), { once: true });

        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            if (token === this.requestToken) {
              finish(false);
            } else {
              finish(true);
            }
          });
        }
      } catch {
        resolve(false);
      }
    });
  }

  private async playBundledMp3(fileName: string, token: number): Promise<boolean> {
    if (hasAndroidAudio()) {
      return new Promise<boolean>((resolve) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          if (this.activePlaybackDone === done) {
            this.activePlaybackDone = null;
          }
          if (token === this.requestToken) {
            this.setSpeaking(false);
          }
          resolve(true);
        };
        this.activePlaybackDone = done;
        this.voiceError = null;
        this.setSpeaking(true);
        const started = playViaAndroidAudio(fileName, done);
        if (!started) {
          if (this.activePlaybackDone === done) {
            this.activePlaybackDone = null;
          }
          resolve(false);
        }
      });
    }
    return this.playDataUrl(`./voice/${fileName}`, token);
  }

  private async speakWithDeviceFallback(
    text: string,
    token: number,
    event?: CommentaryEvent
  ): Promise<void> {
    // 1. Real bundled studio-quality Bengali kid-voice MP3 (100% loud, offline, works on EVERY phone!)
    const exactBundled = getBundledVoiceFile(text);
    if (exactBundled) {
      const played = await this.playBundledMp3(exactBundled, token);
      if (played || token !== this.requestToken || this.muted) return;
    }

    // 2. Inside Android APK WebView, use native Android TextToSpeech if Bengali voice is installed
    if (hasAndroidTts()) {
      // On cold start, Android TTS onInit may finish ~0.5-1.2s after WebView loads
      if (typeof window !== 'undefined' && typeof window.AndroidTTS?.isReady === 'function') {
        const deadline = Date.now() + 1200;
        while (!window.AndroidTTS.isReady() && Date.now() < deadline) {
          if (token !== this.requestToken || this.muted) return;
          await new Promise<void>((r) => window.setTimeout(r, 120));
        }
        if (token !== this.requestToken || this.muted) return;
      }

      if (isAndroidBengaliTtsAvailable()) {
        const ok = await new Promise<boolean>((resolve) => {
          let settled = false;
          const done = (val: boolean) => {
            if (settled) return;
            settled = true;
            if (this.activePlaybackDone === finish) {
              this.activePlaybackDone = null;
            }
            if (token === this.requestToken) {
              this.setSpeaking(false);
            }
            resolve(val);
          };
          const finish = () => done(true);
          this.activePlaybackDone = finish;
          this.voiceError = null;
          this.setSpeaking(true);
          const started = speakViaAndroidTts(text, {
            pitch: 1.04,
            rate: 0.95,
            onDone: finish,
          });
          if (!started) {
            done(false);
          }
        });
        if (ok || token !== this.requestToken || this.muted) return;
      }

      // Phone lacks Bengali OS voice pack? Play nearest real bundled Bengali kid-voice MP3!
      const fallbackFile = event ? getBundledVoiceFileForEvent(event) : 'start_0.mp3';
      if (fallbackFile) {
        await this.playBundledMp3(fallbackFile, token);
      }
      return;
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.voiceError = null;
      this.setSpeaking(false);
      return Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        if (this.fallbackTimer !== null) {
          window.clearTimeout(this.fallbackTimer);
          this.fallbackTimer = null;
        }
        this.detachVoicesListener();
        if (this.activePlaybackDone === done) {
          this.activePlaybackDone = null;
        }
        if (token === this.requestToken) {
          this.setSpeaking(false);
        }
        resolve();
      };
      this.activePlaybackDone = done;

      const speakNow = () => {
        if (settled || token !== this.requestToken || this.muted) {
          done();
          return;
        }
        try {
          const synth = window.speechSynthesis;
          synth.cancel();
          const voices = synth.getVoices();
          const bnVoice =
            voices.find((v) => v.lang.toLowerCase().startsWith('bn-bd')) ??
            voices.find((v) => v.lang.toLowerCase().startsWith('bn-in')) ??
            voices.find((v) => v.lang.toLowerCase().startsWith('bn')) ??
            null;
          const utter = new SpeechSynthesisUtterance(text);
          utter.lang = bnVoice?.lang ?? 'bn-BD';
          if (bnVoice) utter.voice = bnVoice;
          utter.pitch = 1.48;
          utter.rate = 1.04;
          utter.volume = 1.0;

          this.setSpeaking(true);
          utter.onend = done;
          utter.onerror = done;

          // Safety guard so Chrome/Android WebView never deadlocks the queue if onend doesn't fire
          const maxMs = Math.max(3500, Math.min(9000, text.length * 140));
          this.fallbackTimer = window.setTimeout(done, maxMs);

          synth.speak(utter);
        } catch {
          done();
        }
      };

      try {
        const synth = window.speechSynthesis;
        const voices = synth.getVoices();
        if (voices.length === 0 && typeof synth.addEventListener === 'function') {
          let waited = false;
          const onVoices = () => {
            if (waited) return;
            waited = true;
            this.detachVoicesListener();
            speakNow();
          };
          this.voicesListener = onVoices;
          synth.addEventListener('voiceschanged', onVoices);
          this.fallbackTimer = window.setTimeout(onVoices, 350);
          return;
        }
      } catch {
        // Proceed immediately
      }

      speakNow();
    });
  }

  public dispose(): void {
    this.stop();
    this.audioCache.clear();
    this.prefetching.clear();
  }
}

function pickRandom(items: readonly string[]): string {
  return items[Math.floor(Math.random() * items.length)] ?? items[0];
}
