import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

// Shared standard Gemini client for Talking Tom chat/multimodal reasoning
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta Gemini client for TTS (gemini-3.8-flash-lite-tts requires v1beta)
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ALLOWED_VOICES = new Set(['Puck', 'Kore', 'Zephyr', 'Charon', 'Fenrir']);
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/m4a',
  'audio/ogg',
  'audio/wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/aac',
]);

// Bounded in-memory LRU + persistent disk cache so repeated commentary never re-hits TTS quota
const TTS_CACHE_MAX = 128;
const TTS_CACHE_DIR = path.resolve(__dirname, '.tts-cache');
const TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const;
const ttsCache = new Map<string, string>();
const ttsInFlight = new Map<string, Promise<string>>();
const modelCooldownUntil = new Map<string, number>();

function getMinTtsCooldownMs(): number {
  const now = Date.now();
  let minRemaining = Number.POSITIVE_INFINITY;
  for (const model of TTS_MODELS) {
    const until = modelCooldownUntil.get(model) ?? 0;
    const rem = Math.max(0, until - now);
    if (rem < minRemaining) minRemaining = rem;
  }
  return Number.isFinite(minRemaining) ? minRemaining : 0;
}

function ensureTtsCacheDir(): void {
  try {
    if (!fs.existsSync(TTS_CACHE_DIR)) {
      fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });
    }
  } catch {
    // Ignore read-only filesystem edge cases; in-memory cache still works
  }
}
ensureTtsCacheDir();

function hashTtsKey(key: string): string {
  return crypto.createHash('sha256').update(key).digest('hex');
}

function getCachedTts(key: string): string | undefined {
  const mem = ttsCache.get(key);
  if (mem !== undefined) {
    ttsCache.delete(key);
    ttsCache.set(key, mem);
    return mem;
  }
  const hashed = hashTtsKey(key);
  const filePath = path.resolve(TTS_CACHE_DIR, `${hashed}.b64`);
  if (!filePath.startsWith(TTS_CACHE_DIR + path.sep)) return undefined;
  try {
    if (fs.existsSync(filePath)) {
      const diskVal = fs.readFileSync(filePath, 'utf8').trim();
      if (diskVal.length > 0) {
        setMemoryTts(key, diskVal);
        return diskVal;
      }
    }
  } catch {
    // Ignore cache read error
  }
  return undefined;
}

function setMemoryTts(key: string, value: string): void {
  if (ttsCache.has(key)) {
    ttsCache.delete(key);
  } else if (ttsCache.size >= TTS_CACHE_MAX) {
    const oldest = ttsCache.keys().next().value;
    if (oldest !== undefined) {
      ttsCache.delete(oldest);
    }
  }
  ttsCache.set(key, value);
}

function setCachedTts(key: string, value: string): void {
  setMemoryTts(key, value);
  const hashed = hashTtsKey(key);
  const filePath = path.resolve(TTS_CACHE_DIR, `${hashed}.b64`);
  if (!filePath.startsWith(TTS_CACHE_DIR + path.sep)) return;
  try {
    ensureTtsCacheDir();
    fs.writeFileSync(filePath, value, 'utf8');
    // Prune oldest disk cache entries if exceeding cap
    const files = fs.readdirSync(TTS_CACHE_DIR).filter((f) => f.endsWith('.b64'));
    if (files.length > TTS_CACHE_MAX) {
      const sorted = files
        .map((f) => ({ f, mtime: fs.statSync(path.join(TTS_CACHE_DIR, f)).mtimeMs }))
        .sort((a, b) => a.mtime - b.mtime);
      for (let i = 0; i < sorted.length - TTS_CACHE_MAX; i++) {
        fs.unlinkSync(path.join(TTS_CACHE_DIR, sorted[i].f));
      }
    }
  } catch {
    // Ignore cache write errors
  }
}

