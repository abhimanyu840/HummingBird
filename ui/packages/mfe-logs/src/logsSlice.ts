import { createSlice, type PayloadAction, type WithSlice } from '@reduxjs/toolkit';
import { rootReducer, type SerializedApiError } from '@hummingbird/shell';
import type { LogEntry, LogSeverity } from './logsApi';

export interface LogsState {
  entries: LogEntry[];
  severity: LogSeverity;
  search: string;
  loading: boolean;
  error: SerializedApiError | string | null;
  lastFetchedAt: number | null;
}

const initialState: LogsState = {
  entries: [],
  severity: 'ALL',
  search: '',
  loading: true,
  error: null,
  lastFetchedAt: null,
};

export const logsSlice = createSlice({
  name: 'logs',
  initialState,
  reducers: {
    setLogsLoading(state, action: PayloadAction<boolean>) {
      state.loading = action.payload;
    },
    setLogs(state, action: PayloadAction<LogEntry[]>) {
      state.entries = action.payload.slice(0, 500);
      state.loading = false;
      state.error = null;
      state.lastFetchedAt = Date.now();
    },
    setLogsError(state, action: PayloadAction<SerializedApiError | string | null>) {
      state.error = action.payload;
      state.loading = false;
    },
    setLogSeverity(state, action: PayloadAction<LogSeverity>) {
      state.severity = action.payload;
    },
    setLogSearch(state, action: PayloadAction<string>) {
      state.search = action.payload;
    },
  },
});

declare module '@hummingbird/shell' {
  interface LazyLoadedSlices extends WithSlice<typeof logsSlice> {}
}

export const injectedLogsReducer = logsSlice.injectInto(rootReducer);
export const { setLogsLoading, setLogs, setLogsError, setLogSeverity, setLogSearch } =
  logsSlice.actions;
