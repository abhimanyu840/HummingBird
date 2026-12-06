import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppStore, setDataMode } from '@hummingbird/shell';
import { AllowPrivateField } from './components/AllowPrivateField';
import { SecretRefField } from './components/SecretRefField';
import { ConnectionsHubView } from './ConnectionsHubView';
import { useState } from 'react';
import {
  setAgentFootprint,
  setConnectors,
  setEnrolledAgents,
  setEnrollmentTokens,
  setJsonEndpoints,
  setPollTargets,
  setProfiles,
  setSources,
} from './connectionsSlice';
import { AiEngineTab } from './tabs/AiEngineTab';
import { ConnectorsTab } from './tabs/ConnectorsTab';
import { DatabasesTab } from './tabs/DatabasesTab';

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

    fireEvent.click(modeSelect);
    fireEvent.click(screen.getByRole('option', { name: /Secret Store Key/i }));
    const refInput = screen.getByLabelText('Secret Ref');
    expect(refInput).toHaveAttribute('placeholder', 'prod/metrics-token');

    fireEvent.change(refInput, { target: { value: '../escape' } });
    expect(
      screen.getByText('Vault secret_ref contains invalid or traversal path segment'),
    ).toBeInTheDocument();

    fireEvent.click(modeSelect);
    fireEvent.click(screen.getByRole('option', { name: /Environment Variable/i }));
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

    fireEvent.click(screen.getByLabelText('AI Provider'));
    fireEvent.click(screen.getByRole('option', { name: /vLLM/i }));
    fireEvent.change(screen.getByLabelText('AI Endpoint URL'), {
      target: { value: 'https://vllm.airgap.internal:8000/v1' },
    });
    fireEvent.change(screen.getByLabelText('Model Name'), {
      target: { value: 'Qwen2.5-7B-Instruct' },
    });
    fireEvent.click(screen.getByLabelText('Secret Pointer Type'));
    fireEvent.click(screen.getByRole('option', { name: /Secret Store Key/i }));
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