function parseRetryAfterMs(errMessage: string): number {
  const m = errMessage.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
  if (m && (m[1] || m[2] || m[3])) {
    const hours = Number(m[1] || 0);
    const mins = Number(m[2] || 0);
    const secs = Number(m[3] || 0);
    const totalMs = Math.round((hours * 3600 + mins * 60 + secs) * 1000);
    if (totalMs > 0) {
      return Math.max(15_000, Math.min(24 * 3600_000, totalMs));
    }
  }
  return 60_000;
}

function isRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /RESOURCE_EXHAUSTED|too_many_requests|rate limit|429/i.test(msg);
}

class TtsQuotaError extends Error {
  public readonly retryAfterMs: number;
  constructor(message: string, retryAfterMs: number) {
    super(message);
    this.name = 'TtsQuotaError';
    this.retryAfterMs = retryAfterMs;
  }
}

// Simple in-memory rate limiter per IP
const RATE_WINDOW_MS = 60_000;
const TTS_LIMIT_PER_MIN = 45;
const TALK_LIMIT_PER_MIN = 24;
const rateBuckets = new Map<string, number[]>();

function checkRateLimit(bucketKey: string, maxRequests: number): boolean {
  const now = Date.now();
  const timestamps = (rateBuckets.get(bucketKey) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= maxRequests) {
    rateBuckets.set(bucketKey, timestamps);
    return false;
  }
  timestamps.push(now);
  rateBuckets.set(bucketKey, timestamps);
  return true;
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'local';
}

function stripControlChars(input: string): string {
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}

function normalizeAudioMime(rawMime: string): string {
  const base = rawMime.split(';')[0].trim().toLowerCase();
  if (base === 'audio/x-m4a') return 'audio/mp4';
  return base;
}

function formatGeminiError(err: unknown): { status: number; message: string; retryAfterMs?: number } {
  if (err instanceof TtsQuotaError) {
    return {
      status: 429,
      message: 'ফ্রি ভয়েস কোটা শেষ হয়ে গেছে। ফোনের/ব্রাউজারের ভয়েস দিয়ে চালানো হচ্ছে।',
      retryAfterMs: err.retryAfterMs,
    };
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (!process.env.GEMINI_API_KEY) {
    return { status: 503, message: 'সার্ভারে ভয়েস এআই কী (GEMINI_API_KEY) সেট করা নেই। Settings > Secrets থেকে কী চেক করুন।' };
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(msg)) {
    return { status: 403, message: 'ভয়েস এআই কী সঠিক নয়। Settings > Secrets প্যানেলে কী যাচাই করুন।' };
  }
  if (isRateLimitError(err)) {
    return {
      status: 429,
      message: 'ফ্রি ভয়েস কোটা শেষ হয়ে গেছে। একটু পরে আবার চেষ্টা করুন অথবা Settings > Secrets-এ বিলিং চালু করা কী ব্যবহার করুন।',
      retryAfterMs: parseRetryAfterMs(msg),
    };
  }
  return { status: 500, message: 'ভয়েস সার্ভারে সমস্যা হয়েছে। একটু পরে আবার চেষ্টা করুন।' };
}

function pcmToWavBuffer(pcmChunks: Buffer[], sampleRate = 24000, channels = 1, bitDepth = 16): Buffer {
  const pcmData = Buffer.concat(pcmChunks);
  const header = Buffer.alloc(44);
  const byteRate = (sampleRate * channels * bitDepth) / 8;
  const blockAlign = (channels * bitDepth) / 8;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmData.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitDepth, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmData.length, 40);
  return Buffer.concat([header, pcmData]);
}

