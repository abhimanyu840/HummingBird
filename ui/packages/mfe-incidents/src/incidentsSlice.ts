import { createSlice, type PayloadAction, type WithSlice } from '@reduxjs/toolkit';
import { rootReducer, type SerializedApiError } from '@hummingbird/shell';
import type { Incident, IncidentStatus } from './incidentsApi';

export interface IncidentsState {
  incidents: Incident[];
  statusFilter: 'all' | IncidentStatus;
  loading: boolean;
  error: SerializedApiError | string | null;
  lastFetchedAt: number | null;
}

const initialState: IncidentsState = {
  incidents: [],
  statusFilter: 'all',
  loading: true,
  error: null,
  lastFetchedAt: null,
};

export const incidentsSlice = createSlice({
  name: 'incidents',
  initialState,
  reducers: {
    setIncidentsLoading(state, action: PayloadAction<boolean>) {
      state.loading = action.payload;
    },
    setIncidents(state, action: PayloadAction<Incident[]>) {
      state.incidents = action.payload;
      state.loading = false;
      state.error = null;
      state.lastFetchedAt = Date.now();
    },
    patchIncident(state, action: PayloadAction<Incident>) {
      const idx = state.incidents.findIndex((i) => i.id === action.payload.id);
      if (idx >= 0) {
        state.incidents[idx] = action.payload;
      }
    },
    setStatusFilter(state, action: PayloadAction<'all' | IncidentStatus>) {
      state.statusFilter = action.payload;
    },
    setIncidentsError(state, action: PayloadAction<SerializedApiError | string | null>) {
      state.error = action.payload;
      state.loading = false;
    },
  },
});

declare module '@hummingbird/shell' {
  interface LazyLoadedSlices extends WithSlice<typeof incidentsSlice> {}
}

export const injectedIncidentsReducer = incidentsSlice.injectInto(rootReducer);
export const {
  setIncidentsLoading,
  setIncidents,
  patchIncident,
  setStatusFilter,
  setIncidentsError,
} = incidentsSlice.actions;
