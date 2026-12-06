import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Button,
  Card,
  DataTable,
  Drawer,
  Input,
  KpiSparkCard,
  paginateArray,
  Select,
  StatusPill,
  type ColumnDef,
} from '@hummingbird/design-system';
import { setSelectedHostId, useAppDispatch, useAppSelector } from '@hummingbird/shell';
import { fetchLogs, type LogEntry, type LogSeverity } from './logsApi';
import { setLogSearch, setLogSeverity, setLogs, setLogsError, setLogsLoading } from './logsSlice';
import { logsStyles } from './logs.stylex';

const SEVERITIES: LogSeverity[] = ['ALL', 'INFO', 'WARN', 'ERROR', 'FATAL'];

function generateDemoLogs(hostFilter: string, severity: LogSeverity, search: string): LogEntry[] {
  const templates: Array<{ severity: Exclude<LogSeverity, 'ALL'>; service: string; body: string }> = [
    {
      severity: 'FATAL',
      service: 'pg-pooler',
      body: 'connection pool exhausted on primary-db-01 (active=200/200, wait_ms=5021)',
    },
    {
      severity: 'ERROR',
      service: 'checkout-api',
      body: 'upstream timeout calling payment-gateway after 3000ms trace_id=9f81c2a',
    },
    {
      severity: 'WARN',
      service: 'kafka-ingest',
      body: 'consumer lag exceeded threshold partition=4 lag=14820',
    },
    {
      severity: 'INFO',
      service: 'hummingbird-agent',
      body: 'mTLS heartbeat acknowledged by gateway :9443 (rss=7.36MiB, batch=128)',
    },
  ];

  const baseMs = Date.parse('2026-12-06T00:10:00Z');
  const all: LogEntry[] = [];
  for (let i = 0; i < 240; i += 1) {
    const tpl = templates[i % templates.length];
    const hostSeq = String((i % 20) + 1).padStart(5, '0');
    all.push({
      timestamp: new Date(baseMs - i * 4000).toISOString(),
      host_id: `prod-core-${hostSeq}`,
      severity: tpl.severity,
      service: tpl.service,
      body: `${tpl.body} [seq=${i + 1}]`,
    });
  }

  const hq = hostFilter.trim().toLowerCase();
  const sq = search.trim().toLowerCase();
  return all.filter((entry) => {
    if (hq && !entry.host_id.toLowerCase().includes(hq)) return false;
    if (severity !== 'ALL' && entry.severity.toUpperCase() !== severity) return false;
    if (sq && !entry.body.toLowerCase().includes(sq) && !entry.host_id.toLowerCase().includes(sq)) {
      return false;
    }
    return true;
  });
}

function severityToTone(sev: string): 'crit' | 'warn' | 'info' | 'neutral' {
  const upper = sev.toUpperCase();
  if (upper === 'FATAL' || upper === 'ERROR') return 'crit';
  if (upper === 'WARN') return 'warn';
  if (upper === 'INFO') return 'info';
  return 'neutral';
}

