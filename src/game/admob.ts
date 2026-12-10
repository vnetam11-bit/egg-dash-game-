// Google AdMob Interstitial & Banner Ad integration for Median.co JavaScript Bridge
// Includes safe no-op fallbacks so the game runs smoothly in regular web browsers.

// ============================================================================
// EASY BANNER AD TOGGLE:
// Change `ENABLE_BANNER_AD` to `false` at any time to turn off the banner ad.
// ============================================================================
export const ENABLE_BANNER_AD = true;

export const ADMOB_CONFIG = {
  appId:
    import.meta.env.VITE_ADMOB_APP_ID || 'ca-app-pub-3762760954019813~9333330341',
  interstitialAdUnitId:
    import.meta.env.VITE_ADMOB_INTERSTITIAL_AD_UNIT_ID || '',
  bannerAdUnitId:
    import.meta.env.VITE_ADMOB_BANNER_AD_UNIT_ID || '',
} as const;

interface MedianAdMobBridge {
  showInterstitial?: () => void;
  showInterstitialIfReady?: () => void;
  showInterstitialOnNextPageLoadIfReady?: () => void;
  showBanner?: () => void;
  hideBanner?: () => void;
  banner?: {
    enable?: () => void;
    disable?: () => void;
  };
}

interface MedianNamespace {
  admob?: MedianAdMobBridge;
}

declare global {
  interface Window {
    median?: MedianNamespace;
    gonative?: MedianNamespace;
  }
}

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

function getMedianAdMob(): MedianAdMobBridge | null {
  if (typeof window === 'undefined') return null;
  return window.median?.admob ?? window.gonative?.admob ?? null;
}

/**
 * Triggers a full-screen Google AdMob Interstitial ad via the Median.co JS Bridge.
 * Safely falls back to a no-op when running in a standard web browser.
 */
export function showInterstitialAd(): boolean {
  if (loadAdsRemoved()) return false;

  const admob = getMedianAdMob();
  if (!admob) {
    // Web browser fallback: Median AdMob bridge not present
    return false;
  }

  try {
    if (typeof admob.showInterstitial === 'function') {
      admob.showInterstitial();
      return true;
    }
    if (typeof admob.showInterstitialIfReady === 'function') {
      admob.showInterstitialIfReady();
      return true;
    }
    if (typeof admob.showInterstitialOnNextPageLoadIfReady === 'function') {
      admob.showInterstitialOnNextPageLoadIfReady();
      return true;
    }
  } catch {
    // Never interrupt gameplay if native bridge call fails
  }

  return false;
}

/**
 * Displays the Google AdMob Banner ad via the Median.co JS Bridge.
 * Controlled by the `ENABLE_BANNER_AD` flag at the top of this file.
 * Safely falls back to a no-op when running in a standard web browser.
 */
export function showBannerAd(): boolean {
  if (!ENABLE_BANNER_AD || loadAdsRemoved()) return false;

  const admob = getMedianAdMob();
  if (!admob) {
    // Web browser fallback: Median AdMob bridge not present
    return false;
  }

  try {
    if (typeof admob.showBanner === 'function') {
      admob.showBanner();
      return true;
    }
    if (typeof admob.banner?.enable === 'function') {
      admob.banner.enable();
      return true;
    }
  } catch {
    // Ignore bridge errors
  }

  return false;
}

/**
 * Hides the Google AdMob Banner ad via the Median.co JS Bridge.
 */
export function hideBannerAd(): void {
  const admob = getMedianAdMob();
  if (!admob) return;

  try {
    if (typeof admob.hideBanner === 'function') {
      admob.hideBanner();
    } else if (typeof admob.banner?.disable === 'function') {
      admob.banner.disable();
    }
  } catch {
    // Ignore bridge errors
  }
}
