import { createSlice, type PayloadAction, type WithSlice } from '@reduxjs/toolkit';
import { rootReducer } from '@hummingbird/shell';
import type { HostSummary } from './hostsApi';

export interface HostsState {
  hosts: HostSummary[];
  search: string;
  loading: boolean;
  error: string | null;
}

const initialState: HostsState = {
  hosts: [],
  search: '',
  loading: true,
  error: null,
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
    },
    setHostsError(state, action: PayloadAction<string | null>) {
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
