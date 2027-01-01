/**
 * Hands-free Talking Tom–style playful AI buddy controller.
 *
 * Works reliably BOTH on Web AND inside the packaged Android APK with ZERO login required:
 * - When a published HTTPS backend (`/api/talk`) responds with real JSON, uses ultra-fast
 *   Gemini multimodal audio/text reply + streaming Bengali WAV playback.
 * - Inside the Android APK (offline, no `API_BASE_URL`, or if a server URL redirects to login),
 *   uses native Android `SpeechRecognizer` (`bn-BD`) to hear ANY Bengali sentence the child
 *   speaks + `buildPlayfulBengaliReply` + loud main-speaker `window.AndroidTTS`!
 * - Releases/mutes the microphone track while speaking so Android never routes audio to the
 *   quiet earpiece, then automatically resumes listening (no re-tapping!).
 */

import { getApiBaseUrl, isCapacitorNative, resolveApiUrl } from './apiBase';
import {
  hasAndroidAudio,
  hasAndroidSpeech,
  hasAndroidTts,
  isAndroidBengaliTtsAvailable,
  isAndroidTtsReady,
  playViaAndroidAudio,
  speakViaAndroidTts,
  startAndroidSpeech,
  stopAndroidAudio,
  stopAndroidSpeech,
  stopAndroidTts,
} from './nativeTts';
import { buildPlayfulBengaliReply } from './offlineBuddy';
import type { GroundKind } from './types';

export type BuddyStatus = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';

export type BuddyMood = 'happy' | 'laugh' | 'excited' | 'silly';

export interface BuddyState {
  status: BuddyStatus;
  handsFree: boolean;
  heard: string | null;
  reply: string | null;
  mood: BuddyMood;
  error: string | null;
  funnyMode: boolean;
  panelOpen: boolean;
}

export interface BuddyGameContext {
  placeName: string;
  isNanaBari: boolean;
  lives: number;
  coins: number;
  groundKind: GroundKind;
}

interface HistoryTurn {
  role: 'child' | 'buddy';
  text: string;
}

export interface BuddyAudioPlayer {
  unlock: () => void;
  playWavBase64: (base64Wav: string, playbackRate: number, onEnd: () => void) => Promise<boolean>;
  stopWav: () => void;
}

const VAD_THRESHOLD = 0.022;         // RMS loudness threshold to detect child speaking
const SILENCE_AFTER_SPEECH_MS = 850; // Snappy pause detection so replies start immediately
const MAX_SEGMENT_MS = 4500;         // Safety cap per spoken turn
const ECHO_GUARD_MS = 380;           // Gap after buddy finishes speaking before listening again
const MIN_BLOB_BYTES = 1100;
const SERVER_BACKOFF_MS = 60_000;

function pickSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Read error'));
    reader.readAsDataURL(blob);
  });
}

export class TalkingBuddyController {
  private state: BuddyState = {
    status: 'idle',
    handsFree: false,
    heard: null,
    reply: null,
    mood: 'happy',
    error: null,
    funnyMode: true,
    panelOpen: false,
  };
  private history: HistoryTurn[] = [];
  private stream: MediaStream | null = null;
  private usingNativeSpeech = false;
  private vadCtx: AudioContext | null = null;
  private vadAnalyser: AnalyserNode | null = null;
  private vadTimer: number | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private speechDetected = false;
  private lastVoiceAt = 0;
  private segmentStartedAt = 0;
  private discardCurrentSegment = false;
  private resumeTimer: number | null = null;
  private activeAudio: HTMLAudioElement | null = null;
  private abortCtrl: AbortController | null = null;
  private clearBubbleTimer: number | null = null;
  private serverBackoffUntil = 0;
  private lastContext: BuddyGameContext = {
    placeName: 'বরিশাল',
    isNanaBari: false,
    lives: 3,
    coins: 0,
    groundKind: 'highway',
  };
  private onStateChange: (next: BuddyState) => void;
  private onAudioFocusChange: (focused: boolean) => void;
  private audioPlayer?: BuddyAudioPlayer;
  private getContextFn?: () => BuddyGameContext;

