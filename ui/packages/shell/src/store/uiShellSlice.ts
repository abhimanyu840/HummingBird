import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export type MfeRoute =
  | 'metrics'
  | 'hosts'
  | 'logs'
  | 'alerts'
  | 'incidents'
  | 'topology'
  | 'admin';
export type ThemeMode = 'system' | 'dark' | 'light';
export type ResolvedTheme = 'dark' | 'light';

const THEME_STORAGE_KEY = 'hummingbird.themeMode';

export function detectSystemTheme(): ResolvedTheme {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
}

export function loadStoredThemeMode(): ThemeMode {
  if (typeof window === 'undefined') {
    return 'dark';
  }
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'system' || raw === 'dark' || raw === 'light') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

export function resolveTheme(mode: ThemeMode, systemTheme: ResolvedTheme): ResolvedTheme {
  return mode === 'system' ? systemTheme : mode;
}

export function routeFromHash(hash: string): MfeRoute {
  const cleaned = hash.replace(/^#\/?/, '').split('?')[0];
  if (
    cleaned === 'metrics' ||
    cleaned === 'hosts' ||
    cleaned === 'logs' ||
    cleaned === 'alerts' ||
    cleaned === 'incidents' ||
    cleaned === 'topology' ||
    cleaned === 'admin'
  ) {
    return cleaned;
  }
  return 'metrics';
}

export interface UiShellState {
  route: MfeRoute;
  themeMode: ThemeMode;
  systemTheme: ResolvedTheme;
  selectedHostId: string;
}

const initialThemeMode = loadStoredThemeMode();

const initialState: UiShellState = {
  route: typeof window !== 'undefined' ? routeFromHash(window.location.hash) : 'metrics',
  themeMode: initialThemeMode,
  systemTheme: detectSystemTheme(),
  selectedHostId: 'dev-host-01',
};

export const uiShellSlice = createSlice({
  name: 'uiShell',
  initialState,
  reducers: {
    setRoute(state, action: PayloadAction<MfeRoute>) {
      state.route = action.payload;
    },
    setThemeMode(state, action: PayloadAction<ThemeMode>) {
      state.themeMode = action.payload;
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(THEME_STORAGE_KEY, action.payload);
        } catch {
          // ignore storage errors
        }
      }
    },
    setSystemTheme(state, action: PayloadAction<ResolvedTheme>) {
      state.systemTheme = action.payload;
    },
    setSelectedHostId(state, action: PayloadAction<string>) {
      state.selectedHostId = action.payload;
    },
    navigateToHost(state, action: PayloadAction<{ hostId: string; route: MfeRoute }>) {
      state.selectedHostId = action.payload.hostId;
      state.route = action.payload.route;
    },
  },
});

export const {
  setRoute,
  setThemeMode,
  setSystemTheme,
  setSelectedHostId,
  navigateToHost,
} = uiShellSlice.actions;
