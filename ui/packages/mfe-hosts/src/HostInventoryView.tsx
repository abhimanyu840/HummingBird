import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import * as stylex from '@stylexjs/stylex';
import {
  Button,
  Card,
  DataTable,
  Drawer,
  Input,
  KpiSparkCard,
  paginateArray,
  StatusPill,
  type ColumnDef,
} from '@hummingbird/design-system';
import { navigateToHost, useAppDispatch, useAppSelector } from '@hummingbird/shell';
import { fetchHosts, type HostSummary } from './hostsApi';
import { setHosts, setHostsError, setHostsLoading, setHostsSearch } from './hostsSlice';
import { hostsStyles } from './hosts.stylex';

const DEMO_OS_LIST = [
  'Ubuntu 24.04 LTS (Linux 6.8)',
  'RHEL 9.4 (Linux 5.14)',
  'Windows Server 2022',
  'Debian 12.7 (Linux 6.1)',
];

function generateDemoHosts(count = 10_000): HostSummary[] {
  const result: HostSummary[] = new Array(count);
  const baseMs = Date.parse('2026-12-06T00:00:00Z');
  for (let i = 0; i < count; i += 1) {
    const seq = String(i + 1).padStart(5, '0');
    const mod = i % 25;
    const status: HostSummary['status'] =
      mod === 0 ? 'offline' : mod === 7 || mod === 19 ? 'stale' : 'online';
    const offsetSec = (i % 60) * 5;
    result[i] = {
      host_id: `prod-core-${seq}`,
      status,
      last_seen: new Date(baseMs - offsetSec * 1000).toISOString(),
      metric_count: 420 + ((i * 37) % 180),
      os: DEMO_OS_LIST[i % DEMO_OS_LIST.length],
    };
  }
  return result;
}

function statusToTone(status?: HostSummary['status']): 'ok' | 'warn' | 'crit' {
  if (status === 'offline') return 'crit';
  if (status === 'stale') return 'warn';
  return 'ok';
}