describe('Phase 10 Wave 3 — Universal Telemetry Studio, Agent Onboarding (AGT-19), 5-Tab Wiring & XSS Safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it('UniversalTelemetryTab seeds 5 presets then re-fetches full profiles, toggles Raw JSON Rules, runs Dry-Run, opens Poll Target Drawer (allow_private=false), and copies /api/v1/ingest/json/{slug}', async () => {
    const store = createAppStore();
    store.dispatch(setDataMode('live'));
    const clipboardWrite = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText: clipboardWrite } });

    const fullPresetProfiles = [
      {
        id: 'prof-redfish',
        name: 'dmtf-redfish-volume-metrics',
        vendor_family: 'redfish',
        description: 'Redfish VolumeMetrics',
        auth_config: { type: 'basic' },
        pagination_config: { type: 'next_link', next_path: '@odata.nextLink', max_pages: 50 },
        mapping_rules: [
          {
            array_path: 'Members',
            metric_name: 'storage.volume.read_iops',
            unit: 'iops',
            kind: 'gauge',
            value_expr: 'ReadIOPS',
            timestamp_path: '',
            labels: { volume_id: 'Id', volume_name: 'Name' },
          },
        ],
        label_budget: { max_labels: 16, max_value_bytes: 128 },
      },
      {
        id: 'prof-hitachi',
        name: 'hitachi-ops-center-analyzer',
        vendor_family: 'hitachi_ops_center',
        description: 'Hitachi Ops Center',
        auth_config: { type: 'session_login' },
        pagination_config: { type: 'offset', max_pages: 50 },
        mapping_rules: [
          {
            array_path: 'data',
            metric_name: 'storage.hitachi.iops',
            unit: 'iops',
            kind: 'gauge',
            value_expr: 'iops',
            timestamp_path: 'timestamp',
            labels: { storage_serial: 'storageSerial' },
          },
        ],
        label_budget: { max_labels: 16, max_value_bytes: 128 },
      },
    ];

    let seeded = false;
    const callSequence: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      callSequence.push(`${method} ${url}`);

      if (url === '/api/v1/connections/sources') return jsonResponse({ sources: [] });
      if (url === '/api/v1/connections/connectors') return jsonResponse({ connectors: [] });
      if (url === '/api/v1/telemetry/profiles' && method === 'GET') {
        return jsonResponse({ profiles: seeded ? fullPresetProfiles : [] });
      }
      if (url === '/api/v1/telemetry/profiles/seed-presets' && method === 'POST') {
        seeded = true;
        // Summary rows omit mapping_rules/label_budget — UI must re-fetch GET /profiles
        return jsonResponse({
          seeded: 5,
          profiles: [{ id: 'prof-redfish', name: 'dmtf-redfish-volume-metrics', vendor_family: 'redfish' }],
        });
      }
      if (url === '/api/v1/telemetry/profiles/test' && method === 'POST') {
        return jsonResponse({
          samples: [
            {
              metric_name: 'storage.volume.read_iops',
              unit: 'iops',
              kind: 'gauge',
              value: 18420,
              timestamp: null,
              labels: { volume_id: 'vol-001', volume_name: 'fin-ledger-nvme-01' },
            },
          ],
          warnings: [],
        });
      }
      if (url === '/api/v1/telemetry/targets') return jsonResponse({ targets: [] });
      if (url === '/api/v1/telemetry/json-endpoints' && method === 'GET') {
        return jsonResponse({
          endpoints: [
            {
              id: 'ep-1',
              slug: 'payments-queue-depth',
              profile_id: 'prof-redfish',
              enabled: true,
            },
          ],
        });
      }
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
          agent_footprint: { max_binary_mb: 7.0, max_rss_mb: 10.0, enrolled_agents: 0 },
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

    fireEvent.click(await screen.findByRole('tab', { name: 'Universal Telemetry Studio' }));
    const seedBtn = await screen.findByRole('button', { name: 'Seed 5 Built-In Presets' });
    fireEvent.click(seedBtn);

    await waitFor(() => {
      const seedIdx = callSequence.indexOf('POST /api/v1/telemetry/profiles/seed-presets');
      expect(seedIdx).toBeGreaterThanOrEqual(0);
      expect(callSequence[seedIdx + 1]).toBe('GET /api/v1/telemetry/profiles');
    });

    await waitFor(() => {
      expect(screen.getByLabelText('Profile Name')).toHaveValue('dmtf-redfish-volume-metrics');
    });
    expect((screen.getByLabelText('Sample JSON Payload') as HTMLTextAreaElement).value).toContain(
      'fin-ledger-nvme-01',
    );
    expect(screen.getByText(/Label Budget: 2 \/ 16 labels · <= 128B per value/)).toBeInTheDocument();

    // Toggle to Raw JSON Rules and back
    fireEvent.click(screen.getByRole('button', { name: 'Raw JSON Rules' }));
    expect(screen.getByLabelText('Raw JSON Rules')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Rule Builder' }));

    // Run Dry-Run Test
    fireEvent.click(screen.getByRole('button', { name: 'Run Dry-Run Test' }));
    expect(await screen.findByText('storage.volume.read_iops')).toBeInTheDocument();
    expect(screen.getByText(/18420 iops/)).toBeInTheDocument();

    // Open Poll Target Drawer and verify allow_private defaults to false
    fireEvent.click(screen.getByRole('button', { name: 'Add Poll Target' }));
    const allowPrivateCheckbox = screen.getByLabelText(
      'Allow private/RFC1918 network targets',
    ) as HTMLInputElement;
    expect(allowPrivateCheckbox.checked).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    // Copy JSON Push URL and verify ToastRegion confirmation
    expect(screen.getByText('/api/v1/ingest/json/payments-queue-depth')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Copy URL' }));
    await waitFor(() => {
      expect(clipboardWrite).toHaveBeenCalledWith('/api/v1/ingest/json/payments-queue-depth');
    });
    expect(await screen.findByText('Ingest URL copied')).toBeInTheDocument();
  });

  it('AgentOnboardingTab (live & demo) renders KpiSparkCard strip, one-time reveal, OS tabs, clipboard Toast, active-only Revoke, and wipes token on Dismiss/tab-switch without localStorage persistence', async () => {
    const store = createAppStore();
    store.dispatch(setDataMode('live'));
    const clipboardWrite = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText: clipboardWrite } });

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url === '/api/v1/connections/sources') return jsonResponse({ sources: [] });
      if (url === '/api/v1/connections/connectors') return jsonResponse({ connectors: [] });
      if (url === '/api/v1/telemetry/profiles') return jsonResponse({ profiles: [] });
      if (url === '/api/v1/telemetry/targets') return jsonResponse({ targets: [] });
      if (url === '/api/v1/telemetry/json-endpoints') return jsonResponse({ endpoints: [] });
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
          agent_footprint: { max_binary_mb: 2.75, max_rss_mb: 7.36, enrolled_agents: 1 },
        });
      }
      if (url === '/api/v1/connections/agents') {
        return jsonResponse({
          agents: [
            {
              id: 'ag-1',
              host_id: 'prod-app-01',
              hostname: 'prod-app-01.internal',
              os_target: 'linux_amd64',
              agent_version: '2.2.0',
              status: 'online',
            },
          ],
        });
      }
      if (url === '/api/v1/connections/agents/enrollment-tokens' && method === 'GET') {
        return jsonResponse({
          tokens: [
            {
              id: 'tok-active-1',
              os_target: 'linux_amd64',
              created_at: '2026-12-06T00:00:00Z',
              expires_at: '2099-12-06T01:00:00Z',
              used_at: null,
              revoked_at: null,
              bound_host_id: null,
            },
            {
              id: 'tok-used-1',
              os_target: 'windows_amd64',
              created_at: '2026-12-05T00:00:00Z',
              expires_at: '2099-12-06T01:00:00Z',
              used_at: '2026-12-05T00:05:00Z',
              revoked_at: null,
              bound_host_id: 'win-01',
            },
          ],
        });
      }
      if (url === '/api/v1/connections/agents/enrollment-tokens' && method === 'POST') {
        return jsonResponse({
          id: 'tok-new-1',
          token_id: 'tok-new-1',
          token: 'hb_enroll_live_secret_9988',
          os_target: 'linux_amd64',
          ttl_seconds: 3600,
          created_at: '2026-12-06T01:00:00Z',
          expires_at: '2026-12-06T02:00:00Z',
          install_commands: {
            linux_amd64: 'curl -sSL https://gw/linux-amd64 | sh -s -- hb_enroll_live_secret_9988',
            linux_arm64: 'curl -sSL https://gw/linux-arm64 | sh -s -- hb_enroll_live_secret_9988',
            windows_amd64: 'irm https://gw/win.ps1 | iex; enroll hb_enroll_live_secret_9988',
          },
        });
      }
      if (url === '/api/v1/connections/agents/enrollment-tokens/tok-active-1' && method === 'DELETE') {
        return jsonResponse({ revoked: true, id: 'tok-active-1' });
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <Provider store={store}>
        <ConnectionsHubView />
      </Provider>,
    );

    fireEvent.click(await screen.findByRole('tab', { name: 'Agent Onboarding & Fleet' }));

    // 3 KpiSparkCard footprint tiles
    expect(await screen.findByText('Release Binary Budget')).toBeInTheDocument();
    expect(screen.getByText('2.8 MiB')).toBeInTheDocument();
    expect(screen.getByText('Idle RSS Budget')).toBeInTheDocument();
    expect(screen.getByText('Enrolled Agents')).toBeInTheDocument();

    // Only 1 active unused token has a Revoke button (tok-used-1 is Consumed)
    const revokeButtons = screen.getAllByRole('button', { name: 'Revoke' });
    expect(revokeButtons).toHaveLength(1);
    fireEvent.click(revokeButtons[0]);
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/connections/agents/enrollment-tokens/tok-active-1',
        expect.objectContaining({ method: 'DELETE' }),
      );
    });

    // Select 1h TTL preset (3600s) and generate live token
    fireEvent.click(screen.getByRole('button', { name: '1h' }));
    fireEvent.click(screen.getByRole('button', { name: 'Generate Enrollment Token' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/connections/agents/enrollment-tokens',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ os_target: 'linux_amd64', ttl_seconds: 3600 }),
        }),
      );
    });

    expect(await screen.findByText('Shown once — copy now')).toBeInTheDocument();
    expect(screen.getByText('hb_enroll_live_secret_9988')).toBeInTheDocument();

    // Switch OS tab to Windows PowerShell and copy script
    fireEvent.click(screen.getByRole('tab', { name: 'Windows PowerShell' }));
    expect(screen.getByText(/irm https:\/\/gw\/win\.ps1/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Copy Script' }));
    await waitFor(() => {
      expect(clipboardWrite).toHaveBeenCalledWith(
        'irm https://gw/win.ps1 | iex; enroll hb_enroll_live_secret_9988',
      );
    });
    expect(await screen.findByText('Install script copied')).toBeInTheDocument();

    // Zero localStorage persistence
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i) ?? '';
      expect(window.localStorage.getItem(k) ?? '').not.toContain('hb_enroll_');
    }

    // Switching tab wipes ephemeral token state
    fireEvent.click(screen.getByRole('tab', { name: 'Databases & Storage' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Agent Onboarding & Fleet' }));
    expect(screen.queryByText('hb_enroll_live_secret_9988')).not.toBeInTheDocument();

    // Demo mode synthesizes hb_enroll_demo_* with zero backend fetch calls
    fetchMock.mockClear();
    act(() => {
      store.dispatch(setDataMode('demo'));
    });
    expect(await screen.findByText('Pitch Demo Mode — simulated local state')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Generate Enrollment Token' }));
    expect(await screen.findByText('Shown once — copy now')).toBeInTheDocument();
    expect(screen.getAllByText(/hb_enroll_demo_/).length).toBeGreaterThanOrEqual(1);
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText(/hb_enroll_demo_/)).not.toBeInTheDocument();
  });

  it('renders untrusted <script> payloads safely as plain text and discards stale requestEpoch responses', async () => {
    const store = createAppStore();
    store.dispatch(setDataMode('live'));
    store.dispatch(
      setSources([
        {
          id: 'xss-src',
          tenant_id: 'default',
          kind: 'clickhouse',
          name: '<script>alert(1)</script>',
          endpoint_url: 'https://ch.corp.internal:8443',
          secret_ref: '',
          has_secret: false,
          tls_mode: 'verify-full',
          allow_private: false,
          last_status: 'unconfigured',
          last_latency_ms: null,
          last_checked_at: null,
        },
      ]),
    );
    store.dispatch(
      setProfiles([
        {
          id: 'xss-prof',
          name: 'xss-profile',
          vendor_family: 'custom_json',
          description: 'XSS test',
          auth_config: { type: 'none' },
          pagination_config: { type: 'none' },
          mapping_rules: [
            {
              array_path: 'metrics',
              metric_name: '<script>alert(2)</script>',
              unit: 'count',
              kind: 'gauge',
              value_expr: 'depth',
              timestamp_path: '',
              labels: { host: 'name' },
            },
          ],
          label_budget: { max_labels: 16, max_value_bytes: 128 },
        },
      ]),
    );
    store.dispatch(setPollTargets([]));
    store.dispatch(setJsonEndpoints([]));
    store.dispatch(setEnrollmentTokens([]));
    store.dispatch(setEnrolledAgents([]));
    store.dispatch(setAgentFootprint({ max_binary_mb: 7.0, max_rss_mb: 10.0, enrolled_agents: 0 }));

    let allowSecondLiveFetch = false;
    let resolveSlowSources: ((res: Response) => void) | null = null;
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/v1/connections/sources') {
        if (!allowSecondLiveFetch) {
          return new Promise<Response>((resolve) => {
            resolveSlowSources = resolve;
          });
        }
        return Promise.resolve(
          jsonResponse({
            sources: [
              {
                id: 'xss-src',
                tenant_id: 'default',
                kind: 'clickhouse',
                name: '<script>alert(1)</script>',
                endpoint_url: 'https://ch.corp.internal:8443',
                secret_ref: '',
                has_secret: false,
                tls_mode: 'verify-full',
                allow_private: false,
                last_status: 'unconfigured',
                last_latency_ms: null,
                last_checked_at: null,
              },
            ],
          }),
        );
      }
      if (url === '/api/v1/telemetry/profiles') {
        return Promise.resolve(
          jsonResponse({
            profiles: [
              {
                id: 'xss-prof',
                name: 'xss-profile',
                vendor_family: 'custom_json',
                description: 'XSS test',
                auth_config: { type: 'none' },
                pagination_config: { type: 'none' },
                mapping_rules: [
                  {
                    array_path: 'metrics',
                    metric_name: '<script>alert(2)</script>',
                    unit: 'count',
                    kind: 'gauge',
                    value_expr: 'depth',
                    timestamp_path: '',
                    labels: { host: 'name' },
                  },
                ],
                label_budget: { max_labels: 16, max_value_bytes: 128 },
              },
            ],
          }),
        );
      }
      if (url === '/api/v1/telemetry/profiles/test') {
        return Promise.resolve(
          jsonResponse({
            samples: [
              {
                metric_name: '<script>alert(2)</script>',
                unit: 'count',
                kind: 'gauge',
                value: 42,
                timestamp: null,
                labels: { host: '<img src=x onerror=alert(3)>' },
              },
            ],
            warnings: [],
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });
    vi.stubGlobal('fetch', fetchMock);

    const { container } = render(
      <Provider store={store}>
        <ConnectionsHubView />
      </Provider>,
    );

    // Switch to demo before slow live fetch resolves — stale response must be ignored
    act(() => {
      store.dispatch(setDataMode('demo'));
    });

    await act(async () => {
      resolveSlowSources?.(
        jsonResponse({
          sources: [
            {
              id: 'stale-src',
              tenant_id: 'default',
              kind: 'postgres',
              name: 'Stale Live Source Should Be Discarded',
              endpoint_url: 'postgresql://stale.internal:5432/hb',
              secret_ref: '',
              has_secret: false,
              tls_mode: 'require',
              allow_private: false,
              last_status: 'healthy',
              last_latency_ms: 1.0,
              last_checked_at: null,
            },
          ],
        }),
      );
    });

    expect(screen.queryByText('Stale Live Source Should Be Discarded')).not.toBeInTheDocument();
    expect(screen.getByText('ClickHouse Primary TSDB')).toBeInTheDocument();

    // Verify XSS payload in DatabasesTab & UniversalTelemetryTab Dry-Run preview renders with 0 <script> tags
    allowSecondLiveFetch = true;
    act(() => {
      store.dispatch(setDataMode('live'));
    });

    expect(await screen.findByText('<script>alert(1)</script>')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Universal Telemetry Studio' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Run Dry-Run Test' }));
    expect(await screen.findByText('<script>alert(2)</script>')).toBeInTheDocument();
    expect(container.querySelectorAll('script')).toHaveLength(0);
  });
});
