// Google AdMob Rewarded Ad integration for Median.co (GoNative) WebView + Web Browser fallback

export const ADMOB_CONFIG = {
  appId:
    import.meta.env.VITE_ADMOB_APP_ID || 'ca-app-pub-3762760954019813~9333330341',
  rewardedAdUnitId:
    import.meta.env.VITE_ADMOB_REWARDED_AD_UNIT_ID || 'ca-app-pub-3762760954019813/4461498802',
  mockAdDurationMs: 3000,
  nativeTimeoutMs: 15000,
  reviveExtraSeconds: 10,
  reviveBonusMaxLives: 4,
} as const;

export const AD_NOT_READY_MESSAGE = 'Ad not ready, please try again later';

export type RewardedAdOutcome =
  | { status: 'rewarded'; source: 'median' | 'browser-fallback' }
  | { status: 'dismissed' | 'failed'; reason: string };

interface MedianAdMobRewardedOptions {
  adUnitId: string;
  appId: string;
  callback?: string | ((result: unknown) => void);
}

interface MedianAdMobBridge {
  rewarded?: {
    show?: (options: MedianAdMobRewardedOptions) => Promise<unknown> | void;
    showIfReady?: (options: MedianAdMobRewardedOptions) => Promise<unknown> | void;
  };
  showRewardedAd?: (options: MedianAdMobRewardedOptions) => Promise<unknown> | void;
  showRewardedIfReady?: (options: MedianAdMobRewardedOptions) => Promise<unknown> | void;
  banner?: {
    enable?: () => void;
    disable?: () => void;
  };
  request?: {
    tracking?: (options?: { callback?: (result: unknown) => void }) => Promise<unknown> | void;
  };
}

interface MedianNamespace {
  admob?: MedianAdMobBridge;
}

declare global {
  interface Window {
    median?: MedianNamespace;
    gonative?: MedianNamespace;
    __eggyAdMobRewardCallback?: (result: unknown) => void;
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

function getMedianAdMobBridge(): MedianAdMobBridge | null {
  if (typeof window === 'undefined') return null;
  return window.median?.admob ?? window.gonative?.admob ?? null;
}

/**
 * Returns true when running inside a Median.co / GoNative native WebView container.
 */
export function isMedianWebView(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.median || window.gonative) return true;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
  return ua.includes('median') || ua.includes('gonative');
}

/**
 * Strict verification that the native AdMob SDK confirmed a full rewarded ad view.
 */
function isRewardGrantedPayload(payload: unknown): boolean {
  if (payload === true) return true;
  if (typeof payload === 'string') {
    const normalized = payload.trim().toLowerCase();
    return normalized === 'rewarded' || normalized === 'completed' || normalized === 'success';
  }
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (obj.rewarded === true || obj.earnedReward === true || obj.completed === true) {
      return true;
    }
    if (typeof obj.status === 'string') {
      const s = obj.status.trim().toLowerCase();
      if (s === 'rewarded' || s === 'completed' || s === 'earned') return true;
    }
    if (typeof obj.rewardAmount === 'number' && obj.rewardAmount > 0 && obj.dismissed !== true) {
      return true;
    }
  }
  return false;
}

/**
 * Disables Median banner ads if the native AdMob bridge is present.
 */
export function disableMedianBannerIfAvailable(): void {
  try {
    getMedianAdMobBridge()?.banner?.disable?.();
  } catch {
    // Ignore if bridge method is not configured
  }
}

/**
 * Triggers a Google AdMob Rewarded Ad via the Median.co JavaScript Bridge.
 * - Strictly resolves `{ status: 'rewarded' }` ONLY when the native SDK confirms completion.
 * - Resolves `{ status: 'failed' | 'dismissed', reason: AD_NOT_READY_MESSAGE }` on load failure,
 *   early close, missing rewarded handler in WebView, or timeout (never granting an unearned reward).
 */
export function showMedianRewardedAd(): Promise<RewardedAdOutcome> {
  return new Promise((resolve) => {
    const admob = getMedianAdMobBridge();
    const invokeRewarded =
      admob?.rewarded?.show?.bind(admob.rewarded) ??
      admob?.rewarded?.showIfReady?.bind(admob.rewarded) ??
      admob?.showRewardedAd?.bind(admob) ??
      admob?.showRewardedIfReady?.bind(admob) ??
      null;

    if (!invokeRewarded) {
      resolve({ status: 'failed', reason: AD_NOT_READY_MESSAGE });
      return;
    }

    let settled = false;
    const finish = (outcome: RewardedAdOutcome) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      delete window.__eggyAdMobRewardCallback;
      resolve(outcome);
    };

    const handleNativeResult = (payload: unknown) => {
      if (isRewardGrantedPayload(payload)) {
        finish({ status: 'rewarded', source: 'median' });
      } else {
        finish({ status: 'dismissed', reason: AD_NOT_READY_MESSAGE });
      }
    };

    // Safety timeout in case the native WebView fails to fire a callback
    const timeoutId = window.setTimeout(() => {
      finish({ status: 'failed', reason: AD_NOT_READY_MESSAGE });
    }, ADMOB_CONFIG.nativeTimeoutMs);

    // Support both direct JS function callbacks and Median global callback name conventions
    window.__eggyAdMobRewardCallback = handleNativeResult;

    try {
      const maybePromise = invokeRewarded({
        appId: ADMOB_CONFIG.appId,
        adUnitId: ADMOB_CONFIG.rewardedAdUnitId,
        callback: handleNativeResult,
      });

      if (maybePromise && typeof (maybePromise as Promise<unknown>).then === 'function') {
        (maybePromise as Promise<unknown>)
          .then((result) => {
            // Only settle from Promise resolution if a concrete result was returned;
            // void-returning bridges settle via the callback instead.
            if (result !== undefined) {
              handleNativeResult(result);
            }
          })
          .catch(() => {
            finish({ status: 'failed', reason: AD_NOT_READY_MESSAGE });
          });
      }
    } catch {
      finish({ status: 'failed', reason: AD_NOT_READY_MESSAGE });
    }
  });
}
