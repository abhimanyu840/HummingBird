/**
 * Privacy-safe local-only usage analytics store (U18-08).
 * Strictly localStorage-backed (`hb_local_analytics`) with zero external egress
 * (no fetch, XMLHttpRequest, or navigator.sendBeacon calls).
 */

const STORAGE_KEY = 'hb_local_analytics';

export interface LocalAnalyticsState {
  enabled: boolean;
  counts: Record<string, number>;
  updatedAt: string | null;
}

const DEFAULT_STATE: LocalAnalyticsState = {
  enabled: true,
  counts: {},
  updatedAt: null,
};

function readState(): LocalAnalyticsState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_STATE, counts: {} };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATE, counts: {} };
    const parsed = JSON.parse(raw) as Partial<LocalAnalyticsState>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      counts:
        parsed.counts && typeof parsed.counts === 'object' && !Array.isArray(parsed.counts)
          ? { ...parsed.counts }
          : {},
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  } catch {
    return { ...DEFAULT_STATE, counts: {} };
  }
}

function writeState(state: LocalAnalyticsState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function isAnalyticsEnabled(): boolean {
  return readState().enabled;
}

export function setAnalyticsEnabled(enabled: boolean): LocalAnalyticsState {
  const current = readState();
  const next: LocalAnalyticsState = {
    ...current,
    enabled,
    updatedAt: new Date().toISOString(),
  };
  writeState(next);
  return next;
}

export function recordFeatureUse(key: string): void {
  const normalized = key.trim();
  if (!normalized) return;
  const current = readState();
  if (!current.enabled) return;
  const next: LocalAnalyticsState = {
    enabled: true,
    counts: {
      ...current.counts,
      [normalized]: (current.counts[normalized] ?? 0) + 1,
    },
    updatedAt: new Date().toISOString(),
  };
  writeState(next);
}

export function getAnalyticsSnapshot(): LocalAnalyticsState {
  return readState();
}

export function resetAnalytics(): LocalAnalyticsState {
  const current = readState();
  const next: LocalAnalyticsState = {
    enabled: current.enabled,
    counts: {},
    updatedAt: new Date().toISOString(),
  };
  writeState(next);
  return next;
}
