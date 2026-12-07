import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import * as stylex from '@stylexjs/stylex';
import {
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorPanel,
  Input,
  paginateArray,
  StatusPill,
  type ColumnDef,
} from '@hummingbird/design-system';
import {
  openHelpDrawer,
  serializeApiError,
  useAppDispatch,
  useAppSelector,
  useI18n,
} from '@hummingbird/shell';
import {
  exportAuditLogs,
  fetchAuditLogs,
  type AuditLogEntry,
  type AuditLogFilters,
} from '../adminApi';
import { setAdminError, setAuditLogs } from '../adminSlice';
import { adminStyles } from '../admin.stylex';

const DEMO_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: 'demo-aud-1',
    actor_id: 'sre-lead@corp.local',
    action: 'resolution.merge',
    resource_type: 'server',
    resource_id: 'prod-core-00001',
    metadata: { confidence: 0.94, source: 'dynatrace' },
    created_at: '2026-12-06T23:40:00Z',
  },
  {
    id: 'demo-aud-2',
    actor_id: 'sec-admin@corp.local',
    action: 'alert_rule.update',
    resource_type: 'alert_rule',
    resource_id: 'rule-cpu-saturation',
    metadata: { threshold_pct: 90 },
    created_at: '2026-12-06T22:15:00Z',
  },
  {
    id: 'demo-aud-3',
    actor_id: 'oncall@corp.local',
    action: 'incident.acknowledge',
    resource_type: 'problem',
    resource_id: 'inc-2048',
    metadata: { severity: 'high' },
    created_at: '2026-12-06T20:05:00Z',
  },
  {
    id: 'demo-aud-4',
    actor_id: 'sec-admin@corp.local',
    action: 'integration.test',
    resource_type: 'integration',
    resource_id: 'servicenow-cmdb',
    metadata: { status: 'ok' },
    created_at: '2026-12-06T18:30:00Z',
  },
];

function resolveObjectPath(resourceType: string, resourceId: string): string | null {
  const type = resourceType.trim().toLowerCase();
  const id = resourceId.trim();
  if (!type) {
    return null;
  }
  if (type === 'host' || type === 'server' || type === 'entity') {
    return id ? `/servers/${encodeURIComponent(id)}` : '/servers';
  }
  if (type === 'problem' || type === 'incident') {
    return id ? `/problems/${encodeURIComponent(id)}` : '/problems';
  }
  if (type === 'alert_rule' || type === 'alert-rule' || type === 'alert') {
    return '/alert-rules';
  }
  if (
    type === 'integration' ||
    type === 'connection' ||
    type === 'connector' ||
    type === 'collector'
  ) {
    return '/integrations';
  }
  return null;
}

function summarizeMetadata(metadata?: Record<string, unknown>): string {
  if (!metadata || Object.keys(metadata).length === 0) {
    return '—';
  }
  const text = JSON.stringify(metadata);
  return text.length > 120 ? `${text.slice(0, 117)}…` : text;
}

function triggerTextDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

function filterDemoLogs(logs: AuditLogEntry[], filters: AuditLogFilters): AuditLogEntry[] {
  return logs.filter((entry) => {
    if (filters.actor_id && !entry.actor_id.toLowerCase().includes(filters.actor_id.toLowerCase())) {
      return false;
    }
    if (filters.action && !entry.action.toLowerCase().includes(filters.action.toLowerCase())) {
      return false;
    }
    if (
      filters.resource_type &&
      !entry.resource_type.toLowerCase().includes(filters.resource_type.toLowerCase())
    ) {
      return false;
    }
    if (filters.since && entry.created_at < filters.since) {
      return false;
    }
    if (filters.until && entry.created_at > `${filters.until}T23:59:59Z`) {
      return false;
    }
    if (filters.q) {
      const needle = filters.q.toLowerCase();
      const hay = `${entry.actor_id} ${entry.action} ${entry.resource_type} ${entry.resource_id} ${JSON.stringify(entry.metadata ?? {})}`.toLowerCase();
      if (!hay.includes(needle)) {
        return false;
      }
    }
    return true;
  });
}

