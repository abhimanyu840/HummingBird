import { createSlice, type PayloadAction, type WithSlice } from '@reduxjs/toolkit';
import { rootReducer, type SerializedApiError } from '@hummingbird/shell';
import type { AlertRule } from './alertsApi';

export interface AlertsState {
  rules: AlertRule[];
  loading: boolean;
  error: SerializedApiError | string | null;
  lastFetchedAt: number | null;
}

const initialState: AlertsState = {
  rules: [],
  loading: true,
  error: null,
  lastFetchedAt: null,
};

export const alertsSlice = createSlice({
  name: 'alerts',
  initialState,
  reducers: {
    setRulesLoading(state, action: PayloadAction<boolean>) {
      state.loading = action.payload;
    },
    setRules(state, action: PayloadAction<AlertRule[]>) {
      state.rules = action.payload;
      state.loading = false;
      state.error = null;
      state.lastFetchedAt = Date.now();
    },
    addRule(state, action: PayloadAction<AlertRule>) {
      state.rules.unshift(action.payload);
    },
    updateRule(state, action: PayloadAction<AlertRule>) {
      const idx = state.rules.findIndex((r) => r.id === action.payload.id);
      if (idx >= 0) {
        state.rules[idx] = action.payload;
      }
    },
    removeRule(state, action: PayloadAction<string>) {
      state.rules = state.rules.filter((r) => r.id !== action.payload);
    },
    setRulesError(state, action: PayloadAction<SerializedApiError | string | null>) {
      state.error = action.payload;
      state.loading = false;
    },
  },
});

declare module '@hummingbird/shell' {
  interface LazyLoadedSlices extends WithSlice<typeof alertsSlice> {}
}

export const injectedAlertsReducer = alertsSlice.injectInto(rootReducer);
export const { setRulesLoading, setRules, addRule, updateRule, removeRule, setRulesError } =
  alertsSlice.actions;
