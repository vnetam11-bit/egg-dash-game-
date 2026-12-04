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

export function createObstacleLevel(): LevelData {
  const platforms: Platform[] = [
    // Opening Deck (immediate gap, hammer, moving lift & conveyor visible right ahead!)
    {
      id: 1,
      type: 'solid',
      x: 0,
      y: 470,
      w: 330,
      h: 210,
      color: '#ff8fab',
      topColor: '#ffe5ec',
    },
    // Gap 1: x 330 -> 455 (125px)
    {
      id: 2,
      type: 'solid',
      x: 455,
      y: 455,
      w: 325,
      h: 225,
      color: '#74c0fc',
      topColor: '#e7f5ff',
    },
    // Gap 2: x 780 -> 895 (115px)
    // Moving Platform #1 (Vertical Lift)
    {
      id: 3,
      type: 'moving',
      x: 895,
      y: 420,
      w: 145,
      h: 32,
      color: '#4dabf7',
      startX: 895,
      startY: 420,
      rangeX: 0,
      rangeY: 85,
      moveSpeed: 1.9,
      phase: 0,
      dx: 0,
      dy: 0,
    },
    // Gap 3: x 1040 -> 1150 (110px)
    // Conveyor Belt #1 (Forward Speed Boost)
    {
      id: 4,
      type: 'conveyor',
      x: 1150,
      y: 430,
      w: 370,
      h: 42,
      color: '#20c997',
      beltSpeed: 185,
    },
    // Gap 4: x 1520 -> 1690 (170px boosted leap!)
    {
      id: 5,
      type: 'solid',
      x: 1690,
      y: 415,
      w: 230,
      h: 265,
      color: '#ffd43b',
      topColor: '#fff9db',
    },
    // Gap 5: x 1920 -> 2035 (115px)
    // Conveyor Belt #2 (Reverse Orange Belt)
    {
      id: 6,
      type: 'conveyor',
      x: 2035,
      y: 430,
      w: 350,
      h: 42,
      color: '#ff922b',
      beltSpeed: -140,
    },
    // Gap 6: x 2385 -> 2500 (115px)
    // Hammer Alley Deck (3 Fall Guys spinning hammers!)
    {
      id: 7,
      type: 'solid',
      x: 2500,
      y: 445,
      w: 860,
      h: 235,
      color: '#b197fc',
      topColor: '#f3f0ff',
    },
    // Gap 7: x 3360 -> 3475 (115px to left extreme of shuttle)
    // Moving Platform #2 (Horizontal Shuttle)
    {
      id: 8,
      type: 'moving',
      x: 3585,
      y: 425,
      w: 155,
      h: 32,
      color: '#ffa94d',
      startX: 3585,
      startY: 425,
      rangeX: 110,
      rangeY: 0,
      moveSpeed: 1.55,
      phase: 0.4,
      dx: 0,
      dy: 0,
    },
    // Gap 8: shuttle right extreme 3850 -> 3965 (115px)
    // Moving Platform #3 (Vertical Elevator)
    {
      id: 9,
      type: 'moving',
      x: 3965,
      y: 385,
      w: 145,
      h: 32,
      color: '#da77f2',
      startX: 3965,
      startY: 385,
      rangeX: 0,
      rangeY: 90,
      moveSpeed: 2.1,
      phase: 1.2,
      dx: 0,
      dy: 0,
    },
    // Gap 9: x 4110 -> 4225 (115px)
    // Mid-course Rest Island
    {
      id: 10,
      type: 'solid',
      x: 4225,
      y: 390,
      w: 230,
      h: 290,
      color: '#ff8787',
      topColor: '#fff5f5',
    },
    // Gap 10: x 4455 -> 4570 (115px)
    // Conveyor Belt #3 (Forward Belt under Spinning Hammer #5)
    {
      id: 11,
      type: 'conveyor',
      x: 4570,
      y: 420,
      w: 380,
      h: 42,
      color: '#20c997',
      beltSpeed: 165,
    },
    // Gap 11: x 4950 -> 5080 (130px)
    // Moving Platform #4 (Horizontal Shuttle)
    {
      id: 12,
      type: 'moving',
      x: 5195,
      y: 405,
      w: 150,
      h: 32,
      color: '#4dabf7',
      startX: 5195,
      startY: 405,
      rangeX: 115,
      rangeY: 0,
      moveSpeed: 1.75,
      phase: 2.0,
      dx: 0,
      dy: 0,
    },
    // Gap 12: shuttle right extreme 5460 -> 5575 (115px)
    // Conveyor Belt #4 (Reverse Gauntlet under Spinning Hammer #6)
    {
      id: 13,
      type: 'conveyor',
      x: 5575,
      y: 430,
      w: 300,
      h: 42,
      color: '#ff922b',
      beltSpeed: -125,
    },
    // Gap 13: x 5875 -> 5980 (105px)
    // Victory Deck & Finish Arch
    {
      id: 14,
      type: 'solid',
      x: 5980,
      y: 430,
      w: 560,
      h: 250,
      color: '#38d9a9',
      topColor: '#e6fcf5',
    },
  ];

  // 6 Fall Guys-style Spinning Hammers across the extended course
  const hammers: SpinningHammer[] = [
    // Hammer #1: immediately visible right past the first gap!
    {
      id: 1,
      cx: 620,
      cy: 340,
      armLength: 90,
      headW: 48,
      headH: 26,
      angle: 0.4,
      speed: 2.0,
    },
    // Hammer Alley trio
    {
      id: 2,
      cx: 2710,
      cy: 330,
      armLength: 92,
      headW: 48,
      headH: 26,
      angle: 0.2,
      speed: 2.1,
    },
    {
      id: 3,
      cx: 2955,
      cy: 330,
      armLength: 94,
      headW: 48,
      headH: 26,
      angle: 2.5,
      speed: -2.4,
    },
    {
      id: 4,
      cx: 3190,
      cy: 330,
      armLength: 92,
      headW: 48,
      headH: 26,
      angle: 1.1,
      speed: 2.25,
    },
    // Hammer #5 over forward conveyor
    {
      id: 5,
      cx: 4760,
      cy: 305,
      armLength: 90,
      headW: 46,
      headH: 26,
      angle: 0.7,
      speed: -2.35,
    },
    // Hammer #6 over final reverse conveyor
    {
      id: 6,
      cx: 5725,
      cy: 315,
      armLength: 88,
      headW: 46,
      headH: 26,
      angle: 2.1,
      speed: 2.2,
    },
  ];

  return {
    platforms,
    hammers,
    startX: 85,
    startY: 390,
    finishX: 6160,
    finishGroundY: 430,
    worldLength: 6540,
  };
}
