import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppStore, setToken } from '@hummingbird/shell';
import { TopologyView } from './TopologyView';

type TapHandler = (evt: { target: { id: () => string } }) => void;

const tapHandlers = new Map<string, TapHandler>();

const mockCyInstance = {
  on: vi.fn((event: string, selector: string, handler: TapHandler) => {
    tapHandlers.set(`${event}:${selector}`, handler);
  }),
  getElementById: vi.fn(() => ({ select: vi.fn() })),
  style: vi.fn(() => ({
    fromJson: vi.fn(() => ({
      update: vi.fn(),
    })),
  })),
  destroy: vi.fn(),
};

vi.mock('cytoscape', () => ({
  default: vi.fn(() => mockCyInstance),
}));

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const sampleTopology = {
  nodes: [
    {
      id: 'node-1',
      label: 'edge-node-01 <script>alert(1)</script>',
      entity_type: 'host',
      external_id: 'edge-node-01',
      severity: 'critical',
      incident_count: 2,
      attributes: {
        ip_address: '10.0.1.15',
        note: '<img src=x onerror=alert(1)>',
      },
    },
    {
      id: 'node-2',
      label: 'payments-db',
      entity_type: 'service',
      external_id: 'svc-payments-db',
      severity: 'ok',
      incident_count: 0,
    },
  ],
  edges: [
    {
      id: 'edge-1',
      source: 'node-1',
      target: 'node-2',
      relationship_type: 'depends_on',
      label: 'depends_on',
    },
  ],
  incidents: [
    {
      id: 'inc-1',
      title: 'CPU saturation',
      severity: 'critical',
      status: 'open',
      root_cause_entity_id: 'node-1',
      alert_count: 14,
    },
  ],
};

const sampleCmdbDiff = {
  monitored_missing_from_cmdb: [
    {
      id: 'host-untracked-1',
      name: 'ephemeral-worker-09',
      entity_type: 'host',
      external_id: 'ephemeral-worker-09',
      ip_address: '10.0.2.44',
    },
  ],
  cmdb_unmonitored: [
    {
      id: 'ci-unmonitored-1',
      name: 'legacy-billing-01',
      entity_type: 'cmdb_ci',
      cmdb_sys_id: 'sn-ci-9981',
      cmdb_class: 'cmdb_ci_linux_server',
      fqdn: 'legacy-billing-01.corp.local',
    },
  ],
  matched_count: 12,
};

beforeEach(() => {
  vi.clearAllMocks();
  tapHandlers.clear();
  window.location.hash = '#/topology';
});

