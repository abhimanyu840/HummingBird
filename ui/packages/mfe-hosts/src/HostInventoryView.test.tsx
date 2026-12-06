import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppStore, setDataMode } from '@hummingbird/shell';
import { HostInventoryView } from './HostInventoryView';

describe('HostInventoryView VirtualTable (10k+ demo hosts), Drawer & Demo/Live parity', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('generates 10,000 deterministic hosts in demo mode with O(viewport) DOM nodes and filters by host ID', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const store = createAppStore();
    store.dispatch(setDataMode('demo'));

    render(
      <Provider store={store}>
        <MemoryRouter>
          <HostInventoryView />
        </MemoryRouter>
      </Provider>,
    );

    expect(screen.getByRole('region', { name: 'Discovered hosts' })).toBeInTheDocument();
    const grid = screen.getByRole('grid');
    expect(grid).toHaveAttribute('aria-rowcount', '10000');

    const rows = grid.querySelectorAll('tbody tr');
    expect(rows.length).toBeLessThan(50);
    expect(screen.getByText('prod-core-00001')).toBeInTheDocument();

    // Filter down to a high-index host
    const filterInput = screen.getByLabelText('Filter hosts');
    fireEvent.change(filterInput, { target: { value: 'prod-core-09999' } });

    expect(grid).toHaveAttribute('aria-rowcount', '1');
    expect(screen.getByText('prod-core-09999')).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('opens native Drawer when a host row is activated and provides metrics/logs drill buttons', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const store = createAppStore();
    store.dispatch(setDataMode('demo'));

    render(
      <Provider store={store}>
        <MemoryRouter>
          <HostInventoryView />
        </MemoryRouter>
      </Provider>,
    );

    const firstRow = screen.getByText('prod-core-00001').closest('tr');
    expect(firstRow).not.toBeNull();
    fireEvent.click(firstRow!);

    const dialog = document.querySelector('dialog') as HTMLDialogElement;
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAttribute('open');
    expect(dialog).toHaveAttribute('closedby', 'any');
    expect(screen.getByRole('button', { name: 'Open Metrics' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open Logs' })).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('triggers /api/v1/hosts fetch immediately when switching from demo to live mode', async () => {
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          hosts: [
            {
              host_id: 'live-edge-01',
              last_seen: '2026-12-06T00:00:00Z',
              series_count: 1200,
              metrics_per_sec: 48.5,
              source: 'agent',
              status: 'online',
              os: 'Linux 6.8',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', mockFetch);

    const store = createAppStore();
    store.dispatch(setDataMode('demo'));

    render(
      <Provider store={store}>
        <MemoryRouter>
          <HostInventoryView />
        </MemoryRouter>
      </Provider>,
    );

    expect(mockFetch).not.toHaveBeenCalled();

    await act(async () => {
      store.dispatch(setDataMode('live'));
    });

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(1);
      const url = String((mockFetch.mock.calls[0] as unknown[])[0]);
      expect(url).toContain('/api/v1/hosts');
    });

    await waitFor(() => {
      expect(screen.getByText('live-edge-01')).toBeInTheDocument();
    });
  });
});
