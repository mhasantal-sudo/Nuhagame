import { useCallback, useEffect, useRef, useState } from 'react';
import { GameOverlay } from './components/GameOverlay';
import { TalkingBuddyUI } from './components/TalkingBuddyUI';
import { WinterRunnerEngine } from './game/engine';
import {
  BASE_MULTIPLIER_START,
  MAX_LIVES,
  PLACES,
  POWER_BOARD_DURATION,
  POWER_MAGNET_DURATION,
  POWER_X2_DURATION,
  STOCKING_TARGET,
} from './game/rules';
import { TalkingBuddyController, type BuddyState } from './game/talkingBuddy';
import type { HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  score: 0,
  bestScore: 0,
  coins: 0,
  totalCoins: 0,
  stockings: 0,
  stockingTarget: STOCKING_TARGET,
  baseMultiplier: BASE_MULTIPLIER_START,
  effectiveMultiplier: BASE_MULTIPLIER_START,
  x2Remaining: 0,
  x2Duration: POWER_X2_DURATION,
  boardRemaining: 0,
  boardDuration: POWER_BOARD_DURATION,
  magnetRemaining: 0,
  magnetDuration: POWER_MAGNET_DURATION,
  boardCount: 5,
  distance: 0,
  guardClose: false,
  lives: MAX_LIVES,
  maxLives: MAX_LIVES,
  placeIndex: 0,
  placeName: PLACES[0],
  isNanaBari: false,
  groundKind: 'highway',
  commentaryText: null,
  commentaryError: null,
  newRecord: false,
  crashReason: null,
  muted: false,
  toastText: null,
};

const INITIAL_BUDDY: BuddyState = {
  status: 'idle',
  handsFree: false,
  heard: null,
  reply: null,
  mood: 'happy',
  error: null,
  funnyMode: true,
  panelOpen: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<WinterRunnerEngine | null>(null);
  const buddyRef = useRef<TalkingBuddyController | null>(null);
  const hudRef = useRef<HudSnapshot>(INITIAL_HUD);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [buddy, setBuddy] = useState<BuddyState>(INITIAL_BUDDY);
  const [webglError, setWebglError] = useState<boolean>(false);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    let engine: WinterRunnerEngine;
    try {
      engine = new WinterRunnerEngine(el, (nextHud) => {
        hudRef.current = nextHud;
        setHud(nextHud);
      });
    } catch {
      setWebglError(true);
      return;
    }
    engineRef.current = engine;

    const buddyController = new TalkingBuddyController(
      (nextBuddy) => setBuddy(nextBuddy),
      (focused) => engineRef.current?.setBuddyAudioFocus(focused),
      {
        unlock: () => engineRef.current?.unlockAudio(),
        playWavBase64: (b64, rate, onEnd) =>
          engineRef.current
            ? engineRef.current.playBuddyWav(b64, rate, onEnd)
            : Promise.resolve(false),
        stopWav: () => engineRef.current?.stopBuddyWav(),
      },
      () => {
        const h = hudRef.current;
        return {
          placeName: h.placeName,
          isNanaBari: h.isNanaBari,
          lives: h.lives,
          coins: h.coins,
          groundKind: h.groundKind,
        };
      }
    );
    buddyRef.current = buddyController;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startRun();
    }

    return () => {
      buddyController.dispose();
      buddyRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const getBuddyContext = useCallback(() => {
    const h = hudRef.current;
    return {
      placeName: h.placeName,
      isNanaBari: h.isNanaBari,
      lives: h.lives,
      coins: h.coins,
      groundKind: h.groundKind,
    };
  }, []);

  const handleStart = useCallback(() => {
    engineRef.current?.startRun();
  }, []);

  const handlePauseToggle = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleReturnTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  const handleMuteToggle = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleActivateBoard = useCallback(() => {
    engineRef.current?.activateHoverboard();
  }, []);

  const handleLeft = useCallback(() => {
    engineRef.current?.shiftLane(-1);
  }, []);

  const handleRight = useCallback(() => {
    engineRef.current?.shiftLane(1);
  }, []);

  const handleJump = useCallback(() => {
    engineRef.current?.triggerJump();
  }, []);

  const handleSlide = useCallback(() => {
    engineRef.current?.triggerSlide();
  }, []);

  const handleBuddyMicToggle = useCallback(() => {
    void buddyRef.current?.toggleListening(getBuddyContext());
  }, [getBuddyContext]);

  const handleBuddyPanelToggle = useCallback(() => {
    buddyRef.current?.togglePanel();
  }, []);

  const handleBuddyFunnyToggle = useCallback(() => {
    buddyRef.current?.toggleFunnyMode();
  }, []);

  const handleBuddySendText = useCallback(
    (text: string) => {
      void buddyRef.current?.sendText(text, getBuddyContext());
    },
    [getBuddyContext]
  );

  const handleBuddyClearError = useCallback(() => {
    buddyRef.current?.clearError();
  }, []);

  if (webglError) {
    return (
      <main className="flex h-screen w-screen flex-col items-center justify-center bg-[#79B7F5] p-6 text-center text-white">
        <div className="score-card-panel max-w-sm rounded-3xl p-6">
          <h1 className="text-2xl font-bold hud-stroke">নোহা ও জুহার নানাবাড়ির পথে</h1>
          <p className="mt-3 text-base font-semibold">
            এই ব্রাউজারে ৩ডি গ্রাফিক্স চালু হয়নি। অনুগ্রহ করে পেজটি রিলোড করুন অথবা আধুনিক ব্রাউজারে খুলুন।
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded-2xl border-2 border-[#ffe0ec] bg-[#e84a84] px-6 py-2.5 text-lg font-bold text-white game-btn-pink cursor-pointer"
          >
            আবার চেষ্টা করুন
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#79B7F5]">
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />
      <GameOverlay
        hud={hud}
        onStart={handleStart}
        onPauseToggle={handlePauseToggle}
        onReturnTitle={handleReturnTitle}
        onMuteToggle={handleMuteToggle}
        onActivateBoard={handleActivateBoard}
        onLeft={handleLeft}
        onRight={handleRight}
        onJump={handleJump}
        onSlide={handleSlide}
      />
      <TalkingBuddyUI
        buddy={buddy}
        phase={hud.phase}
        onToggleMic={handleBuddyMicToggle}
        onTogglePanel={handleBuddyPanelToggle}
        onToggleFunnyMode={handleBuddyFunnyToggle}
        onSendText={handleBuddySendText}
        onClearError={handleBuddyClearError}
      />
    </main>
  );
}
