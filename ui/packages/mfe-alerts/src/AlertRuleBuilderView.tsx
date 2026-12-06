import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Button,
  Card,
  CardListSkeleton,
  Drawer,
  EmptyState,
  Input,
  KpiSparkCard,
  Select,
  StatusPill,
  ToastRegion,
  type ToastItem,
} from '@hummingbird/design-system';
import { useAppDispatch, useAppSelector } from '@hummingbird/shell';
import {
  createAlertRule,
  deleteAlertRule,
  fetchAlertRules,
  toggleAlertRule,
  type AlertRule,
} from './alertsApi';
import {
  addRule,
  removeRule,
  setRules,
  setRulesError,
  setRulesLoading,
  updateRule,
} from './alertsSlice';
import { alertsStyles } from './alerts.stylex';

const DEMO_RULES: AlertRule[] = [
  {
    id: 'demo-rule-1',
    name: 'Core Fleet CPU Saturation',
    metric_name: 'system.cpu.utilization',
    aggregation: 'avg',
    operator: '>',
    threshold: 85,
    window_seconds: 300,
    severity: 'critical',
    enabled: true,
  },
  {
    id: 'demo-rule-2',
    name: 'Kafka Consumer Lag Spike',
    metric_name: 'kafka.consumer.lag',
    aggregation: 'max',
    operator: '>',
    threshold: 10000,
    window_seconds: 180,
    severity: 'warning',
    enabled: true,
  },
  {
    id: 'demo-rule-3',
    name: 'ClickHouse Disk Watermark',
    metric_name: 'system.filesystem.utilization',
    aggregation: 'max',
    operator: '>=',
    threshold: 80,
    window_seconds: 600,
    severity: 'info',
    enabled: false,
  },
];

function severityToTone(sev: AlertRule['severity']): 'crit' | 'warn' | 'info' {
  if (sev === 'critical') return 'crit';
  if (sev === 'warning') return 'warn';
  return 'info';
}

