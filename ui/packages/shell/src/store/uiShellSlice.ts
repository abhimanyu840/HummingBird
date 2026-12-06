import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export type MfeRoute =
  | 'home'
  | 'servers'
  | 'service-map'
  | 'metrics'
  | 'logs'
  | 'problems'
  | 'alert-rules'
  | 'dashboards'
  | 'reports'
  | 'slos'
  | 'integrations'
  | 'admin-users'
  | 'admin-privacy'
  | 'admin-audit'
  | 'admin-settings'
  | 'help'
  | 'overview'
  | 'hosts'
  | 'alerts'
  | 'incidents'
  | 'topology'
  | 'admin'
  | 'connections';
export type WallboardIntervalSec = 15 | 30 | 60;
export type HomeSectionId =
  | 'needsAttention'
  | 'recentChanges'
  | 'fleetSummary'
  | 'dataFreshness'
  | 'setupChecklist';
export type HomeSectionsConfig = Record<HomeSectionId, boolean>;
export const WALLBOARD_ROUTE_OPTIONS = ['/home', '/service-map', '/problems', '/metrics'] as const;
export type WallboardRoute = (typeof WALLBOARD_ROUTE_OPTIONS)[number];
export const DEFAULT_HOME_SECTIONS: HomeSectionsConfig = {
  needsAttention: true,
  recentChanges: true,
  fleetSummary: true,
  dataFreshness: true,
  setupChecklist: true,
};
export type ThemeMode = 'system' | 'dark' | 'light';
export type ResolvedTheme = 'dark' | 'light';
export type DataMode = 'live' | 'demo';
export type HostsDensity = 'comfortable' | 'compact';
export interface HostsSavedView {
  id: string;
  name: string;
  filters: Record<string, string | boolean>;
  columnVisibility: Record<string, boolean>;
  groupBy: string;
}
export type HelpTopicId =
  | 'home'
  | 'hosts'
  | 'problems'
  | 'alerts'
  | 'logs'
  | 'topology'
  | 'connections'
  | 'admin';
export type TenantOption = { id: string; name: string; tier: string };
export interface LdapServerConfig {
  id: string;
  name: string;
  host: string;
  port: number;
  useTls: boolean;
  baseDn: string;
  bindDn: string;
  userFilter: string;
  enabled: boolean;
}

export const DEFAULT_TENANTS: TenantOption[] = [
  { id: 'default', name: 'Global Prod (Default)', tier: 'Enterprise' },
  { id: 'emea-core', name: 'EMEA Core Banking', tier: 'Regulated' },
  { id: 'apac-edge', name: 'APAC Edge Fleet', tier: 'Hybrid' },
];

const THEME_STORAGE_KEY = 'hummingbird.themeMode';
const RAIL_STORAGE_KEY = 'hummingbird.railCollapsed';
const TENANT_STORAGE_KEY = 'hummingbird.activeTenantId';
const DATA_MODE_STORAGE_KEY = 'hummingbird.dataMode';
const LDAP_SERVERS_STORAGE_KEY = 'hummingbird.ldapServers';
const LANGUAGE_STORAGE_KEY = 'hummingbird.language';
const TIMEZONE_STORAGE_KEY = 'hummingbird.timezone';
const REMEMBER_DEVICE_STORAGE_KEY = 'hummingbird.rememberDevice';
const REMEMBERED_EMAIL_STORAGE_KEY = 'hummingbird.rememberedEmail';
const WELCOME_DISMISSED_PREFIX = 'hummingbird.welcomeDismissed';
const CHECKLIST_DISMISSED_PREFIX = 'hummingbird.checklistDismissed';
const HOME_SECTIONS_PREFIX = 'hummingbird.homeSections';
const WALLBOARD_ROUTES_STORAGE_KEY = 'hummingbird.wallboardRoutes';
const HOSTS_DENSITY_PREFIX = 'hb.hostsDensity';
const HOSTS_SAVED_VIEWS_PREFIX = 'hb.hostsSavedViews';