async function synthesizeBengaliWav(
  text: string,
  voice: string,
  style: string
): Promise<string> {
  const cacheKey = `${voice}|${style}|${text}`;
  const cached = getCachedTts(cacheKey);
  if (cached) return cached;

  const pending = ttsInFlight.get(cacheKey);
  if (pending) return pending;

  const job = (async () => {
    try {
      let lastQuotaRetryMs = 0;
      let lastErr: unknown = null;
      const now = Date.now();

      for (const model of TTS_MODELS) {
        const cooldown = modelCooldownUntil.get(model) ?? 0;
        if (now < cooldown) {
          const rem = cooldown - now;
          if (lastQuotaRetryMs === 0 || rem < lastQuotaRetryMs) lastQuotaRetryMs = rem;
          continue;
        }

        try {
          // Stream raw PCM (24kHz mono 16-bit LE) and wrap to WAV with zero hidden 429 retry stalls
          const stream = await audioAi.interactions.create(
            {
              model,
              input: [
                {
                  type: 'text',
                  text,
                  annotations: [
                    {
                      type: 'speech_metadata',
                      style,
                    },
                  ],
                },
              ],
              response_format: { type: 'audio' },
              generation_config: {
                speech_config: [
                  {
                    language: 'bn-BD',
                    voice,
                  },
                ],
              },
              stream: true,
              store: false,
            },
            { retries: { strategy: 'none' }, timeout_ms: 8500 }
          );

          const pcmChunks: Buffer[] = [];
          for await (const ev of stream) {
            if (ev.event_type === 'step.delta' && ev.delta.type === 'audio' && ev.delta.data) {
              pcmChunks.push(Buffer.from(ev.delta.data, 'base64'));
            }
          }

          if (pcmChunks.length === 0) {
            throw new Error(`TTS (${model}) streamed empty audio data`);
          }

          const wavBuf = pcmToWavBuffer(pcmChunks, 24000, 1, 16);
          const audioData = wavBuf.toString('base64');
          setCachedTts(cacheKey, audioData);
          return audioData;
        } catch (err) {
          lastErr = err;
          if (isRateLimitError(err)) {
            const msg = err instanceof Error ? err.message : String(err);
            const retryMs = parseRetryAfterMs(msg);
            modelCooldownUntil.set(model, Date.now() + retryMs);
            if (lastQuotaRetryMs === 0 || retryMs < lastQuotaRetryMs) lastQuotaRetryMs = retryMs;
            console.warn(`[api/tts] ${model} rate-limited (${Math.round(retryMs / 1000)}s); trying next voice model`);
            continue;
          }
          console.warn(`[api/tts] ${model} failed:`, err instanceof Error ? err.message : String(err));
        }
      }

      if (lastQuotaRetryMs > 0 && (!lastErr || isRateLimitError(lastErr))) {
        throw new TtsQuotaError('All TTS models rate-limited', lastQuotaRetryMs);
      }
      throw lastErr instanceof Error ? lastErr : new Error('All TTS models unavailable');
    } finally {
      ttsInFlight.delete(cacheKey);
    }
  })();

  ttsInFlight.set(cacheKey, job);
  return job;
}

const TALK_SYSTEM_INSTRUCTION = `তুমি "টকিং বন্ধু" — ৪ বছর বয়সী ছোট বাচ্চা নোহা এবং তার ছোট কিউট বোন জুহার সবচেয়ে মজার, আদুরে, খেলার সাথী (ঠিক টকিং টম এর মতো মজার কথা বলা বন্ধু)।
নিয়মাবলি:
১. সবসময় খুবই মিষ্টি, হাসিখুশি, মজার ও সহজ বাংলা ভাষায় কথা বলবে।
২. উত্তর হবে একদম ছোট ও চটপটে — মাত্র ১টি ছোট মজার বাক্য (মোট ৬ থেকে ১২ শব্দের মধ্যে), যাতে দ্রুত জবাব দিয়ে বাচ্চার সাথে মজা করে কথা বলা যায়।
৩. বাচ্চা যা বলবে তার মজার ও প্রাসঙ্গিক জবাব দাও; কখনো কখনো বাচ্চার বলা মজার কথাটা আদুরেভাবে একটু নকল করে বা হাসি দিয়ে জবাব দাও!
৪. প্রয়োজনে নোহা, জুহা, আম্মু (যে পেছনে ধাওয়া করছে) এবং নানাবাড়ি (ঝোপখালী, বেতাগী, মোল্লাবাড়ি) এর কথা মজার ছলে উল্লেখ করো।
৫. কখনোই বড়দের জটিল শব্দ, ইংরেজি ব্যাখ্যা, খারাপ বা ভয় দেখানোর কথা বলবে না।
৬. যদি অডিওতে কিছু স্পষ্ট না শোনা যায় বা শুধু হাসি/শব্দ শোনা যায়, তাহলে মজা করে বলো যে কী দারুণ আওয়াজ, আবার বলো নোহা!
৭. আউটপুট অবশ্যই JSON ফরম্যাটে দিবে: { "heard": "...", "reply": "...", "mood": "happy" | "laugh" | "excited" | "silly" }।`;