export function AuditLogSection() {
  const { t } = useI18n();
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
  const dataMode = useAppSelector((s) => s.uiShell.dataMode);
  const auditLogs = useAppSelector((s) => s.admin?.auditLogs ?? []);

  const [queryText, setQueryText] = useState('');
  const [actorFilter, setActorFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [resourceTypeFilter, setResourceTypeFilter] = useState('');
  const [sinceDate, setSinceDate] = useState('');
  const [untilDate, setUntilDate] = useState('');

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<'csv' | 'json' | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const buildFilters = useCallback((): AuditLogFilters => {
    const filters: AuditLogFilters = {};
    if (queryText.trim()) filters.q = queryText.trim();
    if (actorFilter.trim()) filters.actor_id = actorFilter.trim();
    if (actionFilter.trim()) filters.action = actionFilter.trim();
    if (resourceTypeFilter.trim()) filters.resource_type = resourceTypeFilter.trim();
    if (sinceDate) filters.since = sinceDate;
    if (untilDate) filters.until = untilDate;
    return filters;
  }, [actionFilter, actorFilter, queryText, resourceTypeFilter, sinceDate, untilDate]);

  const loadAuditLogs = useCallback(
    async (filters: AuditLogFilters, signal?: AbortSignal) => {
      setLoading(true);
      setLocalError(null);
      if (dataMode === 'demo') {
        dispatch(setAuditLogs(filterDemoLogs(DEMO_AUDIT_LOGS, filters)));
        setLoading(false);
        return;
      }
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const logs = await fetchAuditLogs(token, filters, signal);
        if (!signal?.aborted) {
          dispatch(setAuditLogs(logs));
        }
      } catch (err) {
        if (!signal?.aborted) {
          const serialized = serializeApiError(err);
          setLocalError(serialized.message);
          dispatch(setAdminError(serialized));
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [dataMode, dispatch, token],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadAuditLogs({}, controller.signal);
    return () => controller.abort();
  }, [loadAuditLogs]);

  function handleApplyFilters(event: FormEvent) {
    event.preventDefault();
    void loadAuditLogs(buildFilters());
  }

  function handleResetFilters() {
    setQueryText('');
    setActorFilter('');
    setActionFilter('');
    setResourceTypeFilter('');
    setSinceDate('');
    setUntilDate('');
    void loadAuditLogs({});
  }

  async function handleExport(format: 'csv' | 'json') {
    setLocalError(null);
    setExporting(format);
    const filters = buildFilters();
    try {
      if (dataMode === 'demo' || !token) {
        if (format === 'json') {
          triggerTextDownload(
            'hummingbird-audit-logs.json',
            JSON.stringify(auditLogs, null, 2),
            'application/json',
          );
        } else {
          const header = 'created_at,actor_id,action,resource_type,resource_id,metadata';
          const rows = auditLogs.map((row) =>
            [
              row.created_at,
              row.actor_id,
              row.action,
              row.resource_type,
              row.resource_id,
              JSON.stringify(row.metadata ?? {}),
            ]
              .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
              .join(','),
          );
          triggerTextDownload('hummingbird-audit-logs.csv', [header, ...rows].join('\n'), 'text/csv');
        }
        return;
      }
      const content = await exportAuditLogs(format, filters, token);
      triggerTextDownload(
        `hummingbird-audit-logs.${format}`,
        content,
        format === 'csv' ? 'text/csv' : 'application/json',
      );
    } catch (err) {
      setLocalError(serializeApiError(err).message);
    } finally {
      setExporting(null);
    }
  }

  const columns = useMemo<ColumnDef<AuditLogEntry>[]>(
    () => [
      {
        accessorKey: 'created_at',
        header: 'Timestamp',
        cell: ({ row }) => (
          <span {...stylex.props(adminStyles.monoCell)}>{row.original.created_at}</span>
        ),
      },
      {
        accessorKey: 'actor_id',
        header: 'User',
        cell: ({ row }) => <span>{row.original.actor_id}</span>,
      },
      {
        accessorKey: 'action',
        header: 'Action',
        cell: ({ row }) => (
          <span {...stylex.props(adminStyles.monoCell)}>{row.original.action}</span>
        ),
      },
      {
        accessorKey: 'resource_type',
        header: 'Object type',
        cell: ({ row }) => <span>{row.original.resource_type}</span>,
      },
      {
        accessorKey: 'resource_id',
        header: 'Object',
        cell: ({ row }) => {
          const targetPath = resolveObjectPath(
            row.original.resource_type,
            row.original.resource_id,
          );
          return (
            <span {...stylex.props(adminStyles.actions)}>
              <span {...stylex.props(adminStyles.monoCell)}>{row.original.resource_id}</span>
              {targetPath ? <Link to={targetPath}>View</Link> : null}
            </span>
          );
        },
      },
      {
        id: 'metadata',
        header: 'Details',
        cell: ({ row }) => (
          <span {...stylex.props(adminStyles.monoCell)}>
            {summarizeMetadata(row.original.metadata)}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <div {...stylex.props(adminStyles.stack)}>
      {localError ? (
        <ErrorPanel
          title="Audit log query failed"
          error={{ message: localError }}
          onRetry={() => void loadAuditLogs(buildFilters())}
        />
      ) : null}

      <Card>
        <div {...stylex.props(adminStyles.toolbar)}>
          <div {...stylex.props(adminStyles.titleGroup)}>
            <h2 {...stylex.props(adminStyles.title)}>{t('admin.audit.title')}</h2>
            <StatusPill tone="ok" label={t('admin.audit.immutableBadge')} icon="shield" />
          </div>
          <div {...stylex.props(adminStyles.actions)}>
            <Button
              type="button"
              variant="secondary"
              disabled={exporting !== null}
              onClick={() => void handleExport('csv')}
            >
              {exporting === 'csv' ? 'Exporting…' : t('admin.audit.exportCsv')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={exporting !== null}
              onClick={() => void handleExport('json')}
            >
              {exporting === 'json' ? 'Exporting…' : t('admin.audit.exportJson')}
            </Button>
          </div>
        </div>

        <p {...stylex.props(adminStyles.itemMeta)}>{t('admin.audit.description')}</p>

        <form onSubmit={handleApplyFilters}>
          <div {...stylex.props(adminStyles.filterRow)}>
            <label {...stylex.props(adminStyles.fieldLabel)}>
              <span>Search</span>
              <Input
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder={t('admin.audit.searchPlaceholder')}
              />
            </label>
            <label {...stylex.props(adminStyles.fieldLabel)}>
              <span>User</span>
              <Input
                value={actorFilter}
                onChange={(e) => setActorFilter(e.target.value)}
                placeholder="actor@corp.local"
              />
            </label>
            <label {...stylex.props(adminStyles.fieldLabel)}>
              <span>Action</span>
              <Input
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                placeholder="sso.create"
              />
            </label>
            <label {...stylex.props(adminStyles.fieldLabel)}>
              <span>Object type</span>
              <Input
                value={resourceTypeFilter}
                onChange={(e) => setResourceTypeFilter(e.target.value)}
                placeholder="server, problem, alert_rule"
              />
            </label>
            <label {...stylex.props(adminStyles.fieldLabel)}>
              <span>From</span>
              <Input
                type="date"
                value={sinceDate}
                onChange={(e) => setSinceDate(e.target.value)}
              />
            </label>
            <label {...stylex.props(adminStyles.fieldLabel)}>
              <span>To</span>
              <Input
                type="date"
                value={untilDate}
                onChange={(e) => setUntilDate(e.target.value)}
              />
            </label>
            <div {...stylex.props(adminStyles.actions)}>
              <Button type="submit" variant="primary" disabled={loading}>
                Apply filters
              </Button>
              <Button type="button" variant="secondary" onClick={handleResetFilters}>
                Reset
              </Button>
            </div>
          </div>
        </form>
      </Card>

      {!loading && auditLogs.length === 0 ? (
        <Card>
          <EmptyState
            icon="shield"
            title="No immutable audit log entries recorded."
            description={t('emptyStates.admin.description')}
            secondaryAction={
              <Button type="button" onClick={() => dispatch(openHelpDrawer('admin'))}>
                Learn more
              </Button>
            }
          />
        </Card>
      ) : (
        <DataTable<AuditLogEntry>
          label="Immutable Audit Logs"
          columns={columns}
          queryKey={[
            'admin-audit-logs',
            dataMode,
            auditLogs.length,
            queryText,
            actorFilter,
            actionFilter,
            resourceTypeFilter,
            sinceDate,
            untilDate,
          ]}
          fetchPage={(page) => Promise.resolve(paginateArray(auditLogs, page, 25))}
          isLoading={loading}
          height={420}
          initialSkeletonRows={8}
          getRowId={(entry) => entry.id}
          emptyMessage="No immutable audit log entries recorded."
        />
      )}
    </div>
  );
}
