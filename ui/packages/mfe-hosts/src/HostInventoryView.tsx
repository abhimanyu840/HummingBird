import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import * as stylex from '@stylexjs/stylex';
import {
  Badge,
  Button,
  Card,
  DataTable,
  Drawer,
  EmptyState,
  ErrorPanel,
  FreshnessBadge,
  Input,
  KpiSparkCard,
  PageHeader,
  paginateArray,
  StatusPill,
  type ColumnDef,
} from '@hummingbird/design-system';
import {
  navigateToHost,
  openHelpDrawer,
  serializeApiError,
  setDataMode,
  useAppDispatch,
  useAppSelector,
  useFleetSummary,
  useI18n,
} from '@hummingbird/shell';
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
      series_count: 420 + ((i * 37) % 180),
      metrics_per_sec: status === 'offline' ? 0 : 42 + ((i * 13) % 28),
      source: 'agent',
      os: DEMO_OS_LIST[i % DEMO_OS_LIST.length],
    };
  }
  return result;
}

function statusToTone(status?: HostSummary['status']): 'ok' | 'warn' | 'crit' {
  if (status === 'offline') return 'crit';
  if (status === 'stale') return 'warn';
  if (status === 'online') return 'ok';
  return 'warn';
}

function sourceToTone(source: string): 'ok' | 'warn' | 'neutral' {
  if (source === 'agent') return 'ok';
  if (source === 'load-test' || source === 'simulated') return 'warn';
  return 'neutral';
}

function formatMps(mps: number): string {
  if (mps >= 1000) {
    return `${(mps / 1000).toFixed(1)}k/s`;
  }
  return `${mps.toFixed(1)}/s`;
}

