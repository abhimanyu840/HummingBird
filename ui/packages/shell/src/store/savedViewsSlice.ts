import { createAsyncThunk, createSelector, createSlice } from '@reduxjs/toolkit';
import { ApiError, serializeApiError, type SerializedApiError } from '../api/client';
import {
  createSavedViewApi,
  deleteSavedViewApi,
  listSavedViews,
  loadLocalSavedViews,
  patchSavedViewApi,
  saveLocalSavedViews,
  type CreateSavedViewInput,
  type ListSavedViewsOptions,
  type PatchSavedViewInput,
  type SavedViewItem,
  type SavedViewScope,
} from '../api/savedViewsApi';
import type { AuthState } from './authSlice';
import { setActiveTenantId, setDataMode, type UiShellState } from './uiShellSlice';

export interface SavedViewsState {
  items: SavedViewItem[];
  loading: boolean;
  error: SerializedApiError | null;
  loadedTenantId: string | null;
}

export interface TogglePinSavedViewInput {
  id: string;
  target: 'nav' | 'home';
  value?: boolean;
}

interface ThunkRootState {
  auth: AuthState;
  uiShell: UiShellState;
  savedViews: SavedViewsState;
}

const initialState: SavedViewsState = {
  items: [],
  loading: false,
  error: null,
  loadedTenantId: null,
};

function shouldFallbackToLocal(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 404 || err.status === 501);
}

