import { useEffect, useState, type FormEvent } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Badge,
  Button,
  Card,
  CardListSkeleton,
  EmptyState,
  Input,
  Select,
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

export function AlertRuleBuilderView() {
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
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

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      dispatch(setRulesLoading(true));
      try {
        const items = await fetchAlertRules(token, controller.signal);
        if (active && !controller.signal.aborted) {
          dispatch(setRules(items));
        }
      } catch (err) {
        if (active && !controller.signal.aborted) {
          dispatch(setRulesError(err instanceof Error ? err.message : 'Failed to load rules'));
        }
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [dispatch, token]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const created = await createAlertRule(
        {
          name: name.trim(),
          metric_name: metricName.trim(),
          aggregation,
          operator,
          threshold: Number(threshold),
          window_seconds: Number(windowSeconds),
          severity,
          enabled: true,
        },
        token,
      );
      dispatch(addRule(created));
    } catch (err) {
      dispatch(setRulesError(err instanceof Error ? err.message : 'Failed to create rule'));
    }
  };

  const handleToggle = async (rule: AlertRule) => {
    try {
      const updated = await toggleAlertRule(rule.id, !rule.enabled, token);
      dispatch(updateRule(updated));
    } catch (err) {
      dispatch(setRulesError(err instanceof Error ? err.message : 'Failed to toggle rule'));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteAlertRule(id, token);
      dispatch(removeRule(id));
    } catch (err) {
      dispatch(setRulesError(err instanceof Error ? err.message : 'Failed to delete rule'));
    }
  };

  return (
    <div {...stylex.props(alertsStyles.stack)}>
      <Card>
        <h2 {...stylex.props(alertsStyles.title)}>Create Alert Rule</h2>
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
        rules.map((rule) => {
          const tone =
            rule.severity === 'critical' ? 'crit' : rule.severity === 'warning' ? 'warn' : 'ok';
          return (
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
                  <Badge tone={tone}>{rule.severity}</Badge>
                  <Button type="button" onClick={() => void handleToggle(rule)}>
                    {rule.enabled ? 'Disable' : 'Enable'}
                  </Button>
                  <Button type="button" variant="danger" onClick={() => void handleDelete(rule.id)}>
                    Delete
                  </Button>
                </div>
              </div>
            </Card>
          );
        })
      )}
    </div>
  );
}
