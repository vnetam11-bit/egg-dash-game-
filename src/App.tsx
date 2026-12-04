import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Heart,
  Palette,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { EggyGameEngine, HudSnapshot } from './game/engine';
import { EggColorId, loadSavedEggColor, saveEggColor } from './game/eggColors';
import { MAX_LIVES, MAX_TIME } from './game/level';
import { SoundManager } from './game/sound';
import { VictoryConfetti } from './components/VictoryConfetti';
import { CustomizeModal } from './components/CustomizeModal';

const INITIAL_HUD: HudSnapshot = {
  status: 'MENU',
  lives: MAX_LIVES,
  maxLives: MAX_LIVES,
  timeLeft: MAX_TIME,
  elapsedRunTime: 0,
  progress: 0,
  loseReason: '',
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<EggyGameEngine | null>(null);
  const soundRef = useRef<SoundManager | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState(false);
  const [eggColor, setEggColor] = useState<EggColorId>(() => loadSavedEggColor());
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [leftPressed, setLeftPressed] = useState(false);
  const [rightPressed, setRightPressed] = useState(false);
  const [jumpPressed, setJumpPressed] = useState(false);

  // Track active touch pointer IDs per control for reliable multi-touch
  const leftPointersRef = useRef<Set<number>>(new Set());
  const rightPointersRef = useRef<Set<number>>(new Set());
  const jumpPointersRef = useRef<Set<number>>(new Set());
  const customizeOpenRef = useRef(false);

  useEffect(() => {
    customizeOpenRef.current = customizeOpen;
    engineRef.current?.setPaused(customizeOpen);
    if (customizeOpen) {
      setLeftPressed(false);
      setRightPressed(false);
      setJumpPressed(false);
    }
  }, [customizeOpen]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const sound = new SoundManager();
    soundRef.current = sound;

    const initialColor = loadSavedEggColor();
    const engine = new EggyGameEngine(
      canvas,
      sound,
      (snapshot) => {
        setHud(snapshot);
      },
      initialColor
    );
    engineRef.current = engine;
    engine.startLoop();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && customizeOpenRef.current) {
        setCustomizeOpen(false);
        return;
      }
      if (customizeOpenRef.current) return;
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
      if (
        (e.key === 'Enter' || e.key === 'r' || e.key === 'R') &&
        (engine.getStatus() === 'WIN' || engine.getStatus() === 'LOSE')
      ) {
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

  const handleStartOrRestart = () => {
    setCustomizeOpen(false);
    engineRef.current?.startRun();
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
  const isActivelyPlaying = hud.status === 'PLAYING' && !customizeOpen;

  return (
    <div
      className={`fixed inset-0 h-screen w-screen h-dvh w-dvw overflow-hidden bg-[#5cc8ff] select-none ${
        isActivelyPlaying ? 'cursor-none' : ''
      }`}
    >
      {/* Full-viewport HTML5 Canvas (100vw x 100vh / 100dvh, zero scrollbars) */}
      <canvas
        ref={canvasRef}
        className={`block h-full w-full touch-none ${isActivelyPlaying ? 'cursor-none' : ''}`}
      />

      {/* HUD Bar */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between px-4 pt-3 sm:px-6 sm:pt-4">
        {/* Top Left: Lives (Hearts) */}
        <div
          aria-label={`Lives: ${hud.lives} of ${hud.maxLives}`}
          className="flex items-center gap-1.5 rounded-2xl border-[3px] border-[#2b2d42] bg-white/92 px-3 py-2 shadow-[0_4px_0_rgba(43,45,66,0.22)]"
        >
          {Array.from({ length: hud.maxLives }).map((_, i) => {
            const active = i < hud.lives;
            return (
              <Heart
                key={i}
                className={`h-6 w-6 transition-transform duration-150 ${
                  active
                    ? 'scale-100 fill-[#ff4d6d] text-[#2b2d42]'
                    : 'scale-85 fill-slate-200 text-slate-400 opacity-50'
                }`}
                strokeWidth={2.5}
              />
            );
          })}
        </div>

        {/* Top Center: 60-Second Countdown Timer + Course Progress */}
        <div
          className={`absolute left-1/2 top-3 -translate-x-1/2 rounded-2xl border-[3px] px-5 py-1.5 text-center shadow-[0_4px_0_rgba(43,45,66,0.22)] sm:top-4 ${
            isUrgent
              ? 'animate-urgent border-[#e03131] bg-[#ffe3e3]'
              : 'border-[#2b2d42] bg-[#fff9db]'
          }`}
        >
          <div
            className={`font-display tabular-nums text-2xl font-bold leading-tight sm:text-3xl ${
              isUrgent ? 'text-[#e03131]' : 'text-[#2b2d42]'
            }`}
          >
            {hud.timeLeft.toFixed(1)}s
          </div>
          <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-[#2b2d42]/15 sm:w-28">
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
      <div className="pointer-events-none absolute inset-0 z-15">
        {/* Bottom Left: Left & Right Arrows grouped side-by-side */}
        <div className="pointer-events-none absolute bottom-5 left-4 flex items-center gap-3.5 sm:bottom-6 sm:left-6 sm:gap-4">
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
          className={`pointer-events-auto absolute bottom-4 right-4 flex h-[88px] w-[88px] flex-col items-center justify-center rounded-full border-4 border-[#2b2d42] text-white transition-transform duration-75 touch-none sm:bottom-5 sm:right-6 sm:h-[94px] sm:w-[94px] ${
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
      {hud.status === 'MENU' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#18223e]/35 p-5 backdrop-blur-[2px]">
          <div className="w-full max-w-sm rounded-[28px] border-4 border-[#2b2d42] bg-white px-6 py-7 text-center shadow-[0_10px_0_rgba(43,45,66,0.28)]">
            <p className="text-xs font-bold tracking-wider text-slate-500">OBSTACLE COURSE</p>
            <h1 className="font-display mt-1 text-4xl font-bold text-[#2b2d42]">Eggy Dash!</h1>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
              Jump over gaps, ride moving platforms, sprint on conveyor belts, and dodge spinning
              hammers to reach the finish line in 60 seconds.
            </p>
            <button
              type="button"
              onClick={handleStartOrRestart}
              className="font-display mt-5 w-full cursor-pointer whitespace-nowrap rounded-2xl border-4 border-[#2b2d42] bg-[#ffd43b] px-6 py-3.5 text-xl font-bold text-[#2b2d42] shadow-[0_5px_0_#2b2d42] transition-transform hover:bg-[#ffdf5e] active:translate-y-1 active:shadow-[0_1px_0_#2b2d42]"
            >
              Start Run
            </button>
            <button
              type="button"
              onClick={() => setCustomizeOpen(true)}
              className="font-display mt-3 flex w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-2xl border-[3px] border-[#2b2d42] bg-white px-5 py-2.5 text-base font-bold text-[#2b2d42] shadow-[0_4px_0_rgba(43,45,66,0.22)] transition-transform hover:bg-slate-50 active:translate-y-0.5"
            >
              <Palette className="h-4 w-4" strokeWidth={2.5} />
              <span>Customize</span>
            </button>
            <p className="mt-3.5 text-xs text-slate-500">
              Move: Arrow Keys / Touch · Jump: Spacebar / Jump Button
            </p>
          </div>
        </div>
      )}

      {/* Win Screen: "You Qualified!" with Confetti */}
      {hud.status === 'WIN' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#18223e]/45 p-5 backdrop-blur-[3px]">
          <VictoryConfetti />
          <div className="relative z-20 w-full max-w-sm rounded-[28px] border-4 border-[#2b2d42] bg-white px-6 py-7 text-center shadow-[0_10px_0_rgba(43,45,66,0.28)]">
            <p className="text-xs font-bold tracking-wider text-amber-600">GOLDEN GATE CROSSED</p>
            <h2 className="font-display mt-1 text-4xl font-bold text-[#0ca678]">You Qualified!</h2>
            <p className="mt-2 text-sm text-slate-600">
              Your egg crossed the checkered finish gate in time!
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
              onClick={handleStartOrRestart}
              className="font-display mt-6 w-full cursor-pointer whitespace-nowrap rounded-2xl border-4 border-[#2b2d42] bg-[#38d9a9] px-6 py-3.5 text-xl font-bold text-[#2b2d42] shadow-[0_5px_0_#2b2d42] transition-transform hover:bg-[#4ce2b6] active:translate-y-1 active:shadow-[0_1px_0_#2b2d42]"
            >
              Play Again
            </button>
          </div>
        </div>
      )}

      {/* Lose Screen: "Eliminated!" */}
      {hud.status === 'LOSE' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#18223e]/45 p-5 backdrop-blur-[3px]">
          <div className="w-full max-w-sm rounded-[28px] border-4 border-[#2b2d42] bg-white px-6 py-7 text-center shadow-[0_10px_0_rgba(43,45,66,0.28)]">
            <p className="text-xs font-bold tracking-wider text-rose-600">ROUND OVER</p>
            <h2 className="font-display mt-1 text-4xl font-bold text-[#e03131]">Eliminated!</h2>
            <p className="mt-2 text-sm text-slate-600">{hud.loseReason}</p>
            <div className="mt-4 text-sm font-semibold text-[#2b2d42] tabular-nums">
              Course reached: {hud.progress}%
            </div>
            <button
              type="button"
              onClick={handleStartOrRestart}
              className="font-display mt-6 w-full cursor-pointer whitespace-nowrap rounded-2xl border-4 border-[#2b2d42] bg-[#ff6b6b] px-6 py-3.5 text-xl font-bold text-white shadow-[0_5px_0_#2b2d42] transition-transform hover:bg-[#ff7e7e] active:translate-y-1 active:shadow-[0_1px_0_#2b2d42]"
            >
              Retry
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
