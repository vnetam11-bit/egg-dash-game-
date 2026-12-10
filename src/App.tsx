import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Heart,
  Infinity as InfinityIcon,
  Loader2,
  Palette,
  PlayCircle,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { EggyGameEngine, HudSnapshot } from './game/engine';
import { EggColorId, loadSavedEggColor, saveEggColor } from './game/eggColors';
import { MAX_LIVES } from './game/level';
import {
  getLevelConfig,
  loadEndlessBest,
  loadGameCompleted,
  loadHighestUnlockedLevel,
  saveEndlessBest,
  saveGameCompleted,
  saveHighestUnlockedLevel,
  TOTAL_LEVELS,
} from './game/progression';
import {
  AD_NOT_READY_MESSAGE,
  ADMOB_CONFIG,
  disableMedianBannerIfAvailable,
  isMedianWebView,
  loadAdsRemoved,
  saveAdsRemoved,
  showMedianRewardedAd,
} from './game/admob';
import { SoundManager } from './game/sound';
import { VictoryConfetti } from './components/VictoryConfetti';
import { CustomizeModal } from './components/CustomizeModal';

function createInitialHud(level: number): HudSnapshot {
  const cfg = getLevelConfig(level, false, 1);
  return {
    status: 'MENU',
    lives: MAX_LIVES,
    maxLives: MAX_LIVES,
    timeLeft: cfg.timeLimit,
    timeLimit: cfg.timeLimit,
    elapsedRunTime: 0,
    progress: 0,
    loseReason: '',
    loseCause: null,
    level: cfg.level,
    isEndless: false,
    endlessStage: 0,
    tier: cfg.tier,
  };
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<EggyGameEngine | null>(null);
  const soundRef = useRef<SoundManager | null>(null);

  const [highestUnlockedLevel, setHighestUnlockedLevel] = useState<number>(() =>
    loadHighestUnlockedLevel()
  );
  const [selectedLevel, setSelectedLevel] = useState<number>(() => loadHighestUnlockedLevel());
  const [gameCompleted, setGameCompleted] = useState<boolean>(() => loadGameCompleted());
  const [endlessBest, setEndlessBest] = useState<number>(() => loadEndlessBest());
  const [hud, setHud] = useState<HudSnapshot>(() => createInitialHud(loadHighestUnlockedLevel()));
  const [muted, setMuted] = useState(false);
  const [eggColor, setEggColor] = useState<EggColorId>(() => loadSavedEggColor());
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [adsRemoved, setAdsRemoved] = useState<boolean>(() => loadAdsRemoved());
  const [removeAdsModalOpen, setRemoveAdsModalOpen] = useState(false);
  const [watchingAd, setWatchingAd] = useState(false);
  const [adLoadingNative, setAdLoadingNative] = useState(false);
  const [adError, setAdError] = useState<string | null>(null);
  const [adProgress, setAdProgress] = useState(0);
  const [adSecondsLeft, setAdSecondsLeft] = useState(3);
  const [reviveToast, setReviveToast] = useState<string | null>(null);
  const [leftPressed, setLeftPressed] = useState(false);
  const [rightPressed, setRightPressed] = useState(false);
  const [jumpPressed, setJumpPressed] = useState(false);

  // Track active touch pointer IDs per control for reliable multi-touch
  const leftPointersRef = useRef<Set<number>>(new Set());
  const rightPointersRef = useRef<Set<number>>(new Set());
  const jumpPointersRef = useRef<Set<number>>(new Set());
  const modalOpenRef = useRef(false);
  const prevStatusRef = useRef<HudSnapshot['status']>('MENU');
  const adTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const anyModalOpen = customizeOpen || watchingAd || adLoadingNative || removeAdsModalOpen;
    modalOpenRef.current = anyModalOpen;
    engineRef.current?.setPaused(anyModalOpen);
    if (anyModalOpen) {
      setLeftPressed(false);
      setRightPressed(false);
      setJumpPressed(false);
    }
  }, [customizeOpen, watchingAd, adLoadingNative, removeAdsModalOpen]);

  useEffect(() => {
    return () => {
      if (adTimerRef.current !== null) window.clearInterval(adTimerRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const sound = new SoundManager();
    soundRef.current = sound;

    const initialColor = loadSavedEggColor();
    const initialLevel = loadHighestUnlockedLevel();
    const engine = new EggyGameEngine(
      canvas,
      sound,
      (snapshot) => {
        setHud(snapshot);
      },
      initialColor,
      initialLevel
    );
    engineRef.current = engine;
    engine.startLoop();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && modalOpenRef.current) {
        setCustomizeOpen(false);
        setRemoveAdsModalOpen(false);
        return;
      }
      if (modalOpenRef.current) return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        engine.setLeft(true);
        setLeftPressed(true);
      }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        engine.setRight(true);
        setRightPressed(true);
      }
      if ((e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') && !e.repeat) {
        engine.pressJump();
        setJumpPressed(true);
      }
      if (e.key === 'Enter' && engine.getStatus() === 'WIN') {
        engine.nextLevel();
      } else if (
        (e.key === 'r' || e.key === 'R') &&
        (engine.getStatus() === 'WIN' || engine.getStatus() === 'LOSE')
      ) {
        engine.startRun();
      } else if (e.key === 'Enter' && engine.getStatus() === 'LOSE') {
        engine.startRun();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        engine.setLeft(false);
        setLeftPressed(false);
      }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        engine.setRight(false);
        setRightPressed(false);
      }
      if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        engine.releaseJump();
        setJumpPressed(false);
      }
    };

    const handleBlur = () => {
      engine.setLeft(false);
      engine.setRight(false);
      engine.releaseJump();
      setLeftPressed(false);
      setRightPressed(false);
      setJumpPressed(false);
    };

    const preventZoomGesture = (e: Event) => {
      e.preventDefault();
    };

    window.addEventListener('keydown', handleKeyDown, { passive: false });
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('gesturestart', preventZoomGesture, { passive: false });
    document.addEventListener('gesturechange', preventZoomGesture, { passive: false });

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('gesturestart', preventZoomGesture);
      document.removeEventListener('gesturechange', preventZoomGesture);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  // Persist level unlocks & game completion when the player wins a level
  useEffect(() => {
    if (hud.status === 'WIN' && prevStatusRef.current !== 'WIN') {
      if (hud.isEndless) {
        const best = saveEndlessBest(hud.endlessStage);
        setEndlessBest(best);
      } else if (hud.level >= TOTAL_LEVELS) {
        const nextHighest = saveHighestUnlockedLevel(TOTAL_LEVELS);
        setHighestUnlockedLevel(nextHighest);
        saveGameCompleted(true);
        setGameCompleted(true);
      } else {
        const nextHighest = saveHighestUnlockedLevel(hud.level + 1);
        setHighestUnlockedLevel(nextHighest);
        setSelectedLevel(hud.level + 1);
      }
    }
    prevStatusRef.current = hud.status;
  }, [hud.status, hud.level, hud.isEndless, hud.endlessStage]);

  const handleStartOrRestart = () => {
    setCustomizeOpen(false);
    setAdError(null);
    engineRef.current?.startRun();
  };

  const handleStartSelectedLevel = () => {
    setCustomizeOpen(false);
    setAdError(null);
    engineRef.current?.startLevel(selectedLevel);
  };

  const handleNextLevel = () => {
    setCustomizeOpen(false);
    setAdError(null);
    engineRef.current?.nextLevel();
  };

  const handleStartEndless = () => {
    setCustomizeOpen(false);
    setAdError(null);
    engineRef.current?.startEndless(1);
  };

  const handleChangeSelectedLevel = (delta: number) => {
    const next = Math.max(1, Math.min(highestUnlockedLevel, selectedLevel + delta));
    if (next === selectedLevel) return;
    setSelectedLevel(next);
    engineRef.current?.previewLevel(next);
  };

  const applyReviveReward = () => {
    const reward = engineRef.current?.revive();
    if (reward) {
      const msg =
        reward === 'time'
          ? `+${ADMOB_CONFIG.reviveExtraSeconds}s Extra Time!`
          : '+1 Bonus 4th Heart!';
      setReviveToast(msg);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => {
        setReviveToast(null);
        toastTimerRef.current = null;
      }, 2200);
    }
  };

  const handleCloseFallbackAdEarly = () => {
    if (adTimerRef.current !== null) {
      window.clearInterval(adTimerRef.current);
      adTimerRef.current = null;
    }
    setWatchingAd(false);
    setAdProgress(0);
    setAdError(AD_NOT_READY_MESSAGE);
  };

  const handleWatchAdToRevive = async () => {
    if (watchingAd || adLoadingNative) return;
    setAdError(null);

    // 1. Real Median.co Native WebView Google AdMob Bridge path
    if (isMedianWebView()) {
      setAdLoadingNative(true);
      const outcome = await showMedianRewardedAd();
      setAdLoadingNative(false);

      if (outcome.status === 'rewarded') {
        applyReviveReward();
      } else {
        setAdError(outcome.reason || AD_NOT_READY_MESSAGE);
      }
      return;
    }

    // 2. Web Browser testing fallback (3-second simulated ad when AdMob SDK isn't present)
    setWatchingAd(true);
    setAdProgress(0);
    setAdSecondsLeft(Math.ceil(ADMOB_CONFIG.mockAdDurationMs / 1000));

    const startedAt = performance.now();
    const duration = ADMOB_CONFIG.mockAdDurationMs;

    if (adTimerRef.current !== null) {
      window.clearInterval(adTimerRef.current);
    }

    adTimerRef.current = window.setInterval(() => {
      const elapsed = performance.now() - startedAt;
      const pct = Math.min(100, (elapsed / duration) * 100);
      const remaining = Math.max(0, Math.ceil((duration - elapsed) / 1000));
      setAdProgress(pct);
      setAdSecondsLeft(remaining);

      if (elapsed >= duration) {
        if (adTimerRef.current !== null) {
          window.clearInterval(adTimerRef.current);
          adTimerRef.current = null;
        }
        setWatchingAd(false);
        setAdProgress(100);
        applyReviveReward();
      }
    }, 50);
  };

  const handleRemoveAdsClick = () => {
    saveAdsRemoved(true);
    setAdsRemoved(true);
    disableMedianBannerIfAvailable();
    setRemoveAdsModalOpen(true);
  };

  const handleSelectColor = (color: EggColorId) => {
    setEggColor(color);
    saveEggColor(color);
    engineRef.current?.setEggColor(color);
  };

  const handleToggleMute = () => {
    soundRef.current?.unlock();
    if (soundRef.current) {
      setMuted(soundRef.current.toggleMute());
    }
  };

  // Multi-touch pointer handlers
  const handleLeftDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    leftPointersRef.current.add(e.pointerId);
    setLeftPressed(true);
    engineRef.current?.setLeft(true);
  };

  const handleLeftUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    leftPointersRef.current.delete(e.pointerId);
    if (leftPointersRef.current.size === 0) {
      setLeftPressed(false);
      engineRef.current?.setLeft(false);
    }
  };

  const handleRightDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    rightPointersRef.current.add(e.pointerId);
    setRightPressed(true);
    engineRef.current?.setRight(true);
  };

  const handleRightUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    rightPointersRef.current.delete(e.pointerId);
    if (rightPointersRef.current.size === 0) {
      setRightPressed(false);
      engineRef.current?.setRight(false);
    }
  };

  const handleJumpDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    jumpPointersRef.current.add(e.pointerId);
    setJumpPressed(true);
    engineRef.current?.pressJump();
  };

  const handleJumpUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    jumpPointersRef.current.delete(e.pointerId);
    if (jumpPointersRef.current.size === 0) {
      setJumpPressed(false);
      engineRef.current?.releaseJump();
    }
  };

  const isUrgent = hud.status === 'PLAYING' && hud.timeLeft <= 10;
  const isActivelyPlaying =
    hud.status === 'PLAYING' &&
    !customizeOpen &&
    !watchingAd &&
    !adLoadingNative &&
    !removeAdsModalOpen;

  return (
    <div
      className={`fixed inset-0 h-dvh w-dvw overflow-hidden bg-[#5cc8ff] select-none ${
        isActivelyPlaying ? 'cursor-none' : ''
      }`}
    >
      {/* Full-viewport HTML5 Canvas (100vw x 100vh / 100dvh, zero scrollbars) */}
      <canvas
        ref={canvasRef}
        className={`block h-full w-full touch-none ${isActivelyPlaying ? 'cursor-none' : ''}`}
      />

      {/* Revive Reward Toast */}
      {reviveToast && (
        <div className="pointer-events-none absolute left-1/2 top-24 z-25 -translate-x-1/2 rounded-2xl border-[3px] border-[#2b2d42] bg-[#ffd43b] px-4 py-1.5 font-display text-sm font-bold text-[#2b2d42] shadow-[0_4px_0_rgba(43,45,66,0.28)] sm:top-28 sm:text-base">
          {reviveToast}
        </div>
      )}

      {/* HUD Bar */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between px-4 pt-3 sm:px-6 sm:pt-4">
        {/* Top Left: Lives (Hearts - supports 4th bonus heart from AdMob revive) */}
        <div
          aria-label={`Lives: ${hud.lives} of ${hud.maxLives}`}
          className="flex items-center gap-1 rounded-2xl border-[3px] border-[#2b2d42] bg-white/92 px-2.5 py-2 shadow-[0_4px_0_rgba(43,45,66,0.22)] sm:gap-1.5 sm:px-3"
        >
          {Array.from({ length: hud.maxLives }).map((_, i) => {
            const active = i < hud.lives;
            const isBonusFourthHeart = hud.maxLives > MAX_LIVES && i === hud.maxLives - 1;
            const bonusActive = isBonusFourthHeart && hud.lives > 0;
            return (
              <Heart
                key={i}
                className={`h-5 w-5 transition-transform duration-150 sm:h-6 sm:w-6 ${
                  isBonusFourthHeart
                    ? bonusActive
                      ? 'scale-105 fill-[#ffd43b] text-[#2b2d42]'
                      : 'scale-85 fill-slate-200 text-slate-400 opacity-50'
                    : active && !(hud.maxLives > MAX_LIVES && hud.lives === 1)
                      ? 'scale-100 fill-[#ff4d6d] text-[#2b2d42]'
                      : 'scale-85 fill-slate-200 text-slate-400 opacity-50'
                }`}
                strokeWidth={2.5}
              />
            );
          })}
        </div>

        {/* Top Center: Level Indicator + Countdown Timer + Course Progress */}
        <div
          className={`absolute left-1/2 top-2.5 -translate-x-1/2 rounded-2xl border-[3px] px-4 py-1.5 text-center shadow-[0_4px_0_rgba(43,45,66,0.22)] sm:top-3.5 sm:px-5 ${
            isUrgent
              ? 'animate-urgent border-[#e03131] bg-[#ffe3e3]'
              : 'border-[#2b2d42] bg-[#fff9db]'
          }`}
        >
          <div className="flex items-center justify-center gap-1.5">
            <span className="font-display text-xs font-bold tracking-wide text-[#2b2d42] sm:text-sm">
              {hud.isEndless ? `Endless #${hud.endlessStage}` : `Level ${hud.level}`}
            </span>
            <span
              className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                hud.tier === 'Easy'
                  ? 'bg-[#d3f9d8] text-[#2b8a3e]'
                  : hud.tier === 'Medium'
                    ? 'bg-[#fff3bf] text-[#d9480f]'
                    : hud.tier === 'Hard'
                      ? 'bg-[#ffe3e3] text-[#c92a2a]'
                      : 'bg-[#f3d9fa] text-[#862e9c]'
              }`}
            >
              {hud.tier}
            </span>
          </div>
          <div
            className={`font-display tabular-nums text-xl font-bold leading-tight sm:text-2xl ${
              isUrgent ? 'text-[#e03131]' : 'text-[#2b2d42]'
            }`}
          >
            {hud.timeLeft.toFixed(1)}s
          </div>
          <div className="mt-0.5 h-1.5 w-24 overflow-hidden rounded-full bg-[#2b2d42]/15 sm:w-28">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#ff922b] to-[#ff4d8d] transition-[width] duration-75"
              style={{ width: `${hud.progress}%` }}
            />
          </div>
        </div>

        {/* Top Right: Customize, Audio Mute & Quick Restart */}
        <div className="pointer-events-auto flex flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-2">
          <div className="flex items-center gap-1.5 sm:order-2 sm:gap-2">
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Unmute sound' : 'Mute sound'}
              title={muted ? 'Unmute sound' : 'Mute sound'}
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border-[3px] border-[#2b2d42] bg-white/92 text-[#2b2d42] shadow-[0_4px_0_rgba(43,45,66,0.22)] transition-transform active:translate-y-0.5 sm:h-11 sm:w-11"
            >
              {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={handleStartOrRestart}
              aria-label="Restart course"
              title="Restart course"
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border-[3px] border-[#2b2d42] bg-white/92 text-[#2b2d42] shadow-[0_4px_0_rgba(43,45,66,0.22)] transition-transform active:translate-y-0.5 sm:h-11 sm:w-11"
            >
              <RotateCcw className="h-5 w-5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setCustomizeOpen(true)}
            aria-label="Customize Egg"
            title="Customize Egg"
            className="font-display flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border-[3px] border-[#2b2d42] bg-[#fff9db] px-3 text-xs font-bold text-[#2b2d42] shadow-[0_4px_0_rgba(43,45,66,0.22)] transition-transform hover:bg-[#ffec99] active:translate-y-0.5 sm:order-1 sm:h-11 sm:text-sm"
          >
            <Palette className="h-4 w-4 shrink-0" strokeWidth={2.5} />
            <span>Customize</span>
          </button>
        </div>
      </header>

      {/* Standard Mobile Game Controls:
          Left & Right arrows grouped side-by-side (bottom left), Big Jump button (bottom right) */}
      <div className="bottom-controls pointer-events-none absolute inset-x-0 z-15 flex items-end justify-between px-4 sm:px-6">
        {/* Bottom Left: Left & Right Arrows grouped side-by-side */}
        <div className="pointer-events-none mb-1 flex items-center gap-3.5 sm:gap-4">
          <button
            type="button"
            aria-label="Move Left"
            onPointerDown={handleLeftDown}
            onPointerUp={handleLeftUp}
            onPointerCancel={handleLeftUp}
            onLostPointerCapture={handleLeftUp}
            className={`pointer-events-auto flex h-[74px] w-[74px] items-center justify-center rounded-full border-4 border-[#2b2d42] text-[#2b2d42] transition-transform duration-75 touch-none sm:h-[78px] sm:w-[78px] ${
              isActivelyPlaying ? 'cursor-none' : 'cursor-pointer'
            } ${
              leftPressed
                ? 'translate-y-1 scale-95 bg-[#ffd43b] shadow-[0_2px_0_rgba(43,45,66,0.35)]'
                : 'bg-white/90 shadow-[0_6px_0_rgba(43,45,66,0.35)]'
            }`}
          >
            <ArrowLeft className="h-9 w-9" strokeWidth={3} />
          </button>

          <button
            type="button"
            aria-label="Move Right"
            onPointerDown={handleRightDown}
            onPointerUp={handleRightUp}
            onPointerCancel={handleRightUp}
            onLostPointerCapture={handleRightUp}
            className={`pointer-events-auto flex h-[74px] w-[74px] items-center justify-center rounded-full border-4 border-[#2b2d42] text-[#2b2d42] transition-transform duration-75 touch-none sm:h-[78px] sm:w-[78px] ${
              isActivelyPlaying ? 'cursor-none' : 'cursor-pointer'
            } ${
              rightPressed
                ? 'translate-y-1 scale-95 bg-[#ffd43b] shadow-[0_2px_0_rgba(43,45,66,0.35)]'
                : 'bg-white/90 shadow-[0_6px_0_rgba(43,45,66,0.35)]'
            }`}
          >
            <ArrowRight className="h-9 w-9" strokeWidth={3} />
          </button>
        </div>

        {/* Bottom Right: Big Jump Button */}
        <button
          type="button"
          aria-label="Jump"
          onPointerDown={handleJumpDown}
          onPointerUp={handleJumpUp}
          onPointerCancel={handleJumpUp}
          onLostPointerCapture={handleJumpUp}
          className={`pointer-events-auto flex h-[88px] w-[88px] flex-col items-center justify-center rounded-full border-4 border-[#2b2d42] text-white transition-transform duration-75 touch-none sm:h-[94px] sm:w-[94px] ${
            isActivelyPlaying ? 'cursor-none' : 'cursor-pointer'
          } ${
            jumpPressed
              ? 'translate-y-1 scale-95 bg-[#e63973] shadow-[0_2px_0_rgba(43,45,66,0.35)]'
              : 'bg-[#ff6b9d] shadow-[0_6px_0_rgba(43,45,66,0.35)]'
          }`}
        >
          <ArrowUp className="h-7 w-7 sm:h-8 sm:w-8" strokeWidth={3.25} />
          <span className="font-display text-sm font-bold tracking-wide">JUMP</span>
        </button>
      </div>

      {/* Start Overlay */}
      {hud.status === 'MENU' && (() => {
        const selectedCfg = getLevelConfig(selectedLevel, false, 1);
        return (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#18223e]/35 p-5 backdrop-blur-[2px]">
            <div className="w-full max-w-sm rounded-[28px] border-4 border-[#2b2d42] bg-white px-6 py-6 text-center shadow-[0_10px_0_rgba(43,45,66,0.28)]">
              <p className="text-xs font-bold tracking-wider text-slate-500">
                20-LEVEL OBSTACLE COURSE
              </p>
              <h1 className="font-display mt-1 text-4xl font-bold text-[#2b2d42]">Eggy Dash!</h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Conquer all 20 levels—from gentle warmups to high-speed gauntlets—to unlock Endless
                Mode!
              </p>

              {/* Unlocked Level Selector */}
              <div className="mt-4 flex items-center justify-between rounded-2xl border-[3px] border-[#2b2d42] bg-[#f8f9fa] px-2.5 py-2">
                <button
                  type="button"
                  onClick={() => handleChangeSelectedLevel(-1)}
                  disabled={selectedLevel <= 1}
                  aria-label="Previous level"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-2 border-[#2b2d42] bg-white text-[#2b2d42] transition-transform active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ChevronLeft className="h-5 w-5" strokeWidth={2.75} />
                </button>
                <div className="text-center">
                  <div className="font-display text-lg font-bold text-[#2b2d42]">
                    Level {selectedLevel} <span className="text-sm text-slate-400">/ {TOTAL_LEVELS}</span>
                  </div>
                  <div className="text-xs font-semibold text-slate-500">
                    {selectedCfg.tier} · {selectedCfg.timeLimit}s Timer
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleChangeSelectedLevel(1)}
                  disabled={selectedLevel >= highestUnlockedLevel}
                  aria-label="Next unlocked level"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-2 border-[#2b2d42] bg-white text-[#2b2d42] transition-transform active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ChevronRight className="h-5 w-5" strokeWidth={2.75} />
                </button>
              </div>

              <button
                type="button"
                onClick={handleStartSelectedLevel}
                className="font-display mt-4 w-full cursor-pointer whitespace-nowrap rounded-2xl border-4 border-[#2b2d42] bg-[#ffd43b] px-6 py-3.5 text-xl font-bold text-[#2b2d42] shadow-[0_5px_0_#2b2d42] transition-transform hover:bg-[#ffdf5e] active:translate-y-1 active:shadow-[0_1px_0_#2b2d42]"
              >
                Play Level {selectedLevel}
              </button>

              {gameCompleted && (
                <button
                  type="button"
                  onClick={handleStartEndless}
                  className="font-display mt-2.5 flex w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-2xl border-[3px] border-[#2b2d42] bg-[#da77f2] px-5 py-2.5 text-base font-bold text-white shadow-[0_4px_0_rgba(43,45,66,0.28)] transition-transform hover:bg-[#e599f7] active:translate-y-0.5"
                >
                  <InfinityIcon className="h-5 w-5" strokeWidth={2.75} />
                  <span>Play Endless Mode</span>
                </button>
              )}

              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCustomizeOpen(true)}
                  className="font-display flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border-[3px] border-[#2b2d42] bg-white px-4 py-2.5 text-sm font-bold text-[#2b2d42] shadow-[0_4px_0_rgba(43,45,66,0.22)] transition-transform hover:bg-slate-50 active:translate-y-0.5 sm:text-base"
                >
                  <Palette className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                  <span>Customize</span>
                </button>
                <button
                  type="button"
                  onClick={handleRemoveAdsClick}
                  className={`font-display flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border-[3px] border-[#2b2d42] px-3.5 py-2.5 text-xs font-bold shadow-[0_4px_0_rgba(43,45,66,0.22)] transition-transform active:translate-y-0.5 sm:text-sm ${
                    adsRemoved
                      ? 'bg-[#e6fcf5] text-[#0ca678]'
                      : 'bg-[#fff3bf] text-[#2b2d42] hover:bg-[#ffec99]'
                  }`}
                >
                  {adsRemoved ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                  ) : (
                    <Ban className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                  )}
                  <span>{adsRemoved ? 'Ads Removed' : 'Remove Ads'}</span>
                </button>
              </div>
              <p className="mt-3 text-xs text-slate-500">
                Unlocked: Level {highestUnlockedLevel} / {TOTAL_LEVELS}
                {endlessBest > 0 ? ` · Endless Best: #${endlessBest}` : ''}
              </p>
            </div>
          </div>
        );
      })()}

      {/* Win Screen: Level 1-19 -> "Next Level", Level 20 -> "Congratulations! You beat the game" + "Play Endless Mode", Endless -> infinite "Next Level" */}
      {hud.status === 'WIN' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#18223e]/45 p-5 backdrop-blur-[3px]">
          <VictoryConfetti />
          {!hud.isEndless && hud.level >= TOTAL_LEVELS ? (
            <div className="relative z-20 w-full max-w-sm rounded-[28px] border-4 border-[#2b2d42] bg-white px-6 py-7 text-center shadow-[0_10px_0_rgba(43,45,66,0.28)]">
              <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-2xl border-[3px] border-[#2b2d42] bg-[#ffd43b] text-[#2b2d42] shadow-[0_4px_0_rgba(43,45,66,0.22)]">
                <Trophy className="h-7 w-7" strokeWidth={2.5} />
              </div>
              <p className="text-xs font-bold tracking-wider text-amber-600">
                ALL 20 LEVELS COMPLETE
              </p>
              <h2 className="font-display mt-1 text-3xl font-bold leading-tight text-[#0ca678]">
                Congratulations! You beat the game
              </h2>
              <p className="mt-2.5 text-sm text-slate-600">
                You conquered every single obstacle course from Level 1 to Level 20! Ready to test
                your limits forever?
              </p>
              <div className="mt-4 flex items-center justify-center gap-3 text-sm font-semibold text-[#2b2d42] tabular-nums">
                <span>Time: {hud.elapsedRunTime.toFixed(1)}s</span>
                <span aria-hidden="true">·</span>
                <span>
                  Lives: {hud.lives}/{hud.maxLives}
                </span>
              </div>
              <button
                type="button"
                onClick={handleStartEndless}
                className="font-display mt-6 flex w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-2xl border-4 border-[#2b2d42] bg-[#da77f2] px-6 py-3.5 text-xl font-bold text-white shadow-[0_5px_0_#2b2d42] transition-transform hover:bg-[#e599f7] active:translate-y-1 active:shadow-[0_1px_0_#2b2d42]"
              >
                <InfinityIcon className="h-6 w-6" strokeWidth={2.75} />
                <span>Play Endless Mode</span>
              </button>
            </div>
          ) : (
            <div className="relative z-20 w-full max-w-sm rounded-[28px] border-4 border-[#2b2d42] bg-white px-6 py-7 text-center shadow-[0_10px_0_rgba(43,45,66,0.28)]">
              <p className="text-xs font-bold tracking-wider text-amber-600">
                {hud.isEndless
                  ? `ENDLESS STAGE #${hud.endlessStage} CLEARED`
                  : `LEVEL ${hud.level} OF ${TOTAL_LEVELS} CLEARED`}
              </p>
              <h2 className="font-display mt-1 text-4xl font-bold text-[#0ca678]">
                You Qualified!
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                {hud.isEndless
                  ? 'Keep the streak alive on the next randomized gauntlet!'
                  : `Level ${hud.level + 1} is now unlocked and ready!`}
              </p>
              <div className="mt-4 flex items-center justify-center gap-3 text-sm font-semibold text-[#2b2d42] tabular-nums">
                <span>Time: {hud.elapsedRunTime.toFixed(1)}s</span>
                <span aria-hidden="true">·</span>
                <span>
                  Lives: {hud.lives}/{hud.maxLives}
                </span>
              </div>
              <button
                type="button"
                onClick={handleNextLevel}
                className="font-display mt-6 w-full cursor-pointer whitespace-nowrap rounded-2xl border-4 border-[#2b2d42] bg-[#38d9a9] px-6 py-3.5 text-xl font-bold text-[#2b2d42] shadow-[0_5px_0_#2b2d42] transition-transform hover:bg-[#4ce2b6] active:translate-y-1 active:shadow-[0_1px_0_#2b2d42]"
              >
                Next Level
              </button>
            </div>
          )}
        </div>
      )}

      {/* Game Over Popup (timer hits 0 or hearts hit 0): "Retry" and "Watch Ad to Revive" */}
      {hud.status === 'LOSE' && !watchingAd && !adLoadingNative && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#18223e]/45 p-5 backdrop-blur-[3px]">
          <div className="w-full max-w-sm rounded-[28px] border-4 border-[#2b2d42] bg-white px-6 py-7 text-center shadow-[0_10px_0_rgba(43,45,66,0.28)]">
            <p className="text-xs font-bold tracking-wider text-rose-600">
              {hud.isEndless ? `ENDLESS #${hud.endlessStage}` : `LEVEL ${hud.level}`} · ROUND OVER
            </p>
            <h2 className="font-display mt-1 text-4xl font-bold text-[#e03131]">Game Over</h2>
            <p className="mt-2 text-sm text-slate-600">{hud.loseReason}</p>
            <div className="mt-3 text-sm font-semibold text-[#2b2d42] tabular-nums">
              Course reached: {hud.progress}%
            </div>

            {adError && (
              <div
                role="alert"
                className="mt-3 rounded-xl border-2 border-[#e03131] bg-[#fff5f5] px-3 py-2 text-xs font-semibold text-[#c92a2a]"
              >
                {adError}
              </div>
            )}

            <button
              type="button"
              onClick={handleWatchAdToRevive}
              className="font-display mt-5 flex w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-4 border-[#2b2d42] bg-[#ffd43b] px-5 py-3 text-[#2b2d42] shadow-[0_5px_0_#2b2d42] transition-transform hover:bg-[#ffdf5e] active:translate-y-1 active:shadow-[0_1px_0_#2b2d42]"
            >
              <span className="flex items-center gap-2 text-lg font-bold">
                <PlayCircle className="h-5 w-5 shrink-0" strokeWidth={2.75} />
                <span>Watch Ad to Revive</span>
              </span>
              <span className="text-xs font-semibold text-[#2b2d42]/80">
                {hud.loseCause === 'time'
                  ? `Get +${ADMOB_CONFIG.reviveExtraSeconds}s extra time & keep going`
                  : 'Get a 4th bonus heart & continue this level'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleStartOrRestart}
              className="font-display mt-3 w-full cursor-pointer whitespace-nowrap rounded-2xl border-4 border-[#2b2d42] bg-[#ff6b6b] px-6 py-3 text-lg font-bold text-white shadow-[0_5px_0_#2b2d42] transition-transform hover:bg-[#ff7e7e] active:translate-y-1 active:shadow-[0_1px_0_#2b2d42]"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Native Median.co AdMob Loading Overlay */}
      {adLoadingNative && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Loading Google AdMob Ad"
          className="absolute inset-0 z-40 flex items-center justify-center bg-[#101628]/85 p-5 backdrop-blur-sm"
        >
          <div className="w-full max-w-xs rounded-[28px] border-4 border-[#2b2d42] bg-white px-6 py-7 text-center shadow-[0_10px_0_rgba(16,22,40,0.45)]">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border-4 border-[#2b2d42] bg-[#fff9db] text-[#2b2d42]">
              <Loader2 className="h-7 w-7 animate-spin" strokeWidth={2.75} />
            </div>
            <h3 className="font-display mt-4 text-xl font-bold text-[#2b2d42]">
              Loading Rewarded Ad...
            </h3>
            <p className="mt-1.5 text-xs text-slate-500">
              Watch the full ad to receive your revive reward.
            </p>
          </div>
        </div>
      )}

      {/* Web Browser Fallback: 3-second Simulated Rewarded Ad (used only when AdMob SDK isn't present) */}
      {watchingAd && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Simulated Rewarded Ad"
          className="absolute inset-0 z-40 flex items-center justify-center bg-[#101628]/85 p-5 backdrop-blur-sm"
        >
          <div className="w-full max-w-sm rounded-[28px] border-4 border-[#2b2d42] bg-white px-6 py-7 text-center shadow-[0_10px_0_rgba(16,22,40,0.45)]">
            <div className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#2b2d42] bg-[#e7f5ff] px-2.5 py-1 text-[11px] font-bold tracking-wider text-[#1971c2]">
              <span>BROWSER TEST FALLBACK · ADMOB REWARDED</span>
            </div>

            <div className="mx-auto mt-5 flex h-16 w-16 items-center justify-center rounded-full border-4 border-[#2b2d42] bg-[#fff9db] text-[#2b2d42]">
              <Loader2 className="h-8 w-8 animate-spin" strokeWidth={2.75} />
            </div>

            <h3 className="font-display mt-4 text-2xl font-bold text-[#2b2d42]">
              Reward in {adSecondsLeft}s...
            </h3>
            <p className="mt-1.5 text-sm text-slate-600">
              {hud.loseCause === 'time'
                ? `Simulating ad playback to grant +${ADMOB_CONFIG.reviveExtraSeconds} extra seconds.`
                : 'Simulating ad playback to grant a 4th bonus heart.'}
            </p>

            <div className="mt-5 h-3 w-full overflow-hidden rounded-full border-2 border-[#2b2d42] bg-slate-100">
              <div
                className="h-full bg-gradient-to-r from-[#ffd43b] to-[#38d9a9] transition-[width] duration-75"
                style={{ width: `${adProgress}%` }}
              />
            </div>

            <button
              type="button"
              onClick={handleCloseFallbackAdEarly}
              className="mt-4 cursor-pointer text-xs font-semibold text-slate-500 underline hover:text-slate-700"
            >
              Close early (no reward)
            </button>
          </div>
        </div>
      )}

      {/* Mock "Remove Ads" Purchase Popup */}
      {removeAdsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Ads Removed Demo"
          className="absolute inset-0 z-40 flex items-center justify-center bg-[#18223e]/50 p-5 backdrop-blur-[3px]"
        >
          <div className="w-full max-w-xs rounded-[28px] border-4 border-[#2b2d42] bg-white px-6 py-6 text-center shadow-[0_10px_0_rgba(43,45,66,0.28)]">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border-[3px] border-[#2b2d42] bg-[#d3f9d8] text-[#0ca678]">
              <CheckCircle2 className="h-8 w-8" strokeWidth={2.75} />
            </div>
            <p className="text-xs font-bold tracking-wider text-slate-500">IN-APP PURCHASE</p>
            <h3 className="font-display mt-1 text-2xl font-bold text-[#2b2d42]">
              Ads Removed (Demo)
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Ad-free mode has been activated for this demo session. No real charge was made.
            </p>
            <button
              type="button"
              onClick={() => setRemoveAdsModalOpen(false)}
              className="font-display mt-5 w-full cursor-pointer rounded-2xl border-4 border-[#2b2d42] bg-[#38d9a9] px-5 py-2.5 text-lg font-bold text-[#2b2d42] shadow-[0_4px_0_#2b2d42] transition-transform hover:bg-[#4ce2b6] active:translate-y-0.5 active:shadow-[0_1px_0_#2b2d42]"
            >
              Awesome!
            </button>
          </div>
        </div>
      )}

      {/* Customize Egg Color Popup */}
      {customizeOpen && (
        <CustomizeModal
          selectedColor={eggColor}
          onSelectColor={handleSelectColor}
          onClose={() => setCustomizeOpen(false)}
        />
      )}
    </div>
  );
}
