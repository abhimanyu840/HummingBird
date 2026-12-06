import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppStore, setDataMode, setToken, type OverviewResponse } from '@hummingbird/shell';
import { OverviewView } from './OverviewView';

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const sampleLiveOverview: OverviewResponse = {
  tenant_id: 'emea-core',
  active_hosts: 640,
  online_hosts: 635,
  stale_hosts: 3,
  offline_hosts: 2,
  agent_hosts: 480,
  agentless_hosts: 160,
  metrics_per_sec: 22500,
  open_incidents: 2,
  firing_rules: 5,
  alerts_total: 41,
  noise_reduction_ratio: 0.91,
  data_sources: [
    {
      id: 'ds-1',
      kind: 'clickhouse',
      name: 'ClickHouse Primary',
      status: 'healthy',
      latency_ms: 3.4,
      last_checked_at: '2026-12-06T07:00:00Z',
    },
  ],
  connectors: [
    {
      id: 'conn-1',
      kind: 'servicenow',
      name: 'ServiceNow <script>alert(1)</script>',
      enabled: true,
      status: 'healthy',
      last_sync_at: '2026-12-06T07:00:00Z',
    },
  ],
  ai_engine: {
    provider: 'ollama-local',
    model_name: 'llama3.1:8b',
    pii_masking_enabled: true,
    rag_enabled: true,
    status: 'healthy',
  },
  agent_footprint: {
    max_binary_mb: 2.75,
    max_rss_mb: 7.36,
    enrolled_agents: 480,
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  window.location.hash = '#/overview';
});

describe('OverviewView', () => {
  it('calls GET /api/v1/overview with Bearer auth, renders skeleton first, then executive KPIs and subsystem panels', async () => {
    let resolveFetch!: (res: Response) => void;
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const store = createAppStore();
    store.dispatch(setToken('test-bearer-token'));
    store.dispatch(setDataMode('live'));

    render(
      <Provider store={store}>
        <OverviewView />
      </Provider>,
    );

    expect(screen.getByRole('status', { name: /Loading home overview/i })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/overview');
    expect(init.method).toBe('GET');
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer test-bearer-token');

    await act(async () => {
      resolveFetch(jsonResponse(sampleLiveOverview));
    });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument();
    });

    expect(screen.getByText('Active Hosts')).toBeInTheDocument();
    expect(screen.getByText('640')).toBeInTheDocument();
    expect(screen.getByText('Ingestion Rate')).toBeInTheDocument();
    expect(screen.getByText('22,500')).toBeInTheDocument();
    expect(screen.getByText('Open Incidents')).toBeInTheDocument();
    expect(screen.getByText('Noise Reduction')).toBeInTheDocument();
    expect(screen.getByText('91%')).toBeInTheDocument();
    expect(screen.getByText('ClickHouse Primary')).toBeInTheDocument();
    expect(screen.getByText('ServiceNow <script>alert(1)</script>')).toBeInTheDocument();
    expect(screen.queryByText(/All systems operational/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/10,000\+/)).not.toBeInTheDocument();
  });

  it('renders deterministic Pitch Demo KPIs and clusters in demo mode with zero fetch calls', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const store = createAppStore();
    store.dispatch(setDataMode('demo'));

    render(
      <Provider store={store}>
        <OverviewView />
      </Provider>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument();
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText('Pitch Demo')).toBeInTheDocument();
    expect(screen.getByText('1,248')).toBeInTheDocument();
    expect(screen.getByText('48,620')).toBeInTheDocument();
    expect(screen.getByText('94%')).toBeInTheDocument();
    expect(await screen.findByText('prod-us-east-01', {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it('gracefully falls back to 2D Canvas/Summary in jsdom without console.error', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = createAppStore();
    store.dispatch(setDataMode('demo'));

    render(
      <Provider store={store}>
        <OverviewView />
      </Provider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('fleet-twin-2d-fallback')).toBeInTheDocument();
    });

    expect(screen.getByText('2D Fallback · WebGL unavailable')).toBeInTheDocument();
    expect(screen.getByText('core-payments-02')).toBeInTheDocument();
    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it('opens the XSS-safe Drawer inspector when a cluster tile is clicked', async () => {
    const store = createAppStore();
    store.dispatch(setDataMode('demo'));

    render(
      <Provider store={store}>
        <OverviewView />
      </Provider>,
    );

    const clusterButton = await screen.findByRole('button', { name: /prod-us-east-01/i });
    fireEvent.click(clusterButton);

    await waitFor(() => {
      expect(screen.getByText('Region: us-east-1')).toBeInTheDocument();
    });

    expect(screen.getByText('14,200')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View Servers & Devices' })).toBeInTheDocument();
  });

  it('dispatches setWallboardActive(true) when Wallboard is clicked', async () => {
    const store = createAppStore();
    store.dispatch(setDataMode('demo'));

    render(
      <Provider store={store}>
        <OverviewView />
      </Provider>,
    );

    const launchBtn = await screen.findByRole('button', { name: 'Wallboard' });
    fireEvent.click(launchBtn);

    expect(store.getState().uiShell.wallboardActive).toBe(true);
  });
});
