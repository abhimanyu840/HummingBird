import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NavLink, useLocation, useNavigate } from 'react-router';
import * as stylex from '@stylexjs/stylex';
import {
  CommandPalette,
  Drawer,
  HummingbirdLogo,
  Icon,
  PopoverMenu,
  type CommandItem,
  type IconName,
  type PopoverMenuItem,
} from '@hummingbird/design-system';
import { darkTheme, lightTheme } from '@hummingbird/design-system/themes.stylex';
import { shellStyles } from './AppShell.stylex';
import { AppRouter } from '../router/AppRouter';
import { BRAND_CONFIG } from '../config/brand';
import { useI18n } from '../i18n';
import { InContextHelpDrawer } from '../components/InContextHelpDrawer';
import { GuidedTourOverlay } from '../components/GuidedTourOverlay';
import { IdleTimeoutModal } from './IdleTimeoutModal';

const SignInModal = lazy(() =>
  import('./SignInModal').then((m) => ({ default: m.SignInModal })),
);
import { setSignInModalOpen, signOut, expireSession, touchSessionActivity } from '../store/authSlice';
import {
  fetchSummary,
  resetSummary,
  useAlertSummary,
  useProblemSummary,
} from '../store/summarySlice';
import { fetchSavedViews, selectPinnedNavViews } from '../store/savedViewsSlice';
import { buildSavedViewUrl, type SavedViewScope } from '../api/savedViewsApi';
import { useAppDispatch, useAppSelector } from '../store/store';
import {
  resolveTheme,
  routeFromHash,
  setActiveTenantId,
  setCommandPaletteOpen,
  setDataMode,
  setLanguage,
  setRoute,
  setSystemTheme,
  setThemeMode,
  setTimezone,
  setWallboardActive,
  setWallboardIntervalSec,
  setWallboardPaused,
  toggleRailCollapsed,
  toggleWallboardActive,
  toggleWallboardRoute,
  WALLBOARD_ROUTE_OPTIONS,
  type WallboardIntervalSec,
  type WallboardRoute,
} from '../store/uiShellSlice';

type NavSectionId = 'top' | 'monitor' | 'respond' | 'report' | 'connect' | 'admin';

interface NavEntry {
  id: string;
  path: string;
  labelKey: string;
  icon: IconName;
  section: NavSectionId;
  roles: ReadonlyArray<string>;
  keywords: string[];
}

const ALL_ROLES: ReadonlyArray<string> = ['viewer', 'operator', 'auditor', 'admin'];

const NAV_ITEMS: ReadonlyArray<NavEntry> = [
  {
    id: 'overview',
    path: '/home',
    labelKey: 'nav.home',
    icon: 'metrics',
    section: 'top',
    roles: ALL_ROLES,
    keywords: ['home', 'overview', 'executive', 'summary'],
  },
  {
    id: 'hosts',
    path: '/servers',
    labelKey: 'nav.servers',
    icon: 'hosts',
    section: 'monitor',
    roles: ALL_ROLES,
    keywords: ['hosts', 'inventory', 'agents', 'servers', 'devices'],
  },
  {
    id: 'topology',
    path: '/service-map',
    labelKey: 'nav.serviceMap',
    icon: 'topology',
    section: 'monitor',
    roles: ALL_ROLES,
    keywords: ['cmdb', 'graph', 'dependencies', 'map', 'topology'],
  },
  {
    id: 'metrics',
    path: '/metrics',
    labelKey: 'nav.metrics',
    icon: 'metrics',
    section: 'monitor',
    roles: ALL_ROLES,
    keywords: ['metrics', 'promql', 'cpu', 'charts', 'performance'],
  },
  {
    id: 'logs',
    path: '/logs',
    labelKey: 'nav.logs',
    icon: 'logs',
    section: 'monitor',
    roles: ALL_ROLES,
    keywords: ['logs', 'explorer', 'events', 'search'],
  },
  {
    id: 'incidents',
    path: '/problems',
    labelKey: 'nav.problems',
    icon: 'incidents',
    section: 'respond',
    roles: ALL_ROLES,
    keywords: ['incidents', 'problems', 'rca', 'root cause', 'ai'],
  },
  {
    id: 'alerts',
    path: '/alert-rules',
    labelKey: 'nav.alertRules',
    icon: 'alerts',
    section: 'respond',
    roles: ALL_ROLES,
    keywords: ['alerts', 'rules', 'thresholds'],
  },
  {
    id: 'dashboards',
    path: '/dashboards',
    labelKey: 'nav.dashboardsAndReports',
    icon: 'dashboard',
    section: 'report',
    roles: ALL_ROLES,
    keywords: ['dashboards', 'reports', 'charts'],
  },
  {
    id: 'slos',
    path: '/slos',
    labelKey: 'nav.slos',
    icon: 'report',
    section: 'report',
    roles: ALL_ROLES,
    keywords: ['slo', 'service health', 'uptime', 'error budget'],
  },
  {
    id: 'connections',
    path: '/integrations',
    labelKey: 'nav.integrations',
    icon: 'admin',
    section: 'connect',
    roles: ['operator', 'admin'],
    keywords: ['connections', 'integrations', 'add data', 'servicenow', 'dynatrace'],
  },
  {
    id: 'admin-users',
    path: '/admin/users',
    labelKey: 'nav.usersAccess',
    icon: 'user',
    section: 'admin',
    roles: ['admin'],
    keywords: ['admin', 'users', 'access', 'rbac', 'sso'],
  },
  {
    id: 'admin-privacy',
    path: '/admin/privacy',
    labelKey: 'nav.dataPrivacy',
    icon: 'shield',
    section: 'admin',
    roles: ['admin'],
    keywords: ['admin', 'privacy', 'pii', 'retention'],
  },
  {
    id: 'admin-audit',
    path: '/admin/audit',
    labelKey: 'nav.auditLog',
    icon: 'logs',
    section: 'admin',
    roles: ['admin', 'auditor'],
    keywords: ['admin', 'audit', 'log', 'compliance'],
  },
  {
    id: 'admin-settings',
    path: '/admin/settings',
    labelKey: 'nav.settingsLicense',
    icon: 'admin',
    section: 'admin',
    roles: ['admin'],
    keywords: ['admin', 'settings', 'license', 'system'],
  },
];