export function AlertRuleBuilderView() {
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
  const dataMode = useAppSelector((s) => s.uiShell.dataMode);
  const activeTenantId = useAppSelector((s) => s.uiShell.activeTenantId);
  const alertsState = useAppSelector((s) => s.alerts);
  const rules = alertsState?.rules ?? [];
  const loading = alertsState?.loading ?? true;
  const error = alertsState?.error ?? null;

  const [name, setName] = useState('High CPU');
  const [metricName, setMetricName] = useState('system.cpu.utilization');
  const [aggregation, setAggregation] = useState<AlertRule['aggregation']>('avg');
  const [operator, setOperator] = useState<AlertRule['operator']>('>');
  const [threshold, setThreshold] = useState('85');
  const [windowSeconds, setWindowSeconds] = useState('300');
  const [severity, setSeverity] = useState<AlertRule['severity']>('critical');
  const [previewRule, setPreviewRule] = useState<AlertRule | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const prevDataModeRef = useRef(dataMode);
  const epochRef = useRef(0);

  const pushToast = (title: string, tone: ToastItem['tone'] = 'ok') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, title, tone }]);
  };

  useEffect(() => {
    const prevMode = prevDataModeRef.current;
    prevDataModeRef.current = dataMode;

    if (dataMode === 'demo') {
      epochRef.current += 1;
      dispatch(setRules(DEMO_RULES));
      return;
    }

    if (prevMode === 'demo') {
      dispatch(setRules([]));
    }

    epochRef.current += 1;
    const currentEpoch = epochRef.current;
    const controller = new AbortController();

    async function load() {
      dispatch(setRulesLoading(true));
      try {
        const items = await fetchAlertRules(token, controller.signal);
        if (!controller.signal.aborted && currentEpoch === epochRef.current) {
          dispatch(setRules(items));
        }
      } catch (err) {
        if (!controller.signal.aborted && currentEpoch === epochRef.current) {
          dispatch(setRulesError(err instanceof Error ? err.message : 'Failed to load rules'));
        }
      }
    }

    void load();
    return () => {
      controller.abort();
    };
  }, [dataMode, activeTenantId, dispatch, token]);

  const kpis = useMemo(() => {
    let active = 0;
    let critical = 0;
    let warning = 0;
    let disabled = 0;
    for (const r of rules) {
      if (r.enabled) active += 1;
      else disabled += 1;
      if (r.severity === 'critical') critical += 1;
      else if (r.severity === 'warning') warning += 1;
    }
    return { active, critical, warning, disabled };
  }, [rules]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const draft = {
      name: name.trim(),
      metric_name: metricName.trim(),
      aggregation,
      operator,
      threshold: Number(threshold),
      window_seconds: Number(windowSeconds),
      severity,
      enabled: true,
    };

    if (dataMode === 'demo') {
      const created: AlertRule = {
        ...draft,
        id: `demo-rule-${Date.now()}`,
      };
      dispatch(addRule(created));
      pushToast(`Created rule "${created.name}"`, 'ok');
      return;
    }

    try {
      const created = await createAlertRule(draft, token);
      dispatch(addRule(created));
      pushToast(`Created rule "${created.name}"`, 'ok');
    } catch (err) {
      dispatch(setRulesError(err instanceof Error ? err.message : 'Failed to create rule'));
    }
  };

  const handleToggle = async (rule: AlertRule) => {
    if (dataMode === 'demo') {
      dispatch(updateRule({ ...rule, enabled: !rule.enabled }));
      pushToast(`${rule.name} ${rule.enabled ? 'disabled' : 'enabled'}`, 'info');
      return;
    }
    try {
      const updated = await toggleAlertRule(rule.id, !rule.enabled, token);
      dispatch(updateRule(updated));
      pushToast(`${updated.name} ${updated.enabled ? 'enabled' : 'disabled'}`, 'info');
    } catch (err) {
      dispatch(setRulesError(err instanceof Error ? err.message : 'Failed to toggle rule'));
    }
  };

  const handleDelete = async (id: string) => {
    if (dataMode === 'demo') {
      dispatch(removeRule(id));
      pushToast('Alert rule deleted', 'warn');
      return;
    }
    try {
      await deleteAlertRule(id, token);
      dispatch(removeRule(id));
      pushToast('Alert rule deleted', 'warn');
    } catch (err) {
      dispatch(setRulesError(err instanceof Error ? err.message : 'Failed to delete rule'));
    }
  };

  return (
    <div {...stylex.props(alertsStyles.stack)}>
      <div {...stylex.props(alertsStyles.kpiStrip)}>
        <KpiSparkCard
          label="Active Rules"
          value={kpis.active}
          delta={`${rules.length} total`}
          deltaTone="ok"
          icon="alerts"
          sparkline={[2, 3, 3, 4, kpis.active]}
          sparklineTone="ok"
        />
        <KpiSparkCard
          label="Critical Rules"
          value={kpis.critical}
          delta={kpis.critical > 0 ? 'Page on-call' : 'Nominal'}
          deltaTone={kpis.critical > 0 ? 'crit' : 'ok'}
          sparkline={[1, 1, 2, 1, kpis.critical]}
          sparklineTone={kpis.critical > 0 ? 'crit' : 'ok'}
        />
        <KpiSparkCard
          label="Warning Rules"
          value={kpis.warning}
          deltaTone={kpis.warning > 0 ? 'warn' : 'ok'}
          sparkline={[1, 2, 1, 2, kpis.warning]}
          sparklineTone={kpis.warning > 0 ? 'warn' : 'ok'}
        />
        <KpiSparkCard
          label="Muted / Disabled"
          value={kpis.disabled}
          deltaTone="neutral"
          sparkline={[0, 1, 1, 1, kpis.disabled]}
        />
      </div>

      <Card>
        <div {...stylex.props(alertsStyles.titleRow)}>
          <h2 {...stylex.props(alertsStyles.title)}>Create Alert Rule</h2>
          <StatusPill
            tone={dataMode === 'demo' ? 'info' : 'ok'}
            label={dataMode === 'demo' ? 'Demo Evaluator' : 'Live Evaluator'}
            pulse={dataMode !== 'demo'}
          />
        </div>
        <form onSubmit={handleCreate} {...stylex.props(alertsStyles.formGrid)}>
          <label {...stylex.props(alertsStyles.label)}>
            <span>Rule Name</span>
            <Input aria-label="Rule Name" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label {...stylex.props(alertsStyles.label)}>
            <span>Metric Name</span>
            <Input
              aria-label="Rule Metric"
              value={metricName}
              onChange={(e) => setMetricName(e.target.value)}
            />
          </label>
          <label {...stylex.props(alertsStyles.label)}>
            <span>Aggregation</span>
            <Select
              aria-label="Aggregation"
              value={aggregation}
              onChange={(e) => setAggregation(e.target.value as AlertRule['aggregation'])}
            >
              <option value="avg">avg</option>
              <option value="max">max</option>
              <option value="min">min</option>
              <option value="sum">sum</option>
            </Select>
          </label>
          <label {...stylex.props(alertsStyles.label)}>
            <span>Operator</span>
            <Select
              aria-label="Operator"
              value={operator}
              onChange={(e) => setOperator(e.target.value as AlertRule['operator'])}
            >
              <option value=">">&gt;</option>
              <option value=">=">&gt;=</option>
              <option value="<">&lt;</option>
              <option value="<=">&lt;=</option>
              <option value="==">==</option>
            </Select>
          </label>
          <label {...stylex.props(alertsStyles.label)}>
            <span>Threshold</span>
            <Input
              aria-label="Threshold"
              type="number"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
            />
          </label>
          <label {...stylex.props(alertsStyles.label)}>
            <span>Window (s)</span>
            <Input
              aria-label="Window Seconds"
              type="number"
              value={windowSeconds}
              onChange={(e) => setWindowSeconds(e.target.value)}
            />
          </label>
          <label {...stylex.props(alertsStyles.label)}>
            <span>Severity</span>
            <Select
              aria-label="Rule Severity"
              value={severity}
              onChange={(e) => setSeverity(e.target.value as AlertRule['severity'])}
            >
              <option value="info">info</option>
              <option value="warning">warning</option>
              <option value="critical">critical</option>
            </Select>
          </label>
          <Button type="submit" variant="primary">
            Save Rule
          </Button>
        </form>
      </Card>

      {error && (
        <div role="alert" {...stylex.props(alertsStyles.errorBanner)}>
          {error}
        </div>
      )}

      {loading ? (
        <CardListSkeleton cards={3} label="Loading alert rules" />
      ) : rules.length === 0 ? (
        <Card>
          <EmptyState message="No alert rules configured yet." />
        </Card>
      ) : (
        rules.map((rule) => (
          <Card key={rule.id}>
            <div {...stylex.props(alertsStyles.ruleCard)}>
              <div>
                <h3 {...stylex.props(alertsStyles.ruleTitle)}>{rule.name}</h3>
                <p {...stylex.props(alertsStyles.ruleExpr)}>
                  {rule.aggregation}({rule.metric_name}) {rule.operator} {rule.threshold} over{' '}
                  {rule.window_seconds}s
                </p>
              </div>
              <div {...stylex.props(alertsStyles.actions)}>
                <StatusPill tone={severityToTone(rule.severity)} label={rule.severity} />
                <StatusPill
                  tone={rule.enabled ? 'ok' : 'neutral'}
                  label={rule.enabled ? 'enabled' : 'disabled'}
                  pulse={rule.enabled}
                />
                <Button type="button" onClick={() => setPreviewRule(rule)}>
                  Preview
                </Button>
                <Button type="button" onClick={() => void handleToggle(rule)}>
                  {rule.enabled ? 'Disable' : 'Enable'}
                </Button>
                <Button type="button" variant="danger" onClick={() => void handleDelete(rule.id)}>
                  Delete
                </Button>
              </div>
            </div>
          </Card>
        ))
      )}

      <Drawer
        open={Boolean(previewRule)}
        onClose={() => setPreviewRule(null)}
        title={previewRule ? previewRule.name : 'Rule Preview'}
        description="Compiled PromQL threshold condition"
        side="right"
      >
        {previewRule ? (
          <div {...stylex.props(alertsStyles.drawerSection)}>
            <div {...stylex.props(alertsStyles.actions)}>
              <StatusPill tone={severityToTone(previewRule.severity)} label={previewRule.severity} />
              <StatusPill
                tone={previewRule.enabled ? 'ok' : 'neutral'}
                label={previewRule.enabled ? 'enabled' : 'disabled'}
                pulse={previewRule.enabled}
              />
            </div>
            <pre {...stylex.props(alertsStyles.codeBlock)}>
              {`${previewRule.aggregation}(${previewRule.metric_name}[${previewRule.window_seconds}s]) ${previewRule.operator} ${previewRule.threshold}`}
            </pre>
          </div>
        ) : null}
      </Drawer>

      <ToastRegion
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