  constructor(
    onStateChange: (next: BuddyState) => void,
    onAudioFocusChange: (focused: boolean) => void,
    audioPlayer?: BuddyAudioPlayer,
    getContextFn?: () => BuddyGameContext
  ) {
    this.onStateChange = onStateChange;
    this.onAudioFocusChange = onAudioFocusChange;
    this.audioPlayer = audioPlayer;
    this.getContextFn = getContextFn;
  }

  public getState(): BuddyState {
    return { ...this.state };
  }

  private currentContext(): BuddyGameContext {
    return this.getContextFn ? this.getContextFn() : this.lastContext;
  }

  private shouldUseNativeSpeechNow(): boolean {
    if (!hasAndroidSpeech()) return false;
    return !getApiBaseUrl() || Date.now() < this.serverBackoffUntil;
  }

  private emit(patch: Partial<BuddyState>): void {
    this.state = { ...this.state, ...patch };
    this.onStateChange({ ...this.state });
  }

  public togglePanel(): void {
    this.emit({ panelOpen: !this.state.panelOpen, error: null });
  }

  public closePanel(): void {
    this.emit({ panelOpen: false });
  }

  public toggleFunnyMode(): void {
    this.emit({ funnyMode: !this.state.funnyMode });
  }

  public clearError(): void {
    this.emit({ error: null, status: this.state.status === 'error' ? 'idle' : this.state.status });
  }

  /**
   * Tap ONCE to turn ON hands-free Talking Tom mode (auto-listen -> instant reply -> auto-listen again!).
   * Tap again to turn OFF.
   */
  public async toggleListening(context: BuddyGameContext): Promise<void> {
    this.audioPlayer?.unlock();
    this.lastContext = context;

    if (this.state.handsFree) {
      this.turnOffHandsFree();
      return;
    }

    await this.turnOnHandsFree();
  }

  private turnOffHandsFree(): void {
    this.clearResumeTimer();
    this.stopVadLoop();
    this.discardCurrentSegment = true;
    this.stopRecorderOnly();
    this.releaseMicStream();
    stopAndroidSpeech();
    this.usingNativeSpeech = false;
    this.stopAudioPlayback();
    this.clearBubbleTimeout();
    if (this.abortCtrl) {
      this.abortCtrl.abort();
      this.abortCtrl = null;
    }
    this.onAudioFocusChange(false);
    this.emit({
      handsFree: false,
      status: 'idle',
      error: null,
    });
  }

  private async turnOnHandsFree(): Promise<void> {
    this.stopAudioPlayback();
    this.clearBubbleTimeout();
    this.clearResumeTimer();

    // 1. Inside Android APK without a reachable published API server:
    //    use native Android SpeechRecognizer directly (zero login, zero earpiece bug, ANY Bengali words!)
    if (this.shouldUseNativeSpeechNow()) {
      this.usingNativeSpeech = true;
      this.onAudioFocusChange(true);
      this.emit({ handsFree: true, error: null });
      this.startNativeSpeechTurn();
      return;
    }

    this.usingNativeSpeech = false;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      if (hasAndroidSpeech()) {
        this.usingNativeSpeech = true;
        this.onAudioFocusChange(true);
        this.emit({ handsFree: true, error: null });
        this.startNativeSpeechTurn();
        return;
      }
      this.emit({
        status: 'error',
        handsFree: false,
        panelOpen: true,
        error: 'এই ব্রাউজারে মাইক্রোফোন সাপোর্ট নেই। নিচের বাটন ট্যাপ করে কথা বলো!',
      });
      return;
    }

