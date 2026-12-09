// Google AdMob monetization placeholder (demo/simulation mode)
// Replace with real Google AdMob SDK calls (e.g. @capacitor-community/admob) for production mobile builds.

export const ADMOB_CONFIG = {
  // Official Google AdMob test rewarded ad unit IDs (placeholder)
  rewardedAdUnitIdAndroid: 'ca-app-pub-3940256099942544/5224354917',
  rewardedAdUnitIdIos: 'ca-app-pub-3940256099942544/1712485313',
  mockAdDurationMs: 3000,
  reviveExtraSeconds: 10,
  reviveBonusMaxLives: 4,
} as const;

const STORAGE_KEY_ADS_REMOVED = 'eggy_dash_ads_removed_demo';

export function loadAdsRemoved(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY_ADS_REMOVED) === 'true';
  } catch {
    return false;
  }
}

export function saveAdsRemoved(removed: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_ADS_REMOVED, removed ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}
