export type EggColorId = 'white' | 'pink' | 'blue' | 'gold';

export interface EggColorTheme {
  id: EggColorId;
  label: string;
  body: string;
  highlight: string;
  cheeks: string;
  feet: string;
  swatchRing: string;
}

export const EGG_COLOR_STORAGE_KEY = 'eggy_dash_egg_color';

export const EGG_COLORS: Record<EggColorId, EggColorTheme> = {
  white: {
    id: 'white',
    label: 'White',
    body: '#ffffff',
    highlight: 'rgba(255, 245, 210, 0.85)',
    cheeks: 'rgba(255, 107, 157, 0.55)',
    feet: '#ff922b',
    swatchRing: '#94a3b8',
  },
  pink: {
    id: 'pink',
    label: 'Pink',
    body: '#ffb3c6',
    highlight: 'rgba(255, 240, 246, 0.85)',
    cheeks: 'rgba(255, 77, 109, 0.65)',
    feet: '#ff922b',
    swatchRing: '#ff4d8d',
  },
  blue: {
    id: 'blue',
    label: 'Blue',
    body: '#74c0fc',
    highlight: 'rgba(231, 245, 255, 0.88)',
    cheeks: 'rgba(255, 107, 157, 0.58)',
    feet: '#ff922b',
    swatchRing: '#228be6',
  },
  gold: {
    id: 'gold',
    label: 'Gold',
    body: '#ffd43b',
    highlight: 'rgba(255, 249, 219, 0.92)',
    cheeks: 'rgba(255, 107, 107, 0.62)',
    feet: '#f76707',
    swatchRing: '#e67700',
  },
};

export const EGG_COLOR_LIST: EggColorTheme[] = [
  EGG_COLORS.white,
  EGG_COLORS.pink,
  EGG_COLORS.blue,
  EGG_COLORS.gold,
];

export function loadSavedEggColor(): EggColorId {
  try {
    const raw = window.localStorage.getItem(EGG_COLOR_STORAGE_KEY);
    if (raw && raw in EGG_COLORS) {
      return raw as EggColorId;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return 'white';
}

export function saveEggColor(color: EggColorId): void {
  try {
    window.localStorage.setItem(EGG_COLOR_STORAGE_KEY, color);
  } catch {
    // Ignore storage write errors
  }
}