const app = express();
app.set('trust proxy', 1);

const ALLOWED_ORIGINS = new Set<string>([
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
]);
if (process.env.APP_URL) {
  try {
    ALLOWED_ORIGINS.add(new URL(process.env.APP_URL).origin);
  } catch {
    // Ignore malformed APP_URL
  }
}

app.use('/api', (req: Request, res: Response, next) => {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.use(express.json({ limit: '6mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  const retryAfterMs = getMinTtsCooldownMs();
  res.json({
    ok: true,
    voiceConfigured: Boolean(process.env.GEMINI_API_KEY),
    ttsCoolingDown: retryAfterMs > 0,
    retryAfterMs,
  });
});

app.post('/api/tts', async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  if (!checkRateLimit(`tts:${ip}`, TTS_LIMIT_PER_MIN)) {
    res.status(429).json({ error: 'একটু থামুন, অনেক দ্রুত ভয়েস চাওয়া হচ্ছে।', quotaLimited: true, retryAfterMs: 15_000 });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ error: 'সার্ভারে GEMINI_API_KEY পাওয়া যায়নি। Settings > Secrets চেক করুন।' });
    return;
  }

  const rawText = typeof req.body?.text === 'string' ? stripControlChars(req.body.text) : '';
  if (!rawText || rawText.length > 320) {
    res.status(400).json({ error: 'সঠিক বাংলা লেখা দিন (সর্বোচ্চ ৩২০ অক্ষর)।' });
    return;
  }

  const rawVoice = typeof req.body?.voice === 'string' ? req.body.voice.trim() : 'Puck';
  const voice = ALLOWED_VOICES.has(rawVoice) ? rawVoice : 'Puck';

  const rawStyle = typeof req.body?.style === 'string' ? stripControlChars(req.body.style) : '';
  const style =
    rawStyle.length > 0 && rawStyle.length <= 180
      ? rawStyle
      : 'Very cheerful, playful, bright, excited young Bengali kid sports commentator cheering happily for kids playing a fun game';

  try {
    const audioBase64 = await synthesizeBengaliWav(rawText, voice, style);
    res.json({ audio: audioBase64, mimeType: 'audio/wav' });
  } catch (err) {
    if (err instanceof TtsQuotaError) {
      const { message, retryAfterMs } = formatGeminiError(err);
      res.json({
        audio: null,
        mimeType: null,
        quotaLimited: true,
        retryAfterMs,
        error: message,
      });
      return;
    }
    console.error('[api/tts] Error:', err);
    const { status, message, retryAfterMs } = formatGeminiError(err);
    res.status(status).json({
      error: message,
      quotaLimited: status === 429,
      retryAfterMs,
    });
  }
});

interface ChatHistoryTurn {
  role: 'child' | 'buddy';
  text: string;
}

function sanitizeHistory(raw: unknown): ChatHistoryTurn[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: ChatHistoryTurn[] = [];
  for (const item of raw.slice(-6)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as { role?: unknown; text?: unknown };
    const role = rec.role === 'child' ? 'child' : rec.role === 'buddy' ? 'buddy' : null;
    const text = typeof rec.text === 'string' ? stripControlChars(rec.text).slice(0, 180) : '';
    if (role && text) {
      cleaned.push({ role, text });
    }
  }
  return cleaned;
}

