import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppStore, setDataMode } from '@hummingbird/shell';
import { AllowPrivateField } from './components/AllowPrivateField';
import { SecretRefField } from './components/SecretRefField';
import { ConnectionsHubView } from './ConnectionsHubView';
import { setConnectors, setSources } from './connectionsSlice';
import { AiEngineTab } from './tabs/AiEngineTab';
import { ConnectorsTab } from './tabs/ConnectorsTab';
import { DatabasesTab } from './tabs/DatabasesTab';
import { useState } from 'react';

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function SecretRefHarness({ initial = '' }: { initial?: string }) {
  const [val, setVal] = useState(initial);
  return <SecretRefField value={val} onChange={setVal} />;
}

function AllowPrivateHarness({ initial = false }: { initial?: boolean }) {
  const [checked, setChecked] = useState(initial);
  return <AllowPrivateField checked={checked} onChange={setChecked} />;
}

describe('Phase 10 Wave 2 — Connections Hub Components & Lifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('SecretRefField switches pointer modes and validates inline, while AllowPrivateField defaults unchecked with metadata notice', () => {
    render(
      <div>
        <SecretRefHarness />
        <AllowPrivateHarness />
      </div>,
    );

    const modeSelect = screen.getByLabelText('Secret Pointer Type');
    expect(screen.queryByLabelText('Secret Ref')).not.toBeInTheDocument();

    fireEvent.change(modeSelect, { target: { value: 'vault' } });
    const refInput = screen.getByLabelText('Secret Ref');
    expect(refInput).toHaveAttribute('placeholder', 'prod/clickhouse-token');

    fireEvent.change(refInput, { target: { value: '../escape' } });
    expect(
      screen.getByText('Vault secret_ref contains invalid or traversal path segment'),
    ).toBeInTheDocument();

    fireEvent.change(modeSelect, { target: { value: 'env' } });
    expect(screen.getByLabelText('Secret Ref')).toHaveAttribute(
      'placeholder',
      'env:HUMMINGBIRD_API_TOKEN',
    );
    fireEvent.change(screen.getByLabelText('Secret Ref'), {
      target: { value: 'Bearer raw-secret' },
    });
    expect(
      screen.getByText(/secret_ref must/i),
    ).toBeInTheDocument();

    const allowPrivateCheckbox = screen.getByLabelText(
      'Allow private/RFC1918 network targets',
    ) as HTMLInputElement;
    expect(allowPrivateCheckbox.checked).toBe(false);
    expect(screen.getByText(/169\.254\.0\.0\/16/)).toBeInTheDocument();
    expect(screen.getByText(/fd00:ec2::254/)).toBeInTheDocument();
    expect(screen.getByText(/0\.0\.0\.0\/8/)).toBeInTheDocument();
  });

  it('DatabasesTab & ConnectorsTab mount native Drawer, block invalid URL/secret client-side, run Test/Sync, and render 403/422 errors', async () => {
    const store = createAppStore();
    store.dispatch(setDataMode('live'));
    store.dispatch(
      setSources([
        {
          id: 'src-1',
          tenant_id: 'default',
          kind: 'clickhouse',
          name: 'Primary CH',
          endpoint_url: 'https://ch.corp.internal:8443',
          secret_ref: 'prod/ch',
          has_secret: true,
          tls_mode: 'verify-full',
          allow_private: false,
          last_status: 'unconfigured',
          last_latency_ms: null,
          last_checked_at: null,
        },
      ]),
    );
    store.dispatch(
      setConnectors([
        {
          id: 'conn-1',
          tenant_id: 'default',
          kind: 'servicenow',
          name: 'ServiceNow Prod',
          base_url: 'https://snow.corp.internal',
          secret_ref: '',
          has_secret: false,
          allow_private: false,
          enabled: true,
          last_sync_at: null,
          last_status: 'unconfigured',
        },
      ]),
    );

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/v1/connections/sources/src-1/test' && init?.method === 'POST') {
        return jsonResponse({ status: 'healthy', latency_ms: 5.1, checked_at: '2026-12-06T01:00:00Z' });
      }
      if (url === '/api/v1/connections/sources' && init?.method === 'POST') {
        return jsonResponse(
          { detail: [{ loc: ['body', 'endpoint_url'], msg: 'SSRF blocked' }] },
          422,
        );
      }
      if (url === '/api/v1/connections/connectors/conn-1/sync' && init?.method === 'POST') {
        return jsonResponse({ status: 'healthy', synced_at: '2026-12-06T01:02:00Z' });
      }
      if (url === '/api/v1/connections/connectors' && init?.method === 'POST') {
        return jsonResponse({ detail: 'Forbidden for viewer role' }, 403);
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    const onNotify = vi.fn();
    render(
      <Provider store={store}>
        <DatabasesTab onNotify={onNotify} />
        <ConnectorsTab onNotify={onNotify} />
      </Provider>,
    );

    expect(screen.getByText('Secret Ref Set')).toBeInTheDocument();
    expect(screen.getByText('No Secret')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Test' }));
    expect(await screen.findByText('5.1 ms')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sync Now' }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/connections/connectors/conn-1/sync',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    // Open Add Data Source Drawer (<dialog closedby="any">)
    fireEvent.click(screen.getByRole('button', { name: 'Add Data Source' }));
    const dialogs = document.querySelectorAll('dialog[closedby="any"]');
    expect(dialogs.length).toBeGreaterThanOrEqual(1);

    fireEvent.change(screen.getByLabelText('Data Source Name'), {
      target: { value: 'Bad Source' },
    });
    fireEvent.change(screen.getByLabelText('Data Source Endpoint URL'), {
      target: { value: 'https://user:pass@ch.corp.internal:8443' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Data Source' }));
    expect(
      screen.getByText(/URL must not contain embedded user:pass@ credentials/),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/v1/connections/sources',
      expect.anything(),
    );

    // Fix URL to valid and observe 422 Pydantic array error
    fireEvent.change(screen.getByLabelText('Data Source Endpoint URL'), {
      target: { value: 'https://ch-new.corp.internal:8443' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Data Source' }));
    expect(await screen.findByText(/HTTP 422: body\.endpoint_url: SSRF blocked/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    // Open Add Connector Drawer and observe 403 error
    fireEvent.click(screen.getByRole('button', { name: 'Add Connector' }));
    fireEvent.change(screen.getByLabelText('Connector Name'), {
      target: { value: 'Dynatrace Prod' },
    });
    fireEvent.change(screen.getByLabelText('Connector Base URL'), {
      target: { value: 'https://dt.corp.internal' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Connector' }));
    expect(await screen.findByText(/HTTP 403: Forbidden for viewer role/)).toBeInTheDocument();
  });

  it('AiEngineTab defaults allow_private to false and submits PUT /api/v1/connections/ai-engine', async () => {
    const store = createAppStore();
    store.dispatch(setDataMode('live'));

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === '/api/v1/connections/ai-engine' && init?.method === 'PUT') {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        return jsonResponse({
          ...body,
          has_secret: Boolean(body.secret_ref),
          updated_at: '2026-12-06T01:05:00Z',
        });
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    const onNotify = vi.fn();
    render(
      <Provider store={store}>
        <AiEngineTab onNotify={onNotify} />
      </Provider>,
    );

    const allowPrivateCheckbox = screen.getByLabelText(
      'Allow private/RFC1918 network targets',
    ) as HTMLInputElement;
    expect(allowPrivateCheckbox.checked).toBe(false);

    fireEvent.change(screen.getByLabelText('AI Provider'), { target: { value: 'vllm' } });
    fireEvent.change(screen.getByLabelText('AI Endpoint URL'), {
      target: { value: 'https://vllm.airgap.internal:8000/v1' },
    });
    fireEvent.change(screen.getByLabelText('Model Name'), {
      target: { value: 'Qwen2.5-7B-Instruct' },
    });
    fireEvent.change(screen.getByLabelText('Secret Pointer Type'), {
      target: { value: 'vault' },
    });
    fireEvent.change(screen.getByLabelText('Secret Ref'), {
      target: { value: 'prod/vllm-key' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save AI Engine Config' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/connections/ai-engine',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({
            provider: 'vllm',
            endpoint_url: 'https://vllm.airgap.internal:8000/v1',
            model_name: 'Qwen2.5-7B-Instruct',
            secret_ref: 'prod/vllm-key',
            allow_private: false,
            pii_masking_enabled: true,
            rag_enabled: true,
          }),
        }),
      );
    });
    expect(onNotify).toHaveBeenCalledWith(
      expect.objectContaining({ tone: 'ok' }),
    );
  });

  it('ConnectionsHubView renders Pitch Demo Mode with zero fetches and resets/re-fetches on demo -> live transition', async () => {
    const store = createAppStore();
    store.dispatch(setDataMode('demo'));

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/v1/connections/sources') {
        return jsonResponse({
          sources: [
            {
              id: 'live-src-1',
              tenant_id: 'default',
              kind: 'postgres',
              name: 'Live Production Postgres',
              endpoint_url: 'postgresql://pg.live.internal:5432/hb',
              secret_ref: 'prod/pg',
              has_secret: true,
              tls_mode: 'verify-full',
              allow_private: false,
              last_status: 'healthy',
              last_latency_ms: 2.1,
              last_checked_at: null,
            },
          ],
        });
      }
      if (url === '/api/v1/connections/connectors') return jsonResponse({ connectors: [] });
      if (url === '/api/v1/telemetry/profiles') return jsonResponse({ profiles: [] });
      if (url === '/api/v1/telemetry/targets') return jsonResponse({ targets: [] });
      if (url === '/api/v1/telemetry/json-endpoints') return jsonResponse({ endpoints: [] });
      if (url === '/api/v1/connections/agents/enrollment-tokens') return jsonResponse({ tokens: [] });
      if (url === '/api/v1/connections/agents') return jsonResponse({ agents: [] });
      if (url === '/api/v1/connections/ai-engine') {
        return jsonResponse({
          provider: 'template',
          endpoint_url: '',
          model_name: '',
          secret_ref: '',
          has_secret: false,
          pii_masking_enabled: true,
          rag_enabled: true,
        });
      }
      if (url === '/api/v1/overview') {
        return jsonResponse({
          agent_footprint: { max_binary_mb: 2.75, max_rss_mb: 7.36, enrolled_agents: 0 },
        });
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <Provider store={store}>
        <ConnectionsHubView />
      </Provider>,
    );

    expect(
      screen.getByText('Pitch Demo Mode — simulated local state'),
    ).toBeInTheDocument();
    expect(screen.getByText('ClickHouse Primary TSDB')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    // Toggle demo -> live
    act(() => {
      store.dispatch(setDataMode('live'));
    });

    expect(
      screen.queryByText('Pitch Demo Mode — simulated local state'),
    ).not.toBeInTheDocument();
    expect(await screen.findByText('Live Production Postgres')).toBeInTheDocument();
    expect(screen.queryByText('ClickHouse Primary TSDB')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalled();
  });
});
