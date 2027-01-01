import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Heart,
  Home,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatScore, getGroundLabel, isNanaBariPlace, PLACES } from '../game/rules';
import type { HudSnapshot } from '../game/types';
import {
  CrownCoinIcon,
  DoubleScoreIcon,
  HoverboardIcon,
  MagnetIcon,
  SegmentedBar,
  StockingIcon,
  TrophyStarIcon,
} from './GameIcons';

const HERO_PHOTO_SRC = '/portraits/noha.jpg';
const JUHA_PHOTO_SRC = '/portraits/juha.jpg';
const MOM_PHOTO_SRC = '/portraits/ammu.jpg';

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
function toBengaliNum(n: number): string {
  return String(Math.max(0, Math.floor(n)))
    .split('')
    .map((ch) => BENGALI_DIGITS[Number(ch)] ?? ch)
    .join('');
}

interface GameOverlayProps {
  hud: HudSnapshot;
  onStart: () => void;
  onPauseToggle: () => void;
  onReturnTitle: () => void;
  onMuteToggle: () => void;
  onActivateBoard: () => void;
  onLeft: () => void;
  onRight: () => void;
  onJump: () => void;
  onSlide: () => void;
}

export function GameOverlay({
  hud,
  onStart,
  onPauseToggle,
  onReturnTitle,
  onMuteToggle,
  onActivateBoard,
  onLeft,
  onRight,
  onJump,
  onSlide,
}: GameOverlayProps) {
  const showBoardBar = hud.boardRemaining > 0;
  const showX2Bar = hud.x2Remaining > 0;
  const showMagnetBar = hud.magnetRemaining > 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* ==================== TITLE SCREEN ==================== */}
      {hud.phase === 'title' && (
        <div className="pointer-events-none flex h-full w-full flex-col justify-between p-5 sm:p-8 lg:p-10">
          {/* Top-right mute toggle */}
          <div className="flex justify-end">
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.muted ? 'শব্দ চালু করুন' : 'শব্দ বন্ধ করুন'}
              onClick={(e) => {
                e.currentTarget.blur();
                onMuteToggle();
              }}
              className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#7acaff] bg-[#1e80e8] text-white game-btn-shadow transition-transform cursor-pointer"
            >
              {hud.muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
          </div>

          {/* Asymmetric left/bottom hero title lockup over calm blue sky */}
          <div className="flex flex-1 items-end md:items-center pb-4 md:pb-0">
            <div className="flex max-w-md flex-col items-center md:items-start text-center md:text-left mx-auto md:mx-0">
              {/* Smiling Noha, Juha & Ammu photo medallions */}
              <div className="mb-3 flex items-center gap-2.5">
                <div className="flex flex-col items-center">
                  <div className="relative h-20 w-20 sm:h-22 sm:w-22 shrink-0 overflow-hidden rounded-full border-4 border-[#fff6e5] shadow-[0_6px_0_#a32556,0_12px_24px_rgba(16,42,86,0.4)] bg-[#e84a84]">
                    <img
                      src={HERO_PHOTO_SRC}
                      alt="নোহার ছবি"
                      className="h-full w-full object-cover object-center"
                    />
                  </div>
                  <span className="mt-0.5 text-xs font-bold text-white hud-stroke-sm">নোহা</span>
                </div>
                <div className="flex flex-col items-center">
                  <div className="relative h-18 w-18 sm:h-20 sm:w-20 shrink-0 overflow-hidden rounded-full border-4 border-[#ffe6ed] shadow-[0_5px_0_#9e4860,0_10px_20px_rgba(16,42,86,0.38)] bg-[#df9fa3]">
                    <img
                      src={JUHA_PHOTO_SRC}
                      alt="জুহার ছবি"
                      className="h-full w-full object-cover object-center"
                    />
                  </div>
                  <span className="mt-0.5 text-xs font-bold text-white hud-stroke-sm">জুহা</span>
                </div>
                <div className="flex flex-col items-center">
                  <div className="relative h-14 w-14 sm:h-16 sm:w-16 shrink-0 overflow-hidden rounded-full border-3 border-[#ffe8b3] shadow-[0_5px_0_#8f5c1a,0_10px_20px_rgba(16,42,86,0.35)] bg-[#f4c77b]">
                    <img
                      src={MOM_PHOTO_SRC}
                      alt="আম্মু"
                      className="h-full w-full object-cover object-center"
                    />
                  </div>
                  <span className="mt-0.5 text-xs font-bold text-[#ffe899] hud-stroke-sm">আম্মু</span>
                </div>
                {hud.bestScore > 0 && (
                  <div className="flex flex-col items-start pl-1">
                    <span className="text-xs font-semibold text-[#ffe88a] hud-stroke-sm">
                      সর্বোচ্চ স্কোর
                    </span>
                    <span className="font-game-num text-2xl sm:text-3xl font-bold text-white hud-stroke">
                      {formatScore(hud.bestScore)}
                    </span>
                  </div>
                )}
              </div>

              {/* Bespoke SVG Title Emblem */}
              <svg
                viewBox="0 0 430 124"
                className="w-[310px] sm:w-[390px] h-auto drop-shadow-[0_6px_0_rgba(16,42,86,0.6)]"
                role="img"
                aria-label="নোহা ও জুহার নানাবাড়ির পথে"
              >
                <text
                  x="215"
                  y="50"
                  textAnchor="middle"
                  fill="#ffea57"
                  stroke="#102a56"
                  strokeWidth="10"
                  paintOrder="stroke fill"
                  fontFamily="Hind Siliguri, sans-serif"
                  fontWeight="700"
                  fontSize="44"
                >
                  নোহা ও জুহার
                </text>
                <text
                  x="215"
                  y="102"
                  textAnchor="middle"
                  fill="#ffffff"
                  stroke="#102a56"
                  strokeWidth="11"
                  paintOrder="stroke fill"
                  fontFamily="Hind Siliguri, sans-serif"
                  fontWeight="700"
                  fontSize="42"
                >
                  নানাবাড়ির পথে
                </text>
              </svg>

              {/* Primary Play CTA */}
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onStart();
                }}
                className="pointer-events-auto mt-5 flex items-center justify-center gap-3 rounded-2xl border-3 border-[#ffe0ec] bg-[#e84a84] px-10 py-3.5 text-2xl font-bold text-white game-btn-pink transition-transform hover:brightness-105 cursor-pointer whitespace-nowrap"
              >
                <Play className="h-6 w-6 fill-current" />
                <span>খেলুন</span>
              </button>
            </div>
          </div>

          {/* Route & gentle controls footer */}
          <div className="flex flex-col gap-1 text-center md:text-left">
            <p className="text-xs sm:text-sm font-bold text-[#ffec8a] hud-stroke-sm">
              {PLACES.map((p, i) => (isNanaBariPlace(i) ? `★${p}` : p)).join(' → ')} (★ নানাবাড়ি)
            </p>
            <p className="text-sm sm:text-base font-semibold text-white hud-stroke-sm">
              ← → লেন বদল · ↑ উঁচু লাফ (২ বার) · ↓ স্লাইড · ৩ বার আঘাত হলে আম্মু ধরবে
            </p>
          </div>
        </div>
      )}

      {/* ==================== PLAYING HUD ==================== */}
      {hud.phase === 'playing' && (
        <div className="pointer-events-none flex h-full w-full flex-col justify-between px-3 pb-[max(2.6rem,env(safe-area-inset-bottom))] pt-[max(2.2rem,env(safe-area-inset-top))] sm:p-5">
          {/* Top HUD container (clean flex stack on phones so NOTHING overlaps!) */}
          <div className="flex flex-col gap-1.5 w-full">
            {/* Row 1: Score + Lives (left) | Controls + Mini Twin Avatar (right) */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1 sm:gap-2">
                  <TrophyStarIcon className="h-7 w-7 sm:h-10 sm:w-10 shrink-0" />
                  <span
                    data-testid="hud-score"
                    className="font-game-num text-xl sm:text-4xl font-bold tracking-wide text-white hud-stroke leading-none"
                  >
                    {formatScore(hud.score)}
                  </span>
                  <span
                    className={`font-game-num text-base sm:text-3xl font-bold -rotate-6 leading-none ml-0.5 ${
                      hud.x2Remaining > 0
                        ? 'text-[#66ff7a] hud-stroke'
                        : 'text-[#ffde3b] hud-stroke-gold'
                    }`}
                  >
                    x{hud.effectiveMultiplier}
                  </span>
                </div>

                <div className="flex items-center gap-2.5 pl-0.5">
                  <div className="flex items-center gap-1">
                    <CrownCoinIcon className="h-5 w-5 sm:h-7 sm:w-7 shrink-0" />
                    <span
                      data-testid="hud-coins"
                      className="font-game-num text-base sm:text-2xl font-bold text-white hud-stroke-sm leading-none"
                    >
                      {hud.coins}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <StockingIcon className="h-5 w-5 sm:h-7 sm:w-7 shrink-0" />
                    <span className="font-game-num text-sm sm:text-xl font-bold text-[#ffec8a] hud-stroke-sm leading-none">
                      {hud.stockings}/{hud.stockingTarget}
                    </span>
                  </div>
                </div>

                {/* Mother mini badge + 3 rosy life hearts */}
                <div className="flex items-center gap-1 pl-0.5">
                  <div className="h-7 w-7 sm:h-8 sm:w-8 overflow-hidden rounded-full border-2 border-[#ffe8b3] bg-[#f4c77b] shadow-[0_2px_0_#102a56]">
                    <img
                      src={MOM_PHOTO_SRC}
                      alt="আম্মু"
                      className="h-full w-full object-cover object-center"
                    />
                  </div>
                  <div className="flex items-center gap-0.5 sm:gap-1" aria-label={`সুযোগ বাকি ${hud.lives}`}>
                    {Array.from({ length: hud.maxLives }).map((_, i) => (
                      <Heart
                        key={i}
                        className={`h-5 w-5 sm:h-7 sm:w-7 drop-shadow-[0_2px_0_rgba(16,42,86,0.85)] transition-transform ${
                          i < hud.lives
                            ? 'fill-[#ff4f7a] text-[#fff0f4] scale-100'
                            : 'fill-[#283c63]/65 text-[#95b1d6]/70 scale-90'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Desktop-only centered green highway signboard */}
              <div
                data-testid="hud-place"
                className="hidden sm:flex flex-col items-center pointer-events-none"
              >
                <div
                  className={`flex items-center gap-2 rounded-2xl border-3 px-6 py-2 shadow-[0_5px_0_#6e1446] whitespace-nowrap ${
                    hud.groundKind === 'broken'
                      ? 'border-[#ffdd55] bg-[#a8182e]/96'
                      : hud.groundKind === 'tunnel'
                        ? 'border-[#ff9ee6] bg-[#6f1e78]/95'
                        : hud.groundKind === 'skyway'
                          ? 'border-[#fff0fa] bg-[#e03e8c]/95'
                          : hud.groundKind === 'slipper'
                            ? 'border-[#ffd1f0] bg-[#d82e78]/95'
                            : hud.isNanaBari
                              ? 'border-[#ffe252] bg-[#0b7346]/96'
                              : 'border-[#ffc2e2] bg-[#b52267]/95'
                  }`}
                >
                  <MapPin className="h-7 w-7 shrink-0 text-[#ffde4d]" />
                  <span className="text-3xl font-extrabold tracking-wide text-white leading-none drop-shadow-[0_2px_0_rgba(0,0,0,0.4)]">
                    {toBengaliNum(hud.placeIndex + 1)}। {hud.placeName}
                  </span>
                  <span className="ml-1 rounded-lg bg-white/22 px-2 py-0.5 text-sm font-bold text-[#fff8fc]">
                    {getGroundLabel(hud.groundKind)}
                  </span>
                  {hud.isNanaBari && (
                    <span className="ml-1 flex items-center gap-0.5 rounded-lg bg-[#d92d4f] px-2 py-0.5 text-sm font-bold text-[#fff4c2]">
                      <Star className="h-3.5 w-3.5 fill-current" />
                      নানাবাড়ি
                    </span>
                  )}
                </div>
              </div>

              {/* Top-right Controls + Real Child Portrait & Best Score */}
              <div className="flex flex-col items-end gap-1.5">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label={hud.muted ? 'শব্দ চালু করুন' : 'শব্দ বন্ধ করুন'}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onMuteToggle();
                    }}
                    className="pointer-events-auto flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-xl border-2 border-[#7acaff] bg-[#1e80e8] text-white game-btn-shadow cursor-pointer"
                  >
                    {hud.muted ? <VolumeX className="h-4 w-4 sm:h-5 sm:w-5" /> : <Volume2 className="h-4 w-4 sm:h-5 sm:w-5" />}
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label="বিরতি"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onPauseToggle();
                    }}
                    className="pointer-events-auto flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-xl border-2 border-[#7acaff] bg-[#1e80e8] text-white game-btn-shadow cursor-pointer"
                  >
                    <Pause className="h-4 w-4 sm:h-5 sm:w-5 fill-current" />
                  </button>
                </div>

                {/* Noha & Juha twin portrait card + Best score */}
                <div className="flex flex-col items-center">
                  <div className="flex items-center -space-x-2">
                    <div className="h-9 w-9 sm:h-13 sm:w-13 overflow-hidden rounded-xl border-2 sm:border-3 border-[#fff3d6] bg-[#e84a84] shadow-[0_3px_0_#102a56]">
                      <img
                        src={HERO_PHOTO_SRC}
                        alt="নোহা"
                        className="h-full w-full object-cover object-center"
                      />
                    </div>
                    <div className="h-8 w-8 sm:h-12 sm:w-12 overflow-hidden rounded-xl border-2 sm:border-3 border-[#ffe6ed] bg-[#df9fa3] shadow-[0_3px_0_#102a56]">
                      <img
                        src={JUHA_PHOTO_SRC}
                        alt="জুহা"
                        className="h-full w-full object-cover object-center"
                      />
                    </div>
                  </div>
                  <span className="font-game-num mt-0.5 text-xs sm:text-base font-bold text-[#ffec80] hud-stroke-sm leading-none">
                    {hud.bestScore}
                  </span>
                </div>
              </div>
            </div>

            {/* Mobile-only clean centered highway signboard below Row 1 (zero overlap!) */}
            <div className="flex sm:hidden justify-center w-full pointer-events-none">
              <div
                className={`flex items-center gap-1.5 rounded-xl border-2 px-3 py-1 shadow-[0_3px_0_#6e1446] whitespace-nowrap ${
                  hud.groundKind === 'broken'
                    ? 'border-[#ffdd55] bg-[#a8182e]/96'
                    : hud.groundKind === 'tunnel'
                      ? 'border-[#ff9ee6] bg-[#6f1e78]/95'
                      : hud.groundKind === 'skyway'
                        ? 'border-[#fff0fa] bg-[#e03e8c]/95'
                        : hud.groundKind === 'slipper'
                          ? 'border-[#ffd1f0] bg-[#d82e78]/95'
                          : hud.isNanaBari
                            ? 'border-[#ffe252] bg-[#0b7346]/95'
                            : 'border-[#ffc2e2] bg-[#b52267]/95'
                }`}
              >
                <MapPin className="h-4 w-4 shrink-0 text-[#ffde4d]" />
                <span className="text-xs font-extrabold tracking-wide text-white leading-none">
                  {toBengaliNum(hud.placeIndex + 1)}। {hud.placeName}
                </span>
                <span className="rounded bg-white/22 px-1.5 py-0.5 text-[10px] font-bold text-[#fff8fc] leading-none">
                  {getGroundLabel(hud.groundKind)}
                </span>
                {hud.isNanaBari && (
                  <span className="ml-0.5 flex items-center gap-0.5 rounded bg-[#d92d4f] px-1.5 py-0.5 text-[10px] font-bold text-[#fff4c2]">
                    <Star className="h-2.5 w-2.5 fill-current" />
                    নানাবাড়ি
                  </span>
                )}
              </div>
            </div>

            {/* Live Bengali commentary pill cleanly below top bar (never overlaps avatars!) */}
            {hud.commentaryText && (
              <div className="flex justify-center w-full pointer-events-none">
                <div
                  data-testid="hud-commentary"
                  className="flex max-w-[94vw] sm:max-w-lg items-center gap-1.5 rounded-xl border-2 border-[#ffe27a] bg-[#163a70]/92 px-3 py-1 text-xs sm:text-sm font-bold text-[#fff7d6] shadow-[0_3px_0_rgba(10,25,52,0.65)]"
                >
                  <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-[#ffd84d]" />
                  <span className="truncate">{hud.commentaryText}</span>
                </div>
              </div>
            )}

            {/* Brief alert toast cleanly in flow below commentary */}
            {hud.toastText && (
              <div className="flex justify-center w-full pointer-events-none">
                <div className="rounded-xl border-2 border-[#ffe27a] bg-[#e84a84]/94 px-3.5 py-0.5 text-xs sm:text-base font-bold text-white shadow-[0_3px_0_rgba(12,35,70,0.55)] whitespace-nowrap">
                  {hud.toastText}
                </div>
              </div>
            )}
          </div>

          {/* Bottom row: Power-ups | Big kid-friendly touch arrows | Hoverboard */}
          <div className="flex items-end justify-between gap-2 pb-1">
            {/* Bottom-left active timed buffs */}
            <div className="flex flex-col gap-2 min-w-14">
              {showX2Bar && (
                <div className="flex items-center gap-1.5">
                  <DoubleScoreIcon className="h-8 w-8 shrink-0" />
                  <SegmentedBar ratio={hud.x2Remaining / hud.x2Duration} />
                </div>
              )}
              {showMagnetBar && (
                <div className="flex items-center gap-1.5">
                  <MagnetIcon className="h-8 w-8 shrink-0" />
                  <SegmentedBar ratio={hud.magnetRemaining / hud.magnetDuration} />
                </div>
              )}
            </div>

            {/* Big friendly tap arrow buttons for 4-year-olds */}
            <div className="pointer-events-auto flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                tabIndex={-1}
                aria-label="বামে যান"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onLeft();
                }}
                className="flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-2xl border-2 border-[#9cd6ff] bg-[#1d7ce2]/88 text-white game-btn-shadow active:translate-y-0.5 cursor-pointer"
              >
                <ArrowLeft className="h-7 w-7 stroke-[2.8]" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="উঁচু লাফ দিন"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onJump();
                }}
                className="flex h-13 w-13 sm:h-15 sm:w-15 items-center justify-center rounded-2xl border-2 border-[#b5ffcf] bg-[#22b561]/92 text-white game-btn-green active:translate-y-0.5 cursor-pointer"
              >
                <ArrowUp className="h-8 w-8 stroke-[3]" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="নিচে স্লাইড করুন"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSlide();
                }}
                className="flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-2xl border-2 border-[#ffe899] bg-[#f29f24]/92 text-white shadow-[0_4px_0_#995508] active:translate-y-0.5 cursor-pointer"
              >
                <ArrowDown className="h-7 w-7 stroke-[2.8]" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="ডানে যান"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onRight();
                }}
                className="flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-2xl border-2 border-[#9cd6ff] bg-[#1d7ce2]/88 text-white game-btn-shadow active:translate-y-0.5 cursor-pointer"
              >
                <ArrowRight className="h-7 w-7 stroke-[2.8]" />
              </button>
            </div>

            {/* Bottom-right Hoverboard button + active bar */}
            <div className="flex items-end gap-2">
              {showBoardBar && (
                <div className="flex items-center gap-1.5">
                  <HoverboardIcon className="h-8 w-8 shrink-0" />
                  <SegmentedBar ratio={hud.boardRemaining / hud.boardDuration} />
                </div>
              )}
              <button
                type="button"
                tabIndex={-1}
                aria-label="স্লে হোভারবোর্ড চালু করুন"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onActivateBoard();
                }}
                className="pointer-events-auto relative flex h-13 w-13 sm:h-15 sm:w-15 flex-col items-center justify-center rounded-2xl border-3 border-[#7acaff] bg-[#185fb3]/90 text-white game-btn-shadow cursor-pointer"
              >
                <HoverboardIcon className="h-8 w-8 sm:h-9 sm:w-9" />
                <span className="font-game-num absolute -top-2 -right-2 flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-[#102a56] bg-[#ffcb2d] px-1 text-xs font-bold text-[#102a56]">
                  {hud.boardCount}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== PAUSED MODAL ==================== */}
      {hud.phase === 'paused' && (
        <div className="pointer-events-auto flex h-full w-full items-center justify-center bg-[#0d2852]/55 p-4">
          <div className="score-card-panel flex w-full max-w-sm flex-col items-center rounded-3xl p-6 text-center">
            <h2 className="text-3xl font-bold text-white hud-stroke">বিরতি</h2>

            <div className="mt-5 flex w-full flex-col gap-3">
              <button
                type="button"
                onClick={onPauseToggle}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#b5ffcf] bg-[#22b561] py-3 text-xl font-bold text-white game-btn-green cursor-pointer"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>চালিয়ে যান</span>
              </button>

              <button
                type="button"
                data-start="true"
                onClick={onStart}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#ffe0ec] bg-[#e84a84] py-3 text-xl font-bold text-white game-btn-pink cursor-pointer"
              >
                <RotateCcw className="h-5 w-5" />
                <span>নতুন করে শুরু</span>
              </button>

              <button
                type="button"
                onClick={onReturnTitle}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#8ecbff] bg-[#1e74d4] py-2.5 text-lg font-bold text-white game-btn-shadow cursor-pointer"
              >
                <Home className="h-5 w-5" />
                <span>মূল পাতা</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== GAME OVER SCORE CARD (matches screenshot 7!) ==================== */}
      {hud.phase === 'gameover' && (
        <div className="pointer-events-auto flex h-full w-full items-center justify-center bg-[#286bb8]/65 p-4">
          <div className="score-card-panel relative flex w-full max-w-sm flex-col items-center rounded-3xl px-6 pt-12 pb-6 text-center">
            {/* Overlapping Noha, Juha & Ammu photo badges */}
            <div className="absolute -top-11 flex items-center -space-x-3">
              <div className="h-18 w-18 overflow-hidden rounded-full border-4 border-[#fff6e5] bg-[#e84a84] shadow-[0_5px_0_#102a56]">
                <img
                  src={HERO_PHOTO_SRC}
                  alt="নোহার ছবি"
                  className="h-full w-full object-cover object-center"
                />
              </div>
              <div className="h-17 w-17 overflow-hidden rounded-full border-4 border-[#ffe6ed] bg-[#df9fa3] shadow-[0_5px_0_#102a56]">
                <img
                  src={JUHA_PHOTO_SRC}
                  alt="জুহার ছবি"
                  className="h-full w-full object-cover object-center"
                />
              </div>
              <div className="h-15 w-15 overflow-hidden rounded-full border-4 border-[#ffe8b3] bg-[#f4c77b] shadow-[0_5px_0_#102a56]">
                <img
                  src={MOM_PHOTO_SRC}
                  alt="আম্মু"
                  className="h-full w-full object-cover object-center"
                />
              </div>
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold text-white hud-stroke">
              {hud.crashReason === 'pit' ? 'খাদে পড়ে গেছো!' : 'আম্মু ধরে ফেলেছে!'}
            </h2>

            <p className="mt-1 flex items-center gap-1 text-sm font-bold text-[#ffe57f] hud-stroke-sm">
              <MapPin className="h-4 w-4" />
              <span>
                {toBengaliNum(hud.placeIndex + 1)}। {hud.placeName}
              </span>
            </p>

            {hud.newRecord && (
              <p className="mt-0.5 text-sm font-bold text-[#8effb0] hud-stroke-sm">
                নতুন রেকর্ড!
              </p>
            )}

            {/* Score row well */}
            <div className="score-row-well mt-4 flex w-full items-center justify-between rounded-xl px-5 py-3">
              <span className="font-game-num text-2xl font-bold text-[#ffcb2d] hud-stroke-sm">
                ×{hud.effectiveMultiplier}
              </span>
              <span
                data-testid="gameover-score"
                className="font-game-num text-3xl font-bold text-white"
              >
                {hud.score}
              </span>
            </div>

            {/* Coins row well */}
            <div className="score-row-well mt-3 flex w-full items-center justify-between rounded-xl px-5 py-2.5">
              <CrownCoinIcon className="h-8 w-8" />
              <span
                data-testid="gameover-coins"
                className="font-game-num text-2xl font-bold text-white"
              >
                {hud.coins}
              </span>
            </div>

            {/* Best score metadata */}
            <div className="mt-3 flex items-center gap-2 text-sm font-semibold text-[#e6f3ff]">
              <span>সর্বোচ্চ:</span>
              <span className="font-game-num text-base font-bold text-[#ffe57f]">
                {hud.bestScore}
              </span>
              <span aria-hidden="true">·</span>
              <span>দূরত্ব:</span>
              <span className="font-game-num text-base font-bold text-white">
                {hud.distance}মি
              </span>
            </div>

            {/* Actions */}
            <div className="mt-5 flex w-full gap-3">
              <button
                type="button"
                data-start="true"
                onClick={onStart}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-[#b5ffcf] bg-[#22b561] py-3 text-xl font-bold text-white game-btn-green cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-5 w-5" />
                <span>আবার খেলুন</span>
              </button>
              <button
                type="button"
                aria-label="মূল পাতা"
                onClick={onReturnTitle}
                className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border-2 border-[#8ecbff] bg-[#1e74d4] text-white game-btn-shadow cursor-pointer"
              >
                <Home className="h-6 w-6" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
