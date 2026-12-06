import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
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

const SignInModal = lazy(() =>
  import('./SignInModal').then((m) => ({ default: m.SignInModal })),
);
import { setSignInModalOpen, signOut } from '../store/authSlice';
import {
  fetchSummary,
  resetSummary,
  useAlertSummary,
  useProblemSummary,
} from '../store/summarySlice';
import { useAppDispatch, useAppSelector } from '../store/store';
import {
  resolveTheme,
  routeFromHash,
  setActiveTenantId,
  setCommandPaletteOpen,
  setDataMode,
  setRoute,
  setSystemTheme,
  setThemeMode,
  setWallboardActive,
  setWallboardIntervalSec,
  setWallboardPaused,
  toggleRailCollapsed,
  toggleWallboardActive,
  type WallboardIntervalSec,
} from '../store/uiShellSlice';

interface NavEntry {
  id: string;
  path: string;
  label: string;
  icon: IconName;
  section: 'COMMAND' | 'RESPOND' | 'OBSERVE' | 'CONNECT & GOVERN';
  keywords: string[];
}

const NAV_ITEMS: ReadonlyArray<NavEntry> = [
  {
    id: 'overview',
    path: '/overview',
    label: 'Command Center',
    icon: 'metrics',
    section: 'COMMAND',
    keywords: ['home', 'overview', 'executive', 'summary'],
  },
  {
    id: 'topology',
    path: '/topology',
    label: 'Service Topology',
    icon: 'topology',
    section: 'COMMAND',
    keywords: ['cmdb', 'graph', 'dependencies', 'map'],
  },
  {
    id: 'incidents',
    path: '/incidents',
    label: 'Problems & RCA',
    icon: 'incidents',
    section: 'RESPOND',
    keywords: ['incidents', 'rca', 'root cause', 'ai'],
  },
  {
    id: 'alerts',
    path: '/alerts',
    label: 'Alert Policies',
    icon: 'alerts',
    section: 'RESPOND',
    keywords: ['alerts', 'rules', 'thresholds', 'slo'],
  },
  {
    id: 'hosts',
    path: '/hosts',
    label: 'Monitored Estate',
    icon: 'hosts',
    section: 'OBSERVE',
    keywords: ['hosts', 'inventory', 'agents', 'servers'],
  },
  {
    id: 'metrics',
    path: '/metrics',
    label: 'Performance',
    icon: 'metrics',
    section: 'OBSERVE',
    keywords: ['metrics', 'promql', 'cpu', 'charts'],
  },
  {
    id: 'logs',
    path: '/logs',
    label: 'Log Stream',
    icon: 'logs',
    section: 'OBSERVE',
    keywords: ['logs', 'explorer', 'events', 'search'],
  },
  {
    id: 'connections',
    path: '/connections',
    label: 'Integrations Hub',
    icon: 'admin',
    section: 'CONNECT & GOVERN',
    keywords: ['connections', 'integrations', 'servicenow', 'dynatrace'],
  },
  {
    id: 'admin',
    path: '/admin',
    label: 'SLA & Governance',
    icon: 'shield',
    section: 'CONNECT & GOVERN',
    keywords: ['admin', 'governance', 'rbac', 'audit', 'sso'],
  },
];

const NAV_SECTIONS: ReadonlyArray<NavEntry['section']> = [
  'COMMAND',
  'RESPOND',
  'OBSERVE',
  'CONNECT & GOVERN',
];

