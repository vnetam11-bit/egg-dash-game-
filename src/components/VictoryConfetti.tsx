import { useEffect, useRef } from 'react';

interface Ribbon {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  rot: number;
  vrot: number;
  wobble: number;
  wobbleSpeed: number;
}

const CONFETTI_COLORS = [
  '#ff4d6d',
  '#ffd43b',
  '#38d9a9',
  '#4dabf7',
  '#da77f2',
  '#ff922b',
  '#ffffff',
];

export function VictoryConfetti() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const ribbons: Ribbon[] = [];
    const spawnBurst = (count: number, fromSides: boolean) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      for (let i = 0; i < count; i++) {
        const leftSide = i % 2 === 0;
        ribbons.push({
          x: fromSides ? (leftSide ? -10 : w + 10) : Math.random() * w,
          y: fromSides ? h * (0.45 + Math.random() * 0.35) : -20 - Math.random() * 140,
          vx: fromSides
            ? (leftSide ? 1 : -1) * (180 + Math.random() * 340)
            : (Math.random() - 0.5) * 140,
          vy: fromSides ? -320 - Math.random() * 360 : 80 + Math.random() * 140,
          w: 7 + Math.random() * 7,
          h: 10 + Math.random() * 8,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 9,
          wobble: Math.random() * Math.PI * 2,
          wobbleSpeed: 3 + Math.random() * 4,
        });
      }
    };

    // Initial twin-cannon confetti celebration burst + top rain
    spawnBurst(85, true);
    spawnBurst(45, false);

    let rafId = 0;
    let last = performance.now();
    let spawnTimer = 0.55;

    const tick = (now: number) => {
      const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
      last = now;

      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      spawnTimer -= dt;
      if (spawnTimer <= 0 && ribbons.length < 180) {
        spawnTimer = 0.5;
        spawnBurst(14, false);
      }

      for (let i = ribbons.length - 1; i >= 0; i--) {
        const r = ribbons[i];
        r.wobble += r.wobbleSpeed * dt;
        r.x += (r.vx + Math.sin(r.wobble) * 45) * dt;
        r.y += r.vy * dt;
        r.vy = Math.min(280, r.vy + 420 * dt);
        r.vx *= Math.pow(0.96, dt * 60);
        r.rot += r.vrot * dt;

        if (r.y > h + 40) {
          ribbons.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.translate(r.x, r.y);
        ctx.rotate(r.rot);
        ctx.scale(Math.cos(r.wobble), 1);
        ctx.fillStyle = r.color;
        ctx.fillRect(-r.w / 2, -r.h / 2, r.w, r.h);
        ctx.restore();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-10 h-full w-full" />;
}
