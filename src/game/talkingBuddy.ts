/**
 * Hands-free Talking Tom–style playful AI buddy controller.
 *
 * - Tap the mic ONCE to turn ON continuous live conversation mode (`handsFree: true`).
 * - Uses Web Audio AnalyserNode voice-activity detection (VAD) so as soon as the
 *   child speaks and pauses (~850ms), the clip is sent immediately to /api/talk
 *   (fast gemini-3.5-flash-lite + streaming gemini-3.8-flash-tts -> ~2.3s total!).
 * - Plays the cheerful Bengali voice reply through the unlocked AudioContext,
 *   then AUTOMATICALLY reopens listening after a brief echo guard (no re-tapping!).
 */

import { getApiBaseUrl, isCapacitorNative, resolveApiUrl } from './apiBase';
import { hasAndroidTts, speakViaAndroidTts, stopAndroidTts } from './nativeTts';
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

const VAD_THRESHOLD = 0.022;      // RMS loudness threshold to detect child speaking
const SILENCE_AFTER_SPEECH_MS = 850; // Snappy pause detection so replies start immediately
const MAX_SEGMENT_MS = 4500;      // Safety cap per spoken turn
const ECHO_GUARD_MS = 320;        // Brief gap after buddy finishes speaking before listening again
const MIN_BLOB_BYTES = 1100;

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

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.emit({
        status: 'error',
        handsFree: false,
        panelOpen: true,
        error: 'এই ব্রাউজারে মাইক্রোফোন সাপোর্ট নেই। নিচের বাটন ট্যাপ করে কথা বলো!',
      });
      return;
    }

    if (typeof MediaRecorder === 'undefined') {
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
    if (!this.state.handsFree || !this.stream) return;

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
        // Fallback when AnalyserNode is unavailable: send every 3.5s chunk
        if (elapsed >= 3500) {
          this.speechDetected = true;
          this.stopVadLoop();
          this.stopRecorderOnly();
        }
        return;
      }

      // As soon as child finishes a sentence and pauses ~850ms, send IMMEDIATELY!
      if (this.speechDetected && now - this.lastVoiceAt >= SILENCE_AFTER_SPEECH_MS) {
        this.stopVadLoop();
        this.stopRecorderOnly();
        return;
      }

      // Safety cap per sentence
      if (this.speechDetected && elapsed >= MAX_SEGMENT_MS) {
        this.stopVadLoop();
        this.stopRecorderOnly();
        return;
      }

      // Keep buffer lean during long silence (recycle every 10s with zero API call)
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
    if (!this.state.handsFree || !this.stream) {
      this.onAudioFocusChange(false);
      this.emit({ status: 'idle' });
      this.scheduleBubbleClear(6500);
      return;
    }
    // Brief echo guard after buddy finishes talking so it never hears its own reply
    this.resumeTimer = window.setTimeout(() => {
      if (this.state.handsFree && this.stream) {
        this.startNextListeningSegment();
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
      await this.requestBuddy({ audioBase64, mimeType }, context);
    } catch {
      this.scheduleAutoResumeOrError('কথাটা পাঠানো যায়নি। আবার বলো বাবু!');
    }
  }

  private scheduleAutoResumeOrError(errMsg: string): void {
    if (this.state.handsFree && this.stream) {
      this.emit({ status: 'error', error: errMsg });
      this.resumeTimer = window.setTimeout(() => {
        if (this.state.handsFree && this.stream) {
          this.startNextListeningSegment();
        }
      }, 1500);
      return;
    }
    this.onAudioFocusChange(false);
    this.emit({ status: 'error', error: errMsg });
  }

  private async requestBuddy(
    payload: { text?: string; audioBase64?: string; mimeType?: string },
    context: BuddyGameContext
  ): Promise<void> {
    if (isCapacitorNative() && !getApiBaseUrl()) {
      const offlineReplies = [
        'হাহাহা! দারুণ বলেছো নোহা! চলো জুহাকে নিয়ে নানাবাড়ি দৌড়াই!',
        'ওয়াও বাবু! আম্মু কিন্তু পেছনে আসছে, জোরে লাফ দাও!',
        'মজা! বেতাগী, ঝোপখালী, মোল্লাবাড়ি— ছুটছে দুই বোন!',
      ];
      const reply = offlineReplies[Math.floor(Math.random() * offlineReplies.length)];
      this.emit({
        status: 'speaking',
        heard: payload.text || 'হ্যালো বন্ধু!',
        reply,
        mood: 'happy',
        error: null,
      });
      this.speakFallbackReply(reply);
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
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          voice: 'Puck',
          funnyMode: this.state.funnyMode,
          context,
          history: this.history.slice(-6),
        }),
        signal: ctrl.signal,
      });

      if (!resp.ok) {
        const errBody = await resp.json().catch(() => ({} as { error?: string }));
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
      if (isCapacitorNative() || hasAndroidTts()) {
        const offlineReplies = [
          'হাহাহা! দারুণ বলেছো নোহা! চলো জুহাকে নিয়ে নানাবাড়ি দৌড়াই!',
          'ওয়াও বাবু! আম্মু কিন্তু পেছনে আসছে, জোরে লাফ দাও!',
          'মজা! বেতাগী, ঝোপখালী, মোল্লাবাড়ি— ছুটছে দুই বোন!',
        ];
        const reply = offlineReplies[Math.floor(Math.random() * offlineReplies.length)];
        this.emit({
          status: 'speaking',
          heard: payload.text || 'হ্যালো বন্ধু!',
          reply,
          mood: 'happy',
          error: null,
        });
        this.speakFallbackReply(reply);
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
    // Prefer native Android TextToSpeech inside Capacitor APK WebView
    if (hasAndroidTts()) {
      const attemptSpeak = (remainingMs: number) => {
        if (this.state.status !== 'speaking') return;
        const ready =
          typeof window === 'undefined' ||
          typeof window.AndroidTTS?.isReady !== 'function' ||
          window.AndroidTTS.isReady();
        if (!ready && remainingMs > 0) {
          window.setTimeout(() => attemptSpeak(remainingMs - 120), 120);
          return;
        }
        const started = speakViaAndroidTts(text, {
          pitch: this.state.funnyMode ? 1.42 : 1.18,
          rate: this.state.funnyMode ? 1.1 : 1.02,
          onDone: () => this.scheduleAutoResumeListen(),
        });
        if (!started) {
          this.scheduleAutoResumeListen();
        }
      };
      attemptSpeak(1200);
      return;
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
      utter.pitch = this.state.funnyMode ? 1.52 : 1.22;
      utter.rate = this.state.funnyMode ? 1.12 : 1.04;
      utter.volume = 1.0;

      const finish = () => this.scheduleAutoResumeListen();
      utter.onend = finish;
      utter.onerror = finish;
      synth.speak(utter);
    } catch {
      this.scheduleAutoResumeListen();
    }
  }

  private async playReplyAudio(base64Wav: string, mime: string): Promise<void> {
    this.stopAudioPlayback();
    const rate = this.state.funnyMode ? 1.12 : 1.0;
    const finish = () => this.scheduleAutoResumeListen();

    if (this.audioPlayer) {
      const played = await this.audioPlayer.playWavBase64(base64Wav, rate, finish);
      if (played) return;
    }

    try {
      const audio = new Audio(`data:${mime};base64,${base64Wav}`);
      audio.volume = 1.0;
      if (this.state.funnyMode) {
        audio.preservesPitch = false;
        audio.playbackRate = rate;
      }
      this.activeAudio = audio;

      const finishEl = () => {
        if (this.activeAudio === audio) {
          this.activeAudio = null;
        }
        finish();
      };

      audio.addEventListener('ended', finishEl, { once: true });
      audio.addEventListener('error', finishEl, { once: true });

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => finishEl());
      }
    } catch {
      finish();
    }
  }

  private stopAudioPlayback(): void {
    stopAndroidTts();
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
  }

  private scheduleBubbleClear(ms: number): void {
    this.clearBubbleTimeout();
    this.clearBubbleTimer = window.setTimeout(() => {
      if (this.state.status === 'idle' && !this.state.handsFree) {
        this.emit({ heard: null, reply: null });
      }
    }, ms);
  }

  private clearBubbleTimeout(): void {
    if (this.clearBubbleTimer !== null) {
      window.clearTimeout(this.clearBubbleTimer);
      this.clearBubbleTimer = null;
    }
  }

  public dispose(): void {
    this.clearResumeTimer();
    this.stopVadLoop();
    this.discardCurrentSegment = true;
    this.stopRecorderOnly();
    this.releaseMicStream();
    this.stopAudioPlayback();
    this.clearBubbleTimeout();
    if (this.abortCtrl) {
      this.abortCtrl.abort();
      this.abortCtrl = null;
    }
    this.onAudioFocusChange(false);
  }
}
