import { apiFetch } from './client';

export type SavedViewScope = 'servers' | 'logs' | 'problems' | 'metrics';
export type SavedViewVisibility = 'private' | 'team' | 'workspace';
export type SavedViewPermissionLevel = 'view' | 'edit';

export interface SavedViewItem {
  id: string;
  scope: SavedViewScope;
  name: string;
  filters: Record<string, unknown>;
  pinned_nav: boolean;
  pinned_home: boolean;
  visibility: SavedViewVisibility;
  shared_team_ids?: string[];
  permission_level?: SavedViewPermissionLevel;
  owner_id?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface CreateSavedViewInput {
  scope: SavedViewScope;
  name: string;
  filters: Record<string, unknown>;
  pinned_nav?: boolean;
  pinned_home?: boolean;
  visibility?: SavedViewVisibility;
  shared_team_ids?: string[];
  permission_level?: SavedViewPermissionLevel;
}

export interface PatchSavedViewInput {
  name?: string;
  filters?: Record<string, unknown>;
  pinned_nav?: boolean;
  pinned_home?: boolean;
  visibility?: SavedViewVisibility;
  shared_team_ids?: string[];
  permission_level?: SavedViewPermissionLevel;
}

export interface ListSavedViewsOptions {
  scope?: SavedViewScope;
  pinnedNav?: boolean;
  pinnedHome?: boolean;
  signal?: AbortSignal;
}

interface ListSavedViewsResponse {
  saved_views?: SavedViewItem[];
}

interface SingleSavedViewResponse {
  saved_view?: SavedViewItem;
}

const VALID_SCOPES: ReadonlySet<string> = new Set<SavedViewScope>([
  'servers',
  'logs',
  'problems',
  'metrics',
]);

const SCOPE_PATHS: Record<SavedViewScope, string> = {
  servers: '/servers',
  logs: '/logs',
  problems: '/problems',
  metrics: '/metrics',
};

function isValidSavedView(value: unknown): value is SavedViewItem {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const obj = value as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    obj.id.length > 0 &&
    typeof obj.scope === 'string' &&
    VALID_SCOPES.has(obj.scope) &&
    typeof obj.name === 'string' &&
    obj.name.length > 0
  );
}

function normalizeSavedView(raw: SavedViewItem): SavedViewItem {
  return {
    id: raw.id,
    scope: raw.scope,
    name: raw.name,
    filters: raw.filters && typeof raw.filters === 'object' ? raw.filters : {},
    pinned_nav: Boolean(raw.pinned_nav),
    pinned_home: Boolean(raw.pinned_home),
    visibility: raw.visibility === 'workspace' ? 'workspace' : 'private',
    owner_id: raw.owner_id ?? null,
    created_at: raw.created_at,
    updated_at: raw.updated_at,
  };
}

function localStorageKeyForTenant(tenantId: string): string {
  const safeTenant = tenantId.trim() || 'default';
  return `hb.savedViews.${safeTenant}`;
}

export function loadLocalSavedViews(tenantId: string): SavedViewItem[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(localStorageKeyForTenant(tenantId));
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(isValidSavedView).map(normalizeSavedView);
  } catch {
    return [];
  }
}

export function saveLocalSavedViews(tenantId: string, items: SavedViewItem[]): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(localStorageKeyForTenant(tenantId), JSON.stringify(items));
  } catch {
    // ignore storage quota or privacy-mode errors
  }
}