describe('@hummingbird/mfe-topology', () => {
  it('shows Skeleton while loading, fetches with Bearer auth, and calls cy.destroy() on unmount', async () => {
    let resolveTopo!: (res: Response) => void;
    let resolveDiff!: (res: Response) => void;

    const fetchMock = vi.fn((input: RequestInfo | URL, _init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/v1/topology') {
        return new Promise<Response>((resolve) => {
          resolveTopo = resolve;
        });
      }
      if (url === '/api/v1/topology/cmdb-diff') {
        return new Promise<Response>((resolve) => {
          resolveDiff = resolve;
        });
      }
      return Promise.resolve(jsonResponse({}, 404));
    });
    vi.stubGlobal('fetch', fetchMock);

    const store = createAppStore();
    store.dispatch(setToken('hb_test_token_123'));

    const { unmount } = render(
      <Provider store={store}>
        <TopologyView />
      </Provider>,
    );

    expect(await screen.findByTestId('chart-skeleton')).toBeInTheDocument();

    await act(async () => {
      resolveTopo(jsonResponse(sampleTopology));
      resolveDiff(jsonResponse(sampleCmdbDiff));
    });

    await waitFor(() => {
      expect(screen.getByTestId('topology-graph')).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstCallHeaders = fetchMock.mock.calls[0]?.[1]?.headers as Headers;
    expect(firstCallHeaders.get('Authorization')).toBe('Bearer hb_test_token_123');

    unmount();
    expect(mockCyInstance.destroy).toHaveBeenCalledTimes(1);
  });

  it('opens XSS-safe inspector drawer on node tap and dispatches navigateToHost', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/api/v1/topology') {
          return jsonResponse(sampleTopology);
        }
        if (url === '/api/v1/topology/cmdb-diff') {
          return jsonResponse(sampleCmdbDiff);
        }
        return jsonResponse({}, 404);
      }),
    );

    const store = createAppStore();
    render(
      <Provider store={store}>
        <TopologyView />
      </Provider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('topology-graph')).toBeInTheDocument();
    });

    const nodeTap = tapHandlers.get('tap:node');
    expect(nodeTap).toBeDefined();

    act(() => {
      nodeTap?.({ target: { id: () => 'node-1' } });
    });

    const inspector = await screen.findByTestId('topology-inspector');
    expect(inspector).toBeInTheDocument();
    expect(screen.getByText('edge-node-01 <script>alert(1)</script>')).toBeInTheDocument();
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
    expect(inspector.querySelector('script')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'View Host Metrics' }));
    expect(store.getState().uiShell.route).toBe('metrics');
    expect(store.getState().uiShell.selectedHostId).toBe('edge-node-01');
  });

  it('switches to CMDB Accuracy Diff tab and displays both diff lists', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/api/v1/topology') {
          return jsonResponse(sampleTopology);
        }
        if (url === '/api/v1/topology/cmdb-diff') {
          return jsonResponse(sampleCmdbDiff);
        }
        return jsonResponse({}, 404);
      }),
    );

    const store = createAppStore();
    render(
      <Provider store={store}>
        <TopologyView />
      </Provider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('topology-graph')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: 'CMDB Accuracy Diff' }));

    expect(await screen.findByTestId('cmdb-diff-tab')).toBeInTheDocument();
    expect(screen.getByText('Monitored hosts missing from CMDB')).toBeInTheDocument();
    expect(screen.getByText('CMDB CIs unmonitored')).toBeInTheDocument();
    expect(screen.getByText('ephemeral-worker-09')).toBeInTheDocument();
    expect(screen.getByText('legacy-billing-01')).toBeInTheDocument();
  });

  it('defaults to 2D Cytoscape (Default) without mounting 3D Service Twin', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/api/v1/topology') {
          return jsonResponse(sampleTopology);
        }
        if (url === '/api/v1/topology/cmdb-diff') {
          return jsonResponse(sampleCmdbDiff);
        }
        return jsonResponse({}, 404);
      }),
    );

    const store = createAppStore();
    render(
      <Provider store={store}>
        <TopologyView />
      </Provider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('topology-graph')).toBeInTheDocument();
    });

    const btn2d = screen.getByRole('button', { name: '2D Cytoscape (Default)' });
    const btn3d = screen.getByRole('button', { name: '3D Service Twin' });
    expect(btn2d).toHaveAttribute('aria-pressed', 'true');
    expect(btn3d).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByLabelText('Graph layout')).toBeInTheDocument();
    expect(screen.queryByTestId('topology-3d-fallback')).not.toBeInTheDocument();
  });

  it('toggles to 3D Service Twin with WebGL 2D fallback and shares selection across modes', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/api/v1/topology') {
          return jsonResponse(sampleTopology);
        }
        if (url === '/api/v1/topology/cmdb-diff') {
          return jsonResponse(sampleCmdbDiff);
        }
        return jsonResponse({}, 404);
      }),
    );

    const store = createAppStore();
    render(
      <Provider store={store}>
        <TopologyView />
      </Provider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('topology-graph')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '3D Service Twin' }));

    expect(
      await screen.findByTestId('topology-3d-fallback', {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('2D Fallback · WebGL unavailable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '3D Service Twin' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.queryByLabelText('Graph layout')).not.toBeInTheDocument();

    const node1Btn = screen.getByRole('button', { name: /edge-node-01 <script>alert\(1\)<\/script>/i });
    fireEvent.click(node1Btn);

    const inspector = await screen.findByTestId('topology-inspector');
    expect(inspector).toBeInTheDocument();
    expect(screen.getByText(/1 blast-radius neighbors/i)).toBeInTheDocument();

    const node2Btn = screen.getByRole('button', { name: /payments-db/i });
    expect(node2Btn).toHaveAttribute('data-blast-neighbor', 'true');

    fireEvent.click(screen.getByRole('button', { name: '2D Cytoscape (Default)' }));
    await waitFor(() => {
      expect(screen.getByTestId('topology-graph')).toBeInTheDocument();
    });
    expect(screen.getByTestId('topology-inspector')).toBeInTheDocument();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });
});
