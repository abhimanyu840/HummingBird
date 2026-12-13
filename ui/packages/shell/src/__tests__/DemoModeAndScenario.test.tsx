import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from '../layout/AppShell';
import { LoginPage } from '../layout/LoginPage';
import { createAppStore } from '../store/store';
import {
  enterEvaluationWorkspace,
  resetDemoWorkspace,
  setDataMode,
  setPresenterAudience,
  setPresenterMode,
  setScenarioPlaying,
  stepScenario,
} from '../store/uiShellSlice';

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

describe('Phase 40-01 Demo Mode, Scenario Engine & Evaluation Workspace', () => {
  it('defaults to live mode and advances/resets deterministic scenario state', () => {
    const store = createAppStore();
    expect(store.getState().uiShell.dataMode).toBe('live');
    expect(store.getState().uiShell.scenarioPlaying).toBe(false);
    expect(store.getState().uiShell.scenarioStep).toBe(0);
    expect(store.getState().uiShell.scenarioElapsedSec).toBe(0);
    expect(store.getState().uiShell.evalWorkspaceActive).toBe(false);
    expect(store.getState().uiShell.presenterMode).toBe(false);
    expect(store.getState().uiShell.presenterAudience).toBe('sre');

    store.dispatch(enterEvaluationWorkspace());
    expect(store.getState().uiShell.dataMode).toBe('demo');
    expect(store.getState().uiShell.evalWorkspaceActive).toBe(true);

    store.dispatch(setScenarioPlaying(true));
    expect(store.getState().uiShell.scenarioPlaying).toBe(true);

    store.dispatch(stepScenario(undefined));
    expect(store.getState().uiShell.scenarioStep).toBe(1);
    expect(store.getState().uiShell.scenarioElapsedSec).toBe(120);

    store.dispatch(stepScenario(5));
    expect(store.getState().uiShell.scenarioStep).toBe(5);
    expect(store.getState().uiShell.scenarioElapsedSec).toBe(600);
    expect(store.getState().uiShell.scenarioPlaying).toBe(false);

    store.dispatch(setPresenterMode(true));
    store.dispatch(setPresenterAudience('executive'));
    expect(store.getState().uiShell.presenterMode).toBe(true);
    expect(store.getState().uiShell.presenterAudience).toBe('executive');

    store.dispatch(resetDemoWorkspace());
    expect(store.getState().uiShell.scenarioStep).toBe(0);
    expect(store.getState().uiShell.scenarioElapsedSec).toBe(0);
    expect(store.getState().uiShell.scenarioPlaying).toBe(false);
  });

  it('renders permanent demo banner with Play/Pause/Step/Reset/Presenter/Exit controls', () => {
    const store = createAppStore();
    store.dispatch(setDataMode('demo'));

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/home']}>
          <AppShell />
        </MemoryRouter>
      </Provider>,
    );

    const banner = screen.getByTestId('demo-data-banner');
    expect(banner).toHaveTextContent('DEMO DATA, not your production environment');
    expect(screen.getByTestId('demo-scenario-step-label')).toHaveTextContent('Step 1/6');

    fireEvent.click(screen.getByTestId('demo-scenario-step-btn'));
    expect(store.getState().uiShell.scenarioStep).toBe(1);
    expect(screen.getByTestId('demo-scenario-step-label')).toHaveTextContent('Step 2/6');

    fireEvent.click(screen.getByTestId('demo-scenario-play-toggle'));
    expect(store.getState().uiShell.scenarioPlaying).toBe(true);

    fireEvent.click(screen.getByTestId('demo-presenter-toggle-btn'));
    expect(store.getState().uiShell.presenterMode).toBe(true);

    fireEvent.click(screen.getByTestId('demo-scenario-reset-btn'));
    expect(store.getState().uiShell.scenarioStep).toBe(0);
    expect(store.getState().uiShell.scenarioPlaying).toBe(false);

    fireEvent.click(screen.getByTestId('demo-exit-btn'));
    expect(store.getState().uiShell.dataMode).toBe('live');
    expect(screen.queryByTestId('demo-data-banner')).not.toBeInTheDocument();
  });

  it('enters isolated evaluation workspace from LoginPage Try with sample data CTA', () => {
    const store = createAppStore();

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<div data-testid="eval-home-landed">Home</div>} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    );

    const cta = screen.getByTestId('try-sample-data-btn');
    expect(cta).toHaveTextContent('Try with sample data');
    fireEvent.click(cta);

    expect(store.getState().uiShell.dataMode).toBe('demo');
    expect(store.getState().uiShell.evalWorkspaceActive).toBe(true);
    expect(screen.getByTestId('eval-home-landed')).toBeInTheDocument();
  });

  it('mounts PresenterOverlay in AppShell only when dataMode=demo and presenterMode=true', () => {
    const store = createAppStore();
    store.dispatch(setDataMode('demo'));

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/home']}>
          <AppShell />
        </MemoryRouter>
      </Provider>,
    );

    expect(screen.queryByTestId('presenter-overlay')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('demo-presenter-toggle-btn'));
    const overlay = screen.getByTestId('presenter-overlay');
    expect(overlay).toBeInTheDocument();
    expect(screen.getByTestId('presenter-step-title')).toHaveTextContent(
      '1. Baseline Fleet & Hybrid Ingestion',
    );

    fireEvent.click(screen.getByTestId('presenter-audience-security'));
    expect(store.getState().uiShell.presenterAudience).toBe('security');
    expect(screen.getByTestId('presenter-talking-points')).toHaveTextContent(
      'mTLS SPIFFE SAN gateway (:9443)',
    );

    fireEvent.click(screen.getByTestId('presenter-next-btn'));
    expect(store.getState().uiShell.scenarioStep).toBe(1);
    expect(screen.getByTestId('presenter-step-title')).toHaveTextContent(
      '2. Service Dependency Blast Radius',
    );

    fireEvent.click(screen.getByTestId('presenter-close-btn'));
    expect(store.getState().uiShell.presenterMode).toBe(false);
    expect(screen.queryByTestId('presenter-overlay')).not.toBeInTheDocument();
  });
});