function readStringFilter(filters: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const val = filters[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return undefined;
}

function readListFilter(filters: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const val = filters[key];
    if (Array.isArray(val)) {
      const cleaned = val
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter((item) => item.length > 0);
      if (cleaned.length > 0) {
        return cleaned.join(',');
      }
    } else if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return undefined;
}

/**
 * Build a safe canonical internal route for a saved view using a static path
 * allowlist and URLSearchParams encoding (T-34-06).
 */
export function buildSavedViewUrl(view: Pick<SavedViewItem, 'scope' | 'filters'>): string {
  const basePath = SCOPE_PATHS[view.scope];
  if (!basePath) {
    return '/home';
  }
  const filters = view.filters && typeof view.filters === 'object' ? view.filters : {};
  const qs = new URLSearchParams();

  if (view.scope === 'servers') {
    const status = readStringFilter(filters, 'status');
    const type = readStringFilter(filters, 'type', 'hostType');
    const os = readStringFilter(filters, 'os');
    const tag = readStringFilter(filters, 'tag');
    const group = readStringFilter(filters, 'group');
    const source = readStringFilter(filters, 'source');
    const search = readStringFilter(filters, 'search', 'q');
    if (status && status !== 'all') qs.set('status', status);
    if (type && type !== 'all') qs.set('type', type);
    if (os && os !== 'all') qs.set('os', os);
    if (tag && tag !== 'all') qs.set('tag', tag);
    if (group && group !== 'all') qs.set('group', group);
    if (source && source !== 'all') qs.set('source', source);
    if (search) qs.set('search', search);
  } else if (view.scope === 'logs') {
    const host = readStringFilter(filters, 'host', 'hostFilter');
    const severity = readListFilter(filters, 'severity', 'severities');
    const service = readStringFilter(filters, 'service', 'serviceFilter');
    const source = readStringFilter(filters, 'source', 'sourceFilter');
    const search = readStringFilter(filters, 'search', 'q');
    const windowVal = readStringFilter(filters, 'window');
    const start = readStringFilter(filters, 'start');
    const end = readStringFilter(filters, 'end');
    if (host) qs.set('host', host);
    if (severity) qs.set('severity', severity);
    if (service) qs.set('service', service);
    if (source) qs.set('source', source);
    if (search) qs.set('search', search);
    if (windowVal && windowVal !== '1h') qs.set('window', windowVal);
    if (start) qs.set('start', start);
    if (end) qs.set('end', end);
  } else if (view.scope === 'problems') {
    const status = readStringFilter(filters, 'status');
    const severity = readStringFilter(filters, 'severity');
    const owner = readStringFilter(filters, 'owner');
    const q = readStringFilter(filters, 'q', 'search');
    if (status && status !== 'all') qs.set('status', status);
    if (severity && severity !== 'all') qs.set('severity', severity);
    if (owner && owner !== 'all') qs.set('owner', owner);
    if (q) qs.set('q', q);
  } else if (view.scope === 'metrics') {
    const metric = readStringFilter(filters, 'metric', 'metricName');
    const windowVal = readStringFilter(filters, 'window', 'windowRange');
    const agg = readStringFilter(filters, 'agg', 'aggregation');
    const groupBy = readStringFilter(filters, 'groupBy');
    const hosts = readListFilter(filters, 'hosts');
    const start = readStringFilter(filters, 'start');
    const end = readStringFilter(filters, 'end');
    if (metric) qs.set('metric', metric);
    if (windowVal) qs.set('window', windowVal);
    if (agg) qs.set('agg', agg);
    if (groupBy) qs.set('groupBy', groupBy);
    if (hosts) qs.set('hosts', hosts);
    if (start) qs.set('start', start);
    if (end) qs.set('end', end);
  }

  const query = qs.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export async function listSavedViews(
  token: string,
  opts: ListSavedViewsOptions = {},
): Promise<SavedViewItem[]> {
  const qs = new URLSearchParams();
  if (opts.scope) {
    qs.set('scope', opts.scope);
  }
  if (opts.pinnedNav !== undefined) {
    qs.set('pinned_nav', String(opts.pinnedNav));
  }
  if (opts.pinnedHome !== undefined) {
    qs.set('pinned_home', String(opts.pinnedHome));
  }
  const query = qs.toString();
  const path = query ? `/api/v1/saved-views?${query}` : '/api/v1/saved-views';
  const res = await apiFetch<ListSavedViewsResponse | undefined>(path, token, {
    method: 'GET',
    signal: opts.signal,
  });
  if (!res || !Array.isArray(res.saved_views)) {
    return [];
  }
  return res.saved_views.filter(isValidSavedView).map(normalizeSavedView);
}

export async function createSavedViewApi(
  token: string,
  input: CreateSavedViewInput,
): Promise<SavedViewItem> {
  const res = await apiFetch<SingleSavedViewResponse | SavedViewItem>('/api/v1/saved-views', token, {
    method: 'POST',
    body: JSON.stringify(input),
  });
  const candidate =
    res && typeof res === 'object' && 'saved_view' in res && res.saved_view
      ? res.saved_view
      : (res as SavedViewItem);
  return normalizeSavedView(candidate);
}

export async function patchSavedViewApi(
  token: string,
  id: string,
  patch: PatchSavedViewInput,
): Promise<SavedViewItem> {
  const res = await apiFetch<SingleSavedViewResponse | SavedViewItem>(
    `/api/v1/saved-views/${encodeURIComponent(id)}`,
    token,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    },
  );
  const candidate =
    res && typeof res === 'object' && 'saved_view' in res && res.saved_view
      ? res.saved_view
      : (res as SavedViewItem);
  return normalizeSavedView(candidate);
}

export async function deleteSavedViewApi(token: string, id: string): Promise<void> {
  await apiFetch<void>(`/api/v1/saved-views/${encodeURIComponent(id)}`, token, {
    method: 'DELETE',
  });
}
