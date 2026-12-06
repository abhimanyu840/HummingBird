import { useState, type FormEvent } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Button,
  DataTable,
  Drawer,
  EmptyState,
  Input,
  paginateArray,
  Select,
  StatusPill,
  type ColumnDef,
  type StatusPillTone,
  type ToastItem,
} from '@hummingbird/design-system';
import { openHelpDrawer, useAppDispatch, useAppSelector, useI18n } from '@hummingbird/shell';
import {
  createConnector,
  deleteConnector,
  syncConnector,
  updateConnector,
  type ConnectorConfig,
  type ConnectorKind,
} from '../connectionsApi';
import { setConnectors } from '../connectionsSlice';
import { connectionsStyles } from '../connections.stylex';
import { validateEndpointUrl, validateSecretRef } from '../validation';
import { AllowPrivateField } from '../components/AllowPrivateField';
import { SecretRefField } from '../components/SecretRefField';

const EMPTY_CONNECTORS: ConnectorConfig[] = [];

const CONNECTOR_KINDS: ReadonlyArray<{ value: ConnectorKind; label: string }> = [
  { value: 'servicenow', label: 'ServiceNow CMDB' },
  { value: 'dynatrace', label: 'Dynatrace' },
  { value: 'manageengine', label: 'ManageEngine' },
  { value: 'snmp', label: 'SNMP Collector' },
  { value: 'winrm', label: 'WinRM Collector' },
  { value: 'ssh', label: 'SSH Collector' },
  { value: 'k8s', label: 'Kubernetes / OpenShift' },
  { value: 'cloud', label: 'Cloud Provider' },
  { value: 'otlp', label: 'OTLP / OpenTelemetry' },
];

export interface ConnectorsTabProps {
  onNotify: (toast: Omit<ToastItem, 'id'>) => void;
  onOpenRemoteMonitor?: () => void;
}

function statusTone(status: string): StatusPillTone {
  const s = status.toLowerCase();
  if (s === 'healthy' || s === 'ok' || s === 'synced') return 'ok';
  if (s === 'degraded' || s === 'warn') return 'warn';
  if (s === 'error' || s === 'failed' || s === 'critical') return 'crit';
  return 'neutral';
}