export function LogExplorerView() {
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
  const dataMode = useAppSelector((s) => s.uiShell.dataMode);
  const activeTenantId = useAppSelector((s) => s.uiShell.activeTenantId);
  const hostId = useAppSelector((s) => s.uiShell.selectedHostId);
  const logsState = useAppSelector((s) => s.logs);
  const entries = logsState?.entries ?? [];
  const severity = logsState?.severity ?? 'ALL';
  const search = logsState?.search ?? '';
  const loading = logsState?.loading ?? true;
  const error = logsState?.error ?? null;

  const [selectedEntry, setSelectedEntry] = useState<LogEntry | null>(null);
  const prevDataModeRef = useRef(dataMode);
  const epochRef = useRef(0);

  const runQuery = async (signal?: AbortSignal) => {
    if (dataMode === 'demo') {
      epochRef.current += 1;
      dispatch(setLogs(generateDemoLogs(hostId, severity, search)));
      return;
    }

    epochRef.current += 1;
    const currentEpoch = epochRef.current;
    dispatch(setLogsLoading(true));
    try {
      const items = await fetchLogs(
        { host_id: hostId, severity, search, limit: 200 },
        token,
        signal,
      );
      if (!signal?.aborted && currentEpoch === epochRef.current) {
        dispatch(setLogs(items));
      }
    } catch (err) {
      if (!signal?.aborted && currentEpoch === epochRef.current) {
        dispatch(setLogsError(err instanceof Error ? err.message : 'Failed to load logs'));
      }
    }
  };

  useEffect(() => {
    const prevMode = prevDataModeRef.current;
    prevDataModeRef.current = dataMode;

    if (dataMode !== 'demo' && prevMode === 'demo') {
      dispatch(setLogs([]));
    }

    const controller = new AbortController();
    void runQuery(controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataMode, activeTenantId, token, hostId, severity]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runQuery();
  };

  const kpis = useMemo(() => {
    let errors = 0;
    let warns = 0;
    const hostsSet = new Set<string>();
    for (const entry of entries) {
      const sev = entry.severity.toUpperCase();
      if (sev === 'ERROR' || sev === 'FATAL') errors += 1;
      else if (sev === 'WARN') warns += 1;
      hostsSet.add(entry.host_id);
    }
    return {
      total: entries.length,
      errors,
      warns,
      activeHosts: hostsSet.size,
    };
  }, [entries]);

  const columns = useMemo<ColumnDef<LogEntry>[]>(
    () => [
      {
        accessorKey: 'timestamp',
        header: 'Timestamp',
        size: 210,
        cell: ({ row }) => (
          <span {...stylex.props(logsStyles.mono)}>{row.original.timestamp}</span>
        ),
      },
      {
        accessorKey: 'host_id',
        header: 'Host',
        size: 170,
        cell: ({ row }) => (
          <span {...stylex.props(logsStyles.mono)}>{row.original.host_id}</span>
        ),
      },
      {
        accessorKey: 'severity',
        header: 'Severity',
        size: 120,
        cell: ({ row }) => {
          const sev = row.original.severity.toUpperCase();
          return (
            <StatusPill
              tone={severityToTone(sev)}
              label={sev}
              pulse={sev === 'FATAL' || sev === 'ERROR'}
            />
          );
        },
      },
      {
        accessorKey: 'body',
        header: 'Message',
        cell: ({ row }) => (
          <span {...stylex.props(logsStyles.bodyCell)}>{row.original.body}</span>
        ),
      },
    ],
    [],
  );

  return (
    <div {...stylex.props(logsStyles.stack)}>
      <div {...stylex.props(logsStyles.kpiStrip)}>
        <KpiSparkCard
          label="Total Logs"
          value={kpis.total.toLocaleString()}
          delta={dataMode === 'demo' ? 'Demo Stream' : 'ClickHouse'}
          deltaTone="neutral"
          icon="logs"
          sparkline={[180, 195, 210, 225, kpis.total]}
        />
        <KpiSparkCard
          label="Fatal / Error"
          value={kpis.errors.toLocaleString()}
          delta={kpis.errors > 0 ? 'Investigate' : 'Clear'}
          deltaTone={kpis.errors > 0 ? 'crit' : 'ok'}
          sparkline={[42, 55, 68, 72, kpis.errors]}
          sparklineTone={kpis.errors > 0 ? 'crit' : 'ok'}
        />
        <KpiSparkCard
          label="Warnings"
          value={kpis.warns.toLocaleString()}
          deltaTone={kpis.warns > 0 ? 'warn' : 'ok'}
          sparkline={[30, 44, 52, 58, kpis.warns]}
          sparklineTone={kpis.warns > 0 ? 'warn' : 'ok'}
        />
        <KpiSparkCard
          label="Active Hosts"
          value={kpis.activeHosts.toLocaleString()}
          delta="Filtered scope"
          deltaTone="neutral"
          sparkline={[12, 15, 18, 19, kpis.activeHosts]}
        />
      </div>

      <Card>
        <form onSubmit={handleSubmit} {...stylex.props(logsStyles.toolbar)}>
          <label {...stylex.props(logsStyles.label)}>
            <span>Host</span>
            <Input
              aria-label="Log Host Filter"
              value={hostId}
              onChange={(e) => dispatch(setSelectedHostId(e.target.value))}
              placeholder="prod-core-00001"
            />
          </label>

          <label {...stylex.props(logsStyles.label)}>
            <span>Severity</span>
            <Select
              aria-label="Log Severity"
              value={severity}
              onChange={(e) => dispatch(setLogSeverity(e.target.value as LogSeverity))}
            >
              {SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </label>

          <label {...stylex.props(logsStyles.label)}>
            <span>Search</span>
            <Input
              aria-label="Log Search"
              value={search}
              onChange={(e) => dispatch(setLogSearch(e.target.value))}
              placeholder="substring..."
            />
          </label>

          <Button type="submit" variant="primary">
            Query Logs
          </Button>
        </form>
      </Card>

      <DataTable
        label="Log records"
        columns={columns}
        queryKey={['logs-table', dataMode, hostId, severity, search, entries.length]}
        fetchPage={(page) => Promise.resolve(paginateArray(entries, page, 50))}
        initialPage={!loading ? paginateArray(entries, 0, 50) : undefined}
        enabled={!loading}
        isLoading={loading}
        isError={Boolean(error)}
        errorMessage={error ?? undefined}
        onRetry={() => {
          if (dataMode === 'live') {
            dispatch(setLogsError(null));
            dispatch(setLogsLoading(true));
            void fetchLogs(
              {
                host_id: hostId || undefined,
                severity: severity === 'ALL' ? undefined : severity,
                search: search || undefined,
                limit: 150,
              },
              token,
            )
              .then((rows) => dispatch(setLogs(rows)))
              .catch((err: unknown) =>
                dispatch(setLogsError(err instanceof Error ? err.message : 'Failed to load logs')),
              )
              .finally(() => dispatch(setLogsLoading(false)));
          }
        }}
        height={520}
        rowHeight={44}
        virtualize={true}
        initialSkeletonRows={8}
        nextPageSkeletonRows={4}
        getRowId={(entry, idx) => `${entry.timestamp}-${entry.host_id}-${idx}`}
        onRowActivate={(entry) => setSelectedEntry(entry)}
        emptyMessage="No log records matched the current query."
      />

      <Drawer
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        title="Log Record Details"
        description={
          selectedEntry ? `${selectedEntry.host_id} • ${selectedEntry.timestamp}` : undefined
        }
        side="right"
      >
        {selectedEntry ? (
          <div {...stylex.props(logsStyles.drawerSection)}>
            <div {...stylex.props(logsStyles.metaRow)}>
              <StatusPill
                tone={severityToTone(selectedEntry.severity)}
                label={selectedEntry.severity.toUpperCase()}
              />
              {selectedEntry.service ? (
                <StatusPill tone="info" label={selectedEntry.service} />
              ) : null}
            </div>
            <pre {...stylex.props(logsStyles.drawerJson)}>
              {JSON.stringify(selectedEntry, null, 2)}
            </pre>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
