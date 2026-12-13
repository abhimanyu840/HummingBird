import { createAsyncThunk, createSelector, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { apiFetch, serializeApiError } from '../api/client';

export type NotificationCategory = 'all' | 'problem' | 'assignment' | 'mention' | 'system';

export interface NotificationItem {
  id: string;
  category: Exclude<NotificationCategory, 'all'>;
  title: string;
  message?: string;
  route?: string;
  read: boolean;
  createdAt: string;
}

export interface NotificationsState {
  items: NotificationItem[];
  unreadCount: number;
  categoryFilter: NotificationCategory;
  loading: boolean;
  error: string | null;
}

export const DEMO_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'demo-notif-1',
    category: 'problem',
    title: 'High CPU saturation on edge-node-02',
    message: '95th percentile CPU exceeded 92% for 10m',
    route: '/problems',
    read: false,
    createdAt: '2026-04-01T10:15:00Z',
  },
  {
    id: 'demo-notif-2',
    category: 'assignment',
    title: 'Incident INC-4021 assigned to you',
    message: 'Gateway TLS handshake latency spike',
    route: '/incidents',
    read: false,
    createdAt: '2026-04-01T09:50:00Z',
  },
  {
    id: 'demo-notif-3',
    category: 'mention',
    title: '@alex mentioned you in Alert Rule #14',
    message: 'Can you verify the threshold for us-east-1?',
    route: '/alerts',
    read: true,
    createdAt: '2026-04-01T08:30:00Z',
  },
  {
    id: 'demo-notif-4',
    category: 'system',
    title: 'Agent v2.1.4 rollout completed',
    message: '128 hosts updated with zero errors',
    route: '/servers',
    read: true,
    createdAt: '2026-03-31T22:00:00Z',
  },
];

const initialState: NotificationsState = {
  items: [],
  unreadCount: 0,
  categoryFilter: 'all',
  loading: false,
  error: null,
};

interface FetchNotificationsArgs {
  token: string;
  dataMode?: 'live' | 'demo';
}

interface NotificationsApiResponse {
  items?: Array<{
    id?: string;
    category?: string;
    title?: string;
    message?: string;
    route?: string;
    read?: boolean;
    created_at?: string;
    createdAt?: string;
  }>;
  unread_count?: number;
  unreadCount?: number;
}

function normalizeCategory(raw: unknown): Exclude<NotificationCategory, 'all'> {
  if (raw === 'problem' || raw === 'assignment' || raw === 'mention' || raw === 'system') {
    return raw;
  }
  return 'system';
}

function computeUnreadCount(items: NotificationItem[]): number {
  return items.reduce((acc, item) => acc + (item.read ? 0 : 1), 0);
}

export const fetchNotifications = createAsyncThunk<
  { items: NotificationItem[]; unreadCount: number },
  FetchNotificationsArgs,
  { rejectValue: string }
>('notifications/fetchNotifications', async ({ token, dataMode }, { rejectWithValue }) => {
  if (dataMode === 'demo') {
    return {
      items: DEMO_NOTIFICATIONS,
      unreadCount: computeUnreadCount(DEMO_NOTIFICATIONS),
    };
  }
  try {
    const res = await apiFetch<NotificationsApiResponse | NotificationItem[]>(
      '/api/v1/notifications',
      token,
    );
    const rawItems = Array.isArray(res) ? res : Array.isArray(res?.items) ? res.items : [];
    const items: NotificationItem[] = rawItems.map((item, idx) => ({
      id: typeof item.id === 'string' && item.id ? item.id : `notif-${idx}`,
      category: normalizeCategory(item.category),
      title: typeof item.title === 'string' ? item.title : 'Notification',
      message: typeof item.message === 'string' ? item.message : undefined,
      route: typeof item.route === 'string' && item.route.startsWith('/') ? item.route : undefined,
      read: Boolean(item.read),
      createdAt:
        typeof (item as { createdAt?: string }).createdAt === 'string'
          ? (item as { createdAt: string }).createdAt
          : typeof (item as { created_at?: string }).created_at === 'string'
            ? (item as { created_at: string }).created_at
            : new Date().toISOString(),
    }));
    const explicitUnread =
      !Array.isArray(res) && typeof res?.unread_count === 'number'
        ? res.unread_count
        : !Array.isArray(res) && typeof res?.unreadCount === 'number'
          ? res.unreadCount
          : computeUnreadCount(items);
    return { items, unreadCount: explicitUnread };
  } catch (err) {
    return rejectWithValue(serializeApiError(err).message);
  }
});

export const markNotificationRead = createAsyncThunk<
  string,
  { id: string; token: string; dataMode?: 'live' | 'demo' }
>('notifications/markNotificationRead', async ({ id, token, dataMode }) => {
  if (dataMode !== 'demo' && token) {
    try {
      await apiFetch(`/api/v1/notifications/${encodeURIComponent(id)}/read`, token, {
        method: 'POST',
      });
    } catch {
      // Optimistically mark read in UI even if backend endpoint is unavailable
    }
  }
  return id;
});

export const markAllNotificationsRead = createAsyncThunk<
  void,
  { token: string; dataMode?: 'live' | 'demo' }
>('notifications/markAllNotificationsRead', async ({ token, dataMode }) => {
  if (dataMode !== 'demo' && token) {
    try {
      await apiFetch('/api/v1/notifications/read-all', token, {
        method: 'POST',
      });
    } catch {
      // Optimistically mark all read in UI even if backend endpoint is unavailable
    }
  }
});

export const notificationsSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {
    setNotificationCategoryFilter(state, action: PayloadAction<NotificationCategory>) {
      state.categoryFilter = action.payload;
    },
    resetNotifications(state) {
      state.items = [];
      state.unreadCount = 0;
      state.categoryFilter = 'all';
      state.loading = false;
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchNotifications.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchNotifications.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload.items;
        state.unreadCount = action.payload.unreadCount;
      })
      .addCase(fetchNotifications.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload ?? 'Failed to load notifications';
      })
      .addCase(markNotificationRead.fulfilled, (state, action) => {
        const target = state.items.find((item) => item.id === action.payload);
        if (target && !target.read) {
          target.read = true;
          state.unreadCount = computeUnreadCount(state.items);
        }
      })
      .addCase(markAllNotificationsRead.fulfilled, (state) => {
        for (const item of state.items) {
          item.read = true;
        }
        state.unreadCount = 0;
      });
  },
});

export const { setNotificationCategoryFilter, resetNotifications } = notificationsSlice.actions;

export const selectNotificationsState = (state: { notifications?: NotificationsState }) =>
  state.notifications ?? initialState;

export const selectUnreadNotificationCount = (state: { notifications?: NotificationsState }) =>
  state.notifications?.unreadCount ?? 0;

export const selectFilteredNotifications = createSelector(
  [selectNotificationsState],
  (notifications) => {
    if (notifications.categoryFilter === 'all') {
      return notifications.items;
    }
    return notifications.items.filter((item) => item.category === notifications.categoryFilter);
  },
);