const NAV_SECTIONS: ReadonlyArray<{ id: NavSectionId; labelKey: string | null }> = [
  { id: 'top', labelKey: null },
  { id: 'monitor', labelKey: 'nav.groups.monitor' },
  { id: 'respond', labelKey: 'nav.groups.respond' },
  { id: 'report', labelKey: 'nav.groups.report' },
  { id: 'connect', labelKey: 'nav.groups.connect' },
  { id: 'admin', labelKey: 'nav.groups.admin' },
];

const WALLBOARD_INTERVALS: ReadonlyArray<WallboardIntervalSec> = [15, 30, 60];
const WALLBOARD_ROUTE_LABEL_KEYS: Record<WallboardRoute, string> = {
  '/home': 'nav.home',
  '/service-map': 'nav.serviceMap',
  '/problems': 'nav.problems',
  '/metrics': 'nav.metrics',
};

const SAVED_VIEW_SCOPE_KEYS: Record<SavedViewScope, string> = {
  servers: 'savedViews.scopes.servers',
  logs: 'savedViews.scopes.logs',
  problems: 'savedViews.scopes.problems',
  metrics: 'savedViews.scopes.metrics',
};

const IDLE_WARNING_MS = 14 * 60 * 1000;
const IDLE_TIMEOUT_MS = 15 * 60 * 1000;
const ACTIVITY_THROTTLE_MS = 30 * 1000;

function getTimezoneOptions(): string[] {
  let localTz = 'UTC';
  try {
    localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    localTz = 'UTC';
  }
  const base = [localTz, 'UTC', 'America/New_York', 'Europe/London', 'Asia/Tokyo'];
  return Array.from(new Set(base));
}

function resolvePageTitle(pathname: string, t: (key: string) => string): string {
  if (pathname === '/help' || pathname.startsWith('/help/')) {
    return t('pages.help.title');
  }
  if (pathname.startsWith('/dashboards/') || pathname.startsWith('/kiosk/dashboards/')) {
    return t('pages.dashboards.title');
  }
  if (pathname.startsWith('/servers/')) {
    return t('pages.servers.title');
  }
  if (pathname.startsWith('/problems/')) {
    return t('pages.problems.title');
  }
  switch (pathname) {
    case '/home':
    case '/overview':
      return t('pages.home.title');
    case '/servers':
    case '/hosts':
      return t('pages.servers.title');
    case '/service-map':
    case '/topology':
      return t('pages.serviceMap.title');
    case '/metrics':
      return t('pages.metrics.title');
    case '/logs':
      return t('pages.logs.title');
    case '/problems':
    case '/incidents':
      return t('pages.problems.title');
    case '/alert-rules':
    case '/alerts':
      return t('pages.alertRules.title');
    case '/dashboards':
      return t('pages.dashboards.title');
    case '/reports':
      return t('pages.reports.title');
    case '/slos':
      return t('pages.slos.title');
    case '/integrations':
    case '/connections':
      return t('pages.integrations.title');
    case '/admin':
    case '/admin/users':
      return t('pages.admin.usersAccess.title');
    case '/admin/privacy':
      return t('pages.admin.dataPrivacy.title');
    case '/admin/audit':
      return t('pages.admin.auditLog.title');
    case '/admin/settings':
      return t('pages.admin.settingsLicense.title');
    case '/login':
      return t('header.signIn');
    case '/invite':
      return t('invite.title');
    default:
      return t('pages.home.title');
  }
}

