import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from './layout/AppShell';
import { createAppStore } from './store/store';
import {
  MAX_CHART_POINTS,
  type MetricPoint,
  type StreamStatus,
} from '@hummingbird/mfe-metrics';
import * as metricsApi from '@hummingbird/mfe-metrics';

const mockChartInstance = {
  setOption: vi.fn(),
  resize: vi.fn(),
  dispose: vi.fn(),
};

vi.mock('echarts', () => ({
  init: vi.fn(() => mockChartInstance),
  graphic: {
    LinearGradient: vi.fn(),
  },
}));

vi.mock('@microsoft/fetch-event-source', () => ({
  fetchEventSource: vi.fn(async () => undefined),
}));

const mockCyInstance = {
  on: vi.fn(),
  getElementById: vi.fn(() => ({ select: vi.fn() })),
  style: vi.fn(() => ({
    fromJson: vi.fn(() => ({ update: vi.fn() })),
  })),
  destroy: vi.fn(),
};

vi.mock('cytoscape', () => ({
  default: vi.fn(() => mockCyInstance),
}));

class MockResizeObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderShell() {
  const testStore = createAppStore();
  return render(
    <Provider store={testStore}>
      <AppShell />
    </Provider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.location.hash = '#/metrics';
  globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('/api/v1/metrics/query')) {
        return jsonResponse({
          points: [
            {
              timestamp: '2026-12-05T08:00:00Z',
              value: 42.5,
              host_id: 'dev-host-01',
              metric_name: 'system.cpu.utilization',
              unit: '%',
            },
          ],
        });
      }
      if (url.startsWith('/api/v1/hosts')) {
        return jsonResponse({
          hosts: [
            {
              host_id: 'edge-node-02',
              last_seen: '2026-12-05T10:00:00Z',
              metric_count: 420,
              status: 'online',
            },
          ],
        });
      }
      if (url.startsWith('/api/v1/logs/query')) {
        return jsonResponse({
          logs: [
            {
              timestamp: '2026-12-05T10:01:00Z',
              host_id: 'edge-node-02',
              severity: 'ERROR',
              body: '<script>alert(1)</script> disk full',
            },
          ],
        });
      }
      if (url.startsWith('/api/v1/alerts/rules')) {
        return jsonResponse({
          rules: [
            {
              id: 'rule-1',
              name: 'High CPU',
              metric_name: 'system.cpu.utilization',
              aggregation: 'avg',
              operator: '>',
              threshold: 85,
              window_seconds: 300,
              severity: 'critical',
              enabled: true,
            },
          ],
        });
      }
      if (url.startsWith('/api/v1/incidents')) {
        return jsonResponse({
          incidents: [
            {
              id: 'inc-1',
              title: 'CPU saturation on edge-node-02',
              severity: 'critical',
              status: 'open',
              host_id: 'edge-node-02',
              created_at: '2026-12-05T10:02:00Z',
            },
          ],
        });
      }
      if (url === '/api/v1/topology') {
        return jsonResponse({
          nodes: [
            {
              id: 'topo-node-1',
              label: 'edge-node-02',
              entity_type: 'host',
              external_id: 'edge-node-02',
              severity: 'critical',
              incident_count: 1,
            },
          ],
          edges: [],
          incidents: [],
        });
      }
      if (url === '/api/v1/topology/cmdb-diff') {
        return jsonResponse({
          monitored_missing_from_cmdb: [],
          cmdb_unmonitored: [],
          matched_count: 1,
        });
      }
      return jsonResponse({}, 404);
    }),
  );
});

describe('Hummingbird MFE Console', () => {
  it('toggles Dark / Light / System theme and persists to localStorage', async () => {
    renderShell();
    const shell = screen.getByTestId('app-shell');
    expect(shell).toHaveAttribute('data-theme', 'dark');

    fireEvent.click(screen.getByRole('button', { name: 'Light' }));
    expect(shell).toHaveAttribute('data-theme', 'light');
    expect(window.localStorage.getItem('hummingbird.themeMode')).toBe('light');

    fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
    expect(shell).toHaveAttribute('data-theme', 'dark');
    expect(window.localStorage.getItem('hummingbird.themeMode')).toBe('dark');

    await waitFor(() => {
      expect(screen.getByTestId('metric-chart')).toBeInTheDocument();
    });
  });

  it('shows ChartSkeleton while loading and caps SSE points at MAX_CHART_POINTS', async () => {
    let resolveFetch!: (res: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolveFetch = resolve;
          }),
      ),
    );

    const streamSpy = vi
      .spyOn(metricsApi, 'streamMetrics')
      .mockImplementation(async () => undefined);

    renderShell();
    expect(await screen.findByTestId('chart-skeleton')).toBeInTheDocument();

    const initialPoints: MetricPoint[] = Array.from({ length: MAX_CHART_POINTS }, (_, idx) => ({
      timestamp: new Date(1700000000000 + idx * 1000).toISOString(),
      value: idx % 100,
      host_id: 'dev-host-01',
      metric_name: 'system.cpu.utilization',
      unit: '%',
    }));

    await act(async () => {
      resolveFetch(jsonResponse({ points: initialPoints }));
    });

    await waitFor(() => {
      expect(screen.getByTestId('metric-chart')).toBeInTheDocument();
    });
    expect(screen.getByText(`${MAX_CHART_POINTS} samples`)).toBeInTheDocument();
    streamSpy.mockRestore();

    // Verify slice cap on additional sample
    const store = createAppStore();
    store.dispatch(metricsApi.setBackfill(initialPoints));
    store.dispatch(
      metricsApi.appendSample({
        timestamp: new Date(1700000000000 + (MAX_CHART_POINTS + 1) * 1000).toISOString(),
        value: 88.8,
        host_id: 'dev-host-01',
        metric_name: 'system.cpu.utilization',
        unit: '%',
      }),
    );
    store.dispatch(metricsApi.setStreamStatus('live' satisfies StreamStatus));
    expect(store.getState().metrics?.points.length).toBe(MAX_CHART_POINTS);
  });

  it('navigates lazily to Host Inventory, Log Explorer (XSS-safe), Alert Rules, and Incidents', async () => {
    renderShell();

    // Hosts MFE
    fireEvent.click(screen.getByRole('button', { name: 'Host Inventory' }));
    expect(await screen.findByText('edge-node-02')).toBeInTheDocument();

    // Drill down to Logs MFE
    fireEvent.click(screen.getByRole('button', { name: 'Logs' }));
    expect(await screen.findByText('<script>alert(1)</script> disk full')).toBeInTheDocument();

    // Alert Rules MFE
    fireEvent.click(screen.getByRole('button', { name: 'Alert Rules' }));
    expect(await screen.findByText('High CPU')).toBeInTheDocument();

    // Incidents MFE
    fireEvent.click(screen.getByRole('button', { name: 'Incidents' }));
    expect(await screen.findByText('CPU saturation on edge-node-02')).toBeInTheDocument();

    // Topology MFE
    fireEvent.click(screen.getByRole('button', { name: 'Topology' }));
    expect(await screen.findByText('Unified Topology & CMDB')).toBeInTheDocument();
    expect(await screen.findByTestId('topology-graph')).toBeInTheDocument();
  });
});
