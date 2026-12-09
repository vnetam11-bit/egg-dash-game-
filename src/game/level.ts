import { DifficultyTier, getLevelConfig } from './progression';

export type PlatformType = 'solid' | 'moving' | 'conveyor';

export interface Platform {
  id: number;
  type: PlatformType;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  topColor?: string;
  // Moving platform fields
  startX?: number;
  startY?: number;
  rangeX?: number;
  rangeY?: number;
  moveSpeed?: number;
  phase?: number;
  dx?: number;
  dy?: number;
  // Conveyor belt fields
  beltSpeed?: number;
}

export interface SpinningHammer {
  id: number;
  cx: number;
  cy: number;
  armLength: number;
  headW: number;
  headH: number;
  angle: number;
  speed: number; // radians/sec (positive CW, negative CCW)
}

export interface LevelData {
  level: number;
  isEndless: boolean;
  endlessStage: number;
  tier: DifficultyTier;
  timeLimit: number;
  platforms: Platform[];
  hammers: SpinningHammer[];
  startX: number;
  startY: number;
  finishX: number;
  finishGroundY: number;
  worldLength: number;
}

export const WORLD_HEIGHT = 640;
export const MAX_TIME = 60.0;
export const MAX_LIVES = 3;

const SOLID_PALETTES: Array<{ color: string; topColor: string }> = [
  { color: '#74c0fc', topColor: '#e7f5ff' },
  { color: '#ffd43b', topColor: '#fff9db' },
  { color: '#b197fc', topColor: '#f3f0ff' },
  { color: '#ff8787', topColor: '#fff5f5' },
  { color: '#ff8fab', topColor: '#ffe5ec' },
  { color: '#63e6be', topColor: '#e6fcf5' },
];

const MOVING_COLORS = ['#4dabf7', '#ffa94d', '#da77f2', '#66d9e8'];

// Deterministic seeded PRNG so each level (1-20) has a repeatable fair layout
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampY(y: number): number {
  return Math.max(345, Math.min(475, Math.round(y)));
}

