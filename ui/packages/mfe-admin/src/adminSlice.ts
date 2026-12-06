import { createSlice, type PayloadAction, type WithSlice } from '@reduxjs/toolkit';
import { rootReducer, type SerializedApiError } from '@hummingbird/shell';
import type {
  AuditLogEntry,
  EntityMergeLink,
  ResolutionCandidate,
  SsoProviderConfig,
} from './adminApi';

export type AdminTab = 'resolution' | 'audit' | 'sso';

export interface AdminState {
  activeTab: AdminTab;
  candidates: ResolutionCandidate[];
  mergeLinks: EntityMergeLink[];
  auditLogs: AuditLogEntry[];
  ssoProviders: SsoProviderConfig[];
  loading: boolean;
  error: SerializedApiError | string | null;
  lastFetchedAt: number | null;
}

const initialState: AdminState = {
  activeTab: 'resolution',
  candidates: [],
  mergeLinks: [],
  auditLogs: [],
  ssoProviders: [],
  loading: true,
  error: null,
  lastFetchedAt: null,
};

export const adminSlice = createSlice({
  name: 'admin',
  initialState,
  reducers: {
    setActiveTab(state, action: PayloadAction<AdminTab>) {
      state.activeTab = action.payload;
    },
    setAdminLoading(state, action: PayloadAction<boolean>) {
      state.loading = action.payload;
    },
    setResolutionData(
      state,
      action: PayloadAction<{ candidates: ResolutionCandidate[]; mergeLinks: EntityMergeLink[] }>,
    ) {
      state.candidates = action.payload.candidates;
      state.mergeLinks = action.payload.mergeLinks;
      state.loading = false;
      state.error = null;
      state.lastFetchedAt = Date.now();
    },
    setAuditLogs(state, action: PayloadAction<AuditLogEntry[]>) {
      state.auditLogs = action.payload;
      state.loading = false;
      state.error = null;
      state.lastFetchedAt = Date.now();
    },
    setSsoProviders(state, action: PayloadAction<SsoProviderConfig[]>) {
      state.ssoProviders = action.payload;
      state.loading = false;
      state.error = null;
      state.lastFetchedAt = Date.now();
    },
    addSsoProvider(state, action: PayloadAction<SsoProviderConfig>) {
      state.ssoProviders.unshift(action.payload);
    },
    setAdminError(state, action: PayloadAction<SerializedApiError | string | null>) {
      state.error = action.payload;
      state.loading = false;
    },
    resetAdminData(state) {
      state.candidates = [];
      state.mergeLinks = [];
      state.auditLogs = [];
      state.ssoProviders = [];
      state.error = null;
      state.lastFetchedAt = null;
    },
  },
});

declare module '@hummingbird/shell' {
  interface LazyLoadedSlices extends WithSlice<typeof adminSlice> {}
}

export const injectedAdminReducer = adminSlice.injectInto(rootReducer);
export const {
  setActiveTab,
  setAdminLoading,
  setResolutionData,
  setAuditLogs,
  setSsoProviders,
  addSsoProvider,
  setAdminError,
  resetAdminData,
} = adminSlice.actions;