const WALLBOARD_ROUTES = ['/overview', '/topology', '/incidents', '/metrics'] as const;
const WALLBOARD_INTERVALS: ReadonlyArray<WallboardIntervalSec> = [15, 30, 60];
const WALLBOARD_ROUTE_LABELS: Record<(typeof WALLBOARD_ROUTES)[number], string> = {
  '/overview': 'Command Center',
  '/topology': 'Service Topology',
  '/incidents': 'Problems & RCA',
  '/metrics': 'Performance',
};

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

  const token = useAppSelector((s) => s.auth.token);
  const authMethod = useAppSelector((s) => s.auth.authMethod);
  const userLabel = useAppSelector((s) => s.auth.userLabel);
  const role = useAppSelector((s) => s.auth.role);
  const email = useAppSelector((s) => s.auth.email);
  const signInModalOpen = useAppSelector((s) => s.auth.signInModalOpen);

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

  const { openCount } = useProblemSummary();
  const { firingCount } = useAlertSummary();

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

  const resolved = resolveTheme(themeMode, systemTheme);
  const isLoginRoute = location.pathname === '/login';
  const activeTenant = useMemo(
    () => tenants.find((t) => t.id === activeTenantId) ?? tenants[0],
    [tenants, activeTenantId],
  );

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
    if (!token && dataMode !== 'demo') {
      dispatch(resetSummary());
      return;
    }
    const promise = dispatch(fetchSummary());
    return () => {
      promise.abort();
    };
  }, [dispatch, activeTenantId, dataMode, token]);

  useEffect(() => {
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
  }, [dispatch, commandPaletteOpen, wallboardActive]);

  const advanceWallboardRoute = () => {
    const idx = WALLBOARD_ROUTES.indexOf(
      location.pathname as (typeof WALLBOARD_ROUTES)[number],
    );
    const nextPath = WALLBOARD_ROUTES[(idx + 1) % WALLBOARD_ROUTES.length];
    navigate(nextPath);
  };

  useEffect(() => {
    if (!wallboardActive || wallboardPaused || isLoginRoute) {
      return;
    }
    const timerId = window.setInterval(() => {
      const idx = WALLBOARD_ROUTES.indexOf(
        location.pathname as (typeof WALLBOARD_ROUTES)[number],
      );
      const nextPath = WALLBOARD_ROUTES[(idx + 1) % WALLBOARD_ROUTES.length];
      navigate(nextPath);
    }, wallboardIntervalSec * 1000);
    return () => window.clearInterval(timerId);
  }, [
    wallboardActive,
    wallboardPaused,
    wallboardIntervalSec,
    isLoginRoute,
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

  const authMenuItems: PopoverMenuItem[] = useMemo(() => {
    const items: PopoverMenuItem[] = [
      {
        id: 'profile',
        label: 'Profile',
      },
      {
        id: 'settings',
        label: 'Settings',
      },
    ];
    if (token) {
      items.push({
        id: 'sign-out',
        label: 'Sign out',
        danger: true,
      });
    } else {
      items.push({
        id: 'open-login-page',
        label: 'Sign in',
      });
    }
    return items;
  }, [token]);

  const commandItems: CommandItem[] = useMemo(
    () => [
      ...NAV_ITEMS.map((item) => ({
        id: `nav:${item.path}`,
        label: item.label,
        group: item.section,
        icon: item.icon,
        keywords: item.keywords,
      })),
      {
        id: 'action:toggle-theme',
        label: `Switch to ${resolved === 'dark' ? 'Light' : 'Dark'} Theme`,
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
        label: wallboardActive ? 'Exit NOC Wallboard' : 'Launch NOC Wallboard',
        group: 'Actions',
        icon: 'metrics',
        keywords: ['wallboard', 'noc', 'kiosk', 'rotate'],
      },
    ],
    [resolved, wallboardActive],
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
        !WALLBOARD_ROUTES.includes(location.pathname as (typeof WALLBOARD_ROUTES)[number])
      ) {
        navigate('/overview');
      }
    }
  };

  const renderNavSections = (collapsed: boolean, onNavigate?: () => void) => (
    <nav aria-label="Primary sections" {...stylex.props(shellStyles.railNav)}>
      {NAV_SECTIONS.map((sectionName) => (
        <div key={sectionName} {...stylex.props(shellStyles.railSection)}>
          {!collapsed ? (
            <p {...stylex.props(shellStyles.railSectionLabel)}>{sectionName}</p>
          ) : null}
          {NAV_ITEMS.filter((item) => item.section === sectionName).map((item) => {
            const badgeCount =
              item.id === 'incidents' ? openCount : item.id === 'alerts' ? firingCount : 0;
            return (
              <NavLink
                key={item.id}
                to={item.path}
                title={item.label}
                aria-label={collapsed ? item.label : undefined}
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
                    <span {...stylex.props(shellStyles.navItemLabel)}>{item.label}</span>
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
      ))}
    </nav>
  );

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
      {isLoginRoute ? (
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
              {WALLBOARD_ROUTE_LABELS[
                location.pathname as (typeof WALLBOARD_ROUTES)[number]
              ] ?? 'NOC Wallboard'}
            </span>
            <button
              type="button"
              onClick={() => dispatch(setWallboardPaused(!wallboardPaused))}
              {...stylex.props(shellStyles.wallboardHudBtn)}
            >
              {wallboardPaused ? 'Resume' : 'Pause'}
            </button>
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
                <NavLink to="/metrics" {...stylex.props(shellStyles.railBrandLink)}>
                  <HummingbirdLogo size={26} />
                  {!railCollapsed ? (
                    <span {...stylex.props(shellStyles.railBrandText)}>Hummingbird</span>
                  ) : null}
                </NavLink>
              </div>

              {renderNavSections(railCollapsed)}
            </div>

            <div {...stylex.props(shellStyles.railBottom)}>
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
                  <HummingbirdLogo size={22} />
                  <h1 {...stylex.props(shellStyles.brandTitle)}>Hummingbird</h1>
                </div>

                <PopoverMenu
                  triggerAriaLabel="Switch tenant workspace"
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
              </div>

              <div {...stylex.props(shellStyles.controls)}>
                <button
                  type="button"
                  onClick={() => dispatch(setCommandPaletteOpen(true))}
                  {...stylex.props(shellStyles.cmdTrigger)}
                >
                  <Icon name="search" size={14} />
                  <span {...stylex.props(shellStyles.hideOnMobile)}>Search / Jump (Ctrl+K)</span>
                  <span {...stylex.props(shellStyles.kbdBadge)}>Ctrl+K</span>
                </button>

                <button
                  type="button"
                  aria-label="Toggle theme"
                  title={`Switch to ${resolved === 'dark' ? 'light' : 'dark'} theme`}
                  onClick={() => dispatch(setThemeMode(resolved === 'dark' ? 'light' : 'dark'))}
                  {...stylex.props(shellStyles.themeToggleBtn)}
                >
                  <span key={resolved} {...stylex.props(shellStyles.themeIconWrap)}>
                    <Icon name={resolved === 'dark' ? 'sun' : 'moon'} size={16} />
                  </span>
                </button>

                <button
                  type="button"
                  aria-label="NOC Wallboard"
                  onClick={() => {
                    dispatch(setWallboardActive(true));
                    if (
                      !WALLBOARD_ROUTES.includes(
                        location.pathname as (typeof WALLBOARD_ROUTES)[number],
                      )
                    ) {
                      navigate('/overview');
                    }
                  }}
                  {...stylex.props(shellStyles.wallboardToggleBtn)}
                >
                  <Icon name="metrics" size={14} />
                  <span {...stylex.props(shellStyles.hideOnMobile)}>NOC Wallboard</span>
                </button>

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
                      </div>
                    </div>
                  }
                  items={authMenuItems}
                  onSelect={(item) => {
                    if (item.id === 'profile') {
                      dispatch(setSignInModalOpen(true));
                    } else if (item.id === 'settings') {
                      navigate('/admin');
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
                  <span>DEMO DATA — Simulated environment, not your live workspace</span>
                </span>
                <button
                  type="button"
                  onClick={() => dispatch(setDataMode('live'))}
                  {...stylex.props(shellStyles.demoBannerBtn)}
                >
                  Switch to Live mode
                </button>
              </div>
            ) : null}

            <main {...stylex.props(shellStyles.main)}>
              <AppRouter />
            </main>
          </div>
        </div>
      )}

      {mobileNavOpen ? (
        <Drawer
          open={true}
          onClose={() => setMobileNavOpen(false)}
          title="Hummingbird Navigation"
          description="Enterprise observability sections"
          side="left"
        >
          {renderNavSections(false, () => setMobileNavOpen(false))}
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
      </div>
    </QueryClientProvider>
  );
}