export function createObstacleLevel(
  levelNumber = 1,
  isEndless = false,
  endlessStage = 1
): LevelData {
  const config = getLevelConfig(levelNumber, isEndless, endlessStage);
  const seed = isEndless
    ? 91003 + config.endlessStage * 104729
    : 1337 + config.level * 7919;
  const rng = createRng(seed);

  const randRange = (min: number, max: number) => min + rng() * (max - min);
  const randInt = (min: number, max: number) => Math.floor(randRange(min, max + 0.999));

  const platforms: Platform[] = [];
  const hammers: SpinningHammer[] = [];
  let nextPlatformId = 1;
  let nextHammerId = 1;
  let colorIdx = config.level % SOLID_PALETTES.length;

  const nextSolidColors = () => {
    const palette = SOLID_PALETTES[colorIdx % SOLID_PALETTES.length];
    colorIdx += 1;
    return palette;
  };

  // Opening Deck
  platforms.push({
    id: nextPlatformId++,
    type: 'solid',
    x: 0,
    y: 470,
    w: 320,
    h: 210,
    color: '#ff8fab',
    topColor: '#ffe5ec',
  });

  let cursorX = 320;
  let cursorY = 470;
  let nonSolidStreak = 0;

  // Tier-specific tuning
  const tier = config.tier;
  let hammerBaseSpeed: number;
  let gapMin: number;
  let gapMax: number;
  let moveSpeedBase: number;
  let conveyorFwdSpeed: number;
  let conveyorRevSpeed: number;
  let totalSegments: number;

  if (tier === 'Easy') {
    // Levels 1-5: Slow hammers, 60s timer, NO moving platforms, generous gaps
    const t = (config.level - 1) / 4; // 0..1
    hammerBaseSpeed = 1.15 + t * 0.5; // 1.15 .. 1.65 rad/s
    gapMin = 92 + t * 10;
    gapMax = 112 + t * 12;
    moveSpeedBase = 0;
    conveyorFwdSpeed = 145 + t * 25;
    conveyorRevSpeed = -95;
    totalSegments = 6 + Math.floor(t * 2.2); // 6..8 segments
  } else if (tier === 'Medium') {
    // Levels 6-15: Faster hammers, 50s timer, moving platforms added
    const t = (config.level - 6) / 9; // 0..1
    hammerBaseSpeed = 2.0 + t * 0.95; // 2.0 .. 2.95 rad/s
    gapMin = 112 + t * 14;
    gapMax = 132 + t * 14;
    moveSpeedBase = 1.45 + t * 0.6; // 1.45 .. 2.05
    conveyorFwdSpeed = 175 + t * 30;
    conveyorRevSpeed = -(120 + t * 35);
    totalSegments = 9 + Math.floor(t * 2.1); // 9..11 segments
  } else if (tier === 'Hard') {
    // Levels 16-20: Very fast obstacles, 40s timer, tight jumps
    const t = (config.level - 16) / 4; // 0..1
    hammerBaseSpeed = 3.25 + t * 0.95; // 3.25 .. 4.20 rad/s
    gapMin = 142 + t * 10;
    gapMax = 162 + t * 12; // max ~174px, well within 270px max jump
    moveSpeedBase = 2.25 + t * 0.65; // 2.25 .. 2.90
    conveyorFwdSpeed = 215 + t * 30;
    conveyorRevSpeed = -(155 + t * 30);
    totalSegments = 10 + Math.round(t); // 10..11 tight segments
  } else {
    // Endless Mode: Fast & escalating, 40s timer, capped so always fair & beatable
    const t = Math.min(1, (config.endlessStage - 1) / 10);
    hammerBaseSpeed = 3.45 + t * 0.95; // 3.45 .. 4.40 rad/s
    gapMin = 144 + t * 10;
    gapMax = 166 + t * 10;
    moveSpeedBase = 2.35 + t * 0.65;
    conveyorFwdSpeed = 220 + t * 30;
    conveyorRevSpeed = -(160 + t * 30);
    totalSegments = 10 + (config.endlessStage % 2);
  }

  const addHammer = (cx: number, platformY: number, speedMult = 1, dir?: number) => {
    const direction = dir ?? (nextHammerId % 2 === 0 ? -1 : 1);
    const jitter = randRange(0.92, 1.1);
    hammers.push({
      id: nextHammerId++,
      cx: Math.round(cx),
      cy: Math.round(platformY - 115),
      armLength: randInt(88, 94),
      headW: 48,
      headH: 26,
      angle: randRange(0, Math.PI * 2),
      speed: Number((direction * hammerBaseSpeed * speedMult * jitter).toFixed(2)),
    });
  };

  const addSolidIsland = (gap: number, w: number, deltaY: number, hammerCount = 0) => {
    const x = Math.round(cursorX + gap);
    const y = clampY(cursorY + deltaY);
    const { color, topColor } = nextSolidColors();
    platforms.push({
      id: nextPlatformId++,
      type: 'solid',
      x,
      y,
      w,
      h: WORLD_HEIGHT + 40 - y,
      color,
      topColor,
    });

    if (hammerCount > 0) {
      const spacing = w / (hammerCount + 1);
      for (let i = 0; i < hammerCount; i++) {
        addHammer(x + spacing * (i + 1), y, 1, i % 2 === 0 ? 1 : -1);
      }
    }

    cursorX = x + w;
    cursorY = y;
    nonSolidStreak = 0;
  };

  const addForwardConveyor = (gap: number, withHammer: boolean) => {
    const x = Math.round(cursorX + gap);
    const y = clampY(cursorY + randInt(-20, 15));
    const w = tier === 'Hard' || tier === 'Endless' ? randInt(300, 350) : randInt(340, 400);
    platforms.push({
      id: nextPlatformId++,
      type: 'conveyor',
      x,
      y,
      w,
      h: 42,
      color: '#20c997',
      beltSpeed: Math.round(conveyorFwdSpeed * randRange(0.95, 1.08)),
    });
    if (withHammer) {
      addHammer(x + w * 0.52, y, 0.96);
    }
    cursorX = x + w;
    cursorY = y;
    nonSolidStreak += 1;
  };

  const addReverseConveyor = (gap: number, withHammer: boolean) => {
    const x = Math.round(cursorX + gap);
    const y = clampY(cursorY + randInt(-15, 15));
    const w = tier === 'Hard' || tier === 'Endless' ? randInt(270, 320) : randInt(300, 350);
    platforms.push({
      id: nextPlatformId++,
      type: 'conveyor',
      x,
      y,
      w,
      h: 42,
      color: '#ff922b',
      beltSpeed: Math.round(conveyorRevSpeed * randRange(0.95, 1.08)),
    });
    if (withHammer) {
      addHammer(x + w * 0.5, y, 0.95);
    }
    cursorX = x + w;
    cursorY = y;
    nonSolidStreak += 1;
  };

  const addVerticalLift = (gap: number) => {
    const x = Math.round(cursorX + gap);
    const w = tier === 'Hard' || tier === 'Endless' ? randInt(120, 138) : randInt(142, 158);
    const rangeY = randInt(68, 86);
    const startY = clampY(cursorY - randInt(10, 28));
    platforms.push({
      id: nextPlatformId++,
      type: 'moving',
      x,
      y: startY,
      w,
      h: 32,
      color: MOVING_COLORS[nextPlatformId % MOVING_COLORS.length],
      startX: x,
      startY,
      rangeX: 0,
      rangeY,
      moveSpeed: Number((moveSpeedBase * randRange(0.95, 1.15)).toFixed(2)),
      phase: Number(randRange(0, Math.PI * 2).toFixed(2)),
      dx: 0,
      dy: 0,
    });
    cursorX = x + w;
    cursorY = startY;
    nonSolidStreak += 1;
  };

  const addHorizontalShuttle = (gap: number) => {
    const rangeX = tier === 'Hard' || tier === 'Endless' ? randInt(95, 120) : randInt(85, 110);
    const w = tier === 'Hard' || tier === 'Endless' ? randInt(122, 140) : randInt(146, 162);
    const startX = Math.round(cursorX + gap + rangeX);
    const y = clampY(cursorY + randInt(-20, 15));
    platforms.push({
      id: nextPlatformId++,
      type: 'moving',
      x: startX,
      y,
      w,
      h: 32,
      color: MOVING_COLORS[nextPlatformId % MOVING_COLORS.length],
      startX,
      startY: y,
      rangeX,
      rangeY: 0,
      moveSpeed: Number((moveSpeedBase * randRange(0.88, 1.08)).toFixed(2)),
      phase: Number(randRange(0, Math.PI * 2).toFixed(2)),
      dx: 0,
      dy: 0,
    });
    // Advance cursor to shuttle's rightmost extreme so next gap is always reachable
    cursorX = startX + rangeX + w;
    cursorY = y;
    nonSolidStreak += 1;
  };

  const addTightSteppingStones = () => {
    // 2 to 3 compact islands with tight jumps (Hard / Endless signature obstacle)
    const count = randInt(2, 3);
    for (let i = 0; i < count; i++) {
      const gap = Math.round(randRange(gapMin + 6, gapMax + 8));
      const w = randInt(114, 142);
      const deltaY = i % 2 === 0 ? -randInt(25, 50) : randInt(15, 40);
      addSolidIsland(gap, w, deltaY, 0);
    }
  };

  // Track if the previous platform was a forward conveyor (allows a slightly wider boosted jump)
  let lastWasForwardConveyor = false;

  // Build segments
  for (let seg = 0; seg < totalSegments; seg++) {
    const boostBonus = lastWasForwardConveyor ? 22 : 0;
    const gap = Math.round(randRange(gapMin, gapMax) + boostBonus);
    lastWasForwardConveyor = false;

    // Guarantee solid checkpoint platforms periodically so pit respawns feel fair
    if (nonSolidStreak >= 2 && seg < totalSegments - 1) {
      const w = tier === 'Hard' || tier === 'Endless' ? randInt(165, 220) : randInt(220, 290);
      const withHammer = tier !== 'Easy' && rng() < 0.45 ? 1 : 0;
      addSolidIsland(gap, w, randInt(-25, 25), withHammer);
      continue;
    }

    if (tier === 'Easy') {
      // Easy (Levels 1-5): solid decks, slow hammer decks, gentle forward conveyors (no moving platforms!)
      if (seg === 0) {
        // Immediately show a slow spinning hammer past the first gap
        addSolidIsland(gap, randInt(300, 360), -15, 1);
      } else if (seg === Math.floor(totalSegments / 2)) {
        // Slow hammer alley (2 hammers)
        addSolidIsland(gap, randInt(560, 640), randInt(-15, 15), 2);
      } else {
        const roll = rng();
        if (roll < 0.38) {
          addForwardConveyor(gap, false);
          lastWasForwardConveyor = true;
        } else if (roll < 0.72) {
          addSolidIsland(gap, randInt(260, 340), randInt(-25, 25), 1);
        } else {
          addSolidIsland(gap, randInt(230, 300), randInt(-30, 25), 0);
        }
      }
    } else if (tier === 'Medium') {
      // Medium (Levels 6-15): faster hammers, moving platforms (lifts & shuttles), conveyors
      if (seg === 0) {
        addSolidIsland(gap, randInt(280, 340), -15, 1);
      } else if (seg === 1) {
        // Introduce moving platform early in Medium levels!
        if (config.level % 2 === 0) {
          addVerticalLift(gap);
        } else {
          addHorizontalShuttle(gap);
        }
      } else if (seg === Math.floor(totalSegments / 2)) {
        // Medium Hammer Alley (2-3 faster hammers)
        const count = config.level >= 10 ? 3 : 2;
        addSolidIsland(gap, count === 3 ? 760 : 580, randInt(-15, 15), count);
      } else {
        const roll = rng();
        if (roll < 0.24) {
          addVerticalLift(gap);
        } else if (roll < 0.46) {
          addHorizontalShuttle(gap);
        } else if (roll < 0.66) {
          addForwardConveyor(gap, rng() < 0.5);
          lastWasForwardConveyor = true;
        } else if (roll < 0.82) {
          addReverseConveyor(gap, rng() < 0.45);
        } else {
          addSolidIsland(gap, randInt(220, 290), randInt(-35, 30), rng() < 0.6 ? 1 : 0);
        }
      }
    } else {
      // Hard (Levels 16-20) & Endless: very fast hammers, fast moving platforms, tight jumps
      if (seg === 0) {
        addSolidIsland(gap, randInt(220, 270), -20, 1);
      } else if (seg === 2) {
        addTightSteppingStones();
      } else if (seg === Math.floor(totalSegments / 2)) {
        // High-speed Hammer Alley (3 fast hammers!)
        addSolidIsland(gap, 720, randInt(-15, 15), 3);
      } else {
        const roll = rng();
        if (roll < 0.22) {
          addTightSteppingStones();
        } else if (roll < 0.42) {
          addVerticalLift(gap);
        } else if (roll < 0.62) {
          addHorizontalShuttle(gap);
        } else if (roll < 0.8) {
          addForwardConveyor(gap, true);
          lastWasForwardConveyor = true;
        } else {
          addReverseConveyor(gap, true);
        }
      }
    }
  }

  // Final Victory Deck & Finish Arch
  const finalGap = Math.round(randRange(gapMin, Math.min(gapMax, 145)));
  const victoryX = Math.round(cursorX + finalGap);
  const victoryY = clampY(cursorY + randInt(-10, 15));
  const victoryW = 540;

  platforms.push({
    id: nextPlatformId++,
    type: 'solid',
    x: victoryX,
    y: victoryY,
    w: victoryW,
    h: WORLD_HEIGHT + 40 - victoryY,
    color: '#38d9a9',
    topColor: '#e6fcf5',
  });

  return {
    level: config.level,
    isEndless: config.isEndless,
    endlessStage: config.endlessStage,
    tier: config.tier,
    timeLimit: config.timeLimit,
    platforms,
    hammers,
    startX: 85,
    startY: 390,
    finishX: victoryX + 180,
    finishGroundY: victoryY,
    worldLength: victoryX + victoryW,
  };
}
