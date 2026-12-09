export const TOTAL_LEVELS = 20;

export type DifficultyTier = 'Easy' | 'Medium' | 'Hard' | 'Endless';

export interface LevelConfig {
  level: number;
  isEndless: boolean;
  endlessStage: number;
  tier: DifficultyTier;
  timeLimit: number;
}

const STORAGE_KEY_HIGHEST_LEVEL = 'eggy_dash_highest_unlocked_level';
const STORAGE_KEY_GAME_COMPLETED = 'eggy_dash_game_completed';
const STORAGE_KEY_ENDLESS_BEST = 'eggy_dash_endless_best';

export function getLevelConfig(level: number, isEndless = false, endlessStage = 1): LevelConfig {
  if (isEndless) {
    return {
      level: TOTAL_LEVELS + Math.max(1, endlessStage),
      isEndless: true,
      endlessStage: Math.max(1, endlessStage),
      tier: 'Endless',
      timeLimit: 40.0,
    };
  }

  const clamped = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(level)));
  if (clamped <= 5) {
    return {
      level: clamped,
      isEndless: false,
      endlessStage: 0,
      tier: 'Easy',
      timeLimit: 60.0,
    };
  }
  if (clamped <= 15) {
    return {
      level: clamped,
      isEndless: false,
      endlessStage: 0,
      tier: 'Medium',
      timeLimit: 50.0,
    };
  }
  return {
    level: clamped,
    isEndless: false,
    endlessStage: 0,
    tier: 'Hard',
    timeLimit: 40.0,
  };
}

export function loadHighestUnlockedLevel(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_HIGHEST_LEVEL);
    if (!raw) return 1;
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed)) return 1;
    return Math.max(1, Math.min(TOTAL_LEVELS, parsed));
  } catch {
    return 1;
  }
}

export function saveHighestUnlockedLevel(level: number): number {
  const current = loadHighestUnlockedLevel();
  const next = Math.max(current, Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(level))));
  try {
    window.localStorage.setItem(STORAGE_KEY_HIGHEST_LEVEL, String(next));
  } catch {
    // Ignore storage quota / private mode errors
  }
  return next;
}

export function loadGameCompleted(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY_GAME_COMPLETED) === 'true';
  } catch {
    return false;
  }
}

export function saveGameCompleted(completed: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_GAME_COMPLETED, completed ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

export function loadEndlessBest(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_ENDLESS_BEST);
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    return Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
  } catch {
    return 0;
  }
}

export function saveEndlessBest(stage: number): number {
  const current = loadEndlessBest();
  const next = Math.max(current, Math.max(0, Math.floor(stage)));
  try {
    window.localStorage.setItem(STORAGE_KEY_ENDLESS_BEST, String(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}