    if (typeof MediaRecorder === 'undefined') {
      if (hasAndroidSpeech()) {
        this.usingNativeSpeech = true;
        this.onAudioFocusChange(true);
        this.emit({ handsFree: true, error: null });
        this.startNativeSpeechTurn();
        return;
      }
      this.emit({
        status: 'error',
        handsFree: false,
        panelOpen: true,
        error: 'রেকর্ডার চালু হয়নি। নিচের বাটন ট্যাপ করে কথা বলো!',
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      this.stream = stream;
      this.setupVad(stream);
      this.onAudioFocusChange(true);
      this.emit({ handsFree: true, error: null });
      this.startNextListeningSegment();
    } catch (err) {
      this.releaseMicStream();
      if (hasAndroidSpeech()) {
        // Fallback seamlessly to native SpeechRecognizer if WebView getUserMedia declined
        this.usingNativeSpeech = true;
        this.onAudioFocusChange(true);
        this.emit({ handsFree: true, error: null });
        this.startNativeSpeechTurn();
        return;
      }
      this.onAudioFocusChange(false);
      const isDenied =
        err instanceof DOMException &&
        (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
      this.emit({
        handsFree: false,
        status: 'error',
        panelOpen: true,
        error: isDenied
          ? 'মাইক্রোফোনের অনুমতি (Allow) দাও, তাহলে একবার চাপলেই টকিং বন্ধু সবসময় শুনবে!'
          : 'মাইক্রোফোন চালু করা যায়নি। আবার চেষ্টা করো বাবু!',
      });
    }
  }

  private startNativeSpeechTurn(): void {
    if (!this.state.handsFree) return;
    this.clearResumeTimer();
    this.stopAudioPlayback();
    this.onAudioFocusChange(true);
    this.emit({ status: 'listening', error: null });

    const started = startAndroidSpeech('bn-BD', {
      onReady: () => {
        if (this.state.handsFree && this.state.status === 'listening') {
          this.emit({ status: 'listening', error: null });
        }
      },
      onResult: (transcript: string) => {
        if (!this.state.handsFree) return;
        stopAndroidSpeech();
        const cleaned = transcript.trim();
        if (!cleaned) {
          this.resumeNativeSpeechAfter(400);
          return;
        }
        const ctx = this.currentContext();
        // If a valid HTTPS server is online & not backed off, try live AI text reply; else instant Bengali reply!
        if (getApiBaseUrl() && Date.now() >= this.serverBackoffUntil) {
          this.emit({ status: 'thinking', heard: cleaned, reply: null, error: null });
          void this.requestBuddy({ text: cleaned }, ctx);
        } else {
          this.respondOfflineWithText(cleaned, ctx);
        }
      },
      onError: (code: number) => {
        if (!this.state.handsFree) return;
        stopAndroidSpeech();
        // Code 9 = permission denied
        if (code === 9) {
          this.usingNativeSpeech = false;
          this.onAudioFocusChange(false);
          this.emit({
            handsFree: false,
            status: 'error',
            panelOpen: true,
            error: 'ফোনের Settings থেকে মাইক্রোফোনের অনুমতি (Allow) দাও বাবু!',
          });
          return;
        }
        // Code 6 (timeout) or 7 (no match): silently keep listening!
        const delay = code === 6 || code === 7 ? 320 : 850;
        this.resumeNativeSpeechAfter(delay);
      },
    });

    if (!started) {
      this.resumeNativeSpeechAfter(900);
    }
  }

  private resumeNativeSpeechAfter(delayMs: number): void {
    this.clearResumeTimer();
    if (!this.state.handsFree) return;
    this.resumeTimer = window.setTimeout(() => {
      if (this.state.handsFree && this.usingNativeSpeech) {
        this.startNativeSpeechTurn();
      }
    }, delayMs);
  }

  private setMicTracksEnabled(enabled: boolean): void {
    if (!this.stream) return;
    for (const t of this.stream.getTracks()) {
      t.enabled = enabled;
    }
  }

  private setupVad(stream: MediaStream): void {
    this.cleanupVad();
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      this.vadCtx = ctx;
      this.vadAnalyser = analyser;
    } catch {
      this.vadCtx = null;
      this.vadAnalyser = null;
    }
  }

  private cleanupVad(): void {
    this.stopVadLoop();
    if (this.vadCtx) {
      this.vadCtx.close().catch(() => {});
      this.vadCtx = null;
    }
    this.vadAnalyser = null;
  }

  private stopVadLoop(): void {
    if (this.vadTimer !== null) {
      window.clearInterval(this.vadTimer);
      this.vadTimer = null;
    }
  }

  private startNextListeningSegment(): void {
    if (!this.state.handsFree) return;
    if (this.usingNativeSpeech || (!this.stream && hasAndroidSpeech())) {
      this.usingNativeSpeech = true;
      this.startNativeSpeechTurn();
      return;
    }
    if (!this.stream) return;

    this.setMicTracksEnabled(true);
    this.stopVadLoop();
    this.stopRecorderOnly();
    this.discardCurrentSegment = false;
    this.speechDetected = false;
    this.lastVoiceAt = 0;
    this.segmentStartedAt = performance.now();
    this.chunks = [];
    this.onAudioFocusChange(true);

    const mimeType = pickSupportedRecorderMime();
    let recorder: MediaRecorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(this.stream, { mimeType })
        : new MediaRecorder(this.stream);
    } catch {
      this.turnOffHandsFree();
      this.emit({
        status: 'error',
        error: 'মাইক্রোফোন রেকর্ডিং শুরু হয়নি। আবার চেষ্টা করো!',
      });
      return;
    }

    this.recorder = recorder;

    recorder.ondataavailable = (ev: BlobEvent) => {
      if (ev.data && ev.data.size > 0) {
        this.chunks.push(ev.data);
      }
    };

    recorder.onstop = () => {
      const wasDiscarded = this.discardCurrentSegment;
      const hadSpeech = this.speechDetected;
      const finalMime = recorder.mimeType || mimeType || 'audio/webm';
      const blob = new Blob(this.chunks, { type: finalMime });
      this.chunks = [];
      this.recorder = null;

      if (wasDiscarded || !this.state.handsFree) {
        return;
      }

      if (!hadSpeech || blob.size < MIN_BLOB_BYTES) {
        // Nobody spoke during this rolling slice: silently start next slice (zero API call!)
        this.startNextListeningSegment();
        return;
      }

      // Pause mic tracks while processing & speaking so Android routes audio to loudspeaker
      this.setMicTracksEnabled(false);
      void this.sendAudio(blob, finalMime, this.currentContext());
    };

    try {
      recorder.start();
    } catch {
      this.turnOffHandsFree();
      return;
    }

    this.emit({ status: 'listening', error: null });

    const dataBuf = this.vadAnalyser ? new Uint8Array(this.vadAnalyser.fftSize) : null;

    this.vadTimer = window.setInterval(() => {
      if (!this.state.handsFree || !this.recorder || this.recorder.state !== 'recording') {
        this.stopVadLoop();
        return;
      }

      const now = performance.now();
      const elapsed = now - this.segmentStartedAt;

      if (this.vadAnalyser && dataBuf) {
        this.vadAnalyser.getByteTimeDomainData(dataBuf);
        let sumSq = 0;
        for (let i = 0; i < dataBuf.length; i++) {
          const v = (dataBuf[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.sqrt(sumSq / dataBuf.length);
        if (rms >= VAD_THRESHOLD) {
          this.speechDetected = true;
          this.lastVoiceAt = now;
        }
      } else {
        if (elapsed >= 3500) {
          this.speechDetected = true;
          this.stopVadLoop();
          this.stopRecorderOnly();
        }
        return;
      }

      if (this.speechDetected && now - this.lastVoiceAt >= SILENCE_AFTER_SPEECH_MS) {
        this.stopVadLoop();
        this.stopRecorderOnly();
        return;
      }

      if (this.speechDetected && elapsed >= MAX_SEGMENT_MS) {
        this.stopVadLoop();
        this.stopRecorderOnly();
        return;
      }

      if (!this.speechDetected && elapsed >= 10_000) {
        this.stopVadLoop();
        this.stopRecorderOnly();
      }
    }, 60);
  }

  private stopRecorderOnly(): void {
    if (this.recorder && this.recorder.state === 'recording') {
      try {
        this.recorder.stop();
      } catch {
        this.recorder = null;
      }
    }
  }

  private releaseMicStream(): void {
    this.cleanupVad();
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
  }

  private scheduleAutoResumeListen(): void {
    this.clearResumeTimer();
    if (!this.state.handsFree) {
      this.onAudioFocusChange(false);
      this.emit({ status: 'idle' });
      this.scheduleBubbleClear(6500);
      return;
    }
    this.resumeTimer = window.setTimeout(() => {
      if (!this.state.handsFree) return;
      if (this.usingNativeSpeech || (!this.stream && hasAndroidSpeech())) {
        this.usingNativeSpeech = true;
        this.startNativeSpeechTurn();
      } else if (this.stream) {
        this.startNextListeningSegment();
      } else {
        this.onAudioFocusChange(false);
        this.emit({ status: 'idle' });
      }
    }, ECHO_GUARD_MS);
  }

  private clearResumeTimer(): void {
    if (this.resumeTimer !== null) {
      window.clearTimeout(this.resumeTimer);
      this.resumeTimer = null;
    }
  }

  public async sendText(text: string, context: BuddyGameContext): Promise<void> {
    this.audioPlayer?.unlock();
    this.lastContext = context;
    const trimmed = text.trim();
    if (!trimmed || this.state.status === 'thinking') return;

    this.clearResumeTimer();
    this.stopVadLoop();
    this.discardCurrentSegment = true;
    this.stopRecorderOnly();
    stopAndroidSpeech();
    this.setMicTracksEnabled(false);
    this.stopAudioPlayback();
    this.clearBubbleTimeout();
    this.onAudioFocusChange(true);

    this.emit({
      status: 'thinking',
      heard: trimmed,
      reply: null,
      error: null,
    });

    await this.requestBuddy({ text: trimmed }, context);
  }

  private async sendAudio(blob: Blob, mimeType: string, context: BuddyGameContext): Promise<void> {
    this.emit({ status: 'thinking', error: null });
    try {
      const audioBase64 = await blobToBase64(blob);
      await this.requestBuddy({ audioBase64, mimeType, rawBlob: blob }, context);
    } catch {
      this.respondOfflineWithText('', context, blob);
    }
  }

  private respondOfflineWithText(
    heardText: string,
    context: BuddyGameContext,
    rawBlob?: Blob
  ): void {
    const { reply, mood } = buildPlayfulBengaliReply(heardText, context);
    this.history.push(
      { role: 'child', text: heardText || 'কথা!' },
      { role: 'buddy', text: reply }
    );
    if (this.history.length > 8) {
      this.history = this.history.slice(-8);
    }
    this.emit({
      status: 'speaking',
      heard: heardText || 'হ্যালো বন্ধু!',
      reply,
      mood,
      error: null,
    });

    // If Android native TTS is unavailable/not ready AND we have the child's own voice clip,
    // play it back in cute Talking Tom pitch-shifted voice!
    if (rawBlob && (!hasAndroidTts() || !isAndroidTtsReady())) {
      void this.playEchoBlob(rawBlob);
      return;
    }
    this.speakFallbackReply(reply);
  }

  private async playEchoBlob(blob: Blob): Promise<void> {
    try {
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.volume = 1.0;
      audio.playbackRate = this.state.funnyMode ? 1.38 : 1.05;
      if ('preservesPitch' in audio) {
        (audio as HTMLAudioElement & { preservesPitch: boolean }).preservesPitch = false;
      }
      this.activeAudio = audio;
      const done = () => {
        if (this.activeAudio === audio) this.activeAudio = null;
        URL.revokeObjectURL(url);
        this.scheduleAutoResumeListen();
      };
      audio.addEventListener('ended', done, { once: true });
      audio.addEventListener('error', () => {
        URL.revokeObjectURL(url);
        this.speakFallbackReply(this.state.reply || 'হাহাহা! দারুণ বলেছো বাবু!');
      }, { once: true });
      await audio.play();
    } catch {
      this.speakFallbackReply(this.state.reply || 'হাহাহা! দারুণ বলেছো বাবু!');
    }
  }

  private scheduleAutoResumeOrError(errMsg: string): void {
    if (this.state.handsFree && (this.stream || this.usingNativeSpeech)) {
      this.emit({ status: 'error', error: errMsg });
      this.resumeTimer = window.setTimeout(() => {
        if (!this.state.handsFree) return;
        if (this.usingNativeSpeech) this.startNativeSpeechTurn();
        else if (this.stream) this.startNextListeningSegment();
      }, 1500);
      return;
    }
    this.onAudioFocusChange(false);
    this.emit({ status: 'error', error: errMsg });
  }

  private async requestBuddy(
    payload: { text?: string; audioBase64?: string; mimeType?: string; rawBlob?: Blob },
    context: BuddyGameContext
  ): Promise<void> {
    // Always work instantly inside APK even with zero API_BASE_URL, login, or internet!
    if ((isCapacitorNative() && !getApiBaseUrl()) || Date.now() < this.serverBackoffUntil) {
      if (hasAndroidSpeech() && this.stream) {
        // Switch future turns to native SpeechRecognizer so we hear exact Bengali words
        this.releaseMicStream();
        this.usingNativeSpeech = true;
      }
      this.respondOfflineWithText(payload.text || '', context, payload.rawBlob);
      return;
    }

    if (this.abortCtrl) {
      this.abortCtrl.abort();
    }
    const ctrl = new AbortController();
    this.abortCtrl = ctrl;

    try {
      const resp = await fetch(resolveApiUrl('/api/talk'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          text: payload.text,
          audioBase64: payload.audioBase64,
          mimeType: payload.mimeType,
          voice: 'Puck',
          funnyMode: this.state.funnyMode,
          context,
          history: this.history.slice(-6),
        }),
        signal: ctrl.signal,
      });

      const contentType = resp.headers?.get?.('content-type') ?? '';
      if (!resp.ok || (contentType && !contentType.includes('application/json'))) {
        // Likely un-published dev URL returning Google login HTML or server unavailable
        this.serverBackoffUntil = Date.now() + SERVER_BACKOFF_MS;
        if (isCapacitorNative() || hasAndroidTts()) {
          if (hasAndroidSpeech() && this.stream) {
            this.releaseMicStream();
            this.usingNativeSpeech = true;
          }
          this.respondOfflineWithText(payload.text || '', context, payload.rawBlob);
          return;
        }
        const errBody = contentType.includes('application/json')
          ? await resp.json().catch(() => ({} as { error?: string }))
          : {};
        this.scheduleAutoResumeOrError(errBody.error || 'টকিং বন্ধু একটু ব্যস্ত, আবার বলো!');
        return;
      }

      const data = (await resp.json()) as {
        heard?: string;
        reply?: string;
        mood?: BuddyMood;
        audio?: string;
        mimeType?: string;
      };

      this.serverBackoffUntil = 0;
      const heard = data.heard || payload.text || 'হ্যালো!';
      const reply = data.reply || 'হাহাহা! দারুণ বলেছো নোহা!';
      const mood: BuddyMood =
        data.mood === 'laugh' || data.mood === 'excited' || data.mood === 'silly'
          ? data.mood
          : 'happy';

      this.history.push({ role: 'child', text: heard }, { role: 'buddy', text: reply });
      if (this.history.length > 8) {
        this.history = this.history.slice(-8);
      }

      this.emit({
        status: 'speaking',
        heard,
        reply,
        mood,
        error: null,
      });

      if (data.audio) {
        void this.playReplyAudio(data.audio, data.mimeType || 'audio/wav');
      } else {
        this.speakFallbackReply(reply);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      this.serverBackoffUntil = Date.now() + SERVER_BACKOFF_MS;
      if (isCapacitorNative() || hasAndroidTts()) {
        if (hasAndroidSpeech() && this.stream) {
          this.releaseMicStream();
          this.usingNativeSpeech = true;
        }
        this.respondOfflineWithText(payload.text || '', context, payload.rawBlob);
        return;
      }
      this.scheduleAutoResumeOrError('সার্ভারে সংযোগ হয়নি। একটু পরে আবার বলো!');
    } finally {
      if (this.abortCtrl === ctrl) {
        this.abortCtrl = null;
      }
    }
  }

  private speakFallbackReply(text: string): void {
    // 1. Prefer native Android TextToSpeech ONLY if Bengali voice is actually installed on the phone
    if (hasAndroidTts()) {
      const attemptSpeak = (remainingMs: number) => {
        if (this.state.status !== 'speaking') return;
        if (!isAndroidTtsReady() && remainingMs > 0) {
          window.setTimeout(() => attemptSpeak(remainingMs - 120), 120);
          return;
        }
        if (isAndroidBengaliTtsAvailable()) {
          const started = speakViaAndroidTts(text, {
            pitch: this.state.funnyMode ? 1.22 : 1.04,
            rate: this.state.funnyMode ? 1.0 : 0.95,
            onDone: () => this.scheduleAutoResumeListen(),
          });
          if (started) return;
        }
        // Phone lacks Bengali OS TTS voice pack? Play real bundled joyful Bengali MP3 via MediaPlayer!
        if (hasAndroidAudio()) {
          const buddyClips = ['start_0.mp3', 'powerup_0.mp3', 'powerup_1.mp3', 'idle_1.mp3', 'place_4.mp3'];
          const clip = buddyClips[text.length % buddyClips.length];
          const ok = playViaAndroidAudio(clip, () => this.scheduleAutoResumeListen());
          if (ok) return;
        }
        this.scheduleAutoResumeListen();
      };
      attemptSpeak(1400);
      return;
    }

    // 2. Native AndroidAudio fallback even when TTS engine is absent
    if (hasAndroidAudio()) {
      const buddyClips = ['start_0.mp3', 'powerup_0.mp3', 'powerup_1.mp3', 'idle_1.mp3', 'place_4.mp3'];
      const clip = buddyClips[text.length % buddyClips.length];
      const ok = playViaAndroidAudio(clip, () => this.scheduleAutoResumeListen());
      if (ok) return;
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.scheduleAutoResumeListen();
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
      utter.pitch = this.state.funnyMode ? 1.32 : 1.1;
      utter.rate = this.state.funnyMode ? 1.04 : 0.96;
      utter.volume = 1.0;

      const finish = () => this.scheduleAutoResumeListen();
      utter.onend = finish;
      utter.onerror = finish;
      window.setTimeout(finish, Math.max(3800, text.length * 145));
      synth.speak(utter);
    } catch {
      this.scheduleAutoResumeListen();
    }
  }

  private async playReplyAudio(base64: string, mimeType: string): Promise<void> {
    this.stopAudioPlayback();
    const rate = this.state.funnyMode ? 1.12 : 1.0;

    if (this.audioPlayer) {
      const played = await this.audioPlayer.playWavBase64(base64, rate, () => {
        this.scheduleAutoResumeListen();
      });
      if (played) return;
    }

    try {
      const audio = new Audio(`data:${mimeType};base64,${base64}`);
      audio.volume = 1.0;
      if (this.state.funnyMode) {
        audio.playbackRate = rate;
        if ('preservesPitch' in audio) {
          (audio as HTMLAudioElement & { preservesPitch: boolean }).preservesPitch = false;
        }
      }
      this.activeAudio = audio;
      const finish = () => {
        if (this.activeAudio === audio) {
          this.activeAudio = null;
        }
        this.scheduleAutoResumeListen();
      };
      audio.addEventListener('ended', finish, { once: true });
      audio.addEventListener('error', () => {
        if (this.state.reply) this.speakFallbackReply(this.state.reply);
        else finish();
      }, { once: true });
      await audio.play();
    } catch {
      if (this.state.reply) this.speakFallbackReply(this.state.reply);
      else this.scheduleAutoResumeListen();
    }
  }

  private stopAudioPlayback(): void {
    this.audioPlayer?.stopWav();
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.src = '';
      } catch {
        // Ignore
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

  private scheduleBubbleClear(delayMs: number): void {
    this.clearBubbleTimeout();
    this.clearBubbleTimer = window.setTimeout(() => {
      if (this.state.status === 'idle') {
        this.emit({ heard: null, reply: null });
      }
    }, delayMs);
  }

  private clearBubbleTimeout(): void {
    if (this.clearBubbleTimer !== null) {
      window.clearTimeout(this.clearBubbleTimer);
      this.clearBubbleTimer = null;
    }
  }

  public dispose(): void {
    this.turnOffHandsFree();
  }
}