export function HostInventoryView() {
  const { t } = useI18n();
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
  const lastFetchedAt = hostsState?.lastFetchedAt ?? null;
  const fleetSummary = useFleetSummary();

  const [includeSimulated, setIncludeSimulated] = useState(false);
  const [selectedHost, setSelectedHost] = useState<HostSummary | null>(null);
  const prevDataModeRef = useRef(dataMode);
  const epochRef = useRef(0);

  const reload = useCallback(
    async (signal?: AbortSignal) => {
      if (dataMode === 'demo') {
        epochRef.current += 1;
        dispatch(setHosts(generateDemoHosts(10_000)));
        return;
      }

      epochRef.current += 1;
      const currentEpoch = epochRef.current;
      dispatch(setHostsLoading(true));
      try {
        const items = await fetchHosts(token, signal, includeSimulated);
        if (!signal?.aborted && currentEpoch === epochRef.current) {
          dispatch(setHosts(items));
        }
      } catch (err) {
        if (!signal?.aborted && currentEpoch === epochRef.current) {
          dispatch(setHostsError(serializeApiError(err)));
        }
      }
    },
    [dataMode, token, includeSimulated, dispatch],
  );

  useEffect(() => {
    const prevMode = prevDataModeRef.current;
    prevDataModeRef.current = dataMode;

    if (dataMode === 'live' && prevMode === 'demo') {
      dispatch(setHosts([]));
    }

    const controller = new AbortController();
    void reload(controller.signal);
    return () => {
      controller.abort();
    };
  }, [dataMode, activeTenantId, reload, dispatch]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) {
      return hosts;
    }
    return hosts.filter((h) => h.host_id.toLowerCase().includes(q));
  }, [hosts, search]);

  const kpis = useMemo(() => {
    if (fleetSummary.lastFetchedAt !== null && search === '' && !includeSimulated) {
      return {
        total: fleetSummary.activeHosts,
        online: fleetSummary.onlineHosts,
        degraded: fleetSummary.staleHosts + fleetSummary.offlineHosts,
        rateFormatted: formatMps(fleetSummary.metricsPerSec),
      };
    }

    let online = 0;
    let degraded = 0;
    let totalMps = 0;
    for (const h of hosts) {
      if (h.status === 'online') {
        online += 1;
      } else {
        degraded += 1;
      }
      totalMps += h.metrics_per_sec ?? 0;
    }
    return {
      total: hosts.length,
      online,
      degraded,
      rateFormatted: formatMps(totalMps),
    };
  }, [hosts, fleetSummary, search, includeSimulated]);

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
          const label = row.original.status ?? 'offline';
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
        accessorKey: 'source',
        header: 'Source',
        size: 120,
        cell: ({ row }) => {
          const src = row.original.source ?? 'agent';
          return <Badge tone={sourceToTone(src)}>{src}</Badge>;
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
        accessorKey: 'series_count',
        header: 'Series',
        size: 110,
        cell: ({ row }) => (
          <span {...stylex.props(hostsStyles.monoCell)}>{row.original.series_count ?? 0}</span>
        ),
      },
      {
        accessorKey: 'metrics_per_sec',
        header: 'Rate',
        size: 110,
        cell: ({ row }) => (
          <span {...stylex.props(hostsStyles.monoCell)}>
            {formatMps(row.original.metrics_per_sec ?? 0)}
          </span>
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
      <PageHeader
        title={t('nav.servers')}
        description={t('pages.servers.description')}
        secondaryControls={
          dataMode === 'demo' ? (
            <StatusPill tone="info" label="Demo Fleet (10,000)" />
          ) : (
            <FreshnessBadge updatedAt={lastFetchedAt} hasError={Boolean(error)} />
          )
        }
        helpTo="/help/glossary"
        onInContextHelpClick={() => dispatch(openHelpDrawer('hosts'))}
      />

      <div {...stylex.props(hostsStyles.kpiStrip)}>
        <KpiSparkCard
          label="Total Hosts"
          value={kpis.total.toLocaleString()}
          delta={dataMode === 'demo' ? '10k Fleet Demo' : 'Live Fleet'}
          deltaTone="neutral"
          icon="hosts"
        />
        <KpiSparkCard
          label="Online"
          value={kpis.online.toLocaleString()}
          delta={kpis.total > 0 ? `${((kpis.online / kpis.total) * 100).toFixed(1)}%` : '0%'}
          deltaTone="ok"
        />
        <KpiSparkCard
          label="Degraded / Offline"
          value={kpis.degraded.toLocaleString()}
          delta={kpis.degraded > 0 ? 'Attention' : 'Healthy'}
          deltaTone={kpis.degraded > 0 ? 'warn' : 'ok'}
        />
        <KpiSparkCard
          label="Ingestion Rate"
          value={kpis.rateFormatted}
          unit="metrics/s"
        />
      </div>

      <Card>
        <div {...stylex.props(hostsStyles.toolbar)}>
          <div {...stylex.props(hostsStyles.toolbarControls)}>
            <label {...stylex.props(hostsStyles.checkboxLabel)}>
              <input
                type="checkbox"
                checked={includeSimulated}
                onChange={(e) => setIncludeSimulated(e.target.checked)}
              />
              <span>Show simulated / load-test hosts</span>
            </label>
            <Input
              aria-label="Filter hosts"
              placeholder="Filter by host ID..."
              value={search}
              onChange={(e) => dispatch(setHostsSearch(e.target.value))}
            />
          </div>
        </div>
      </Card>

      {error ? (
        <ErrorPanel error={error} onRetry={() => void reload()} context={t('nav.servers')} />
      ) : null}

      {!loading && !error && hosts.length === 0 ? (
        <Card>
          <EmptyState
            icon="hosts"
            title={t('emptyStates.servers.title')}
            description={t('emptyStates.servers.description')}
            primaryAction={
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  window.location.hash = '#/integrations?wizard=add-server';
                }}
              >
                Add your first server
              </Button>
            }
            secondaryAction={
              <Button type="button" onClick={() => dispatch(openHelpDrawer('hosts'))}>
                {t('emptyStates.servers.secondaryAction')}
              </Button>
            }
            sampleAction={
              <Button type="button" onClick={() => dispatch(setDataMode('demo'))}>
                {t('emptyStates.servers.sampleAction')}
              </Button>
            }
          />
        </Card>
      ) : !error || hosts.length > 0 ? (
        <DataTable
          label="Discovered hosts"
          columns={columns}
          queryKey={['hosts-table', dataMode, search, includeSimulated, hosts.length, filtered.length]}
          fetchPage={(page) => Promise.resolve(paginateArray(filtered, page, 50))}
          initialPage={!loading ? paginateArray(filtered, 0, 50) : undefined}
          enabled={!loading}
          isLoading={loading}
          height={520}
          rowHeight={44}
          virtualize={true}
          initialSkeletonRows={8}
          nextPageSkeletonRows={4}
          getRowId={(host) => host.host_id}
          onRowActivate={(host) => setSelectedHost(host)}
          emptyMessage="No hosts matched the current filter."
        />
      ) : null}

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
                <span {...stylex.props(hostsStyles.metaLabel)}>Source</span>
                <span {...stylex.props(hostsStyles.metaValue)}>
                  {selectedHost.source ?? 'agent'}
                </span>
              </div>
              <div {...stylex.props(hostsStyles.metaCard)}>
                <span {...stylex.props(hostsStyles.metaLabel)}>Metric Series</span>
                <span {...stylex.props(hostsStyles.metaValue)}>
                  {selectedHost.series_count ?? 0}
                </span>
              </div>
              <div {...stylex.props(hostsStyles.metaCard)}>
                <span {...stylex.props(hostsStyles.metaLabel)}>Ingestion Rate</span>
                <span {...stylex.props(hostsStyles.metaValue)}>
                  {formatMps(selectedHost.metrics_per_sec ?? 0)}
                </span>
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