app.post('/api/talk', async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  if (!checkRateLimit(`talk:${ip}`, TALK_LIMIT_PER_MIN)) {
    res.status(429).json({ error: 'টকিং বন্ধু একটু দম নিচ্ছে, কয়েক সেকেন্ড পরে আবার বলো!' });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ error: 'সার্ভারে GEMINI_API_KEY পাওয়া যায়নি। Settings > Secrets চেক করুন।' });
    return;
  }

  const rawText = typeof req.body?.text === 'string' ? stripControlChars(req.body.text).slice(0, 240) : '';
  const rawAudio = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
  const rawMime = typeof req.body?.mimeType === 'string' ? normalizeAudioMime(req.body.mimeType) : '';

  if (!rawText && !rawAudio) {
    res.status(400).json({ error: 'মাইক্রোফোনে কিছু বলুন অথবা একটি প্রশ্ন বেছে নিন।' });
    return;
  }

  if (rawAudio) {
    if (rawAudio.length > 5_200_000) {
      res.status(413).json({ error: 'অডিওটি অনেক বড় হয়ে গেছে। ছোট করে বলো!' });
      return;
    }
    if (!ALLOWED_AUDIO_MIMES.has(rawMime)) {
      res.status(400).json({ error: 'এই অডিও ফরম্যাটটি সমর্থিত নয়।' });
      return;
    }
  }

  const rawVoice = typeof req.body?.voice === 'string' ? req.body.voice.trim() : 'Puck';
  const voice = ALLOWED_VOICES.has(rawVoice) ? rawVoice : 'Puck';
  const funnyMode = Boolean(req.body?.funnyMode);

  // Sanitized game state context
  const ctxPlace = typeof req.body?.context?.placeName === 'string'
    ? stripControlChars(req.body.context.placeName).slice(0, 40)
    : 'বরিশাল';
  const ctxNanaBari = Boolean(req.body?.context?.isNanaBari);
  const ctxLives = Number.isFinite(Number(req.body?.context?.lives)) ? Math.max(0, Math.min(3, Number(req.body.context.lives))) : 3;
  const ctxCoins = Number.isFinite(Number(req.body?.context?.coins)) ? Math.max(0, Math.min(999999, Math.floor(Number(req.body.context.coins)))) : 0;
  const ctxGround = req.body?.context?.groundKind === 'dirt'
    ? 'উঁচু-নিচু কাঁচা মাটির রাস্তা'
    : req.body?.context?.groundKind === 'river'
      ? 'নদীর কাঠের নৌকা'
      : 'পিচ ঢালা পাকা রাস্তা';

  const history = sanitizeHistory(req.body?.history);
  const historySummary = history.length
    ? `\nআগের কথা:\n${history.map((h) => `${h.role === 'child' ? 'বাবু' : 'তুমি'}: ${h.text}`).join('\n')}`
    : '';

  const contextPrompt = `গেমের বর্তমান অবস্থা: স্থান "${ctxPlace}"${ctxNanaBari ? ' (নানাবাড়ি!)' : ''}, রাস্তা: ${ctxGround}, কয়েন: ${ctxCoins}, সুযোগ বাকি: ${ctxLives}।${historySummary}`;

  try {
    const inputBlocks: Array<
      | { type: 'audio'; mime_type: string; data: string }
      | { type: 'text'; text: string }
    > = [];

    if (rawAudio) {
      inputBlocks.push({
        type: 'audio',
        mime_type: rawMime,
        data: rawAudio,
      });
      inputBlocks.push({
        type: 'text',
        text: `${contextPrompt}\nএই অডিওতে বাবু (নোহা/জুহা) কী বলল তা শুনে বাংলায় "heard" এ লেখো, আর টকিং টমের মতো মজার ও আদুরে বাংলা জবাব "reply" এ দাও।`,
      });
    } else {
      inputBlocks.push({
        type: 'text',
        text: `${contextPrompt}\nবাবু (নোহা/জুহা) বলল: "${rawText}"। এর মজার, আদুরে, ছোট বাংলা জবাব দাও।`,
      });
    }

    let chatInteraction;
    try {
      // Ultra-fast ~1.2s multimodal audio/text reply for snappy Talking Tom experience
      chatInteraction = await ai.interactions.create(
        {
          model: 'gemini-3.5-flash-lite',
          input: inputBlocks,
          system_instruction: TALK_SYSTEM_INSTRUCTION,
          generation_config: {
            thinking_level: 'minimal',
          },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                heard: {
                  type: 'string',
                  description: 'Short Bengali transcription of what the child said.',
                },
                reply: {
                  type: 'string',
                  description: 'Very short playful Bengali reply (6-10 words max, 1 tiny sentence).',
                },
                mood: {
                  type: 'string',
                  enum: ['happy', 'laugh', 'excited', 'silly'],
                },
              },
              required: ['heard', 'reply', 'mood'],
            },
          },
          store: false,
        },
        { retries: { strategy: 'none' }, timeout_ms: 9500 }
      );
    } catch (fastErr) {
      console.warn('[api/talk] gemini-3.5-flash-lite fallback to gemini-helium:', fastErr instanceof Error ? fastErr.message : String(fastErr));
      chatInteraction = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputBlocks,
        system_instruction: TALK_SYSTEM_INSTRUCTION,
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              heard: { type: 'string' },
              reply: { type: 'string' },
              mood: { type: 'string', enum: ['happy', 'laugh', 'excited', 'silly'] },
            },
            required: ['heard', 'reply', 'mood'],
          },
        },
        store: false,
      });
    }

    const jsonText = chatInteraction.output_text?.trim() || '{}';
    let parsed: { heard?: string; reply?: string; mood?: string } = {};
    try {
      parsed = JSON.parse(jsonText) as { heard?: string; reply?: string; mood?: string };
    } catch {
      parsed = { heard: rawText || 'হ্যালো!', reply: jsonText.slice(0, 140), mood: 'happy' };
    }

    const heard = stripControlChars(parsed.heard || rawText || 'মজার কথা!').slice(0, 160);
    const reply = stripControlChars(parsed.reply || 'হাহাহা! দারুণ বলেছো নোহা! চলো নানাবাড়ি দৌড়াই!').slice(0, 220);
    const mood =
      parsed.mood === 'laugh' || parsed.mood === 'excited' || parsed.mood === 'silly'
        ? parsed.mood
        : 'happy';

    const style = funnyMode
      ? 'Extra silly, giggly, squeaky cute cartoon buddy like Talking Tom speaking joyfully in Bengali to a happy toddler'
      : 'Very warm, playful, cheerful young Bengali friend giggling and talking sweetly to a 4-year-old child';

    let audioBase64: string | null = null;
    let ttsLimited = false;
    let retryAfterMs: number | undefined;

    try {
      audioBase64 = await synthesizeBengaliWav(reply, voice, style);
    } catch (ttsErr) {
      if (ttsErr instanceof TtsQuotaError || isRateLimitError(ttsErr)) {
        ttsLimited = true;
        retryAfterMs = ttsErr instanceof TtsQuotaError ? ttsErr.retryAfterMs : parseRetryAfterMs(String(ttsErr));
      } else {
        console.warn('[api/talk] TTS fallback used:', ttsErr instanceof Error ? ttsErr.message : String(ttsErr));
        ttsLimited = true;
      }
    }

    res.json({
      heard,
      reply,
      mood,
      audio: audioBase64,
      mimeType: audioBase64 ? 'audio/wav' : null,
      ttsLimited,
      retryAfterMs,
    });
  } catch (err) {
    if (!isRateLimitError(err)) {
      console.error('[api/talk] Error:', err);
    }
    const { status, message, retryAfterMs } = formatGeminiError(err);
    res.status(status).json({ error: message, retryAfterMs });
  }
});

async function startServer(): Promise<void> {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`[server] Running on http://${HOST}:${PORT} (${isProd ? 'prod' : 'dev'})`);
  });
}

startServer().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});