function loadStoredHostsDensity(tenantId: string): HostsDensity {
  if (typeof window === 'undefined') {
    return 'comfortable';
  }
  try {
    const raw = window.localStorage.getItem(`${HOSTS_DENSITY_PREFIX}.${tenantId}`);
    if (raw === 'comfortable' || raw === 'compact') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'comfortable';
}

function loadStoredHostsSavedViews(tenantId: string): HostsSavedView[] {
  if (typeof window === 'undefined') {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(`${HOSTS_SAVED_VIEWS_PREFIX}.${tenantId}`);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is HostsSavedView =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as HostsSavedView).id === 'string' &&
        typeof (item as HostsSavedView).name === 'string' &&
        typeof (item as HostsSavedView).groupBy === 'string' &&
        Boolean((item as HostsSavedView).filters) &&
        typeof (item as HostsSavedView).filters === 'object' &&
        Boolean((item as HostsSavedView).columnVisibility) &&
        typeof (item as HostsSavedView).columnVisibility === 'object',
    );
  } catch {
    return [];
  }
}

function loadStoredHomeSections(tenantId: string): HomeSectionsConfig {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_HOME_SECTIONS };
  }
  try {
    const raw = window.localStorage.getItem(`${HOME_SECTIONS_PREFIX}.${tenantId}`);
    if (!raw) {
      return { ...DEFAULT_HOME_SECTIONS };
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_HOME_SECTIONS };
    }
    const record = parsed as Record<string, unknown>;
    return {
      needsAttention:
        typeof record.needsAttention === 'boolean'
          ? record.needsAttention
          : DEFAULT_HOME_SECTIONS.needsAttention,
      recentChanges:
        typeof record.recentChanges === 'boolean'
          ? record.recentChanges
          : DEFAULT_HOME_SECTIONS.recentChanges,
      fleetSummary:
        typeof record.fleetSummary === 'boolean'
          ? record.fleetSummary
          : DEFAULT_HOME_SECTIONS.fleetSummary,
      dataFreshness:
        typeof record.dataFreshness === 'boolean'
          ? record.dataFreshness
          : DEFAULT_HOME_SECTIONS.dataFreshness,
      setupChecklist:
        typeof record.setupChecklist === 'boolean'
          ? record.setupChecklist
          : DEFAULT_HOME_SECTIONS.setupChecklist,
    };
  } catch {
    return { ...DEFAULT_HOME_SECTIONS };
  }
}

function loadStoredWallboardRoutes(): WallboardRoute[] {
  if (typeof window === 'undefined') {
    return [...WALLBOARD_ROUTE_OPTIONS];
  }
  try {
    const raw = window.localStorage.getItem(WALLBOARD_ROUTES_STORAGE_KEY);
    if (!raw) {
      return [...WALLBOARD_ROUTE_OPTIONS];
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [...WALLBOARD_ROUTE_OPTIONS];
    }
    const valid = parsed.filter(
      (item): item is WallboardRoute =>
        typeof item === 'string' &&
        (WALLBOARD_ROUTE_OPTIONS as readonly string[]).includes(item),
    );
    return valid.length > 0 ? valid : [...WALLBOARD_ROUTE_OPTIONS];
  } catch {
    return [...WALLBOARD_ROUTE_OPTIONS];
  }
}

function loadTenantFlag(prefix: string, tenantId: string): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return window.localStorage.getItem(`${prefix}.${tenantId}`) === 'true';
  } catch {
    return false;
  }
}

export function detectSystemTheme(): ResolvedTheme {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
}

export function loadStoredThemeMode(): ThemeMode {
  if (typeof window === 'undefined') {
    return 'system';
  }
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'system' || raw === 'dark' || raw === 'light') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'system';
}

function loadStoredRailCollapsed(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    const raw = window.localStorage.getItem(RAIL_STORAGE_KEY);
    if (raw === 'true') {
      return true;
    }
    if (raw === 'false') {
      return false;
    }
  } catch {
    // ignore storage errors
  }
  return false;
}

