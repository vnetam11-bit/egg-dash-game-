import {
  createObstacleLevel,
  LevelData,
  MAX_LIVES,
  Platform,
  SpinningHammer,
  WORLD_HEIGHT,
} from './level';
import { DifficultyTier, TOTAL_LEVELS } from './progression';
import { ADMOB_CONFIG } from './admob';
import { EGG_COLORS, EggColorId } from './eggColors';
import { SoundManager } from './sound';

export type GameStatus = 'MENU' | 'PLAYING' | 'WIN' | 'LOSE';
export type LoseCause = 'time' | 'lives' | null;

export interface HudSnapshot {
  status: GameStatus;
  lives: number;
  maxLives: number;
  timeLeft: number;
  timeLimit: number;
  elapsedRunTime: number;
  progress: number;
  loseReason: string;
  loseCause: LoseCause;
  level: number;
  isEndless: boolean;
  endlessStage: number;
  tier: DifficultyTier;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  color: string;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rot: number;
  vrot: number;
}

interface Cloud {
  x: number;
  y: number;
  scale: number;
  speed: number;
}

const GRAVITY = 1850;
const MOVE_ACCEL = 2400;
const AIR_ACCEL = 1600;
const MAX_SPEED = 350;
const GROUND_FRICTION = 1950;
const AIR_FRICTION = 260;
const JUMP_VELOCITY = -715;
const COYOTE_TIME = 0.11;
const JUMP_BUFFER_TIME = 0.12;

