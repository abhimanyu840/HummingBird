import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Provider } from 'react-redux';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppStore, setDataMode } from '@hummingbird/shell';
import { IncidentListView } from './IncidentListView';

describe('IncidentListView & AiEvidenceDrawer native <dialog> Drawer & Demo/Live parity', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders deterministic incidents with KpiSparkCard strip and StatusPill in demo mode with zero network calls', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const store = createAppStore();
    store.dispatch(setDataMode('demo'));

    render(
      <Provider store={store}>
        <IncidentListView />
      </Provider>,
    );

    expect(screen.getByRole('region', { name: 'Open Incidents' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Critical' })).toBeInTheDocument();
    expect(screen.getByText(/Payment Gateway Latency Spike/)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('opens AiEvidenceDrawer inside native <dialog closedby="any"> Drawer with deterministic RCA evidence in demo mode', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const store = createAppStore();
    store.dispatch(setDataMode('demo'));

    render(
      <Provider store={store}>
        <IncidentListView />
      </Provider>,
    );

    const evidenceButtons = screen.getAllByRole('button', { name: 'AI Evidence' });
    fireEvent.click(evidenceButtons[0]);

    const dialog = document.querySelector('dialog') as HTMLDialogElement;
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAttribute('open');
    expect(dialog).toHaveAttribute('closedby', 'any');

    expect(screen.getByText('AI Root Cause Evidence')).toBeInTheDocument();
    expect(screen.getByText(/PII-Masked AI Explanation/)).toBeInTheDocument();
    expect(screen.getByText(/Ranked Root-Cause Candidates/)).toBeInTheDocument();
    expect(screen.getAllByText(/\[ev-topo-1\]/).length).toBeGreaterThan(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('triggers /api/v1/incidents fetch immediately when switching from demo to live mode', async () => {
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          incidents: [
            {
              id: 'inc-live-1',
              title: 'Live API Error Budget Burn',
              severity: 'critical',
              status: 'open',
              host_id: 'live-api-01',
              created_at: '2026-12-06T00:00:00Z',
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
        <IncidentListView />
      </Provider>,
    );

    expect(mockFetch).not.toHaveBeenCalled();

    await act(async () => {
      store.dispatch(setDataMode('live'));
    });

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(1);
      const url = String((mockFetch.mock.calls[0] as unknown[])[0]);
      expect(url).toContain('/api/v1/incidents');
    });

    await waitFor(() => {
      expect(screen.getByText('Live API Error Budget Burn')).toBeInTheDocument();
    });
  });
});
