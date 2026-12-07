import { useCallback, useEffect, useState, type FormEvent } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Button,
  Card,
  CardListSkeleton,
  ErrorPanel,
  Input,
  Modal,
  Select,
  StatusPill,
} from '@hummingbird/design-system';
import {
  serializeApiError,
  useAppDispatch,
  useAppSelector,
  useI18n,
} from '@hummingbird/shell';
import {
  deleteTenantData,
  exportTenantData,
  fetchAiEngineConfig,
  fetchPrivacyEgressCheck,
  fetchPrivacySettings,
  fetchRetentionPolicy,
  updateAiEngineConfig,
  updatePrivacySettings,
  updateRetentionPolicy,
  type AiEngineConfig,
  type PrivacyEgressCheck,
  type PrivacySettings,
  type RetentionPolicy,
} from '../adminApi';
import {
  setAdminError,
  setAiEngineConfig,
  setEgressCheck,
  setPrivacySettings,
  setRetentionPolicy,
} from '../adminSlice';
import { adminStyles } from '../admin.stylex';

const DEFAULT_STORAGE_LOCATIONS: NonNullable<PrivacySettings['storage_locations']> = [
  {
    store: 'ClickHouse (local)',
    purpose: 'Time-series metrics, logs, and traces',
    location: 'Self-hosted local cluster',
  },
  {
    store: 'PostgreSQL (local)',
    purpose: 'Configuration, users, RBAC, and immutable audit log',
    location: 'Self-hosted local cluster',
  },
  {
    store: 'Valkey (local)',
    purpose: 'Short-lived query cache and rate-limit counters',
    location: 'Self-hosted local cluster',
  },
  {
    store: 'SeaweedFS (local)',
    purpose: 'Support bundles, reports, and attachments',
    location: 'Self-hosted local cluster',
  },
];

const DEFAULT_PII_RULES: Record<string, boolean> = {
  mask_emails: true,
  mask_ips: true,
  mask_tokens: true,
  mask_keys: true,
};

const PII_RULE_LABELS: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'mask_emails', label: 'Mask email addresses (user@domain)' },
  { key: 'mask_ips', label: 'Mask IPv4/IPv6 addresses' },
  { key: 'mask_tokens', label: 'Mask bearer tokens and JWTs' },
  { key: 'mask_keys', label: 'Mask API keys and secret values' },
];

const DEMO_RETENTION: RetentionPolicy = {
  metrics_raw_days: 30,
  metrics_rollup_days: 365,
  logs_days: 30,
  traces_days: 14,
  audit_days: 365,
};

const DEMO_PRIVACY: PrivacySettings = {
  pii_masking_rules: { ...DEFAULT_PII_RULES },
  storage_locations: DEFAULT_STORAGE_LOCATIONS,
};

const DEMO_AI_ENGINE: AiEngineConfig = {
  provider: 'template',
  endpoint_url: 'http://localhost:11434',
  model_name: 'llama3.1:8b-instruct',
  pii_masking_enabled: true,
  rag_enabled: true,
};

const DEMO_EGRESS_CHECK: PrivacyEgressCheck = {
  data_never_leaves: true,
  ai_provider: 'template',
  ai_endpoint_url: 'http://localhost:11434',
  warnings: [],
  checked_at: '2026-12-07T00:00:00Z',
};

