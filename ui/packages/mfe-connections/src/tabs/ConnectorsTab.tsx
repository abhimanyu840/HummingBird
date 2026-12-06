import { useState, type FormEvent } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Button,
  Card,
  Drawer,
  EmptyState,
  Input,
  Select,
  StatusPill,
  TableRegion,
  type StatusPillTone,
  type ToastItem,
} from '@hummingbird/design-system';
import { useAppDispatch, useAppSelector } from '@hummingbird/shell';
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
}

function statusTone(status: string): StatusPillTone {
  const s = status.toLowerCase();
  if (s === 'healthy' || s === 'ok' || s === 'synced') return 'ok';
  if (s === 'degraded' || s === 'warn') return 'warn';
  if (s === 'error' || s === 'failed' || s === 'critical') return 'crit';
  return 'neutral';
}

export function ConnectorsTab({ onNotify }: ConnectorsTabProps) {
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
        <Card>
          <EmptyState message="No enterprise connectors or collectors configured yet." />
        </Card>
      ) : (
        <TableRegion label="Enterprise Connectors and Collectors">
          <thead>
            <tr>
              <th {...stylex.props(connectionsStyles.th)}>Name</th>
              <th {...stylex.props(connectionsStyles.th)}>Kind</th>
              <th {...stylex.props(connectionsStyles.th)}>Base URL</th>
              <th {...stylex.props(connectionsStyles.th)}>Enabled</th>
              <th {...stylex.props(connectionsStyles.th)}>Secret</th>
              <th {...stylex.props(connectionsStyles.th)}>Status</th>
              <th {...stylex.props(connectionsStyles.th)}>Last Sync</th>
              <th {...stylex.props(connectionsStyles.th)}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {connectors.map((conn) => (
              <tr key={conn.id}>
                <td {...stylex.props(connectionsStyles.td)}>{conn.name}</td>
                <td {...stylex.props(connectionsStyles.td, connectionsStyles.monoCell)}>
                  {conn.kind}
                </td>
                <td {...stylex.props(connectionsStyles.td, connectionsStyles.monoCell)}>
                  {conn.base_url}
                </td>
                <td {...stylex.props(connectionsStyles.td)}>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => void handleToggleEnabled(conn)}
                  >
                    {conn.enabled ? 'Enabled' : 'Disabled'}
                  </Button>
                </td>
                <td {...stylex.props(connectionsStyles.td)}>
                  <StatusPill
                    tone={conn.has_secret ? 'ok' : 'neutral'}
                    label={conn.has_secret ? 'Secret Ref Set' : 'No Secret'}
                  />
                </td>
                <td {...stylex.props(connectionsStyles.td)}>
                  <StatusPill tone={statusTone(conn.last_status)} label={conn.last_status} />
                </td>
                <td {...stylex.props(connectionsStyles.td, connectionsStyles.monoCell)}>
                  {conn.last_sync_at ?? '—'}
                </td>
                <td {...stylex.props(connectionsStyles.td)}>
                  <div {...stylex.props(connectionsStyles.actions)}>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={syncingId === conn.id}
                      onClick={() => void handleSync(conn)}
                    >
                      {syncingId === conn.id ? 'Syncing...' : 'Sync Now'}
                    </Button>
                    <Button type="button" variant="secondary" onClick={() => openEdit(conn)}>
                      Edit
                    </Button>
                    <Button type="button" variant="danger" onClick={() => void handleDelete(conn)}>
                      Delete
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </TableRegion>
      )}

      {drawerOpen ? (
        <Drawer
          open={true}
          onClose={closeDrawer}
          side="right"
          title={editing ? 'Edit Connector' : 'Add Connector'}
          description="Configure a ServiceNow, Dynatrace, ManageEngine, or agentless collector."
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
