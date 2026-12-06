import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { useSelector } from 'react-redux';
import { apiFetch, serializeApiError, type SerializedApiError } from '../api/client';
import type { OverviewResponse } from '../api/overviewApi';
import type { AuthState } from './authSlice';
import { setDataMode, type UiShellState } from './uiShellSlice';

export interface FleetSummary {
  activeHosts: number;
  onlineHosts: number;
  staleHosts: number;
  offlineHosts: number;
  agentHosts: number;
  agentlessHosts: number;
  metricsPerSec: number;
}

export interface ProblemSummary {
  openCount: number;
}

export interface AlertSummary {
  firingCount: number;
  totalEvents: number;
}

export interface SummaryState {
  loading: boolean;
  error: SerializedApiError | null;
  lastFetchedAt: number | null;
  fleet: FleetSummary;
  problems: ProblemSummary;
  alerts: AlertSummary;
}

const ZERO_FLEET: FleetSummary = {
  activeHosts: 0,
  onlineHosts: 0,
  staleHosts: 0,
  offlineHosts: 0,
  agentHosts: 0,
  agentlessHosts: 0,
  metricsPerSec: 0,
};

const DEMO_FLEET: FleetSummary = {
  activeHosts: 18,
  onlineHosts: 16,
  staleHosts: 1,
  offlineHosts: 1,
  agentHosts: 12,
  agentlessHosts: 6,
  metricsPerSec: 1420,
};

const initialState: SummaryState = {
  loading: false,
  error: null,
  lastFetchedAt: null,
  fleet: { ...ZERO_FLEET },
  problems: { openCount: 0 },
  alerts: { firingCount: 0, totalEvents: 0 },
};

export const fetchSummary = createAsyncThunk<
  OverviewResponse | null,
  void,
  {
    state: { auth: AuthState; uiShell: UiShellState };
    rejectValue: SerializedApiError;
  }
>('summary/fetchSummary', async (_arg, { getState, rejectWithValue, signal }) => {
  const state = getState();
  if (state.uiShell.dataMode === 'demo') {
    return null;
  }

  const token = state.auth.token;
  if (!token) {
    return rejectWithValue({
      message: 'Authentication token is required',
      status: 401,
      causeClass: 'permission',
    });
  }

  try {
    return await apiFetch<OverviewResponse>('/api/v1/overview', token, {
      method: 'GET',
      signal,
    });
  } catch (err) {
    return rejectWithValue(serializeApiError(err));
  }
});

export const summarySlice = createSlice({
  name: 'summary',
  initialState,
  reducers: {
    resetSummary(state) {
      state.loading = false;
      state.error = null;
      state.lastFetchedAt = null;
      state.fleet = { ...ZERO_FLEET };
      state.problems = { openCount: 0 };
      state.alerts = { firingCount: 0, totalEvents: 0 };
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(setDataMode, (state, action) => {
        if (action.payload === 'live') {
          state.loading = false;
          state.error = null;
          state.lastFetchedAt = null;
          state.fleet = { ...ZERO_FLEET };
          state.problems = { openCount: 0 };
          state.alerts = { firingCount: 0, totalEvents: 0 };
        }
      })
      .addCase(fetchSummary.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchSummary.fulfilled, (state, action) => {
        state.loading = false;
        state.error = null;
        state.lastFetchedAt = Date.now();

        if (action.payload === null) {
          state.fleet = { ...DEMO_FLEET };
          state.problems = { openCount: 3 };
          state.alerts = { firingCount: 2, totalEvents: 14 };
          return;
        }

        const data = action.payload;
        state.fleet = {
          activeHosts: data.active_hosts,
          onlineHosts: data.online_hosts ?? data.active_hosts,
          staleHosts: data.stale_hosts ?? 0,
          offlineHosts: data.offline_hosts ?? 0,
          agentHosts: data.agent_hosts,
          agentlessHosts: data.agentless_hosts,
          metricsPerSec: data.metrics_per_sec,
        };
        state.problems = {
          openCount: data.open_incidents,
        };
        state.alerts = {
          firingCount: data.firing_rules ?? 0,
          totalEvents: data.alerts_total,
        };
      })
      .addCase(fetchSummary.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload ?? serializeApiError(action.error);
      });
  },
});

export const { resetSummary } = summarySlice.actions;

export function useFleetSummary() {
  const fleet = useSelector((state: { summary: SummaryState }) => state.summary.fleet);
  const loading = useSelector((state: { summary: SummaryState }) => state.summary.loading);
  const error = useSelector((state: { summary: SummaryState }) => state.summary.error);
  const lastFetchedAt = useSelector(
    (state: { summary: SummaryState }) => state.summary.lastFetchedAt,
  );
  return { ...fleet, loading, error, lastFetchedAt };
}

export function useProblemSummary() {
  const openCount = useSelector(
    (state: { summary: SummaryState }) => state.summary.problems.openCount,
  );
  const loading = useSelector((state: { summary: SummaryState }) => state.summary.loading);
  const error = useSelector((state: { summary: SummaryState }) => state.summary.error);
  const lastFetchedAt = useSelector(
    (state: { summary: SummaryState }) => state.summary.lastFetchedAt,
  );
  return { openCount, loading, error, lastFetchedAt };
}

export function useAlertSummary() {
  const firingCount = useSelector(
    (state: { summary: SummaryState }) => state.summary.alerts.firingCount,
  );
  const totalEvents = useSelector(
    (state: { summary: SummaryState }) => state.summary.alerts.totalEvents,
  );
  const loading = useSelector((state: { summary: SummaryState }) => state.summary.loading);
  const error = useSelector((state: { summary: SummaryState }) => state.summary.error);
  const lastFetchedAt = useSelector(
    (state: { summary: SummaryState }) => state.summary.lastFetchedAt,
  );
  return { firingCount, totalEvents, loading, error, lastFetchedAt };
}
