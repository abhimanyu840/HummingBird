import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from './layout/AppShell';
import { LoginPage } from './layout/LoginPage';
import { createAppStore } from './store/store';

vi.mock('echarts', () => ({
  init: vi.fn(() => ({ setOption: vi.fn(), resize: vi.fn(), dispose: vi.fn() })),
  graphic: { LinearGradient: vi.fn() },
}));

vi.mock('@microsoft/fetch-event-source', () => ({
  fetchEventSource: vi.fn(async () => undefined),
}));

vi.mock('cytoscape', () => ({
  default: vi.fn(() => ({
    on: vi.fn(),
    getElementById: vi.fn(() => ({ select: vi.fn() })),
    style: vi.fn(() => ({ fromJson: vi.fn(() => ({ update: vi.fn() })) })),
    destroy: vi.fn(),
  })),
}));

class MockResizeObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({}), { status: 200 })),
  );
});

describe('Phase 6 Shell, Theme, Admin Menu & Logo', () => {
  it('Local admin menu opens, shows Profile/Settings/Sign out, signs out, and closes', async () => {
    const store = createAppStore();
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/metrics']}>
          <AppShell />
        </MemoryRouter>
      </Provider>,
    );

    const trigger = screen.getByRole('button', { name: 'Workspace authentication menu' });
    fireEvent.click(trigger);

    expect(screen.getByRole('menuitem', { name: 'Profile' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Settings' })).toBeInTheDocument();
    const signOutItem = screen.getByRole('menuitem', { name: 'Sign out' });
    expect(signOutItem).toBeInTheDocument();

    fireEvent.click(signOutItem);
    expect(store.getState().auth.token).toBe('');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId('app-shell')).toBeInTheDocument();
    });
  });

  it('Theme toggle inside profile menu switches dark/light and persists choice', async () => {
    const store = createAppStore();
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/metrics']}>
          <AppShell />
        </MemoryRouter>
      </Provider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Workspace authentication menu' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Switch to light theme' }));
    expect(window.localStorage.getItem('hummingbird.themeMode')).toBe('light');

    await waitFor(() => {
      expect(screen.getByTestId('app-shell')).toHaveAttribute('data-theme', 'light');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Workspace authentication menu' }));
    expect(screen.getByRole('menuitem', { name: 'Switch to dark theme' })).toBeInTheDocument();
  });

  it('Sidebar omits Demos, highlights active route, and renders HummingbirdLogo in top area', async () => {
    const store = createAppStore();
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/metrics']}>
          <AppShell />
        </MemoryRouter>
      </Provider>,
    );

    const nav = screen.getByRole('navigation', { name: 'Primary sections' });
    expect(nav).not.toHaveTextContent('Demos');
    expect(screen.queryByText('TOKEN')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Metrics' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByTestId('hummingbird-logo').length).toBeGreaterThanOrEqual(1);

    await waitFor(() => {
      expect(screen.getByTestId('app-shell')).toBeInTheDocument();
    });
  });
});

describe('Phase 6 LoginPage', () => {
  it('renders fields, validates empty API token, submits, and works under reduced-motion', () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    const store = createAppStore();
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/login']}>
          <LoginPage />
        </MemoryRouter>
      </Provider>,
    );

    fireEvent.click(screen.getByRole('tab', { name: /API token/i }));
    const tokenInput = screen.getByLabelText(/Bearer token/i);
    fireEvent.change(tokenInput, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign in with API token/i }));

    expect(screen.getByRole('alert')).toBeInTheDocument();

    fireEvent.change(tokenInput, { target: { value: 'hb_valid_test_token_123' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign in with API token/i }));
    expect(store.getState().auth.token).toBe('hb_valid_test_token_123');
  });

  it('configures an LDAP server in UI and signs in via LDAP', () => {
    window.localStorage.removeItem('hummingbird.ldapServers');
    const store = createAppStore();
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/login']}>
          <LoginPage />
        </MemoryRouter>
      </Provider>,
    );

    fireEvent.click(screen.getByRole('tab', { name: 'LDAP' }));
    if (!screen.queryByLabelText('LDAP Server Name')) {
      fireEvent.click(screen.getByRole('button', { name: /Setup LDAP server/i }));
    }

    fireEvent.change(screen.getByLabelText('LDAP Server Name'), { target: { value: 'Corp AD' } });
    fireEvent.change(screen.getByLabelText('LDAP Host'), { target: { value: 'ldap.corp.local' } });
    fireEvent.change(screen.getByLabelText('LDAP Port'), { target: { value: '636' } });
    fireEvent.change(screen.getByLabelText('LDAP Base DN'), { target: { value: 'dc=corp,dc=local' } });
    fireEvent.click(screen.getByRole('button', { name: /Save LDAP Server/i }));

    expect(store.getState().uiShell.ldapServers.some((s) => s.name === 'Corp AD' && s.host === 'ldap.corp.local')).toBe(
      true,
    );
    expect(window.localStorage.getItem('hummingbird.ldapServers')).toContain('ldap.corp.local');

    fireEvent.change(screen.getByLabelText('LDAP Username'), { target: { value: 'jdoe' } });
    fireEvent.change(screen.getByLabelText('LDAP Password'), { target: { value: 'secret-pass' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign in with LDAP/i }));

    expect(store.getState().auth.authMethod).toBe('ldap');
    expect(store.getState().auth.userLabel).toContain('jdoe');
  });
});