function loadStoredActiveTenantId(): string {
  if (typeof window === 'undefined') {
    return 'default';
  }
  try {
    const raw = window.localStorage.getItem(TENANT_STORAGE_KEY);
    if (raw && DEFAULT_TENANTS.some((tenant) => tenant.id === raw)) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'default';
}

function loadStoredDataMode(): DataMode {
  if (typeof window === 'undefined') {
    return 'live';
  }
  try {
    const raw = window.localStorage.getItem(DATA_MODE_STORAGE_KEY);
    if (raw === 'live' || raw === 'demo') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'live';
}

function loadStoredLdapServers(): LdapServerConfig[] {
  if (typeof window === 'undefined') {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(LDAP_SERVERS_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is LdapServerConfig =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as LdapServerConfig).id === 'string' &&
        typeof (item as LdapServerConfig).name === 'string' &&
        typeof (item as LdapServerConfig).host === 'string' &&
        typeof (item as LdapServerConfig).baseDn === 'string',
    );
  } catch {
    return [];
  }
}

function loadStoredLanguage(): string {
  if (typeof window === 'undefined') {
    return 'en';
  }
  try {
    const raw = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (raw && raw.trim()) {
      return raw.trim();
    }
  } catch {
    // ignore storage errors
  }
  return 'en';
}

function detectDefaultTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function loadStoredTimezone(): string {
  if (typeof window === 'undefined') {
    return detectDefaultTimezone();
  }
  try {
    const raw = window.localStorage.getItem(TIMEZONE_STORAGE_KEY);
    if (raw && raw.trim()) {
      return raw.trim();
    }
  } catch {
    // ignore storage errors
  }
  return detectDefaultTimezone();
}

function loadStoredRememberDevice(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return window.localStorage.getItem(REMEMBER_DEVICE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function loadStoredRememberedEmail(): string {
  if (typeof window === 'undefined' || !loadStoredRememberDevice()) {
    return '';
  }
  try {
    const raw = window.localStorage.getItem(REMEMBERED_EMAIL_STORAGE_KEY);
    return raw ? raw.trim() : '';
  } catch {
    return '';
  }
}

function persistStorageItem(key: string, value: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // ignore storage errors
  }
}

function removeStorageItem(key: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

export function resolveTheme(mode: ThemeMode, systemTheme: ResolvedTheme): ResolvedTheme {
  return mode === 'system' ? systemTheme : mode;
}

export function routeFromHash(hash: string): MfeRoute {
  const cleaned = hash.replace(/^#?\/?/, '').split('?')[0].replace(/\/+$/, '');
  if (cleaned === 'help' || cleaned.startsWith('help/')) {
    return 'help';
  }
  switch (cleaned) {
    case 'home':
    case 'servers':
    case 'service-map':
    case 'metrics':
    case 'logs':
    case 'problems':
    case 'alert-rules':
    case 'dashboards':
    case 'reports':
    case 'slos':
    case 'integrations':
    case 'overview':
    case 'hosts':
    case 'alerts':
    case 'incidents':
    case 'topology':
    case 'admin':
    case 'connections':
      return cleaned;
    case 'admin/users':
      return 'admin-users';
    case 'admin/privacy':
      return 'admin-privacy';
    case 'admin/audit':
      return 'admin-audit';
    case 'admin/settings':
      return 'admin-settings';
    default:
      return 'home';
  }
}

export interface UiShellState {
  route: MfeRoute;
  themeMode: ThemeMode;
  systemTheme: ResolvedTheme;
  selectedHostId: string;
  railCollapsed: boolean;
  activeTenantId: string;
  tenants: TenantOption[];
  ldapServers: LdapServerConfig[];
  dataMode: DataMode;
  commandPaletteOpen: boolean;
  wallboardActive: boolean;
  wallboardPaused: boolean;
  wallboardIntervalSec: WallboardIntervalSec;
  wallboardRoutes: WallboardRoute[];
  homeSections: HomeSectionsConfig;
  helpDrawerTopic: HelpTopicId | null;
  tourOpen: boolean;
  tourStep: number;
  welcomeDismissed: boolean;
  checklistDismissed: boolean;
  language: string;
  timezone: string;
  rememberDevice: boolean;
  rememberedEmail: string;
  hostsDensity: HostsDensity;
  hostsSavedViews: HostsSavedView[];
}

const initialThemeMode = loadStoredThemeMode();
const initialTenantId = loadStoredActiveTenantId();

const initialState: UiShellState = {
  route: typeof window !== 'undefined' ? routeFromHash(window.location.hash) : 'home',
  themeMode: initialThemeMode,
  systemTheme: detectSystemTheme(),
  selectedHostId: 'dev-host-01',
  railCollapsed: loadStoredRailCollapsed(),
  activeTenantId: initialTenantId,
  tenants: DEFAULT_TENANTS,
  ldapServers: loadStoredLdapServers(),
  dataMode: loadStoredDataMode(),
  commandPaletteOpen: false,
  wallboardActive: false,
  wallboardPaused: false,
  wallboardIntervalSec: 30,
  wallboardRoutes: loadStoredWallboardRoutes(),
  homeSections: loadStoredHomeSections(initialTenantId),
  helpDrawerTopic: null,
  tourOpen: false,
  tourStep: 0,
  welcomeDismissed: loadTenantFlag(WELCOME_DISMISSED_PREFIX, initialTenantId),
  checklistDismissed: loadTenantFlag(CHECKLIST_DISMISSED_PREFIX, initialTenantId),
  language: loadStoredLanguage(),
  timezone: loadStoredTimezone(),
  rememberDevice: loadStoredRememberDevice(),
  rememberedEmail: loadStoredRememberedEmail(),
  hostsDensity: loadStoredHostsDensity(initialTenantId),
  hostsSavedViews: loadStoredHostsSavedViews(initialTenantId),
};

export const uiShellSlice = createSlice({
  name: 'uiShell',
  initialState,
  reducers: {
    setRoute(state, action: PayloadAction<MfeRoute>) {
      state.route = action.payload;
    },
    setThemeMode(state, action: PayloadAction<ThemeMode>) {
      state.themeMode = action.payload;
      persistStorageItem(THEME_STORAGE_KEY, action.payload);
    },
    setSystemTheme(state, action: PayloadAction<ResolvedTheme>) {
      state.systemTheme = action.payload;
    },
    setSelectedHostId(state, action: PayloadAction<string>) {
      state.selectedHostId = action.payload;
    },
    navigateToHost(state, action: PayloadAction<{ hostId: string; route: MfeRoute }>) {
      state.selectedHostId = action.payload.hostId;
      state.route = action.payload.route;
    },
    toggleRailCollapsed(state) {
      state.railCollapsed = !state.railCollapsed;
      persistStorageItem(RAIL_STORAGE_KEY, String(state.railCollapsed));
    },
    setRailCollapsed(state, action: PayloadAction<boolean>) {
      state.railCollapsed = action.payload;
      persistStorageItem(RAIL_STORAGE_KEY, String(action.payload));
    },
    setActiveTenantId(state, action: PayloadAction<string>) {
      const nextId = action.payload.trim();
      if (!nextId) {
        return;
      }
      if (!state.tenants.some((tenant) => tenant.id === nextId)) {
        state.tenants.push({ id: nextId, name: nextId, tier: 'SSO' });
      }
      state.activeTenantId = nextId;
      state.welcomeDismissed = loadTenantFlag(WELCOME_DISMISSED_PREFIX, nextId);
      state.checklistDismissed = loadTenantFlag(CHECKLIST_DISMISSED_PREFIX, nextId);
      state.homeSections = loadStoredHomeSections(nextId);
      state.hostsDensity = loadStoredHostsDensity(nextId);
      state.hostsSavedViews = loadStoredHostsSavedViews(nextId);
      if (DEFAULT_TENANTS.some((tenant) => tenant.id === nextId)) {
        persistStorageItem(TENANT_STORAGE_KEY, nextId);
      }
    },
    setDataMode(state, action: PayloadAction<DataMode>) {
      if (action.payload !== 'live' && action.payload !== 'demo') {
        return;
      }
      state.dataMode = action.payload;
      persistStorageItem(DATA_MODE_STORAGE_KEY, action.payload);
    },
    setCommandPaletteOpen(state, action: PayloadAction<boolean>) {
      state.commandPaletteOpen = action.payload;
    },
    setWallboardActive(state, action: PayloadAction<boolean>) {
      state.wallboardActive = action.payload;
      if (!action.payload) {
        state.wallboardPaused = false;
      }
    },
    toggleWallboardActive(state) {
      state.wallboardActive = !state.wallboardActive;
      if (!state.wallboardActive) {
        state.wallboardPaused = false;
      }
    },
    setWallboardPaused(state, action: PayloadAction<boolean>) {
      state.wallboardPaused = action.payload;
    },
    setWallboardIntervalSec(state, action: PayloadAction<WallboardIntervalSec>) {
      state.wallboardIntervalSec = action.payload;
    },
    toggleWallboardRoute(state, action: PayloadAction<WallboardRoute>) {
      const target = action.payload;
      if (state.wallboardRoutes.includes(target)) {
        if (state.wallboardRoutes.length <= 1) {
          return;
        }
        state.wallboardRoutes = state.wallboardRoutes.filter((r) => r !== target);
      } else {
        const nextSet = new Set([...state.wallboardRoutes, target]);
        state.wallboardRoutes = WALLBOARD_ROUTE_OPTIONS.filter((r) => nextSet.has(r));
      }
      persistStorageItem(WALLBOARD_ROUTES_STORAGE_KEY, JSON.stringify(state.wallboardRoutes));
    },
    toggleHomeSection(state, action: PayloadAction<HomeSectionId>) {
      const section = action.payload;
      state.homeSections[section] = !state.homeSections[section];
      persistStorageItem(
        `${HOME_SECTIONS_PREFIX}.${state.activeTenantId}`,
        JSON.stringify(state.homeSections),
      );
    },
    resetHomeSections(state) {
      state.homeSections = { ...DEFAULT_HOME_SECTIONS };
      persistStorageItem(
        `${HOME_SECTIONS_PREFIX}.${state.activeTenantId}`,
        JSON.stringify(state.homeSections),
      );
    },
    addLdapServer(state, action: PayloadAction<Omit<LdapServerConfig, 'id'> & { id?: string }>) {
      const id =
        action.payload.id?.trim() ||
        `ldap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const entry: LdapServerConfig = {
        ...action.payload,
        id,
      };
      state.ldapServers.push(entry);
      persistStorageItem(LDAP_SERVERS_STORAGE_KEY, JSON.stringify(state.ldapServers));
    },
    toggleLdapServer(state, action: PayloadAction<string>) {
      const target = state.ldapServers.find((s) => s.id === action.payload);
      if (target) {
        target.enabled = !target.enabled;
        persistStorageItem(LDAP_SERVERS_STORAGE_KEY, JSON.stringify(state.ldapServers));
      }
    },
    removeLdapServer(state, action: PayloadAction<string>) {
      state.ldapServers = state.ldapServers.filter((s) => s.id !== action.payload);
      persistStorageItem(LDAP_SERVERS_STORAGE_KEY, JSON.stringify(state.ldapServers));
    },
    openHelpDrawer(state, action: PayloadAction<HelpTopicId>) {
      state.helpDrawerTopic = action.payload;
    },
    closeHelpDrawer(state) {
      state.helpDrawerTopic = null;
    },
    startTour(state) {
      state.tourOpen = true;
      state.tourStep = 0;
    },
    setTourStep(state, action: PayloadAction<number>) {
      const next = Math.max(0, Math.min(5, Math.trunc(action.payload)));
      state.tourStep = next;
    },
    stopTour(state) {
      state.tourOpen = false;
    },
    dismissWelcome(state) {
      state.welcomeDismissed = true;
      persistStorageItem(`${WELCOME_DISMISSED_PREFIX}.${state.activeTenantId}`, 'true');
    },
    reopenWelcome(state) {
      state.welcomeDismissed = false;
      persistStorageItem(`${WELCOME_DISMISSED_PREFIX}.${state.activeTenantId}`, 'false');
    },
    dismissChecklist(state) {
      state.checklistDismissed = true;
      persistStorageItem(`${CHECKLIST_DISMISSED_PREFIX}.${state.activeTenantId}`, 'true');
    },
    reopenChecklist(state) {
      state.checklistDismissed = false;
      persistStorageItem(`${CHECKLIST_DISMISSED_PREFIX}.${state.activeTenantId}`, 'false');
    },
    setLanguage(state, action: PayloadAction<string>) {
      const next = action.payload.trim();
      if (!next) {
        return;
      }
      state.language = next;
      persistStorageItem(LANGUAGE_STORAGE_KEY, next);
    },
    setTimezone(state, action: PayloadAction<string>) {
      const next = action.payload.trim();
      if (!next) {
        return;
      }
      state.timezone = next;
      persistStorageItem(TIMEZONE_STORAGE_KEY, next);
    },
    setRememberDevice(state, action: PayloadAction<boolean>) {
      state.rememberDevice = action.payload;
      persistStorageItem(REMEMBER_DEVICE_STORAGE_KEY, String(action.payload));
      if (!action.payload) {
        state.rememberedEmail = '';
        removeStorageItem(REMEMBERED_EMAIL_STORAGE_KEY);
      }
    },
    setRememberedEmail(state, action: PayloadAction<string>) {
      const trimmed = action.payload.trim();
      if (!state.rememberDevice || !trimmed) {
        state.rememberedEmail = '';
        removeStorageItem(REMEMBERED_EMAIL_STORAGE_KEY);
        return;
      }
      state.rememberedEmail = trimmed;
      persistStorageItem(REMEMBERED_EMAIL_STORAGE_KEY, trimmed);
    },
    setHostsDensity(state, action: PayloadAction<HostsDensity>) {
      if (action.payload !== 'comfortable' && action.payload !== 'compact') {
        return;
      }
      state.hostsDensity = action.payload;
      persistStorageItem(`${HOSTS_DENSITY_PREFIX}.${state.activeTenantId}`, action.payload);
    },
    saveHostsView(
      state,
      action: PayloadAction<Omit<HostsSavedView, 'id'> & { id?: string }>,
    ) {
      const name = action.payload.name.trim();
      if (!name) {
        return;
      }
      const id =
        action.payload.id?.trim() ||
        `view-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const entry: HostsSavedView = {
        id,
        name,
        filters: { ...action.payload.filters },
        columnVisibility: { ...action.payload.columnVisibility },
        groupBy: action.payload.groupBy,
      };
      const idx = state.hostsSavedViews.findIndex((v) => v.id === id);
      if (idx >= 0) {
        state.hostsSavedViews[idx] = entry;
      } else {
        state.hostsSavedViews.push(entry);
      }
      persistStorageItem(
        `${HOSTS_SAVED_VIEWS_PREFIX}.${state.activeTenantId}`,
        JSON.stringify(state.hostsSavedViews),
      );
    },
    deleteHostsView(state, action: PayloadAction<string>) {
      state.hostsSavedViews = state.hostsSavedViews.filter((v) => v.id !== action.payload);
      persistStorageItem(
        `${HOSTS_SAVED_VIEWS_PREFIX}.${state.activeTenantId}`,
        JSON.stringify(state.hostsSavedViews),
      );
    },
  },
});

export const {
  setRoute,
  setThemeMode,
  setSystemTheme,
  setSelectedHostId,
  navigateToHost,
  toggleRailCollapsed,
  setRailCollapsed,
  setActiveTenantId,
  setDataMode,
  setCommandPaletteOpen,
  setWallboardActive,
  toggleWallboardActive,
  setWallboardPaused,
  setWallboardIntervalSec,
  toggleWallboardRoute,
  toggleHomeSection,
  resetHomeSections,
  addLdapServer,
  toggleLdapServer,
  removeLdapServer,
  openHelpDrawer,
  closeHelpDrawer,
  startTour,
  setTourStep,
  stopTour,
  dismissWelcome,
  reopenWelcome,
  dismissChecklist,
  reopenChecklist,
  setLanguage,
  setTimezone,
  setRememberDevice,
  setRememberedEmail,
  setHostsDensity,
  saveHostsView,
  deleteHostsView,
} = uiShellSlice.actions;