export class EggyGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sound: SoundManager;
  private onHudChange: (snapshot: HudSnapshot) => void;

  private rafId: number | null = null;
  private lastTimestamp = 0;

  private status: GameStatus = 'MENU';
  private currentLevel = 1;
  private isEndless = false;
  private endlessStage = 1;
  private level: LevelData = createObstacleLevel(1, false, 1);
  private lives = MAX_LIVES;
  private maxLives = MAX_LIVES;
  private timeLeft = this.level.timeLimit;
  private lastWholeSecond = Math.ceil(this.level.timeLimit);
  private loseReason = '';
  private loseCause: LoseCause = null;

  private cameraX = 0;
  private shakeTimer = 0;
  private elapsedTime = 0;
  private finishTapeBroken = false;
  private winConfettiTimer = 0;
  private eggColor: EggColorId = 'white';
  private paused = false;

  private particles: Particle[] = [];
  private confetti: ConfettiPiece[] = [];
  private clouds: Cloud[] = [];

  private input = {
    left: false,
    right: false,
    jumpHeld: false,
    jumpBuffer: 0,
  };

  private player = {
    x: 85,
    y: 390,
    w: 40,
    h: 46,
    vx: 0,
    vy: 0,
    facing: 1,
    grounded: false,
    standingPlatform: null as Platform | null,
    coyoteTimer: 0,
    invulnTimer: 0,
    flashTimer: 0,
    knockbackTimer: 0,
    squashX: 1,
    squashY: 1,
    runCycle: 0,
    blinkTimer: 2.2,
    safeX: 85,
    safeY: 390,
  };

  private lastHudEmit = 0;

  constructor(
    canvas: HTMLCanvasElement,
    sound: SoundManager,
    onHudChange: (snapshot: HudSnapshot) => void,
    initialEggColor: EggColorId = 'white',
    initialLevel = 1
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.sound = sound;
    this.onHudChange = onHudChange;
    this.eggColor = initialEggColor;
    this.currentLevel = Math.max(1, Math.min(TOTAL_LEVELS, initialLevel));

    this.clouds = Array.from({ length: 22 }, (_, i) => ({
      x: i * 340 + (i % 3) * 65,
      y: 62 + (i % 4) * 54,
      scale: 0.72 + (i % 3) * 0.28,
      speed: 9 + (i % 4) * 5,
    }));

    this.resetWorld('MENU');
  }

  public setEggColor(color: EggColorId): void {
    this.eggColor = color;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.input.left = false;
      this.input.right = false;
      this.input.jumpHeld = false;
      this.input.jumpBuffer = 0;
    }
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.033, Math.max(0.001, (now - this.lastTimestamp) / 1000));
      this.lastTimestamp = now;
      this.update(dt, now);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public startRun(): void {
    this.sound.unlock();
    this.resetWorld('PLAYING');
  }

  public previewLevel(levelNumber: number): void {
    this.currentLevel = Math.max(1, Math.min(TOTAL_LEVELS, levelNumber));
    this.isEndless = false;
    this.endlessStage = 1;
    this.resetWorld('MENU');
  }

  public startLevel(levelNumber: number): void {
    this.sound.unlock();
    this.currentLevel = Math.max(1, Math.min(TOTAL_LEVELS, levelNumber));
    this.isEndless = false;
    this.endlessStage = 1;
    this.resetWorld('PLAYING');
  }

  public startEndless(stage = 1): void {
    this.sound.unlock();
    this.isEndless = true;
    this.endlessStage = Math.max(1, stage);
    this.resetWorld('PLAYING');
  }

  public nextLevel(): void {
    if (this.isEndless) {
      this.startEndless(this.endlessStage + 1);
      return;
    }
    if (this.currentLevel < TOTAL_LEVELS) {
      this.startLevel(this.currentLevel + 1);
    } else {
      this.startEndless(1);
    }
  }

  public revive(): 'time' | 'heart' | null {
    if (this.status !== 'LOSE') return null;
    this.sound.unlock();

    this.input.left = false;
    this.input.right = false;
    this.input.jumpHeld = false;
    this.input.jumpBuffer = 0;

    let reward: 'time' | 'heart' = 'heart';

    if (this.loseCause === 'time' || this.timeLeft <= 0) {
      this.timeLeft = Math.max(0, this.timeLeft) + ADMOB_CONFIG.reviveExtraSeconds;
      this.lastWholeSecond = Math.ceil(this.timeLeft);
      if (this.lives <= 0) {
        this.maxLives = Math.max(this.maxLives, ADMOB_CONFIG.reviveBonusMaxLives);
        this.lives = 1;
      }
      this.player.invulnTimer = 1.4;
      this.player.flashTimer = 0.45;
      reward = 'time';
    } else {
      // Lost all hearts -> grant a 4th bonus heart and respawn cleanly at the last safe platform
      this.maxLives = Math.max(this.maxLives, ADMOB_CONFIG.reviveBonusMaxLives);
      this.lives = 1;
      this.player.x = this.player.safeX;
      this.player.y = this.player.safeY - 42;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.grounded = false;
      this.player.standingPlatform = null;
      this.player.invulnTimer = 1.6;
      this.player.flashTimer = 0.55;
      this.player.knockbackTimer = 0;
      reward = 'heart';
    }

    this.loseReason = '';
    this.loseCause = null;
    this.status = 'PLAYING';
    this.spawnDust(this.player.x + this.player.w / 2, this.player.y + this.player.h, 12, '#ffd43b');
    this.sound.playJump();
    this.emitHud(true);
    return reward;
  }

  public setLeft(active: boolean): void {
    this.input.left = active;
  }

  public setRight(active: boolean): void {
    this.input.right = active;
  }

  public pressJump(): void {
    this.sound.unlock();
    if (this.status === 'MENU') {
      this.startRun();
      return;
    }
    this.input.jumpHeld = true;
    this.input.jumpBuffer = JUMP_BUFFER_TIME;
  }

  public releaseJump(): void {
    this.input.jumpHeld = false;
  }

  public getStatus(): GameStatus {
    return this.status;
  }

  private resetWorld(nextStatus: GameStatus): void {
    this.level = createObstacleLevel(this.currentLevel, this.isEndless, this.endlessStage);
    this.status = nextStatus;
    this.lives = MAX_LIVES;
    this.maxLives = MAX_LIVES;
    this.timeLeft = this.level.timeLimit;
    this.lastWholeSecond = Math.ceil(this.level.timeLimit);
    this.loseReason = '';
    this.loseCause = null;
    this.cameraX = 0;
    this.shakeTimer = 0;
    this.finishTapeBroken = false;
    this.winConfettiTimer = 0;
    this.particles = [];
    this.confetti = [];
    this.input.jumpBuffer = 0;

    this.player = {
      x: this.level.startX,
      y: this.level.startY,
      w: 40,
      h: 46,
      vx: 0,
      vy: 0,
      facing: 1,
      grounded: false,
      standingPlatform: null,
      coyoteTimer: 0,
      invulnTimer: 0,
      flashTimer: 0,
      knockbackTimer: 0,
      squashX: 1,
      squashY: 1,
      runCycle: 0,
      blinkTimer: 2.2,
      safeX: this.level.startX,
      safeY: this.level.startY,
    };

    this.emitHud(true);
  }

  private emitHud(force = false, now = performance.now()): void {
    if (!force && now - this.lastHudEmit < 50) return;
    this.lastHudEmit = now;

    const progress = Math.min(
      100,
      Math.max(0, Math.round(((this.player.x - this.level.startX) / (this.level.finishX - this.level.startX)) * 100))
    );

    this.onHudChange({
      status: this.status,
      lives: this.lives,
      maxLives: this.maxLives,
      timeLeft: Math.max(0, this.timeLeft),
      timeLimit: this.level.timeLimit,
      elapsedRunTime: Math.max(0, this.level.timeLimit - this.timeLeft),
      progress,
      loseReason: this.loseReason,
      loseCause: this.loseCause,
      level: this.level.level,
      isEndless: this.level.isEndless,
      endlessStage: this.level.endlessStage,
      tier: this.level.tier,
    });
  }

  private aabbOverlap(a: Rect, b: Rect): boolean {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  private getHammerHitboxes(h: SpinningHammer): Rect[] {
    const boxes: Rect[] = [];
    const cos = Math.cos(h.angle);
    const sin = Math.sin(h.angle);

    // Hammer mallet head AABB
    const hx = h.cx + cos * h.armLength;
    const hy = h.cy + sin * h.armLength;
    const headRadius = Math.max(h.headW, h.headH) * 0.48;
    boxes.push({
      x: hx - headRadius,
      y: hy - headRadius,
      w: headRadius * 2,
      h: headRadius * 2,
    });

    // Shaft AABB samples
    for (const frac of [0.42, 0.72]) {
      const sx = h.cx + cos * (h.armLength * frac);
      const sy = h.cy + sin * (h.armLength * frac);
      boxes.push({ x: sx - 8, y: sy - 8, w: 16, h: 16 });
    }
    return boxes;
  }

  private spawnDust(x: number, y: number, count = 6, color = '#ffffff'): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 165,
        vy: -45 - Math.random() * 115,
        r: 4 + Math.random() * 5,
        life: 0.35 + Math.random() * 0.2,
        maxLife: 0.55,
        color,
      });
    }
  }

  private spawnHitBurst(x: number, y: number): void {
    const colors = ['#ff4d6d', '#ffd43b', '#ffffff'];
    for (let i = 0; i < 14; i++) {
      const ang = (Math.PI * 2 * i) / 14;
      const spd = 125 + Math.random() * 175;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 5 + Math.random() * 4,
        life: 0.45,
        maxLife: 0.45,
        color: colors[i % colors.length],
      });
    }
  }

  private hitByHammer(hammerCenterX: number): void {
    if (this.player.invulnTimer > 0 || this.status !== 'PLAYING') return;

    this.lives -= 1;
    this.sound.playHit();
    this.shakeTimer = 0.26;

    this.player.invulnTimer = 1.25;
    this.player.flashTimer = 0.65;
    this.player.knockbackTimer = 0.32;
    this.player.grounded = false;
    this.player.standingPlatform = null;

    const pushDir = this.player.x + this.player.w / 2 < hammerCenterX ? -1 : 1;
    this.player.vx = pushDir * 475;
    this.player.vy = -445;
    this.player.squashX = 1.3;
    this.player.squashY = 0.72;

    this.spawnHitBurst(this.player.x + this.player.w / 2, this.player.y + this.player.h / 2);

    if (this.lives <= 0) {
      this.lose('Knocked out by a spinning hammer!', 'lives');
    } else {
      this.emitHud(true);
    }
  }

  private handlePitFall(): void {
    this.lives -= 1;
    this.sound.playFall();
    this.shakeTimer = 0.22;

    if (this.lives <= 0) {
      this.lose('You fell through a gap in the course!', 'lives');
      return;
    }

    this.player.x = this.player.safeX;
    this.player.y = this.player.safeY - 42;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.grounded = false;
    this.player.standingPlatform = null;
    this.player.invulnTimer = 1.1;
    this.player.flashTimer = 0.45;
    this.spawnDust(this.player.x + this.player.w / 2, this.player.y + this.player.h, 10, '#fff9db');
    this.emitHud(true);
  }

  private spawnConfettiBurst(originX: number, originY: number, count: number): void {
    const colors = ['#ff4d6d', '#ffd43b', '#38d9a9', '#4dabf7', '#da77f2', '#ff922b', '#ffffff'];
    for (let i = 0; i < count; i++) {
      this.confetti.push({
        x: originX + (Math.random() - 0.5) * 260,
        y: originY - Math.random() * 120,
        vx: (Math.random() - 0.5) * 420,
        vy: -220 - Math.random() * 380,
        size: 7 + Math.random() * 7,
        color: colors[i % colors.length],
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 12,
      });
    }
  }

  private win(): void {
    this.status = 'WIN';
    this.finishTapeBroken = true;
    this.winConfettiTimer = 0.25;
    this.sound.playWin();

    // Big twin-pillar confetti cannon burst
    this.spawnConfettiBurst(this.level.finishX, this.level.finishGroundY - 120, 65);
    this.spawnConfettiBurst(this.level.finishX + 120, this.level.finishGroundY - 120, 65);

    this.emitHud(true);
  }

  private lose(reason: string, cause: LoseCause = 'lives'): void {
    this.status = 'LOSE';
    this.loseReason = reason;
    this.loseCause = cause;
    this.sound.playLose();
    this.emitHud(true);
  }

  private getViewportMetrics(): {
    cssW: number;
    cssH: number;
    scale: number;
    viewW: number;
    viewH: number;
    offsetY: number;
  } {
    const cssW = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const cssH = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    // Keep at least 540px of horizontal course visible on narrow portrait mobile screens
    const scale = Math.min(cssH / WORLD_HEIGHT, cssW / 540);
    const viewW = cssW / scale;
    const viewH = cssH / scale;
    // On tall portrait screens, shift the world slightly lower so the course sits nicely above bottom controls
    const offsetY = Math.max(0, (viewH - WORLD_HEIGHT) * 0.56);
    return { cssW, cssH, scale, viewW, viewH, offsetY };
  }

  private getViewWidth(): number {
    return this.getViewportMetrics().viewW;
  }

  private update(dt: number, now: number): void {
    this.elapsedTime += dt;

    // Parallax clouds
    for (const c of this.clouds) {
      c.x -= c.speed * dt;
      if (c.x < -220) c.x = this.level.worldLength + 400;
    }

    // Animate moving platforms & spinning hammers even during menu so obstacles are visibly alive!
    for (const p of this.level.platforms) {
      if (p.type === 'moving' && p.startX !== undefined && p.startY !== undefined) {
        const prevX = p.x;
        const prevY = p.y;
        const wave = Math.sin(this.elapsedTime * (p.moveSpeed ?? 1.8) + (p.phase ?? 0));
        p.x = p.startX + wave * (p.rangeX ?? 0);
        p.y = p.startY + wave * (p.rangeY ?? 0);
        p.dx = p.x - prevX;
        p.dy = p.y - prevY;
      }
    }

    for (const h of this.level.hammers) {
      h.angle += h.speed * dt;
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 420 * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    // Update confetti
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const cf = this.confetti[i];
      cf.x += cf.vx * dt;
      cf.y += cf.vy * dt;
      cf.vy += 520 * dt;
      cf.rot += cf.vrot * dt;
      if (cf.y > WORLD_HEIGHT + 70) this.confetti.splice(i, 1);
    }

    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    // Gentle idle bounce on title menu
    if (this.status === 'MENU') {
      this.player.y = 470 - this.player.h - Math.abs(Math.sin(this.elapsedTime * 3.8)) * 8;
      this.player.blinkTimer -= dt;
      if (this.player.blinkTimer < -0.14) this.player.blinkTimer = 2.2 + Math.random() * 2.2;
      return;
    }

    // Celebratory egg hop + continuous confetti shower on WIN
    if (this.status === 'WIN') {
      const hop = Math.abs(Math.sin(this.elapsedTime * 7.2));
      this.player.y = this.level.finishGroundY - this.player.h - hop * 28;
      this.player.squashX = 1 + (0.5 - hop) * 0.14;
      this.player.squashY = 1 - (0.5 - hop) * 0.14;

      this.winConfettiTimer -= dt;
      if (this.winConfettiTimer <= 0 && this.confetti.length < 180) {
        this.winConfettiTimer = 0.42;
        this.spawnConfettiBurst(this.level.finishX + 60, this.level.finishGroundY - 190, 26);
      }
      return;
    }

    if (this.status !== 'PLAYING' || this.paused) return;

    // 60s countdown timer
    this.timeLeft -= dt;
    const wholeSec = Math.ceil(this.timeLeft);
    if (wholeSec <= 5 && wholeSec > 0 && wholeSec < this.lastWholeSecond) {
      this.sound.playTick();
    }
    this.lastWholeSecond = wholeSec;

    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.lose(
        `Time's up! You didn't reach the finish line in ${Math.round(this.level.timeLimit)} seconds.`,
        'time'
      );
      return;
    }

    // Timers
    if (this.player.invulnTimer > 0) this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);
    if (this.player.flashTimer > 0) this.player.flashTimer = Math.max(0, this.player.flashTimer - dt);
    if (this.player.knockbackTimer > 0) this.player.knockbackTimer = Math.max(0, this.player.knockbackTimer - dt);
    if (this.input.jumpBuffer > 0) this.input.jumpBuffer = Math.max(0, this.input.jumpBuffer - dt);
    if (this.player.grounded) this.player.coyoteTimer = COYOTE_TIME;
    else if (this.player.coyoteTimer > 0) this.player.coyoteTimer = Math.max(0, this.player.coyoteTimer - dt);

    // Blink
    this.player.blinkTimer -= dt;
    if (this.player.blinkTimer < -0.14) {
      this.player.blinkTimer = 2.0 + Math.random() * 2.4;
    }

    // Ride moving platforms or get pushed by conveyor belts
    let conveyorPush = 0;
    if (this.player.grounded && this.player.standingPlatform) {
      if (this.player.standingPlatform.type === 'moving') {
        this.player.x += this.player.standingPlatform.dx ?? 0;
        this.player.y += this.player.standingPlatform.dy ?? 0;
      } else if (this.player.standingPlatform.type === 'conveyor') {
        conveyorPush = this.player.standingPlatform.beltSpeed ?? 0;
      }
    }

    // Horizontal acceleration & friction
    if (this.player.knockbackTimer <= 0) {
      const moveDir = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
      const accel = this.player.grounded ? MOVE_ACCEL : AIR_ACCEL;

      if (moveDir !== 0) {
        this.player.facing = moveDir;
        this.player.vx += moveDir * accel * dt;
        if (Math.abs(this.player.vx) > MAX_SPEED) {
          this.player.vx = Math.sign(this.player.vx) * MAX_SPEED;
        }
      } else {
        const friction = this.player.grounded ? GROUND_FRICTION : AIR_FRICTION;
        if (Math.abs(this.player.vx) <= friction * dt) {
          this.player.vx = 0;
        } else {
          this.player.vx -= Math.sign(this.player.vx) * friction * dt;
        }
      }
    }

    // Jump with coyote time & jump buffer
    if (this.input.jumpBuffer > 0 && this.player.coyoteTimer > 0) {
      this.player.vy = JUMP_VELOCITY;
      this.player.grounded = false;
      this.player.standingPlatform = null;
      this.player.coyoteTimer = 0;
      this.input.jumpBuffer = 0;
      this.player.squashX = 0.78;
      this.player.squashY = 1.26;
      this.sound.playJump();
      this.spawnDust(this.player.x + this.player.w / 2, this.player.y + this.player.h, 6, '#ffffff');
    }

    // Variable jump height when button released early
    if (!this.input.jumpHeld && this.player.vy < -280) {
      this.player.vy += GRAVITY * 0.9 * dt;
    }

    // Apply gravity
    this.player.vy = Math.min(1050, this.player.vy + GRAVITY * dt);

    // Move X & resolve AABB collisions
    const totalVx = this.player.vx + conveyorPush;
    this.player.x += totalVx * dt;
    if (this.player.x < 10) {
      this.player.x = 10;
      this.player.vx = 0;
    }

    for (const p of this.level.platforms) {
      if (this.aabbOverlap(this.player, p)) {
        if (totalVx > 0) {
          this.player.x = p.x - this.player.w;
          this.player.vx = 0;
        } else if (totalVx < 0) {
          this.player.x = p.x + p.w;
          this.player.vx = 0;
        }
      }
    }

    // Move Y & resolve AABB collisions
    const wasGrounded = this.player.grounded;
    this.player.grounded = false;
    this.player.standingPlatform = null;
    this.player.y += this.player.vy * dt;

    for (const p of this.level.platforms) {
      if (this.aabbOverlap(this.player, p)) {
        if (this.player.vy >= 0) {
          this.player.y = p.y - this.player.h;
          if (!wasGrounded && this.player.vy > 210) {
            this.player.squashX = 1.24;
            this.player.squashY = 0.78;
            this.sound.playLand();
            this.spawnDust(this.player.x + this.player.w / 2, this.player.y + this.player.h, 5, '#ffffff');
          }
          this.player.vy = 0;
          this.player.grounded = true;
          this.player.standingPlatform = p;

          if (p.type === 'solid') {
            this.player.safeX = Math.max(p.x + 24, Math.min(p.x + p.w - this.player.w - 24, this.player.x));
            this.player.safeY = p.y - this.player.h;
          }
        } else if (this.player.vy < 0) {
          this.player.y = p.y + p.h;
          this.player.vy = 0;
        }
      }
    }

    // Smooth squash & stretch recovery
    this.player.squashX += (1 - this.player.squashX) * Math.min(1, dt * 14);
    this.player.squashY += (1 - this.player.squashY) * Math.min(1, dt * 14);

    // Running foot wobble
    if (this.player.grounded && Math.abs(this.player.vx) > 20) {
      this.player.runCycle += dt * (Math.abs(this.player.vx) * 0.048);
    } else {
      this.player.runCycle = 0;
    }

    // Spinning Hammer AABB checks
    for (const h of this.level.hammers) {
      const hitboxes = this.getHammerHitboxes(h);
      for (const box of hitboxes) {
        if (this.aabbOverlap(this.player, box)) {
          this.hitByHammer(h.cx);
          break;
        }
      }
    }

    // Pit / Hole Fall check
    if (this.player.y > WORLD_HEIGHT + 85) {
      this.handlePitFall();
    }

    // Finish line check
    if (this.player.x + this.player.w >= this.level.finishX) {
      this.win();
      return;
    }

    // Smooth horizontal camera follow with forward look-ahead
    const viewW = this.getViewWidth();
    const lookAhead = this.player.facing > 0 ? 70 : -20;
    const maxCamX = Math.max(0, this.level.worldLength - viewW);
    const targetCamX = Math.max(0, Math.min(maxCamX, this.player.x - viewW * 0.32 + lookAhead));
    this.cameraX += (targetCamX - this.cameraX) * Math.min(1, dt * 8.5);

    this.emitHud(false, now);
  }

  private roundRectPath(x: number, y: number, w: number, h: number, r: number): void {
    const ctx = this.ctx;
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  private drawCloud(x: number, y: number, scale: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.arc(28, -10, 32, 0, Math.PI * 2);
    ctx.arc(60, -2, 25, 0, Math.PI * 2);
    ctx.arc(30, 12, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawSignpost(x: number, groundY: number): void {
    const ctx = this.ctx;
    // Wooden post
    ctx.fillStyle = '#ffe066';
    ctx.strokeStyle = '#2b2d42';
    ctx.lineWidth = 3.5;
    this.roundRectPath(x - 5, groundY - 58, 10, 58, 4);
    ctx.fill();
    ctx.stroke();

    // Right-pointing cute arrow sign
    ctx.beginPath();
    ctx.moveTo(x - 22, groundY - 76);
    ctx.lineTo(x + 14, groundY - 76);
    ctx.lineTo(x + 28, groundY - 62);
    ctx.lineTo(x + 14, groundY - 48);
    ctx.lineTo(x - 22, groundY - 48);
    ctx.closePath();
    ctx.fillStyle = '#ff6b9d';
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px "Fredoka", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GO!', x - 2, groundY - 62);
  }

  private drawBanner(x: number, groundY: number, label: string, accentColor: string): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#2b2d42';
    ctx.lineWidth = 4;
    this.roundRectPath(x - 6, groundY - 196, 12, 196, 5);
    ctx.fill();
    ctx.stroke();

    const bw = 124;
    const bh = 48;
    this.roundRectPath(x - bw / 2, groundY - 216, bw, bh, 12);
    ctx.fillStyle = accentColor;
    ctx.fill();
    ctx.stroke();

    // Checkered racing trim
    const cell = 10;
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#2b2d42';
      ctx.fillRect(x - 50 + i * cell, groundY - 212, cell, 8);
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 18px "Fredoka", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, groundY - 185);
  }

  private drawFinishGate(x: number, groundY: number): void {
    const ctx = this.ctx;
    const gateW = 128;
    const gateH = 210;
    const leftX = x;
    const rightX = x + gateW;
    const topY = groundY - gateH;

    // Soft golden radiant aura behind the gate
    const glow = ctx.createRadialGradient(
      x + gateW / 2,
      groundY - gateH * 0.48,
      14,
      x + gateW / 2,
      groundY - gateH * 0.48,
      135
    );
    glow.addColorStop(0, 'rgba(255, 224, 102, 0.48)');
    glow.addColorStop(1, 'rgba(255, 224, 102, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x + gateW / 2, groundY - gateH * 0.48, 135, 0, Math.PI * 2);
    ctx.fill();

    // Checkered finish strip painted on the floor
    const sq = 12;
    for (let col = 0; col < 10; col++) {
      for (let row = 0; row < 2; row++) {
        ctx.fillStyle = (col + row) % 2 === 0 ? '#ffffff' : '#2b2d42';
        ctx.fillRect(leftX + 4 + col * sq, groundY - 2 + row * 7, sq, 7);
      }
    }

    // Golden Pillars (left & right)
    const goldGrad = ctx.createLinearGradient(leftX, topY, leftX + 18, topY);
    goldGrad.addColorStop(0, '#ffd43b');
    goldGrad.addColorStop(0.5, '#fff3bf');
    goldGrad.addColorStop(1, '#f08c00');

    ctx.lineWidth = 4;
    ctx.strokeStyle = '#2b2d42';

    for (const px of [leftX - 8, rightX - 8]) {
      // Pillar shaft
      this.roundRectPath(px, topY + 26, 16, gateH - 26, 6);
      ctx.fillStyle = '#fcc419';
      ctx.fill();
      ctx.stroke();

      // Pillar inner shine
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fillRect(px + 3, topY + 34, 4, gateH - 46);

      // Pillar golden pedestal base
      this.roundRectPath(px - 6, groundY - 16, 28, 16, 6);
      ctx.fillStyle = '#f59f00';
      ctx.fill();
      ctx.stroke();

      // Golden orb crown finial on top of pillar
      ctx.beginPath();
      ctx.arc(px + 8, topY + 18, 11, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd43b';
      ctx.fill();
      ctx.stroke();
    }

    // Golden ribbon tape stretched across the entrance (vanishes once broken)
    if (!this.finishTapeBroken) {
      const wave = Math.sin(this.elapsedTime * 5) * 3;
      ctx.strokeStyle = '#ff4d6d';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(leftX + 8, groundY - 46);
      ctx.quadraticCurveTo(x + gateW / 2, groundY - 46 + wave, rightX - 8, groundY - 46);
      ctx.stroke();

      ctx.strokeStyle = '#fff0f3';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(leftX + 8, groundY - 46);
      ctx.quadraticCurveTo(x + gateW / 2, groundY - 46 + wave, rightX - 8, groundY - 46);
      ctx.stroke();
    }

    // Golden Arch Header Box
    this.roundRectPath(leftX - 18, topY - 14, gateW + 36, 54, 16);
    ctx.fillStyle = '#fcc419';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#2b2d42';
    ctx.stroke();

    // Checkered racing stripe across top of the Golden Gate
    const cellW = 12;
    const numCells = 12;
    const stripeStartX = leftX - 8;
    for (let i = 0; i < numCells; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#2b2d42';
      ctx.fillRect(stripeStartX + i * cellW, topY - 8, cellW, 9);
      ctx.fillStyle = i % 2 === 0 ? '#2b2d42' : '#ffffff';
      ctx.fillRect(stripeStartX + i * cellW, topY + 1, cellW, 9);
    }

    // Bold FINISH text
    ctx.fillStyle = '#2b2d42';
    ctx.font = '700 20px "Fredoka", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FINISH', x + gateW / 2, topY + 25);

    // Animated Waving Checkered Flag mounted at center top of the Golden Gate
    const poleX = x + gateW / 2;
    const poleBaseY = topY - 14;
    const poleTopY = poleBaseY - 58;

    ctx.strokeStyle = '#2b2d42';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(poleX, poleBaseY);
    ctx.lineTo(poleX, poleTopY);
    ctx.stroke();

    // Waving 4x3 checkered cloth
    const cols = 4;
    const rows = 3;
    const cw = 13;
    const ch = 11;
    for (let c = 0; c < cols; c++) {
      const wave1 = Math.sin(this.elapsedTime * 6.5 - c * 0.7) * 3.5;
      const wave2 = Math.sin(this.elapsedTime * 6.5 - (c + 1) * 0.7) * 3.5;
      for (let r = 0; r < rows; r++) {
        const fx1 = poleX + 2 + c * cw;
        const fx2 = fx1 + cw;
        const fy1 = poleTopY + 3 + r * ch + wave1;
        const fy2 = poleTopY + 3 + r * ch + wave2;

        ctx.beginPath();
        ctx.moveTo(fx1, fy1);
        ctx.lineTo(fx2, fy2);
        ctx.lineTo(fx2, fy2 + ch);
        ctx.lineTo(fx1, fy1 + ch);
        ctx.closePath();

        ctx.fillStyle = (c + r) % 2 === 0 ? '#ffffff' : '#2b2d42';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#2b2d42';
        ctx.stroke();
      }
    }

    // Flagpole golden tip
    ctx.beginPath();
    ctx.arc(poleX, poleTopY, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd43b';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#2b2d42';
    ctx.stroke();
  }

  private drawPlatform(p: Platform): void {
    const ctx = this.ctx;

    if (p.type === 'solid') {
      // Main block
      this.roundRectPath(p.x, p.y, p.w, p.h, 16);
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#2b2d42';
      ctx.stroke();

      // Candy icing top trim
      this.roundRectPath(p.x + 2, p.y + 2, p.w - 4, 22, 12);
      ctx.fillStyle = p.topColor ?? '#ffffff';
      ctx.fill();

      // Diagonal playful stripes
      ctx.save();
      this.roundRectPath(p.x + 4, p.y + 26, p.w - 8, p.h - 30, 10);
      ctx.clip();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
      for (let sx = p.x - 40; sx < p.x + p.w + 40; sx += 44) {
        ctx.beginPath();
        ctx.moveTo(sx, p.y + 24);
        ctx.lineTo(sx + 18, p.y + 24);
        ctx.lineTo(sx - 24, p.y + p.h);
        ctx.lineTo(sx - 42, p.y + p.h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Edge caution markers near jump-offs
      ctx.fillStyle = '#ff922b';
      ctx.beginPath();
      ctx.arc(p.x + 16, p.y + 13, 4, 0, Math.PI * 2);
      ctx.arc(p.x + p.w - 16, p.y + 13, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#2b2d42';
      ctx.stroke();
    } else if (p.type === 'moving' && p.startX !== undefined && p.startY !== undefined) {
      const rx = p.rangeX ?? 0;
      const ry = p.rangeY ?? 0;
      const x1 = p.startX + p.w / 2 - rx;
      const y1 = p.startY + p.h / 2 - ry;
      const x2 = p.startX + p.w / 2 + rx;
      const y2 = p.startY + p.h / 2 + ry;

      // Dashed motion rail + endpoint anchors
      ctx.save();
      ctx.strokeStyle = 'rgba(43, 45, 66, 0.28)';
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#2b2d42';
      ctx.lineWidth = 3;
      for (const [ax, ay] of [
        [x1, y1],
        [x2, y2],
      ]) {
        ctx.beginPath();
        ctx.arc(ax, ay, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();

      // Platform body
      this.roundRectPath(p.x, p.y, p.w, p.h, 14);
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#2b2d42';
      ctx.stroke();

      // Top highlight
      this.roundRectPath(p.x + 10, p.y + 5, p.w - 20, 7, 4);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fill();

      // Directional arrows
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(rx > 0 ? '◀  ▶' : '▲  ▼', p.x + p.w / 2, p.y + p.h / 2 + 2);
    } else if (p.type === 'conveyor') {
      const speed = p.beltSpeed ?? 150;
      const dir = Math.sign(speed);

      this.roundRectPath(p.x, p.y, p.w, p.h, 18);
      ctx.fillStyle = '#343a40';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#2b2d42';
      ctx.stroke();

      ctx.save();
      this.roundRectPath(p.x + 4, p.y + 4, p.w - 8, p.h - 8, 14);
      ctx.clip();
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.w, p.h);

      // Animated scrolling chevrons
      const step = 32;
      const offset = (((this.elapsedTime * speed * 0.78) % step) + step) % step;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (let cx = p.x - step + offset; cx < p.x + p.w + step; cx += step) {
        ctx.beginPath();
        if (dir > 0) {
          ctx.moveTo(cx - 6, p.y + 11);
          ctx.lineTo(cx + 4, p.y + p.h / 2);
          ctx.lineTo(cx - 6, p.y + p.h - 11);
        } else {
          ctx.moveTo(cx + 6, p.y + 11);
          ctx.lineTo(cx - 4, p.y + p.h / 2);
          ctx.lineTo(cx + 6, p.y + p.h - 11);
        }
        ctx.stroke();
      }
      ctx.restore();

      // End rollers
      for (const rx of [p.x + 18, p.x + p.w - 18]) {
        ctx.beginPath();
        ctx.arc(rx, p.y + p.h / 2, 10, 0, Math.PI * 2);
        ctx.fillStyle = '#ffe066';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#2b2d42';
        ctx.stroke();
      }
    }
  }

  private drawHammer(h: SpinningHammer): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(h.cx, h.cy);

    // Subtle dashed sweep danger ring
    ctx.beginPath();
    ctx.arc(0, 0, h.armLength, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 77, 109, 0.24)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 8]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.rotate(h.angle);

    // Rotating handle bar
    this.roundRectPath(0, -7, h.armLength, 14, 6);
    ctx.fillStyle = '#ffd43b';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#2b2d42';
    ctx.stroke();

    // Oversized Fall Guys-style mallet head
    this.roundRectPath(h.armLength - h.headH / 2, -h.headW / 2, h.headH, h.headW, 9);
    ctx.fillStyle = '#ff4d6d';
    ctx.fill();
    ctx.stroke();

    // Glossy stripe on mallet head
    this.roundRectPath(h.armLength - 4, -h.headW / 2 + 5, 8, h.headW - 10, 4);
    ctx.fillStyle = '#fff0f3';
    ctx.fill();

    // Center hub
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#2b2d42';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#ff4d6d';
    ctx.fill();

    ctx.restore();
  }

  private drawEgg(): void {
    const ctx = this.ctx;
    const cx = this.player.x + this.player.w / 2;
    const bottomY = this.player.y + this.player.h;
    const theme = EGG_COLORS[this.eggColor];

    if (
      this.player.invulnTimer > 0 &&
      this.player.flashTimer <= 0 &&
      Math.floor(this.elapsedTime * 18) % 2 === 0
    ) {
      ctx.globalAlpha = 0.55;
    }

    // Contact shadow on ground
    if (this.player.grounded || this.status === 'MENU') {
      ctx.beginPath();
      ctx.ellipse(cx, bottomY + 1, 18 * this.player.squashX, 5, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(43, 45, 66, 0.22)';
      ctx.fill();
    }

    ctx.save();
    ctx.translate(cx, bottomY);
    ctx.scale(this.player.squashX, this.player.squashY);

    // Cute animated little feet
    const swing = Math.sin(this.player.runCycle) * 7;
    ctx.fillStyle = theme.feet;
    ctx.strokeStyle = '#2b2d42';
    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.ellipse(-8 + swing, -4, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(8 - swing, -4, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Simple round Egg silhouette with customizable color
    const isRedFlash = this.player.flashTimer > 0 && Math.floor(this.elapsedTime * 22) % 2 === 0;
    ctx.beginPath();
    ctx.moveTo(0, -47);
    ctx.bezierCurveTo(18, -47, 22, -24, 21, -14);
    ctx.bezierCurveTo(20, -4, 12, -2, 0, -2);
    ctx.bezierCurveTo(-12, -2, -20, -4, -21, -14);
    ctx.bezierCurveTo(-22, -24, -18, -47, 0, -47);
    ctx.closePath();

    ctx.fillStyle = isRedFlash ? '#ff595e' : theme.body;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#2b2d42';
    ctx.stroke();

    // Egg shell highlight
    if (!isRedFlash) {
      ctx.beginPath();
      ctx.ellipse(-7, -33, 5, 9, -0.35, 0, Math.PI * 2);
      ctx.fillStyle = theme.highlight;
      ctx.fill();
    }

    // Smiley face shifted gently in movement direction
    const fx = this.player.facing * 4;
    const fy = -22;

    // Rosy cheeks
    ctx.fillStyle = isRedFlash ? '#ffc9c9' : theme.cheeks;
    ctx.beginPath();
    ctx.ellipse(fx - 10, fy + 4, 4, 2.6, 0, 0, Math.PI * 2);
    ctx.ellipse(fx + 10, fy + 4, 4, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();

    if (this.player.flashTimer > 0) {
      // Dizzy X eyes when bonked
      ctx.strokeStyle = '#2b2d42';
      ctx.lineWidth = 2.5;
      for (const ex of [fx - 6, fx + 6]) {
        ctx.beginPath();
        ctx.moveTo(ex - 3, fy - 4);
        ctx.lineTo(ex + 3, fy + 2);
        ctx.moveTo(ex + 3, fy - 4);
        ctx.lineTo(ex - 3, fy + 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(fx, fy + 6, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#2b2d42';
      ctx.fill();
    } else {
      ctx.fillStyle = '#2b2d42';
      if (this.player.blinkTimer < 0) {
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#2b2d42';
        ctx.beginPath();
        ctx.moveTo(fx - 9, fy - 1);
        ctx.lineTo(fx - 3, fy - 1);
        ctx.moveTo(fx + 3, fy - 1);
        ctx.lineTo(fx + 9, fy - 1);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(fx - 6, fy - 1, 3.2, 0, Math.PI * 2);
        ctx.arc(fx + 6, fy - 1, 3.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(fx - 7, fy - 2.3, 1.1, 0, Math.PI * 2);
        ctx.arc(fx + 5, fy - 2.3, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // Smiley mouth
      ctx.strokeStyle = '#2b2d42';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(fx, fy + 2, 5.5, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private render(): void {
    const ctx = this.ctx;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { cssW, cssH, scale, viewW, viewH, offsetY } = this.getViewportMetrics();
    const targetW = Math.floor(cssW * dpr);
    const targetH = Math.floor(cssH * dpr);

    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    ctx.save();
    ctx.scale(dpr * scale, dpr * scale);

    // Cheerful pastel sky gradient spanning 100% of viewport height & width
    const sky = ctx.createLinearGradient(0, 0, 0, viewH);
    sky.addColorStop(0, '#5cc8ff');
    sky.addColorStop(0.58, '#b8ecff');
    sky.addColorStop(1, '#fff3d6');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, viewW, viewH);

    // Distant pastel hills anchored neatly along the bottom horizon
    ctx.fillStyle = '#a3e4d7';
    ctx.beginPath();
    ctx.moveTo(0, viewH);
    const hillOffset = (this.cameraX * 0.16) % 240;
    for (let hx = -120; hx <= viewW + 260; hx += 240) {
      ctx.arc(hx - hillOffset, viewH + 30, 165, Math.PI, 0);
    }
    ctx.lineTo(viewW, viewH);
    ctx.closePath();
    ctx.fill();

    // Parallax clouds
    for (const c of this.clouds) {
      const sx = c.x - this.cameraX * 0.35;
      if (sx > -160 && sx < viewW + 160) {
        this.drawCloud(sx, c.y + offsetY * 0.45, c.scale);
      }
    }

    // World Camera Transform + impact screen shake
    const shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * 12 : 0;
    const shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * 12 : 0;

    ctx.save();
    ctx.translate(-this.cameraX + shakeX, offsetY + shakeY);

    // Start banner, directional signpost, and Golden Finish Gate + Checkered Flag
    this.drawBanner(110, 470, 'START', '#ff6b9d');
    this.drawSignpost(250, 470);
    this.drawFinishGate(this.level.finishX, this.level.finishGroundY);

    // Platforms (solid ground extends smoothly to bottom edge on tall portrait mobile screens)
    const minSolidBottom = viewH - offsetY + 40;
    for (const p of this.level.platforms) {
      if (p.x + p.w >= this.cameraX - 240 && p.x <= this.cameraX + viewW + 240) {
        if (p.type === 'solid' && p.y + p.h < minSolidBottom) {
          this.drawPlatform({ ...p, h: minSolidBottom - p.y });
        } else {
          this.drawPlatform(p);
        }
      }
    }

    // Spinning Hammers
    for (const h of this.level.hammers) {
      if (h.cx + h.armLength >= this.cameraX - 120 && h.cx - h.armLength <= this.cameraX + viewW + 120) {
        this.drawHammer(h);
      }
    }

    // Player Egg
    this.drawEgg();

    // Dust & Starburst Particles
    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Victory Confetti
    for (const cf of this.confetti) {
      ctx.save();
      ctx.translate(cf.x, cf.y);
      ctx.rotate(cf.rot);
      ctx.fillStyle = cf.color;
      ctx.fillRect(-cf.size / 2, -cf.size / 2, cf.size, cf.size * 0.65);
      ctx.restore();
    }

    ctx.restore();

    // Subtle bottom pit-mist ribbon to highlight open gaps/holes clearly
    const mist = ctx.createLinearGradient(0, viewH - 36, 0, viewH);
    mist.addColorStop(0, 'rgba(255, 255, 255, 0)');
    mist.addColorStop(1, 'rgba(255, 255, 255, 0.55)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, viewH - 36, viewW, 36);

    ctx.restore();
  }
}