export function HostInventoryView() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const token = useAppSelector((s) => s.auth.token);
  const dataMode = useAppSelector((s) => s.uiShell.dataMode);
  const activeTenantId = useAppSelector((s) => s.uiShell.activeTenantId);
  const hostsState = useAppSelector((s) => s.hosts);
  const hosts = hostsState?.hosts ?? [];
  const search = hostsState?.search ?? '';
  const loading = hostsState?.loading ?? true;
  const error = hostsState?.error ?? null;

  const [selectedHost, setSelectedHost] = useState<HostSummary | null>(null);
  const prevDataModeRef = useRef(dataMode);
  const epochRef = useRef(0);

  useEffect(() => {
    const prevMode = prevDataModeRef.current;
    prevDataModeRef.current = dataMode;

    if (dataMode === 'demo') {
      epochRef.current += 1;
      dispatch(setHosts(generateDemoHosts(10_000)));
      return;
    }

    if (prevMode === 'demo') {
      dispatch(setHosts([]));
    }

    epochRef.current += 1;
    const currentEpoch = epochRef.current;
    const controller = new AbortController();

    async function load() {
      dispatch(setHostsLoading(true));
      try {
        const items = await fetchHosts(token, controller.signal);
        if (!controller.signal.aborted && currentEpoch === epochRef.current) {
          dispatch(setHosts(items));
        }
      } catch (err) {
        if (!controller.signal.aborted && currentEpoch === epochRef.current) {
          dispatch(setHostsError(err instanceof Error ? err.message : 'Failed to load hosts'));
        }
      }
    }

    void load();
    return () => {
      controller.abort();
    };
  }, [dataMode, activeTenantId, dispatch, token]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) {
      return hosts;
    }
    return hosts.filter((h) => h.host_id.toLowerCase().includes(q));
  }, [hosts, search]);

  const kpis = useMemo(() => {
    let online = 0;
    let degraded = 0;
    let totalMetrics = 0;
    for (const h of hosts) {
      if (h.status === 'offline' || h.status === 'stale') {
        degraded += 1;
      } else {
        online += 1;
      }
      totalMetrics += h.metric_count ?? 0;
    }
    const rateK = (totalMetrics / 1000).toFixed(1);
    return {
      total: hosts.length,
      online,
      degraded,
      rateK,
    };
  }, [hosts]);

  const drillTo = (hostId: string, route: 'metrics' | 'logs') => {
    dispatch(navigateToHost({ hostId, route }));
    setSelectedHost(null);
    void navigate(`/${route}`);
  };

  const columns = useMemo<ColumnDef<HostSummary>[]>(
    () => [
      {
        accessorKey: 'host_id',
        header: 'Host ID',
        cell: ({ row }) => (
          <span {...stylex.props(hostsStyles.monoCell)}>{row.original.host_id}</span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        size: 130,
        cell: ({ row }) => {
          const label = row.original.status ?? 'online';
          return (
            <StatusPill
              tone={statusToTone(row.original.status)}
              label={label}
              pulse={label === 'online'}
            />
          );
        },
      },
      {
        accessorKey: 'os',
        header: 'Platform',
        cell: ({ row }) => (
          <span {...stylex.props(hostsStyles.monoCell)}>{row.original.os ?? 'Linux'}</span>
        ),
      },
      {
        accessorKey: 'last_seen',
        header: 'Last Seen',
        cell: ({ row }) => (
          <span {...stylex.props(hostsStyles.monoCell)}>{row.original.last_seen}</span>
        ),
      },
      {
        accessorKey: 'metric_count',
        header: 'Metrics',
        size: 110,
        cell: ({ row }) => (
          <span {...stylex.props(hostsStyles.monoCell)}>{row.original.metric_count}</span>
        ),
      },
      {
        id: 'actions',
        header: 'Inspect',
        enableSorting: false,
        size: 180,
        cell: ({ row }) => (
          <div
            {...stylex.props(hostsStyles.actions)}
            onClick={(e) => e.stopPropagation()}
          >
            <Button type="button" onClick={() => drillTo(row.original.host_id, 'metrics')}>
              Metrics
            </Button>
            <Button type="button" onClick={() => drillTo(row.original.host_id, 'logs')}>
              Logs
            </Button>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return (
    <div {...stylex.props(hostsStyles.stack)}>
      <div {...stylex.props(hostsStyles.kpiStrip)}>
        <KpiSparkCard
          label="Total Hosts"
          value={kpis.total.toLocaleString()}
          delta={dataMode === 'demo' ? '10k Fleet Demo' : 'Live Fleet'}
          deltaTone="neutral"
          icon="hosts"
          sparkline={[9850, 9910, 9960, 9990, 10000]}
        />
        <KpiSparkCard
          label="Online"
          value={kpis.online.toLocaleString()}
          delta={kpis.total > 0 ? `${((kpis.online / kpis.total) * 100).toFixed(1)}%` : '0%'}
          deltaTone="ok"
          sparkline={[8700, 8750, 8780, 8800, kpis.online]}
          sparklineTone="ok"
        />
        <KpiSparkCard
          label="Degraded / Offline"
          value={kpis.degraded.toLocaleString()}
          delta={kpis.degraded > 0 ? 'Attention' : 'Healthy'}
          deltaTone={kpis.degraded > 0 ? 'warn' : 'ok'}
          sparkline={[1400, 1300, 1250, 1210, kpis.degraded]}
          sparklineTone={kpis.degraded > 0 ? 'warn' : 'ok'}
        />
        <KpiSparkCard
          label="Ingestion Rate"
          value={`${kpis.rateK}k`}
          unit="samples/10s"
          delta="mTLS :9443"
          deltaTone="ok"
          sparkline={[410, 445, 480, 505, 510]}
        />
      </div>

      <Card>
        <div {...stylex.props(hostsStyles.toolbar)}>
          <div {...stylex.props(hostsStyles.titleGroup)}>
            <h2 {...stylex.props(hostsStyles.title)}>Host Inventory</h2>
            <StatusPill
              tone={dataMode === 'demo' ? 'info' : 'ok'}
              label={dataMode === 'demo' ? 'Demo Fleet (10,000)' : 'Live mTLS'}
              pulse={dataMode !== 'demo'}
            />
          </div>
          <Input
            aria-label="Filter hosts"
            placeholder="Filter by host ID..."
            value={search}
            onChange={(e) => dispatch(setHostsSearch(e.target.value))}
          />
        </div>
      </Card>

      <DataTable
        label="Discovered hosts"
        columns={columns}
        queryKey={['hosts-table', dataMode, search, hosts.length, filtered.length]}
        fetchPage={(page) => Promise.resolve(paginateArray(filtered, page, 50))}
        initialPage={!loading ? paginateArray(filtered, 0, 50) : undefined}
        enabled={!loading}
        isLoading={loading}
        isError={Boolean(error)}
        errorMessage={error ?? undefined}
        onRetry={() => {
          if (dataMode === 'live') {
            dispatch(setHostsError(null));
            dispatch(setHostsLoading(true));
            void fetchHosts(token)
              .then((rows) => dispatch(setHosts(rows)))
              .catch((err: unknown) =>
                dispatch(
                  setHostsError(err instanceof Error ? err.message : 'Failed to load hosts'),
                ),
              )
              .finally(() => dispatch(setHostsLoading(false)));
          }
        }}
        height={520}
        rowHeight={44}
        virtualize={true}
        initialSkeletonRows={8}
        nextPageSkeletonRows={4}
        getRowId={(host) => host.host_id}
        onRowActivate={(host) => setSelectedHost(host)}
        emptyMessage="No hosts matched the current filter."
      />

      <Drawer
        open={Boolean(selectedHost)}
        onClose={() => setSelectedHost(null)}
        title={selectedHost ? selectedHost.host_id : 'Host Details'}
        description={selectedHost?.os ?? 'Monitored host telemetry & drill-down'}
        side="right"
        footer={
          selectedHost ? (
            <div {...stylex.props(hostsStyles.drawerActions)}>
              <Button
                type="button"
                variant="primary"
                onClick={() => drillTo(selectedHost.host_id, 'metrics')}
              >
                Open Metrics
              </Button>
              <Button type="button" onClick={() => drillTo(selectedHost.host_id, 'logs')}>
                Open Logs
              </Button>
            </div>
          ) : null
        }
      >
        {selectedHost ? (
          <div {...stylex.props(hostsStyles.drawerSection)}>
            <StatusPill
              tone={statusToTone(selectedHost.status)}
              label={selectedHost.status ?? 'online'}
              pulse={(selectedHost.status ?? 'online') === 'online'}
            />
            <div {...stylex.props(hostsStyles.metaGrid)}>
              <div {...stylex.props(hostsStyles.metaCard)}>
                <span {...stylex.props(hostsStyles.metaLabel)}>Host ID</span>
                <span {...stylex.props(hostsStyles.metaValue)}>{selectedHost.host_id}</span>
              </div>
              <div {...stylex.props(hostsStyles.metaCard)}>
                <span {...stylex.props(hostsStyles.metaLabel)}>Metric Series</span>
                <span {...stylex.props(hostsStyles.metaValue)}>{selectedHost.metric_count}</span>
              </div>
              <div {...stylex.props(hostsStyles.metaCard)}>
                <span {...stylex.props(hostsStyles.metaLabel)}>Last Seen</span>
                <span {...stylex.props(hostsStyles.metaValue)}>{selectedHost.last_seen}</span>
              </div>
              <div {...stylex.props(hostsStyles.metaCard)}>
                <span {...stylex.props(hostsStyles.metaLabel)}>Platform</span>
                <span {...stylex.props(hostsStyles.metaValue)}>{selectedHost.os ?? 'Linux'}</span>
              </div>
            </div>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