export function ConnectorsTab({ onNotify, onOpenRemoteMonitor }: ConnectorsTabProps) {
  const { t } = useI18n();
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
  const dataMode = useAppSelector((s) => s.uiShell.dataMode);
  const connectors = useAppSelector((s) => s.connections?.connectors ?? EMPTY_CONNECTORS);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<ConnectorConfig | null>(null);
  const [kind, setKind] = useState<ConnectorKind>('servicenow');
  const [name, setName] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [secretRef, setSecretRef] = useState('');
  const [allowPrivate, setAllowPrivate] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const openAdd = () => {
    setEditing(null);
    setKind('servicenow');
    setName('');
    setBaseUrl('');
    setSecretRef('');
    setAllowPrivate(false);
    setEnabled(true);
    setFormError(null);
    setDrawerOpen(true);
  };

  const openEdit = (conn: ConnectorConfig) => {
    setEditing(conn);
    setKind(conn.kind);
    setName(conn.name);
    setBaseUrl(conn.base_url);
    setSecretRef(conn.secret_ref ?? '');
    setAllowPrivate(Boolean(conn.allow_private));
    setEnabled(conn.enabled);
    setFormError(null);
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    if (!saving) {
      setDrawerOpen(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setActionError(null);

    if (!name.trim()) {
      setFormError('Connector name is required');
      return;
    }
    const urlErr = validateEndpointUrl(baseUrl, { allowedSchemes: ['http', 'https'] });
    if (urlErr) {
      setFormError(urlErr);
      return;
    }
    const secErr = validateSecretRef(secretRef);
    if (secErr) {
      setFormError(secErr);
      return;
    }

    const payload = {
      kind,
      name: name.trim(),
      base_url: baseUrl.trim(),
      secret_ref: secretRef.trim(),
      allow_private: allowPrivate,
      enabled,
    };

    if (dataMode === 'demo') {
      if (editing) {
        const next = connectors.map((item) =>
          item.id === editing.id
            ? {
                ...item,
                ...payload,
                has_secret: payload.secret_ref !== '',
              }
            : item,
        );
        dispatch(setConnectors(next));
        onNotify({ title: 'Connector updated (Demo)', description: payload.name, tone: 'ok' });
      } else {
        const created: ConnectorConfig = {
          id: `demo-conn-${Date.now()}`,
          tenant_id: 'default',
          ...payload,
          has_secret: payload.secret_ref !== '',
          last_sync_at: null,
          last_status: 'unconfigured',
        };
        dispatch(setConnectors([...connectors, created]));
        onNotify({ title: 'Connector added (Demo)', description: payload.name, tone: 'ok' });
      }
      setDrawerOpen(false);
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        const updated = await updateConnector(editing.id, payload, token);
        dispatch(setConnectors(connectors.map((item) => (item.id === editing.id ? updated : item))));
        onNotify({ title: 'Connector updated', description: updated.name, tone: 'ok' });
      } else {
        const created = await createConnector(payload, token);
        dispatch(setConnectors([...connectors, created]));
        onNotify({ title: 'Connector created', description: created.name, tone: 'ok' });
      }
      setDrawerOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save connector');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async (conn: ConnectorConfig) => {
    setActionError(null);
    const nextEnabled = !conn.enabled;
    if (dataMode === 'demo') {
      dispatch(
        setConnectors(
          connectors.map((item) =>
            item.id === conn.id ? { ...item, enabled: nextEnabled } : item,
          ),
        ),
      );
      return;
    }

    try {
      const updated = await updateConnector(conn.id, { enabled: nextEnabled }, token);
      dispatch(setConnectors(connectors.map((item) => (item.id === conn.id ? updated : item))));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update connector state');
    }
  };

  const handleSync = async (conn: ConnectorConfig) => {
    setActionError(null);
    setSyncingId(conn.id);

    if (dataMode === 'demo') {
      const now = new Date().toISOString();
      dispatch(
        setConnectors(
          connectors.map((item) =>
            item.id === conn.id
              ? { ...item, last_status: 'healthy', last_sync_at: now }
              : item,
          ),
        ),
      );
      setSyncingId(null);
      onNotify({ title: `Sync completed (Demo): ${conn.name}`, tone: 'ok' });
      return;
    }

    try {
      const res = await syncConnector(conn.id, token);
      dispatch(
        setConnectors(
          connectors.map((item) =>
            item.id === conn.id
              ? {
                  ...item,
                  last_status: res.status,
                  last_sync_at: res.synced_at ?? item.last_sync_at,
                }
              : item,
          ),
        ),
      );
      onNotify({
        title: `Sync ${res.status}: ${conn.name}`,
        description: res.detail,
        tone: statusTone(res.status) === 'ok' ? 'ok' : 'warn',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connector sync failed';
      setActionError(msg);
      onNotify({ title: 'Sync failed', description: msg, tone: 'crit' });
    } finally {
      setSyncingId(null);
    }
  };

  const handleDelete = async (conn: ConnectorConfig) => {
    setActionError(null);
    if (dataMode === 'demo') {
      dispatch(setConnectors(connectors.filter((item) => item.id !== conn.id)));
      onNotify({ title: 'Connector removed (Demo)', description: conn.name, tone: 'info' });
      return;
    }

    try {
      await deleteConnector(conn.id, token);
      dispatch(setConnectors(connectors.filter((item) => item.id !== conn.id)));
      onNotify({ title: 'Connector deleted', description: conn.name, tone: 'info' });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete connector');
    }
  };

  return (
    <div
      role="tabpanel"
      aria-label="Enterprise Connectors & Collectors"
      {...stylex.props(connectionsStyles.stack)}
    >
      <div {...stylex.props(connectionsStyles.toolbar)}>
        <h3 {...stylex.props(connectionsStyles.sectionTitle)}>
          Enterprise Connectors &amp; Collectors
        </h3>
        <Button type="button" variant="primary" onClick={openAdd}>
          Add Connector
        </Button>
      </div>

      {actionError ? (
        <div role="alert" {...stylex.props(connectionsStyles.errorBanner)}>
          {actionError}
        </div>
      ) : null}

      {connectors.length === 0 ? (
        <EmptyState
          icon="topology"
          title="No external tools or remote collectors yet"
          description="Connect ServiceNow, Dynatrace, ManageEngine, or monitor devices agentlessly via SNMP, WinRM, SSH, or Redfish."
          primaryAction={
            <Button
              type="button"
              variant="primary"
              onClick={onOpenRemoteMonitor ?? openAdd}
            >
              Monitor without installing
            </Button>
          }
          secondaryAction={
            <Button
              type="button"
              variant="secondary"
              onClick={() => dispatch(openHelpDrawer('connections'))}
            >
              Learn more
            </Button>
          }
        />
      ) : (
        <DataTable<ConnectorConfig>
          label="Enterprise Connectors and Collectors"
        columns={
          [
            { accessorKey: 'name', header: 'Name' },
            {
              accessorKey: 'kind',
              header: 'Kind',
              cell: ({ row }) => (
                <span {...stylex.props(connectionsStyles.monoCell)}>{row.original.kind}</span>
              ),
            },
            {
              accessorKey: 'base_url',
              header: 'Base URL',
              cell: ({ row }) => (
                <span {...stylex.props(connectionsStyles.monoCell)}>{row.original.base_url}</span>
              ),
            },
            {
              id: 'enabled',
              header: 'Enabled',
              accessorFn: (c) => (c.enabled ? 'Enabled' : 'Disabled'),
              cell: ({ row }) => (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => void handleToggleEnabled(row.original)}
                >
                  {row.original.enabled ? 'Enabled' : 'Disabled'}
                </Button>
              ),
            },
            {
              id: 'has_secret',
              header: 'Secret',
              accessorFn: (c) => (c.has_secret ? 'Secret Ref Set' : 'No Secret'),
              cell: ({ row }) => (
                <StatusPill
                  tone={row.original.has_secret ? 'ok' : 'neutral'}
                  label={row.original.has_secret ? 'Secret Ref Set' : 'No Secret'}
                />
              ),
            },
            {
              accessorKey: 'last_status',
              header: 'Status',
              cell: ({ row }) => (
                <StatusPill
                  tone={statusTone(row.original.last_status)}
                  label={row.original.last_status}
                />
              ),
            },
            {
              id: 'last_sync_at',
              header: 'Last Sync',
              accessorFn: (c) => c.last_sync_at ?? '—',
              cell: ({ row }) => (
                <span {...stylex.props(connectionsStyles.monoCell)}>
                  {row.original.last_sync_at ?? '—'}
                </span>
              ),
            },
            {
              id: 'actions',
              header: 'Actions',
              enableSorting: false,
              cell: ({ row }) => (
                <div {...stylex.props(connectionsStyles.actions)}>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={syncingId === row.original.id}
                    onClick={() => void handleSync(row.original)}
                  >
                    {syncingId === row.original.id ? 'Syncing...' : 'Sync Now'}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => openEdit(row.original)}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    onClick={() => void handleDelete(row.original)}
                  >
                    Delete
                  </Button>
                </div>
              ),
            },
          ] satisfies ColumnDef<ConnectorConfig>[]
        }
        queryKey={['connections-connectors', connectors.length, syncingId ?? '']}
        fetchPage={(page) => Promise.resolve(paginateArray(connectors, page, 25))}
        initialPage={paginateArray(connectors, 0, 25)}
        height={400}
        initialSkeletonRows={8}
        getRowId={(conn) => conn.id}
        emptyMessage="No enterprise connectors or collectors configured yet."
      />
      )}

      {drawerOpen ? (
        <Drawer
          open={true}
          onClose={closeDrawer}
          side="right"
          title={editing ? 'Edit Connector' : 'Add Connector'}
          description={`Configure a ServiceNow, Dynatrace, ManageEngine, or ${t('common.remoteMonitoring').toLowerCase()} source.`}
          footer={
            <>
              <Button type="button" variant="secondary" disabled={saving} onClick={closeDrawer}>
                Cancel
              </Button>
              <Button type="submit" form="connector-form" variant="primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Connector'}
              </Button>
            </>
          }
        >
          <form
            id="connector-form"
            onSubmit={(e) => void handleSubmit(e)}
            {...stylex.props(connectionsStyles.formStack)}
          >
            {formError ? (
              <div role="alert" {...stylex.props(connectionsStyles.errorBanner)}>
                {formError}
              </div>
            ) : null}

            <label {...stylex.props(connectionsStyles.fieldLabel)}>
              <span>Kind</span>
              <Select
                aria-label="Connector Kind"
                value={kind}
                disabled={saving}
                onChange={(e) => setKind(e.target.value as ConnectorKind)}
              >
                {CONNECTOR_KINDS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </label>

            <label {...stylex.props(connectionsStyles.fieldLabel)}>
              <span>Name</span>
              <Input
                aria-label="Connector Name"
                value={name}
                disabled={saving}
                onChange={(e) => setName(e.target.value)}
                placeholder="ServiceNow CMDB Prod"
              />
            </label>

            <label {...stylex.props(connectionsStyles.fieldLabel)}>
              <span>Base URL</span>
              <Input
                aria-label="Connector Base URL"
                value={baseUrl}
                disabled={saving}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://cmdb.corp.internal"
              />
            </label>

            <label {...stylex.props(connectionsStyles.checkboxRow)}>
              <input
                type="checkbox"
                aria-label="Connector Enabled"
                checked={enabled}
                disabled={saving}
                onChange={(e) => setEnabled(e.target.checked)}
              />
              <span>Connector enabled</span>
            </label>

            <SecretRefField value={secretRef} onChange={setSecretRef} disabled={saving} />

            <AllowPrivateField
              checked={allowPrivate}
              onChange={setAllowPrivate}
              disabled={saving}
            />
          </form>
        </Drawer>
      ) : null}
    </div>
  );
}
