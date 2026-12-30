import { useState } from 'react';
import {
  Loader2,
  MessageCircle,
  Mic,
  MicOff,
  Send,
  Smile,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type { BuddyState } from '../game/talkingBuddy';
import type { GamePhase } from '../game/types';

interface TalkingBuddyUIProps {
  buddy: BuddyState;
  phase: GamePhase;
  onToggleMic: () => void;
  onTogglePanel: () => void;
  onToggleFunnyMode: () => void;
  onSendText: (text: string) => void;
  onClearError: () => void;
}

const QUICK_PHRASES = [
  'হ্যালো বন্ধু! কেমন আছো?',
  'একটা মজার কথা বলো!',
  'নানাবাড়ি আর কত দূর?',
];

export function TalkingBuddyUI({
  buddy,
  phase,
  onToggleMic,
  onTogglePanel,
  onToggleFunnyMode,
  onSendText,
  onClearError,
}: TalkingBuddyUIProps) {
  const [draft, setDraft] = useState('');

  if (phase === 'paused') return null;

  const isListening = buddy.status === 'listening';
  const isThinking = buddy.status === 'thinking';
  const isSpeaking = buddy.status === 'speaking';
  const isPlaying = phase === 'playing';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    setDraft('');
    onSendText(cleaned);
  };

  // Position mic button cleanly clear of title lockup, portraits, and bottom arrow buttons
  const dockClass = isPlaying
    ? 'fixed left-2.5 sm:left-4 bottom-28 sm:bottom-24 z-30 flex flex-col items-start gap-2'
    : 'fixed right-3 sm:right-5 bottom-[max(1.5rem,env(safe-area-inset-bottom))] sm:bottom-6 z-30 flex flex-col items-end gap-2';

  const bubbleAlignClass = isPlaying
    ? 'fixed top-28 sm:top-34 left-1/2 -translate-x-1/2 z-30'
    : 'fixed top-4 left-1/2 -translate-x-1/2 z-30';

  return (
    <>
      {/* Live Talking Tom–style conversation bubble */}
      {(isListening || isThinking || buddy.reply || buddy.error) && (
        <div
          data-testid="buddy-bubble"
          className={`${bubbleAlignClass} pointer-events-auto max-w-[92vw] sm:max-w-md rounded-2xl border-3 px-4 py-2.5 shadow-[0_6px_0_rgba(10,25,52,0.72)] transition-all ${
            buddy.error
              ? 'border-[#ffb3c6] bg-[#9c1d40]/96 text-white'
              : isListening
                ? 'border-[#9effc7] bg-[#0e7a4d]/96 text-white'
                : 'border-[#ffe26a] bg-[#163a75]/96 text-[#fff9e2]'
          }`}
        >
          {buddy.error ? (
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs sm:text-sm font-bold leading-snug">{buddy.error}</p>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={onClearError}
                className="shrink-0 rounded-lg bg-white/15 p-1 hover:bg-white/25 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : isListening ? (
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#38f28f] text-[#073b24] animate-pulse">
                <Mic className="h-4 w-4 stroke-[2.8]" />
              </span>
              <div className="leading-tight">
                <p className="text-sm sm:text-base font-extrabold">শুনছি বাবু... বলো!</p>
                <p className="text-[11px] text-[#d6ffe6]">
                  কথা শেষ করলেই সাথে সাথে জবাব দিবে (বন্ধ করতে মাইকে ট্যাপ করো)
                </p>
              </div>
            </div>
          ) : isThinking ? (
            <div className="flex items-center gap-2">
              <Loader2 className="h-5 w-5 animate-spin text-[#ffe26a]" />
              <span className="text-sm sm:text-base font-bold">টকিং বন্ধু ভাবছে...</span>
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              {buddy.heard && (
                <p className="text-[11px] sm:text-xs font-semibold text-[#b9e0ff] leading-tight">
                  তুমি বললে: “{buddy.heard}”
                </p>
              )}
              <div className="flex items-start gap-2">
                <span
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#ffcb2d] text-[#102a56] ${
                    isSpeaking ? 'animate-bounce' : ''
                  }`}
                >
                  {isSpeaking ? (
                    <Volume2 className="h-4 w-4 stroke-[2.6]" />
                  ) : buddy.mood === 'excited' || buddy.mood === 'silly' ? (
                    <Sparkles className="h-4 w-4 stroke-[2.4]" />
                  ) : (
                    <Smile className="h-4 w-4 stroke-[2.4]" />
                  )}
                </span>
                <p
                  data-testid="buddy-reply"
                  className="text-sm sm:text-base font-bold text-white leading-snug"
                >
                  {buddy.reply}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Expandable quick-talk chat panel + Talking Tom mic button */}
      <div className={dockClass}>
        {buddy.panelOpen && (
          <div
            data-testid="buddy-panel"
            className="pointer-events-auto w-72 sm:w-80 rounded-2xl border-3 border-[#ffe27a] bg-[#14376d]/96 p-3 text-white shadow-[0_6px_0_#0b1f42]"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/15">
              <div className="flex items-center gap-1.5">
                <Smile className="h-5 w-5 text-[#ffcb2d]" />
                <span className="text-sm font-extrabold">টকিং বন্ধু</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onToggleFunnyMode}
                  className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold cursor-pointer transition-colors ${
                    buddy.funnyMode
                      ? 'border-[#ffe27a] bg-[#e84a84] text-white'
                      : 'border-white/30 bg-white/10 text-[#d8ebff]'
                  }`}
                >
                  {buddy.funnyMode ? 'ফানি কণ্ঠ: চালু' : 'ফানি কণ্ঠ: বন্ধ'}
                </button>
                <button
                  type="button"
                  aria-label="প্যানেল বন্ধ করুন"
                  onClick={onTogglePanel}
                  className="rounded-lg bg-white/10 p-1 hover:bg-white/20 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Quick kid-friendly starter buttons */}
            <div className="mt-2.5 flex flex-col gap-1.5">
              {QUICK_PHRASES.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  disabled={isThinking}
                  onClick={() => onSendText(phrase)}
                  className="w-full rounded-xl border border-[#8ecbff]/60 bg-[#1e5cb3]/90 px-3 py-2 text-left text-xs sm:text-sm font-bold leading-relaxed text-white hover:bg-[#2770d4] active:translate-y-0.5 disabled:opacity-50 cursor-pointer"
                >
                  {phrase}
                </button>
              ))}
            </div>

            {/* Text input fallback for parents or devices without a mic */}
            <form onSubmit={handleSubmit} className="mt-2.5 flex items-center gap-1.5">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={180}
                placeholder="লিখে কথা বলো..."
                className="flex-1 min-w-0 rounded-xl border-2 border-[#7acaff]/70 bg-[#0d274f] px-3 py-1.5 text-xs sm:text-sm font-semibold text-white placeholder:text-[#98beeb] focus:outline-none focus:border-[#ffe27a]"
              />
              <button
                type="submit"
                disabled={isThinking || !draft.trim()}
                aria-label="পাঠান"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#b5ffcf] bg-[#22b561] text-white disabled:opacity-45 cursor-pointer"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        )}

        {/* Main tactile mic + chat buttons */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            tabIndex={-1}
            data-testid="buddy-mic-btn"
            aria-label={buddy.handsFree ? 'মাইক বন্ধ করুন' : 'টকিং বন্ধুর সাথে কথা বলুন'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMic();
            }}
            className={`relative flex items-center gap-1.5 rounded-2xl border-3 px-3 sm:px-3.5 py-2 sm:py-2.5 font-extrabold text-white shadow-[0_5px_0_rgba(10,25,52,0.85)] active:translate-y-0.5 cursor-pointer transition-transform ${
              buddy.handsFree && isListening
                ? 'border-[#b5ffcf] bg-[#1cb861] scale-105 animate-pulse'
                : buddy.handsFree && isThinking
                  ? 'border-[#ffe27a] bg-[#2170d6] scale-105'
                  : isSpeaking
                    ? 'border-[#fff1a8] bg-[#f29f24] scale-105'
                    : buddy.handsFree
                      ? 'border-[#b5ffcf] bg-[#179950]'
                      : 'border-[#ffe27a] bg-[#e84a84] hover:scale-105'
            }`}
          >
            {buddy.handsFree && isListening ? (
              <MicOff className="h-5 w-5 sm:h-6 sm:w-6 shrink-0" />
            ) : isThinking ? (
              <Loader2 className="h-5 w-5 sm:h-6 sm:w-6 shrink-0 animate-spin" />
            ) : (
              <Mic className="h-5 w-5 sm:h-6 sm:w-6 shrink-0" />
            )}
            <span className="text-xs sm:text-sm whitespace-nowrap leading-none">
              {isThinking
                ? 'ভাবছে...'
                : isSpeaking
                  ? 'বলছে!'
                  : buddy.handsFree
                    ? 'শুনছি...'
                    : 'কথা বলো'}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="buddy-chat-btn"
            aria-label="কথা লেখার বক্স খুলুন"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePanel();
            }}
            className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-2xl border-2 border-[#8ecbff] bg-[#1c6fd1]/95 text-white shadow-[0_4px_0_#0f386e] active:translate-y-0.5 cursor-pointer"
          >
            <MessageCircle className="h-5 w-5" />
          </button>
        </div>
      </div>
    </>
  );
}
