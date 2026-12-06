import { useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router';
import * as stylex from '@stylexjs/stylex';
import {
  CommandPalette,
  Drawer,
  HummingbirdLogo,
  Icon,
  PopoverMenu,
  StatusPill,
  type CommandItem,
  type IconName,
  type PopoverMenuItem,
} from '@hummingbird/design-system';
import { darkTheme, lightTheme } from '@hummingbird/design-system/themes.stylex';
import { shellStyles } from './AppShell.stylex';
import { SignInModal } from './SignInModal';
import { AppRouter } from '../router/AppRouter';
import { setSignInModalOpen, signOut } from '../store/authSlice';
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
  type DataMode,
  type ThemeMode,
  type WallboardIntervalSec,
} from '../store/uiShellSlice';

interface NavEntry {
  id: string;
  path: string;
  label: string;
  icon: IconName;
  section: 'COMMAND' | 'RESPOND' | 'OBSERVE' | 'CONNECT & GOVERN';
  badge?: string;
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
    badge: '3',
    keywords: ['incidents', 'rca', 'root cause', 'ai'],
  },
  {
    id: 'alerts',
    path: '/alerts',
    label: 'Alert Policies',
    icon: 'alerts',
    section: 'RESPOND',
    badge: '12',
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

const THEME_MODES: ReadonlyArray<{ id: ThemeMode; label: string }> = [
  { id: 'system', label: 'System' },
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
];

const DATA_MODES: ReadonlyArray<{ id: DataMode; label: string }> = [
  { id: 'live', label: 'Live' },
  { id: 'demo', label: 'Pitch Demo' },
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
  const signInModalOpen = useAppSelector((s) => s.auth.signInModalOpen);

  const themeMode = useAppSelector((s) => s.uiShell.themeMode);
  const systemTheme = useAppSelector((s) => s.uiShell.systemTheme);
  const railCollapsed = useAppSelector((s) => s.uiShell.railCollapsed);
  const activeTenantId = useAppSelector((s) => s.uiShell.activeTenantId);
  const tenants = useAppSelector((s) => s.uiShell.tenants);
  const dataMode = useAppSelector((s) => s.uiShell.dataMode);
  const commandPaletteOpen = useAppSelector((s) => s.uiShell.commandPaletteOpen);
  const wallboardActive = useAppSelector((s) => s.uiShell.wallboardActive);
  const wallboardPaused = useAppSelector((s) => s.uiShell.wallboardPaused);
  const wallboardIntervalSec = useAppSelector((s) => s.uiShell.wallboardIntervalSec);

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
        id: 'open-auth-modal',
        label: 'Workspace Authentication & SSO',
        description: 'API Token, OIDC SSO, SAML 2.0, or Pitch Demo',
      },
      {
        id: 'open-login-page',
        label: 'Full-screen Sign-In Page',
        description: 'Open #/login split-screen portal',
      },
    ];
    if (token) {
      items.push({
        id: 'sign-out',
        label: 'Sign Out',
        description: 'Clear active in-memory session',
        danger: true,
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
        id: 'action:toggle-data-mode',
        label: `Switch to ${dataMode === 'live' ? 'Pitch Demo' : 'Live'} Mode`,
        group: 'Actions',
        icon: 'metrics',
        keywords: ['demo', 'live', 'pitch', 'mode'],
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
    [resolved, dataMode, wallboardActive],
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
    if (item.id === 'action:toggle-data-mode') {
      dispatch(setDataMode(dataMode === 'live' ? 'demo' : 'live'));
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
          {NAV_ITEMS.filter((item) => item.section === sectionName).map((item) => (
            <NavLink
              key={item.id}
              to={item.path}
              title={item.label}
              aria-label={item.label}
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
              {!collapsed && item.badge ? (
                <span aria-hidden="true" {...stylex.props(shellStyles.navBadge)}>
                  {item.badge}
                </span>
              ) : null}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );

  return (
    <div
      data-testid="app-shell"
      data-theme={resolved}
      {...stylex.props(resolved === 'dark' ? darkTheme : lightTheme, shellStyles.root)}
    >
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

                  <div {...stylex.props(shellStyles.railTrustPill)}>
                    <Icon name="shield" size={14} />
                    <span>Air-Gapped · 100% Local AI</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => dispatch(setSignInModalOpen(true))}
                    {...stylex.props(shellStyles.railUserBtn)}
                  >
                    <span {...stylex.props(shellStyles.avatar)}>{userInitials(userLabel)}</span>
                    <span {...stylex.props(shellStyles.userTextWrap)}>
                      <span {...stylex.props(shellStyles.userName)}>{userLabel}</span>
                      <span {...stylex.props(shellStyles.userSub)}>
                        {token ? 'Sign in / Switch workspace' : 'Signed out · Sign in'}
                      </span>
                    </span>
                  </button>
                </>
              ) : null}

              <button
                type="button"
                aria-expanded={!railCollapsed}
                aria-label="Toggle navigation rail"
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
                      <span>{activeTenant?.name ?? activeTenantId}</span>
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
                  <span>Search / Jump (Ctrl+K)</span>
                  <span {...stylex.props(shellStyles.kbdBadge)}>Ctrl+K</span>
                </button>

                <div
                  role="group"
                  aria-label="Data mode"
                  {...stylex.props(shellStyles.segmentedGroup)}
                >
                  {DATA_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={dataMode === m.id}
                      onClick={() => dispatch(setDataMode(m.id))}
                      {...stylex.props(
                        shellStyles.segmentedBtn,
                        dataMode === m.id &&
                          (m.id === 'demo'
                            ? shellStyles.segmentedBtnDemoActive
                            : shellStyles.segmentedBtnActive),
                      )}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div
                  role="group"
                  aria-label="Theme mode"
                  {...stylex.props(shellStyles.segmentedGroup)}
                >
                  {THEME_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={themeMode === m.id}
                      onClick={() => dispatch(setThemeMode(m.id))}
                      {...stylex.props(
                        shellStyles.segmentedBtn,
                        themeMode === m.id && shellStyles.segmentedBtnActive,
                      )}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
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
                  <span>NOC Wallboard</span>
                </button>

                <PopoverMenu
                  align="right"
                  triggerAriaLabel="Workspace authentication menu"
                  triggerLabel={
                    <span {...stylex.props(shellStyles.popoverTriggerContent)}>
                      <Icon name="user" size={14} />
                      <span>{userLabel}</span>
                      <StatusPill
                        tone={token ? 'ok' : 'warn'}
                        label={token ? authMethod.toUpperCase() : 'Signed out'}
                      />
                    </span>
                  }
                  items={authMenuItems}
                  onSelect={(item) => {
                    if (item.id === 'open-auth-modal') {
                      dispatch(setSignInModalOpen(true));
                    } else if (item.id === 'open-login-page') {
                      navigate('/login');
                    } else if (item.id === 'sign-out') {
                      dispatch(signOut());
                    }
                  }}
                />
              </div>
            </header>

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

      {signInModalOpen ? <SignInModal /> : null}
    </div>
  );
}
