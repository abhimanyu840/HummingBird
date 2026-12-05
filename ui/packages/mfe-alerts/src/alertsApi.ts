import { apiFetch } from '@hummingbird/shell';

export interface AlertRule {
  id: string;
  name: string;
  metric_name: string;
  aggregation: 'avg' | 'max' | 'min' | 'sum';
  operator: '>' | '>=' | '<' | '<=' | '==';
  threshold: number;
  window_seconds: number;
  severity: 'info' | 'warning' | 'critical';
  enabled: boolean;
}

export type CreateAlertRuleInput = Omit<AlertRule, 'id' | 'enabled'> & { enabled?: boolean };

interface RulesResponse {
  rules?: AlertRule[];
}

export async function fetchAlertRules(token: string, signal?: AbortSignal): Promise<AlertRule[]> {
  const payload = await apiFetch<RulesResponse | AlertRule[]>('/api/v1/alerts/rules', token, {
    method: 'GET',
    signal,
  });
  if (Array.isArray(payload)) {
    return payload;
  }
  return Array.isArray(payload.rules) ? payload.rules : [];
}

export async function createAlertRule(
  input: CreateAlertRuleInput,
  token: string,
): Promise<AlertRule> {
  return apiFetch<AlertRule>('/api/v1/alerts/rules', token, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function toggleAlertRule(
  id: string,
  enabled: boolean,
  token: string,
): Promise<AlertRule> {
  return apiFetch<AlertRule>(`/api/v1/alerts/rules/${encodeURIComponent(id)}`, token, {
    method: 'PATCH',
    body: JSON.stringify({ enabled }),
  });
}

export async function deleteAlertRule(id: string, token: string): Promise<void> {
  await apiFetch<void>(`/api/v1/alerts/rules/${encodeURIComponent(id)}`, token, {
    method: 'DELETE',
  });
}
