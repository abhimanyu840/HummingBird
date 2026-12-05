import { useEffect } from 'react';
import { NavLink, useLocation } from 'react-router';
import * as stylex from '@stylexjs/stylex';
import { Input } from '@hummingbird/design-system';
import { darkTheme, lightTheme } from '@hummingbird/design-system/themes.stylex';
import { shellStyles } from './AppShell.stylex';
import { AppRouter } from '../router/AppRouter';
import { setToken } from '../store/authSlice';
import { useAppDispatch, useAppSelector } from '../store/store';
import {
  resolveTheme,
  routeFromHash,
  setRoute,
  setSystemTheme,
  setThemeMode,
  type MfeRoute,
  type ThemeMode,
} from '../store/uiShellSlice';

const NAV_ITEMS: ReadonlyArray<{ id: MfeRoute; path: string; label: string }> = [
  { id: 'metrics', path: '/metrics', label: 'Live Metrics' },
  { id: 'hosts', path: '/hosts', label: 'Host Inventory' },
  { id: 'logs', path: '/logs', label: 'Log Explorer' },
  { id: 'alerts', path: '/alerts', label: 'Alert Rules' },
  { id: 'incidents', path: '/incidents', label: 'Incidents' },
  { id: 'topology', path: '/topology', label: 'Topology' },
  { id: 'admin', path: '/admin', label: 'Admin & Governance' },
];

const THEME_MODES: ReadonlyArray<{ id: ThemeMode; label: string }> = [
  { id: 'system', label: 'System' },
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
];

export function AppShell() {
  const dispatch = useAppDispatch();
  const location = useLocation();
  const token = useAppSelector((s) => s.auth.token);
  const themeMode = useAppSelector((s) => s.uiShell.themeMode);
  const systemTheme = useAppSelector((s) => s.uiShell.systemTheme);
  const resolved = resolveTheme(themeMode, systemTheme);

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

  return (
    <div
      data-testid="app-shell"
      data-theme={resolved}
      {...stylex.props(resolved === 'dark' ? darkTheme : lightTheme, shellStyles.root)}
    >
      <header {...stylex.props(shellStyles.header)}>
        <div {...stylex.props(shellStyles.brandWrap)}>
          <span aria-hidden="true" {...stylex.props(shellStyles.brandMark)} />
          <div>
            <h1 {...stylex.props(shellStyles.brandTitle)}>Hummingbird</h1>
            <p {...stylex.props(shellStyles.brandSub)}>Enterprise Observability Console</p>
          </div>
        </div>

        <div {...stylex.props(shellStyles.controls)}>
          <div role="group" aria-label="Theme mode" {...stylex.props(shellStyles.themeGroup)}>
            {THEME_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={themeMode === m.id}
                onClick={() => dispatch(setThemeMode(m.id))}
                {...stylex.props(
                  shellStyles.themeBtn,
                  themeMode === m.id && shellStyles.themeBtnActive,
                )}
              >
                {m.label}
              </button>
            ))}
          </div>

          <label {...stylex.props(shellStyles.tokenLabel)}>
            <span>Bearer Token</span>
            <Input
              aria-label="Bearer Token"
              type="password"
              value={token}
              onChange={(e) => dispatch(setToken(e.target.value))}
              placeholder="hb_..."
            />
          </label>
        </div>
      </header>

      <nav aria-label="Primary sections" {...stylex.props(shellStyles.nav)}>
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.id}
            to={item.path}
            {...({
              className: ({ isActive }: { isActive: boolean }) =>
                stylex.props(shellStyles.navButton, isActive && shellStyles.navButtonActive)
                  .className,
            })}
          >
            {item.label}
          </NavLink>
        ))}
      </nav>

      <main {...stylex.props(shellStyles.main)}>
        <AppRouter />
      </main>
    </div>
  );
}
