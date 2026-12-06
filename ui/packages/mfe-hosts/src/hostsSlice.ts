import { createSlice, type PayloadAction, type WithSlice } from '@reduxjs/toolkit';
import { rootReducer, type SerializedApiError } from '@hummingbird/shell';
import type { HostSummary } from './hostsApi';

export interface HostsState {
  hosts: HostSummary[];
  search: string;
  loading: boolean;
  error: SerializedApiError | string | null;
  lastFetchedAt: number | null;
}

const initialState: HostsState = {
  hosts: [],
  search: '',
  loading: true,
  error: null,
  lastFetchedAt: null,
};

export const hostsSlice = createSlice({
  name: 'hosts',
  initialState,
  reducers: {
    setHostsLoading(state, action: PayloadAction<boolean>) {
      state.loading = action.payload;
    },
    setHosts(state, action: PayloadAction<HostSummary[]>) {
      state.hosts = action.payload;
      state.loading = false;
      state.error = null;
      state.lastFetchedAt = Date.now();
    },
    setHostsError(state, action: PayloadAction<SerializedApiError | string | null>) {
      state.error = action.payload;
      state.loading = false;
    },
    setHostsSearch(state, action: PayloadAction<string>) {
      state.search = action.payload;
    },
  },
});

declare module '@hummingbird/shell' {
  interface LazyLoadedSlices extends WithSlice<typeof hostsSlice> {}
}

export const injectedHostsReducer = hostsSlice.injectInto(rootReducer);
export const { setHostsLoading, setHosts, setHostsError, setHostsSearch } = hostsSlice.actions;