function triggerJsonDownload(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function DataPrivacySection() {
  const { t } = useI18n();
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
  const dataMode = useAppSelector((s) => s.uiShell.dataMode);
  const activeTenantId = useAppSelector((s) => s.uiShell.activeTenantId);
  const adminState = useAppSelector((s) => s.admin);

  const retention = adminState?.retention ?? null;
  const privacy = adminState?.privacy ?? null;
  const aiEngine = adminState?.aiEngine ?? null;
  const egressCheck = adminState?.egressCheck ?? null;

  const [loading, setLoading] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [metricsRawDays, setMetricsRawDays] = useState('30');
  const [metricsRollupDays, setMetricsRollupDays] = useState('365');
  const [logsDays, setLogsDays] = useState('30');
  const [tracesDays, setTracesDays] = useState('14');
  const [auditDays, setAuditDays] = useState('365');
  const [savingRetention, setSavingRetention] = useState(false);

  const [piiRules, setPiiRules] = useState<Record<string, boolean>>({ ...DEFAULT_PII_RULES });
  const [savingPii, setSavingPii] = useState(false);

  const [aiProvider, setAiProvider] = useState<AiEngineConfig['provider']>('template');
  const [aiEndpointUrl, setAiEndpointUrl] = useState('');
  const [aiModelName, setAiModelName] = useState('');
  const [aiPiiMasking, setAiPiiMasking] = useState(true);
  const [aiRagEnabled, setAiRagEnabled] = useState(true);
  const [savingAi, setSavingAi] = useState(false);

  const [exporting, setExporting] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  const syncFormsFromData = useCallback(
    (
      nextRetention: RetentionPolicy,
      nextPrivacy: PrivacySettings,
      nextAi: AiEngineConfig,
    ) => {
      setMetricsRawDays(String(nextRetention.metrics_raw_days));
      setMetricsRollupDays(String(nextRetention.metrics_rollup_days));
      setLogsDays(String(nextRetention.logs_days));
      setTracesDays(String(nextRetention.traces_days));
      setAuditDays(String(nextRetention.audit_days));

      setPiiRules({
        ...DEFAULT_PII_RULES,
        ...(nextPrivacy.pii_masking_rules ?? {}),
      });

      setAiProvider(nextAi.provider);
      setAiEndpointUrl(nextAi.endpoint_url ?? '');
      setAiModelName(nextAi.model_name ?? '');
      setAiPiiMasking(Boolean(nextAi.pii_masking_enabled));
      setAiRagEnabled(Boolean(nextAi.rag_enabled));
    },
    [],
  );

  const loadData = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setLocalError(null);
      if (dataMode === 'demo') {
        dispatch(setRetentionPolicy(DEMO_RETENTION));
        dispatch(setPrivacySettings(DEMO_PRIVACY));
        dispatch(setAiEngineConfig(DEMO_AI_ENGINE));
        dispatch(setEgressCheck(DEMO_EGRESS_CHECK));
        syncFormsFromData(DEMO_RETENTION, DEMO_PRIVACY, DEMO_AI_ENGINE);
        setLoading(false);
        return;
      }
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const [ret, priv, ai, egress] = await Promise.all([
          fetchRetentionPolicy(token, signal),
          fetchPrivacySettings(token, signal),
          fetchAiEngineConfig(token, signal),
          fetchPrivacyEgressCheck(token, signal),
        ]);
        if (signal?.aborted) {
          return;
        }
        dispatch(setRetentionPolicy(ret));
        dispatch(setPrivacySettings(priv));
        dispatch(setAiEngineConfig(ai));
        dispatch(setEgressCheck(egress));
        syncFormsFromData(ret, priv, ai);
      } catch (err) {
        if (signal?.aborted) {
          return;
        }
        const serialized = serializeApiError(err);
        setLocalError(serialized.message);
        dispatch(setAdminError(serialized));
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [dataMode, dispatch, syncFormsFromData, token],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  async function handleSaveRetention(event: FormEvent) {
    event.preventDefault();
    setLocalError(null);
    setStatusMessage(null);
    const payload: Omit<RetentionPolicy, 'updated_at'> = {
      metrics_raw_days: Math.max(1, Number.parseInt(metricsRawDays, 10) || 30),
      metrics_rollup_days: Math.max(1, Number.parseInt(metricsRollupDays, 10) || 365),
      logs_days: Math.max(1, Number.parseInt(logsDays, 10) || 30),
      traces_days: Math.max(1, Number.parseInt(tracesDays, 10) || 14),
      audit_days: Math.max(1, Number.parseInt(auditDays, 10) || 365),
    };
    setSavingRetention(true);
    try {
      if (dataMode === 'demo' || !token) {
        dispatch(setRetentionPolicy(payload));
        setStatusMessage('Retention policy updated (demo).');
        return;
      }
      const updated = await updateRetentionPolicy(payload, token);
      dispatch(setRetentionPolicy(updated));
      setStatusMessage('Retention policy saved.');
    } catch (err) {
      setLocalError(serializeApiError(err).message);
    } finally {
      setSavingRetention(false);
    }
  }

  async function handleSavePii(event: FormEvent) {
    event.preventDefault();
    setLocalError(null);
    setStatusMessage(null);
    setSavingPii(true);
    try {
      if (dataMode === 'demo' || !token) {
        dispatch(
          setPrivacySettings({
            ...(privacy ?? DEMO_PRIVACY),
            pii_masking_rules: { ...piiRules },
          }),
        );
        setStatusMessage('PII masking rules updated (demo).');
        return;
      }
      const updated = await updatePrivacySettings({ pii_masking_rules: piiRules }, token);
      dispatch(setPrivacySettings(updated));
      setStatusMessage('PII masking rules saved.');
    } catch (err) {
      setLocalError(serializeApiError(err).message);
    } finally {
      setSavingPii(false);
    }
  }

  async function handleSaveAi(event: FormEvent) {
    event.preventDefault();
    setLocalError(null);
    setStatusMessage(null);
    const payload: AiEngineConfig = {
      ...(aiEngine ?? {}),
      provider: aiProvider,
      endpoint_url: aiEndpointUrl.trim(),
      model_name: aiModelName.trim(),
      pii_masking_enabled: aiPiiMasking,
      rag_enabled: aiRagEnabled,
    };
    setSavingAi(true);
    try {
      if (dataMode === 'demo' || !token) {
        dispatch(setAiEngineConfig(payload));
        const isLocal =
          payload.provider === 'template' ||
          payload.provider === 'disabled' ||
          /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|ollama|vllm)(:|\/|$)/i.test(
            payload.endpoint_url,
          );
        dispatch(
          setEgressCheck({
            data_never_leaves: isLocal,
            ai_provider: payload.provider,
            ai_endpoint_url: payload.endpoint_url,
            warnings: isLocal
              ? []
              : ['AI endpoint points outside localhost or cluster-local services.'],
            checked_at: new Date().toISOString(),
          }),
        );
        setStatusMessage('Local AI engine settings updated (demo).');
        return;
      }
      const updated = await updateAiEngineConfig(payload, token);
      dispatch(setAiEngineConfig(updated));
      const refreshedEgress = await fetchPrivacyEgressCheck(token);
      dispatch(setEgressCheck(refreshedEgress));
      setStatusMessage('Local AI engine settings saved and egress verified.');
    } catch (err) {
      setLocalError(serializeApiError(err).message);
    } finally {
      setSavingAi(false);
    }
  }

  async function handleExportWorkspace() {
    setLocalError(null);
    setStatusMessage(null);
    setExporting(true);
    try {
      if (dataMode === 'demo' || !token) {
        triggerJsonDownload(`hummingbird-workspace-${activeTenantId}-export.json`, {
          tenant_id: activeTenantId,
          exported_at: new Date().toISOString(),
          retention: retention ?? DEMO_RETENTION,
          privacy: privacy ?? DEMO_PRIVACY,
        });
        setStatusMessage('Workspace export downloaded.');
        return;
      }
      const payload = await exportTenantData(token);
      triggerJsonDownload(`hummingbird-workspace-${activeTenantId}-export.json`, payload);
      setStatusMessage('Workspace export downloaded.');
    } catch (err) {
      setLocalError(serializeApiError(err).message);
    } finally {
      setExporting(false);
    }
  }

  async function handleConfirmDeleteWorkspace() {
    if (deleteConfirmText.trim() !== activeTenantId) {
      return;
    }
    setLocalError(null);
    setStatusMessage(null);
    setDeleting(true);
    try {
      if (dataMode === 'demo' || !token) {
        setDeleteModalOpen(false);
        setDeleteConfirmText('');
        setStatusMessage(`Workspace ${activeTenantId} data deletion simulated (demo).`);
        return;
      }
      const result = await deleteTenantData(deleteConfirmText.trim(), token);
      setDeleteModalOpen(false);
      setDeleteConfirmText('');
      setStatusMessage(
        `Deleted ${result.deleted_records} workspace records (${result.status}).`,
      );
    } catch (err) {
      setLocalError(serializeApiError(err).message);
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return <CardListSkeleton cards={4} label="Loading data and privacy settings" />;
  }

  const storageLocations = privacy?.storage_locations?.length
    ? privacy.storage_locations
    : DEFAULT_STORAGE_LOCATIONS;
  const dataNeverLeaves = egressCheck?.data_never_leaves !== false;

  return (
    <div {...stylex.props(adminStyles.stack)}>
      {localError ? (
        <ErrorPanel
          title="Data & Privacy action failed"
          error={{ message: localError }}
          onRetry={() => void loadData()}
        />
      ) : null}

      {statusMessage ? (
        <div role="status" {...stylex.props(adminStyles.secretBanner)}>
          {statusMessage}
        </div>
      ) : null}

      <Card>
        <div {...stylex.props(adminStyles.toolbar)}>
          <div>
            <h2 {...stylex.props(adminStyles.title)}>Where your data is stored</h2>
            <p {...stylex.props(adminStyles.itemMeta)}>
              {t('admin.dataPrivacy.description')}
            </p>
          </div>
          <StatusPill
            tone={dataNeverLeaves ? 'ok' : 'warn'}
            label={
              dataNeverLeaves
                ? t('admin.dataPrivacy.dataNeverLeaves')
                : 'External AI egress detected'
            }
            icon="shield"
          />
        </div>
        <div {...stylex.props(adminStyles.sectionGrid)}>
          {storageLocations.map((loc) => (
            <div key={loc.store} {...stylex.props(adminStyles.twoColCompare)}>
              <div>
                <div {...stylex.props(adminStyles.itemTitle)}>{loc.store}</div>
                <div {...stylex.props(adminStyles.itemMeta)}>{loc.purpose}</div>
              </div>
              <div>
                <StatusPill tone="ok" label={loc.location} />
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h2 {...stylex.props(adminStyles.title)}>{t('admin.dataPrivacy.retentionTitle')}</h2>
        <p {...stylex.props(adminStyles.itemMeta)}>
          Configure local retention windows in days for raw metrics, rollups, logs, traces, and audit history.
        </p>
        <form onSubmit={handleSaveRetention}>
          <div {...stylex.props(adminStyles.formGrid)}>
            <label {...stylex.props(adminStyles.fieldLabel)}>
              <span>Raw metrics (days)</span>
              <Input
                type="number"
                min={1}
                value={metricsRawDays}
                onChange={(e) => setMetricsRawDays(e.target.value)}
              />
            </label>
            <label {...stylex.props(adminStyles.fieldLabel)}>
              <span>Metric rollups (days)</span>
              <Input
                type="number"
                min={1}
                value={metricsRollupDays}
                onChange={(e) => setMetricsRollupDays(e.target.value)}
              />
            </label>
            <label {...stylex.props(adminStyles.fieldLabel)}>
              <span>Logs (days)</span>
              <Input
                type="number"
                min={1}
                value={logsDays}
                onChange={(e) => setLogsDays(e.target.value)}
              />
            </label>
            <label {...stylex.props(adminStyles.fieldLabel)}>
              <span>Traces (days)</span>
              <Input
                type="number"
                min={1}
                value={tracesDays}
                onChange={(e) => setTracesDays(e.target.value)}
              />
            </label>
            <label {...stylex.props(adminStyles.fieldLabel)}>
              <span>Audit log (days)</span>
              <Input
                type="number"
                min={1}
                value={auditDays}
                onChange={(e) => setAuditDays(e.target.value)}
              />
            </label>
          </div>
          <div {...stylex.props(adminStyles.actions)}>
            <Button type="submit" variant="primary" disabled={savingRetention}>
              {savingRetention ? 'Saving…' : 'Save retention policy'}
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <h2 {...stylex.props(adminStyles.title)}>{t('admin.dataPrivacy.piiMaskingTitle')}</h2>
        <p {...stylex.props(adminStyles.itemMeta)}>
          Automatically redact sensitive identifiers before logs or incident summaries are stored or sent to the local AI engine.
        </p>
        <form onSubmit={handleSavePii}>
          <div {...stylex.props(adminStyles.formGrid)}>
            {PII_RULE_LABELS.map((rule) => (
              <label key={rule.key} {...stylex.props(adminStyles.fieldLabel)}>
                <span>{rule.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(piiRules[rule.key])}
                  onChange={(e) =>
                    setPiiRules((prev) => ({
                      ...prev,
                      [rule.key]: e.target.checked,
                    }))
                  }
                />
              </label>
            ))}
          </div>
          <div {...stylex.props(adminStyles.actions)}>
            <Button type="submit" variant="primary" disabled={savingPii}>
              {savingPii ? 'Saving…' : 'Save PII rules'}
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <div {...stylex.props(adminStyles.toolbar)}>
          <div>
            <h2 {...stylex.props(adminStyles.title)}>{t('admin.dataPrivacy.aiSettingsTitle')}</h2>
            <p {...stylex.props(adminStyles.itemMeta)}>
              Configure the on-prem AI provider and verify zero external network egress.
            </p>
          </div>
          <StatusPill
            tone={dataNeverLeaves ? 'ok' : 'warn'}
            label={dataNeverLeaves ? 'Data never leaves' : 'Review egress endpoint'}
            icon="shield"
          />
        </div>
        {egressCheck?.warnings && egressCheck.warnings.length > 0 ? (
          <div role="alert" {...stylex.props(adminStyles.warningBanner)}>
            {egressCheck.warnings.join(' ')}
          </div>
        ) : null}
        <form onSubmit={handleSaveAi}>
          <div {...stylex.props(adminStyles.formGrid)}>
            <label {...stylex.props(adminStyles.fieldLabel)}>
              <span>AI provider</span>
              <Select
                value={aiProvider}
                onChange={(e) => setAiProvider(e.target.value as AiEngineConfig['provider'])}
              >
                <option value="template">Deterministic template (no LLM)</option>
                <option value="ollama">Local Ollama</option>
                <option value="vllm">Local vLLM</option>
                <option value="disabled">Disabled</option>
              </Select>
            </label>
            <label {...stylex.props(adminStyles.fieldLabel)}>
              <span>Model name</span>
              <Input
                value={aiModelName}
                onChange={(e) => setAiModelName(e.target.value)}
                placeholder="llama3.1:8b-instruct"
              />
            </label>
            <label {...stylex.props(adminStyles.fieldLabel)}>
              <span>Local endpoint URL</span>
              <Input
                value={aiEndpointUrl}
                onChange={(e) => setAiEndpointUrl(e.target.value)}
                placeholder="http://localhost:11434"
              />
            </label>
            <label {...stylex.props(adminStyles.fieldLabel)}>
              <span>Mask PII before AI inference</span>
              <input
                type="checkbox"
                checked={aiPiiMasking}
                onChange={(e) => setAiPiiMasking(e.target.checked)}
              />
            </label>
            <label {...stylex.props(adminStyles.fieldLabel)}>
              <span>Enable local RAG runbook retrieval</span>
              <input
                type="checkbox"
                checked={aiRagEnabled}
                onChange={(e) => setAiRagEnabled(e.target.checked)}
              />
            </label>
          </div>
          <div {...stylex.props(adminStyles.actions)}>
            <Button type="submit" variant="primary" disabled={savingAi}>
              {savingAi ? 'Saving…' : 'Save AI settings'}
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <div {...stylex.props(adminStyles.cardRow)}>
          <div>
            <h2 {...stylex.props(adminStyles.title)}>Workspace data export & deletion</h2>
            <p {...stylex.props(adminStyles.itemMeta)}>
              Export a JSON snapshot of workspace data or permanently delete all data for tenant{' '}
              <code>{activeTenantId}</code>.
            </p>
          </div>
          <div {...stylex.props(adminStyles.actions)}>
            <Button
              type="button"
              variant="secondary"
              disabled={exporting}
              onClick={() => void handleExportWorkspace()}
            >
              {exporting ? 'Exporting…' : t('admin.dataPrivacy.exportData')}
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => {
                setDeleteConfirmText('');
                setDeleteModalOpen(true);
              }}
            >
              {t('admin.dataPrivacy.deleteData')}
            </Button>
          </div>
        </div>
      </Card>

      <Modal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="Confirm workspace data deletion"
        description={`This permanently removes telemetry and configuration records for workspace "${activeTenantId}".`}
        size="sm"
        footer={
          <div {...stylex.props(adminStyles.actions)}>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDeleteModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={deleting || deleteConfirmText.trim() !== activeTenantId}
              onClick={() => void handleConfirmDeleteWorkspace()}
            >
              {deleting ? 'Deleting…' : 'Permanently delete'}
            </Button>
          </div>
        }
      >
        <div {...stylex.props(adminStyles.stack)}>
          <div {...stylex.props(adminStyles.warningBanner)}>
            Type the workspace ID <strong>{activeTenantId}</strong> below to confirm deletion.
          </div>
          <label {...stylex.props(adminStyles.fieldLabel)}>
            <span>Workspace ID confirmation</span>
            <Input
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder={activeTenantId}
            />
          </label>
        </div>
      </Modal>
    </div>
  );
}