function userInitials(label: string): string {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return 'HB';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function AppShell() {
  const dispatch = useAppDispatch();
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useI18n();

  const token = useAppSelector((s) => s.auth.token);
  const authMethod = useAppSelector((s) => s.auth.authMethod);
  const userLabel = useAppSelector((s) => s.auth.userLabel);
  const role = useAppSelector((s) => s.auth.role);
  const email = useAppSelector((s) => s.auth.email);
  const signInModalOpen = useAppSelector((s) => s.auth.signInModalOpen);
  const lastActivityAt = useAppSelector((s) => s.auth.lastActivityAt);
  const reauthRequired = useAppSelector((s) => s.auth.reauthRequired);

  const dataMode = useAppSelector((s) => s.uiShell.dataMode);
  const themeMode = useAppSelector((s) => s.uiShell.themeMode);
  const systemTheme = useAppSelector((s) => s.uiShell.systemTheme);
  const railCollapsed = useAppSelector((s) => s.uiShell.railCollapsed);
  const activeTenantId = useAppSelector((s) => s.uiShell.activeTenantId);
  const tenants = useAppSelector((s) => s.uiShell.tenants);
  const commandPaletteOpen = useAppSelector((s) => s.uiShell.commandPaletteOpen);
  const wallboardActive = useAppSelector((s) => s.uiShell.wallboardActive);
  const wallboardPaused = useAppSelector((s) => s.uiShell.wallboardPaused);
  const wallboardIntervalSec = useAppSelector((s) => s.uiShell.wallboardIntervalSec);
  const storedWallboardRoutes = useAppSelector((s) => s.uiShell.wallboardRoutes);
  const wallboardRoutes: ReadonlyArray<WallboardRoute> =
    storedWallboardRoutes.length > 0 ? storedWallboardRoutes : WALLBOARD_ROUTE_OPTIONS;
  const language = useAppSelector((s) => s.uiShell.language);
  const timezone = useAppSelector((s) => s.uiShell.timezone);

  const { openCount } = useProblemSummary();
  const { firingCount } = useAlertSummary();
  const pinnedNavViews = useAppSelector(selectPinnedNavViews);

  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [idleWarningOpen, setIdleWarningOpen] = useState(false);
  const [idleRemainingSec, setIdleRemainingSec] = useState(60);
  const lastTouchRef = useRef(0);

  const resolved = resolveTheme(themeMode, systemTheme);
  const effectiveRole = role || 'viewer';
  const isAuthStandaloneRoute =
    location.pathname === '/login' || location.pathname === '/invite';
  const isKioskMode =
    location.pathname.startsWith('/kiosk/dashboards/') ||
    new URLSearchParams(location.search).get('kiosk') === '1';
  const activeTenant = useMemo(
    () => tenants.find((item) => item.id === activeTenantId) ?? tenants[0],
    [tenants, activeTenantId],
  );
  const visibleNavItems = useMemo(
    () => NAV_ITEMS.filter((item) => item.roles.includes(effectiveRole)),
    [effectiveRole],
  );

  useEffect(() => {
    const pageTitle = resolvePageTitle(location.pathname, t);
    document.title = t('title.format', { page: pageTitle, product: BRAND_CONFIG.name });
    let iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!iconLink) {
      iconLink = document.createElement('link');
      iconLink.rel = 'icon';
      iconLink.type = 'image/svg+xml';
      document.head.appendChild(iconLink);
    }
    if (!iconLink.getAttribute('href')) {
      iconLink.href = BRAND_CONFIG.faviconDataUri;
    }
  }, [location.pathname, t]);

  useEffect(() => {
    document.documentElement.style.colorScheme = resolved;
    document.documentElement.dataset.theme = resolved;
  }, [resolved]);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = (e: MediaQueryListEvent) => {
      dispatch(setSystemTheme(e.matches ? 'light' : 'dark'));
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [dispatch]);

  useEffect(() => {
    dispatch(setRoute(routeFromHash(location.pathname)));
  }, [dispatch, location.pathname]);

  useEffect(() => {
    if ((isKioskMode && !token) || (!token && dataMode !== 'demo')) {
      dispatch(resetSummary());
      return;
    }
    const promise = dispatch(fetchSummary());
    return () => {
      promise.abort();
    };
  }, [dispatch, activeTenantId, dataMode, token, isKioskMode]);

  useEffect(() => {
    if (isKioskMode && !token) {
      return;
    }
    const promise = dispatch(fetchSavedViews());
    return () => {
      promise.abort();
    };
  }, [dispatch, activeTenantId, dataMode, token, isKioskMode]);

  useEffect(() => {
    if (isKioskMode) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        dispatch(setCommandPaletteOpen(!commandPaletteOpen));
        return;
      }
      if (wallboardActive && event.key === 'Escape') {
        event.preventDefault();
        dispatch(setWallboardActive(false));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dispatch, commandPaletteOpen, wallboardActive, isKioskMode]);

  const advanceWallboardRoute = () => {
    const idx = wallboardRoutes.indexOf(location.pathname as WallboardRoute);
    const nextPath = wallboardRoutes[(idx + 1) % wallboardRoutes.length];
    navigate(nextPath);
  };

  useEffect(() => {
    if (!token || isAuthStandaloneRoute || isKioskMode) {
      return;
    }
    const onActivity = () => {
      const now = Date.now();
      if (!idleWarningOpen && now - lastTouchRef.current >= ACTIVITY_THROTTLE_MS) {
        lastTouchRef.current = now;
        dispatch(touchSessionActivity());
      }
    };
    window.addEventListener('pointerdown', onActivity, { passive: true });
    window.addEventListener('keydown', onActivity, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
    };
  }, [dispatch, token, isAuthStandaloneRoute, isKioskMode, idleWarningOpen]);

  useEffect(() => {
    if (!token || isAuthStandaloneRoute || isKioskMode) {
      setIdleWarningOpen(false);
      return;
    }
    const timerId = window.setInterval(() => {
      const elapsed = Date.now() - lastActivityAt;
      if (elapsed >= IDLE_TIMEOUT_MS) {
        setIdleWarningOpen(false);
        dispatch(expireSession(t('login.errors.expiredSession.message')));
        navigate('/login');
      } else if (elapsed >= IDLE_WARNING_MS) {
        setIdleWarningOpen(true);
        setIdleRemainingSec(Math.max(1, Math.ceil((IDLE_TIMEOUT_MS - elapsed) / 1000)));
      } else if (idleWarningOpen) {
        setIdleWarningOpen(false);
      }
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [dispatch, token, isAuthStandaloneRoute, isKioskMode, lastActivityAt, idleWarningOpen, navigate, t]);

  useEffect(() => {
    if (!wallboardActive || wallboardPaused || isAuthStandaloneRoute || isKioskMode) {
      return;
    }
    const timerId = window.setInterval(() => {
      const idx = wallboardRoutes.indexOf(location.pathname as WallboardRoute);
      const nextPath = wallboardRoutes[(idx + 1) % wallboardRoutes.length];
      navigate(nextPath);
    }, wallboardIntervalSec * 1000);
    return () => window.clearInterval(timerId);
  }, [
    wallboardActive,
    wallboardPaused,
    wallboardIntervalSec,
    wallboardRoutes,
    isAuthStandaloneRoute,
    isKioskMode,
    location.pathname,
    navigate,
  ]);

  const tenantMenuItems: PopoverMenuItem[] = useMemo(
    () =>
      tenants.map((tenant) => ({
        id: tenant.id,
        label: tenant.name,
        description: `${tenant.tier}${tenant.id === activeTenantId ? ' · Active' : ''}`,
      })),
    [tenants, activeTenantId],
  );

  const timezoneOptions = useMemo(() => getTimezoneOptions(), []);

  const authMenuItems: PopoverMenuItem[] = useMemo(() => {
    const items: PopoverMenuItem[] = [
      {
        id: 'profile',
        label: 'Profile',
      },
      {
        id: 'toggle-theme',
        label: resolved === 'dark' ? t('header.switchToLight') : t('header.switchToDark'),
      },
      {
        id: 'language',
        label: `${t('profile.languageLabel')}: ${language === 'en' ? 'English (en)' : language}`,
      },
      {
        id: 'timezone',
        label: `${t('profile.timezoneLabel')}: ${timezone}`,
      },
      {
        id: 'personal-api-tokens',
        label: t('profile.personalApiTokens'),
      },
    ];
    if (effectiveRole === 'admin') {
      items.push({
        id: 'settings',
        label: 'Settings',
      });
    }
    if (token) {
      items.push({
        id: 'sign-out',
        label: t('header.signOut'),
        danger: true,
      });
    } else {
      items.push({
        id: 'open-login-page',
        label: t('header.signIn'),
      });
    }
    return items;
  }, [token, resolved, effectiveRole, language, timezone, t]);

  const commandItems: CommandItem[] = useMemo(
    () => [
      ...visibleNavItems.map((item) => {
        const sectionDef = NAV_SECTIONS.find((s) => s.id === item.section);
        return {
          id: `nav:${item.path}`,
          label: t(item.labelKey),
          group: sectionDef?.labelKey ? t(sectionDef.labelKey) : t('nav.home'),
          icon: item.icon,
          keywords: item.keywords,
        };
      }),
      {
        id: 'nav:/help',
        label: t('nav.help'),
        group: t('nav.help'),
        icon: 'help',
        keywords: ['help', 'glossary', 'scope', 'guides'],
      },
      {
        id: 'action:toggle-theme',
        label: resolved === 'dark' ? t('header.switchToLight') : t('header.switchToDark'),
        group: 'Actions',
        icon: resolved === 'dark' ? 'sun' : 'moon',
        keywords: ['theme', 'dark', 'light', 'appearance'],
      },
      {
        id: 'action:auth-modal',
        label: 'Open Workspace Authentication Modal',
        group: 'Actions',
        icon: 'key',
        keywords: ['auth', 'token', 'sso', 'saml', 'oidc'],
      },
      {
        id: 'action:login-page',
        label: 'Open Enterprise Login Page (#/login)',
        group: 'Actions',
        icon: 'shield',
        keywords: ['login', 'sign in', 'portal'],
      },
      {
        id: 'action:toggle-wallboard',
        label: wallboardActive ? 'Exit Wallboard' : 'Launch Wallboard',
        group: 'Actions',
        icon: 'metrics',
        keywords: ['wallboard', 'noc', 'kiosk', 'rotate'],
      },
    ],
    [visibleNavItems, resolved, wallboardActive, t],
  );

  const handleCommandSelect = (item: CommandItem) => {
    if (item.id.startsWith('nav:')) {
      navigate(item.id.slice(4));
      return;
    }
    if (item.id === 'action:toggle-theme') {
      dispatch(setThemeMode(resolved === 'dark' ? 'light' : 'dark'));
      return;
    }
    if (item.id === 'action:auth-modal') {
      dispatch(setSignInModalOpen(true));
      return;
    }
    if (item.id === 'action:login-page') {
      navigate('/login');
      return;
    }
    if (item.id === 'action:toggle-wallboard') {
      const nextActive = !wallboardActive;
      dispatch(toggleWallboardActive());
      if (
        nextActive &&
        !wallboardRoutes.includes(location.pathname as WallboardRoute)
      ) {
        navigate(wallboardRoutes[0]);
      }
    }
  };

  const renderNavSections = (collapsed: boolean, onNavigate?: () => void) => (
    <nav aria-label="Primary sections" {...stylex.props(shellStyles.railNav)}>
      {NAV_SECTIONS.map((section) => {
        const sectionItems = visibleNavItems.filter((item) => item.section === section.id);
        if (sectionItems.length === 0) {
          return null;
        }
        return (
          <div key={section.id} {...stylex.props(shellStyles.railSection)}>
            {!collapsed && section.labelKey ? (
              <p {...stylex.props(shellStyles.railSectionLabel)}>{t(section.labelKey)}</p>
            ) : null}
            {sectionItems.map((item) => {
              const label = t(item.labelKey);
              const badgeCount =
                item.id === 'incidents' ? openCount : item.id === 'alerts' ? firingCount : 0;
              return (
                <NavLink
                  key={item.id}
                  to={item.path}
                  title={label}
                  aria-label={collapsed ? label : undefined}
                  onClick={onNavigate}
                  {...({
                    className: ({ isActive }: { isActive: boolean }) =>
                      stylex.props(
                        shellStyles.navItem,
                        collapsed && shellStyles.navItemCollapsed,
                        isActive && shellStyles.navItemActive,
                      ).className,
                  })}
                >
                  <span {...stylex.props(shellStyles.navItemLeft)}>
                    <Icon name={item.icon} size={16} />
                    {!collapsed ? (
                      <span {...stylex.props(shellStyles.navItemLabel)}>{label}</span>
                    ) : null}
                  </span>
                  {!collapsed && badgeCount > 0 ? (
                    <span
                      data-testid={`nav-badge-${item.id}`}
                      aria-label={`${badgeCount}`}
                      {...stylex.props(shellStyles.navBadge)}
                    >
                      {badgeCount}
                    </span>
                  ) : null}
                </NavLink>
              );
            })}
          </div>
        );
      })}
    </nav>
  );

  const renderPinnedViewsNav = (collapsed: boolean, onNavigate?: () => void) => {
    if (collapsed || pinnedNavViews.length === 0) {
      return null;
    }
    return (
      <nav
        aria-label={t('savedViews.pinnedViews')}
        data-testid="pinned-views-nav"
        {...stylex.props(shellStyles.pinnedNav)}
      >
        <div {...stylex.props(shellStyles.railSection)}>
          <p {...stylex.props(shellStyles.railSectionLabel)}>
            {t('savedViews.pinnedViews')}
          </p>
          {pinnedNavViews.map((view) => {
            const targetUrl = buildSavedViewUrl(view);
            const scopeLabel = t(SAVED_VIEW_SCOPE_KEYS[view.scope]);
            return (
              <NavLink
                key={view.id}
                to={targetUrl}
                title={`${view.name} (${scopeLabel})`}
                onClick={onNavigate}
                {...({
                  className: ({ isActive }: { isActive: boolean }) =>
                    stylex.props(
                      shellStyles.navItem,
                      isActive && shellStyles.navItemActive,
                    ).className,
                })}
              >
                <span {...stylex.props(shellStyles.navItemLeft)}>
                  <span {...stylex.props(shellStyles.navItemLabel)}>{view.name}</span>
                </span>
                <span {...stylex.props(shellStyles.pinnedScopeTag)}>{scopeLabel}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    );
  };

  return (
    <QueryClientProvider client={queryClient}>
      <div
        data-testid="app-shell"
      data-theme={resolved}
      {...stylex.props(resolved === 'dark' ? darkTheme : lightTheme, shellStyles.root)}
    >
      <div className="hb-ambient-bg" aria-hidden="true">
        <div className="hb-ambient-orb hb-ambient-orb-1" />
        <div className="hb-ambient-orb hb-ambient-orb-2" />
        <div className="hb-ambient-orb hb-ambient-orb-3" />
      </div>
      {isKioskMode ? (
        <main data-testid="kiosk-main" {...stylex.props(shellStyles.wallboardMain)}>
          <AppRouter />
        </main>
      ) : isAuthStandaloneRoute ? (
        <main {...stylex.props(shellStyles.loginMain)}>
          <AppRouter />
        </main>
      ) : wallboardActive ? (
        <main {...stylex.props(shellStyles.wallboardMain)}>
          <AppRouter />
          <div
            data-testid="wallboard-hud"
            role="region"
            aria-label="NOC Wallboard controls"
            {...stylex.props(shellStyles.wallboardHud)}
          >
            <span {...stylex.props(shellStyles.wallboardHudBadge)}>
              {WALLBOARD_ROUTE_LABEL_KEYS[location.pathname as WallboardRoute]
                ? t(WALLBOARD_ROUTE_LABEL_KEYS[location.pathname as WallboardRoute])
                : t('common.wallboard')}
            </span>
            <span aria-hidden="true" {...stylex.props(shellStyles.wallboardHudDivider)} />
            <div
              role="group"
              aria-label="Rotating views"
              {...stylex.props(shellStyles.wallboardHudGroup)}
            >
              <span {...stylex.props(shellStyles.wallboardHudLabel)}>Views:</span>
              {WALLBOARD_ROUTE_OPTIONS.map((route) => {
                const selected = wallboardRoutes.includes(route);
                return (
                  <button
                    key={route}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => dispatch(toggleWallboardRoute(route))}
                    {...stylex.props(
                      shellStyles.wallboardHudBtn,
                      selected && shellStyles.wallboardHudBtnActive,
                    )}
                  >
                    {t(WALLBOARD_ROUTE_LABEL_KEYS[route])}
                  </button>
                );
              })}
            </div>
            <span aria-hidden="true" {...stylex.props(shellStyles.wallboardHudDivider)} />
            <button
              type="button"
              onClick={() => dispatch(setWallboardPaused(!wallboardPaused))}
              {...stylex.props(shellStyles.wallboardHudBtn)}
            >
              {wallboardPaused ? 'Resume' : 'Pause'}
            </button>
            <div
              role="group"
              aria-label="Rotation interval"
              {...stylex.props(shellStyles.wallboardHudGroup)}
            >
              {WALLBOARD_INTERVALS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  aria-pressed={wallboardIntervalSec === sec}
                  onClick={() => dispatch(setWallboardIntervalSec(sec))}
                  {...stylex.props(
                    shellStyles.wallboardHudBtn,
                    wallboardIntervalSec === sec && shellStyles.wallboardHudBtnActive,
                  )}
                >
                  {sec}s
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={advanceWallboardRoute}
              {...stylex.props(shellStyles.wallboardHudBtn)}
            >
              Next
            </button>
            <button
              type="button"
              onClick={() => dispatch(setWallboardActive(false))}
              {...stylex.props(shellStyles.wallboardHudBtn)}
            >
              Exit Wallboard (Esc)
            </button>
          </div>
        </main>
      ) : (
        <div {...stylex.props(shellStyles.workspaceBody)}>
          <aside
            aria-label="Workspace navigation rail"
            data-collapsed={railCollapsed ? 'true' : 'false'}
            {...stylex.props(shellStyles.rail, railCollapsed && shellStyles.railCollapsed)}
          >
            <div {...stylex.props(shellStyles.railTop)}>
              <div {...stylex.props(shellStyles.railBrandRow)}>
                <NavLink to="/home" {...stylex.props(shellStyles.railBrandLink)}>
                  <HummingbirdLogo size={26} />
                  {!railCollapsed ? (
                    <span {...stylex.props(shellStyles.railBrandText)}>{BRAND_CONFIG.name}</span>
                  ) : null}
                </NavLink>
              </div>

              {renderNavSections(railCollapsed)}
              {renderPinnedViewsNav(railCollapsed)}
            </div>

            <div {...stylex.props(shellStyles.railBottom)}>
              <NavLink
                to="/help"
                title={t('nav.help')}
                aria-label={railCollapsed ? t('nav.help') : undefined}
                {...({
                  className: ({ isActive }: { isActive: boolean }) =>
                    stylex.props(
                      shellStyles.navItem,
                      railCollapsed && shellStyles.navItemCollapsed,
                      isActive && shellStyles.navItemActive,
                    ).className,
                })}
              >
                <span {...stylex.props(shellStyles.navItemLeft)}>
                  <Icon name="help" size={16} />
                  {!railCollapsed ? (
                    <span {...stylex.props(shellStyles.navItemLabel)}>{t('nav.help')}</span>
                  ) : null}
                </span>
              </NavLink>

              {!railCollapsed ? (
                <>
                  <div {...stylex.props(shellStyles.railCard)}>
                    <div {...stylex.props(shellStyles.railTenantMeta)}>
                      <span>Workspace</span>
                      <span>{activeTenant?.tier ?? 'Enterprise'}</span>
                    </div>
                    <strong>{activeTenant?.name ?? activeTenantId}</strong>
                  </div>

                  <button
                    type="button"
                    onClick={() => dispatch(setSignInModalOpen(true))}
                    {...stylex.props(shellStyles.railUserBtn)}
                  >
                    <span {...stylex.props(shellStyles.avatar)}>{userInitials(userLabel)}</span>
                    <span {...stylex.props(shellStyles.userTextWrap)}>
                      <span {...stylex.props(shellStyles.userName)}>
                        {token ? `Signed in as ${userLabel}` : userLabel}
                      </span>
                      <span {...stylex.props(shellStyles.userSub)}>
                        {token
                          ? tenants.length > 1
                            ? 'Sign out / Switch workspace'
                            : 'Sign out'
                          : 'Signed out · Sign in'}
                      </span>
                    </span>
                  </button>
                </>
              ) : null}

              <button
                type="button"
                aria-expanded={!railCollapsed}
                aria-label={railCollapsed ? 'Expand navigation rail' : undefined}
                onClick={() => dispatch(toggleRailCollapsed())}
                {...stylex.props(shellStyles.collapseBtn)}
              >
                <Icon name={railCollapsed ? 'chevronRight' : 'chevronLeft'} size={16} />
                {!railCollapsed ? <span>Collapse Sidebar</span> : null}
              </button>
            </div>
          </aside>

          <div {...stylex.props(shellStyles.contentColumn)}>
            <header {...stylex.props(shellStyles.header)}>
              <div {...stylex.props(shellStyles.headerLeft)}>
                <button
                  type="button"
                  aria-label="Open navigation menu"
                  onClick={() => setMobileNavOpen(true)}
                  {...stylex.props(shellStyles.mobileMenuBtn)}
                >
                  <Icon name="menu" size={18} />
                </button>

                <div {...stylex.props(shellStyles.brandWrap)}>
                  <NavLink to="/home" {...stylex.props(shellStyles.brandLink)}>
                    <HummingbirdLogo size={22} />
                    <h1 {...stylex.props(shellStyles.brandTitle)}>{BRAND_CONFIG.name}</h1>
                  </NavLink>
                </div>

                {tenants.length > 1 ? (
                  <PopoverMenu
                    triggerAriaLabel={t('header.workspaceSwitcherLabel')}
                    triggerLabel={
                      <span {...stylex.props(shellStyles.popoverTriggerContent)}>
                        <Icon name="tenant" size={14} />
                        <span {...stylex.props(shellStyles.tenantLabelText)}>
                          {activeTenant?.name ?? activeTenantId}
                        </span>
                      </span>
                    }
                    items={tenantMenuItems}
                    onSelect={(item) => dispatch(setActiveTenantId(item.id))}
                  />
                ) : null}
              </div>

              <div {...stylex.props(shellStyles.controls)}>
                <button
                  type="button"
                  onClick={() => dispatch(setCommandPaletteOpen(true))}
                  {...stylex.props(shellStyles.cmdTrigger)}
                >
                  <Icon name="search" size={14} />
                  <span {...stylex.props(shellStyles.hideOnMobile)}>{t('header.searchLabel')} (Ctrl+K)</span>
                  <span {...stylex.props(shellStyles.kbdBadge)}>Ctrl+K</span>
                </button>

                <PopoverMenu
                  align="right"
                  triggerAriaLabel={t('header.notificationsLabel')}
                  triggerLabel={<Icon name="bell" size={16} />}
                  items={[
                    {
                      id: 'empty',
                      label: t('header.notificationsEmpty'),
                      disabled: true,
                    },
                  ]}
                  onSelect={() => {}}
                />

                <NavLink
                  to="/help"
                  aria-label={t('header.helpLabel')}
                  title={t('header.helpLabel')}
                  {...stylex.props(shellStyles.headerIconBtn)}
                >
                  <Icon name="help" size={16} />
                </NavLink>

                <PopoverMenu
                  align="right"
                  triggerAriaLabel="Workspace authentication menu"
                  triggerLabel={
                    <span {...stylex.props(shellStyles.popoverTriggerContent)}>
                      <Icon name="user" size={14} />
                      <span>{userLabel}</span>
                      {token && role ? (
                        <span {...stylex.props(shellStyles.userMenuRole)}>{role}</span>
                      ) : !token ? (
                        <span {...stylex.props(shellStyles.userMenuRole)}>Signed out</span>
                      ) : null}
                    </span>
                  }
                  header={
                    <div {...stylex.props(shellStyles.userMenuHeader)}>
                      <span {...stylex.props(shellStyles.userMenuAvatar)}>
                        {userInitials(userLabel)}
                      </span>
                      <div {...stylex.props(shellStyles.userMenuMeta)}>
                        <span {...stylex.props(shellStyles.userMenuName)}>{userLabel}</span>
                        {email ? (
                          <span {...stylex.props(shellStyles.userMenuRole)}>{email}</span>
                        ) : null}
                        <span {...stylex.props(shellStyles.userMenuRole)}>
                          {token
                            ? authMethod === 'token'
                              ? `Signed in with API token · ${role}`
                              : `${authMethod.toUpperCase()} · ${role}`
                            : 'Signed out'}
                        </span>
                        <span {...stylex.props(shellStyles.userMenuRole)}>
                          {`${t('profile.workspaceLabel')}: ${activeTenant?.name ?? activeTenantId}`}
                        </span>
                      </div>
                    </div>
                  }
                  items={authMenuItems}
                  onSelect={(item) => {
                    if (item.id === 'profile') {
                      dispatch(setSignInModalOpen(true));
                    } else if (item.id === 'toggle-theme') {
                      dispatch(setThemeMode(resolved === 'dark' ? 'light' : 'dark'));
                    } else if (item.id === 'language') {
                      dispatch(setLanguage('en'));
                    } else if (item.id === 'timezone') {
                      const currentIdx = timezoneOptions.indexOf(timezone);
                      const nextTz =
                        timezoneOptions[(currentIdx + 1) % timezoneOptions.length] ?? 'UTC';
                      dispatch(setTimezone(nextTz));
                    } else if (item.id === 'personal-api-tokens') {
                      navigate('/admin/users');
                    } else if (item.id === 'settings') {
                      navigate('/admin/settings');
                    } else if (item.id === 'open-login-page') {
                      navigate('/login');
                    } else if (item.id === 'sign-out') {
                      dispatch(signOut());
                      navigate('/login');
                    }
                  }}
                />
              </div>
            </header>

            {dataMode === 'demo' ? (
              <div
                data-testid="demo-data-banner"
                role="status"
                {...stylex.props(shellStyles.demoBanner)}
              >
                <span {...stylex.props(shellStyles.demoBannerText)}>
                  <Icon name="shield" size={14} />
                  <span>{t('onboarding.demoBanner.text')}</span>
                </span>
                <button
                  type="button"
                  onClick={() => dispatch(setDataMode('live'))}
                  {...stylex.props(shellStyles.demoBannerBtn)}
                >
                  {t('onboarding.demoBanner.exitCta')}
                </button>
              </div>
            ) : null}

            <main {...stylex.props(shellStyles.main)}>
              <AppRouter />
            </main>
          </div>
        </div>
      )}

      {!isKioskMode ? (
        <>
          {mobileNavOpen ? (
            <Drawer
              open={true}
              onClose={() => setMobileNavOpen(false)}
              title="Hummingbird Navigation"
              description="Enterprise observability sections"
              side="left"
            >
              {renderNavSections(false, () => setMobileNavOpen(false))}
              {renderPinnedViewsNav(false, () => setMobileNavOpen(false))}
            </Drawer>
          ) : null}

          {commandPaletteOpen ? (
            <CommandPalette
              open={true}
              onClose={() => dispatch(setCommandPaletteOpen(false))}
              items={commandItems}
              onSelect={handleCommandSelect}
            />
          ) : null}

          {signInModalOpen ? (
            <Suspense fallback={null}>
              <SignInModal />
            </Suspense>
          ) : null}

          {reauthRequired ? (
            <IdleTimeoutModal open={true} mode="reauth" />
          ) : idleWarningOpen && token && !isAuthStandaloneRoute ? (
            <IdleTimeoutModal
              open={true}
              mode="idle"
              remainingSeconds={idleRemainingSec}
              onStaySignedIn={() => setIdleWarningOpen(false)}
              onSignOut={() => setIdleWarningOpen(false)}
            />
          ) : null}

          <InContextHelpDrawer />
          <GuidedTourOverlay />
        </>
      ) : null}
      </div>
    </QueryClientProvider>
  );
}