function generateLocalViewId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `sv_${crypto.randomUUID()}`;
  }
  return `sv_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export const fetchSavedViews = createAsyncThunk<
  { items: SavedViewItem[]; tenantId: string },
  ListSavedViewsOptions | undefined,
  { state: ThunkRootState; rejectValue: SerializedApiError }
>('savedViews/fetchSavedViews', async (opts, { getState, rejectWithValue, signal }) => {
  const state = getState();
  const tenantId = state.uiShell.activeTenantId || 'default';
  const token = state.auth.token;
  const isDemo = state.uiShell.dataMode === 'demo' || !token;

  if (isDemo) {
    const localItems = loadLocalSavedViews(tenantId);
    const filtered = opts?.scope
      ? localItems.filter((item) => item.scope === opts.scope)
      : localItems;
    return { items: filtered, tenantId };
  }

  try {
    const items = await listSavedViews(token, { ...opts, signal });
    return { items, tenantId };
  } catch (err) {
    if (shouldFallbackToLocal(err)) {
      const localItems = loadLocalSavedViews(tenantId);
      return { items: localItems, tenantId };
    }
    return rejectWithValue(serializeApiError(err));
  }
});

export const createSavedView = createAsyncThunk<
  { item: SavedViewItem; tenantId: string },
  CreateSavedViewInput,
  { state: ThunkRootState; rejectValue: SerializedApiError }
>('savedViews/createSavedView', async (input, { getState, rejectWithValue }) => {
  const state = getState();
  const tenantId = state.uiShell.activeTenantId || 'default';
  const token = state.auth.token;
  const isDemo = state.uiShell.dataMode === 'demo' || !token;

  const createLocally = (): { item: SavedViewItem; tenantId: string } => {
    const nowIso = new Date().toISOString();
    const item: SavedViewItem = {
      id: generateLocalViewId(),
      scope: input.scope,
      name: input.name.trim(),
      filters: input.filters ?? {},
      pinned_nav: Boolean(input.pinned_nav),
      pinned_home: Boolean(input.pinned_home),
      visibility:
        input.visibility === 'workspace' || input.visibility === 'team'
          ? input.visibility
          : 'private',
      shared_team_ids: input.shared_team_ids ?? [],
      permission_level: input.permission_level ?? 'view',
      owner_id: null,
      created_at: nowIso,
      updated_at: nowIso,
    };
    const existing = loadLocalSavedViews(tenantId);
    saveLocalSavedViews(tenantId, [item, ...existing]);
    return { item, tenantId };
  };

  if (isDemo) {
    return createLocally();
  }

  try {
    const item = await createSavedViewApi(token, input);
    return { item, tenantId };
  } catch (err) {
    if (shouldFallbackToLocal(err)) {
      return createLocally();
    }
    return rejectWithValue(serializeApiError(err));
  }
});

export const togglePinSavedView = createAsyncThunk<
  { item: SavedViewItem; tenantId: string },
  TogglePinSavedViewInput,
  { state: ThunkRootState; rejectValue: SerializedApiError }
>('savedViews/togglePinSavedView', async (input, { getState, rejectWithValue }) => {
  const state = getState();
  const tenantId = state.uiShell.activeTenantId || 'default';
  const token = state.auth.token;
  const isDemo = state.uiShell.dataMode === 'demo' || !token;

  const existingItem = state.savedViews.items.find((item) => item.id === input.id);
  const nextVal =
    input.value !== undefined
      ? input.value
      : input.target === 'nav'
        ? !(existingItem?.pinned_nav ?? false)
        : !(existingItem?.pinned_home ?? false);

  const patch: PatchSavedViewInput =
    input.target === 'nav' ? { pinned_nav: nextVal } : { pinned_home: nextVal };

  const updateLocally = (): { item: SavedViewItem; tenantId: string } => {
    const localItems = loadLocalSavedViews(tenantId);
    const base =
      localItems.find((item) => item.id === input.id) ??
      existingItem ?? {
        id: input.id,
        scope: 'servers' as SavedViewScope,
        name: 'Saved view',
        filters: {},
        pinned_nav: false,
        pinned_home: false,
        visibility: 'private' as const,
      };
    const updated: SavedViewItem = {
      ...base,
      ...patch,
      updated_at: new Date().toISOString(),
    };
    const nextList = localItems.some((item) => item.id === input.id)
      ? localItems.map((item) => (item.id === input.id ? updated : item))
      : [updated, ...localItems];
    saveLocalSavedViews(tenantId, nextList);
    return { item: updated, tenantId };
  };

  if (isDemo) {
    return updateLocally();
  }

  try {
    const item = await patchSavedViewApi(token, input.id, patch);
    return { item, tenantId };
  } catch (err) {
    if (shouldFallbackToLocal(err)) {
      return updateLocally();
    }
    return rejectWithValue(serializeApiError(err));
  }
});

export const removeSavedView = createAsyncThunk<
  { id: string; tenantId: string },
  string,
  { state: ThunkRootState; rejectValue: SerializedApiError }
>('savedViews/removeSavedView', async (id, { getState, rejectWithValue }) => {
  const state = getState();
  const tenantId = state.uiShell.activeTenantId || 'default';
  const token = state.auth.token;
  const isDemo = state.uiShell.dataMode === 'demo' || !token;

  const removeLocally = (): { id: string; tenantId: string } => {
    const localItems = loadLocalSavedViews(tenantId).filter((item) => item.id !== id);
    saveLocalSavedViews(tenantId, localItems);
    return { id, tenantId };
  };

  if (isDemo) {
    return removeLocally();
  }

  try {
    await deleteSavedViewApi(token, id);
    return { id, tenantId };
  } catch (err) {
    if (shouldFallbackToLocal(err)) {
      return removeLocally();
    }
    return rejectWithValue(serializeApiError(err));
  }
});

export const savedViewsSlice = createSlice({
  name: 'savedViews',
  initialState,
  reducers: {
    clearSavedViewsError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(setActiveTenantId, (state, action) => {
        if (state.loadedTenantId !== action.payload) {
          state.items = [];
          state.error = null;
          state.loadedTenantId = null;
        }
      })
      .addCase(setDataMode, (state) => {
        state.items = [];
        state.error = null;
        state.loadedTenantId = null;
      })
      .addCase(fetchSavedViews.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchSavedViews.fulfilled, (state, action) => {
        state.loading = false;
        state.error = null;
        state.items = action.payload.items;
        state.loadedTenantId = action.payload.tenantId;
      })
      .addCase(fetchSavedViews.rejected, (state, action) => {
        state.loading = false;
        if (!action.meta.aborted) {
          state.error = action.payload ?? serializeApiError(action.error);
        }
      })
      .addCase(createSavedView.fulfilled, (state, action) => {
        state.error = null;
        state.loadedTenantId = action.payload.tenantId;
        state.items = [
          action.payload.item,
          ...state.items.filter((item) => item.id !== action.payload.item.id),
        ];
      })
      .addCase(createSavedView.rejected, (state, action) => {
        state.error = action.payload ?? serializeApiError(action.error);
      })
      .addCase(togglePinSavedView.fulfilled, (state, action) => {
        state.error = null;
        state.loadedTenantId = action.payload.tenantId;
        const idx = state.items.findIndex((item) => item.id === action.payload.item.id);
        if (idx >= 0) {
          state.items[idx] = action.payload.item;
        } else {
          state.items.unshift(action.payload.item);
        }
      })
      .addCase(togglePinSavedView.rejected, (state, action) => {
        state.error = action.payload ?? serializeApiError(action.error);
      })
      .addCase(removeSavedView.fulfilled, (state, action) => {
        state.error = null;
        state.items = state.items.filter((item) => item.id !== action.payload.id);
      })
      .addCase(removeSavedView.rejected, (state, action) => {
        state.error = action.payload ?? serializeApiError(action.error);
      });
  },
});

export const { clearSavedViewsError } = savedViewsSlice.actions;

const selectSavedViewsItems = (state: { savedViews: SavedViewsState }): SavedViewItem[] =>
  state.savedViews.items;

export const selectSavedViewsByScope = createSelector(
  [selectSavedViewsItems, (_state: { savedViews: SavedViewsState }, scope: SavedViewScope) => scope],
  (items, scope): SavedViewItem[] => items.filter((item) => item.scope === scope),
);

export const selectPinnedNavViews = createSelector(
  [selectSavedViewsItems],
  (items): SavedViewItem[] => items.filter((item) => item.pinned_nav),
);

export const selectPinnedHomeViews = createSelector(
  [selectSavedViewsItems],
  (items): SavedViewItem[] => items.filter((item) => item.pinned_home),
);
