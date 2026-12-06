import { fetchEventSource } from '@microsoft/fetch-event-source';
import { apiFetch } from '@hummingbird/shell';

export type TimeWindow = '15m' | '1h' | '6h';
export type StreamStatus = 'connecting' | 'live' | 'error';
export type StreamSource = 'gateway' | 'clickhouse';
export type PromqlAggregation = 'none' | 'avg' | 'sum' | 'min' | 'max';
export type ResultViewMode = 'range' | 'instant';

export interface MetricPoint {
  timestamp: string;
  value: number;
  host_id: string;
  metric_name: string;
  unit: string;
}

export interface MetricsQueryParams {
  metric_name: string;
  host_id?: string;
  window: TimeWindow;
}

export interface MetricsStreamParams {
  metric_name: string;
  host_id?: string;
  since?: string;
  source?: StreamSource;
}

export interface PromqlMatrixSeries {
  metric: Record<string, string>;
  values: [number, string][];
}

export interface PromqlVectorSample {
  metric: Record<string, string>;
  value: [number, string];
}

export interface PromqlQueryRangeResponse {
  status: 'success' | 'error';
  data?: {
    resultType: 'matrix';
    result: PromqlMatrixSeries[];
  };
  errorType?: string;
  error?: string;
}

export interface PromqlQueryResponse {
  status: 'success' | 'error';
  data?: {
    resultType: 'vector';
    result: PromqlVectorSample[];
  };
  errorType?: string;
  error?: string;
}

interface PromqlLabelsResponse {
  status: 'success' | 'error';
  data?: string[];
  error?: string;
}

interface PromqlSeriesResponse {
  status: 'success' | 'error';
  data?: Record<string, string>[];
  error?: string;
}

interface MetricsQueryResponse {
  points?: MetricPoint[];
}

function buildSearchParams(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, value);
    }
  }
  return search.toString();
}

export function buildPromqlExpression(opts: {
  metric: string;
  aggregation: PromqlAggregation;
  hostId?: string;
  byLabel?: string;
}): string {
  const metricName = opts.metric.trim() || 'system.cpu.utilization';
  const host = opts.hostId?.trim();
  const matcher = host ? `{host_id="${host.replace(/"/g, '\\"')}"}` : '';
  const selector = `${metricName}${matcher}`;
  if (opts.aggregation === 'none') {
    return selector;
  }
  const byLabel = opts.byLabel?.trim();
  const byClause = byLabel ? ` by (${byLabel})` : '';
  return `${opts.aggregation}${byClause}(${selector})`;
}

export async function fetchPromqlQuery(
  params: { query: string; time?: string },
  token: string,
  signal?: AbortSignal,
): Promise<PromqlVectorSample[]> {
  const qs = buildSearchParams({
    query: params.query,
    time: params.time,
  });
  const payload = await apiFetch<PromqlQueryResponse>(`/api/v1/query?${qs}`, token, {
    method: 'GET',
    signal,
  });
  if (payload.status === 'error') {
    throw new Error(payload.error ?? 'PromQL instant query failed');
  }
  return payload.data?.result ?? [];
}

export async function fetchPromqlQueryRange(
  params: { query: string; start: string; end: string; step: string },
  token: string,
  signal?: AbortSignal,
): Promise<PromqlMatrixSeries[]> {
  const qs = buildSearchParams({
    query: params.query,
    start: params.start,
    end: params.end,
    step: params.step,
  });
  const payload = await apiFetch<PromqlQueryRangeResponse>(`/api/v1/query_range?${qs}`, token, {
    method: 'GET',
    signal,
  });
  if (payload.status === 'error') {
    throw new Error(payload.error ?? 'PromQL range query failed');
  }
  return payload.data?.result ?? [];
}

export async function fetchPromqlLabels(
  token: string,
  signal?: AbortSignal,
  matchExpr?: string,
): Promise<string[]> {
  const qs = matchExpr?.trim()
    ? `?${new URLSearchParams({ 'match[]': matchExpr.trim() }).toString()}`
    : '';
  const payload = await apiFetch<PromqlLabelsResponse>(`/api/v1/labels${qs}`, token, {
    method: 'GET',
    signal,
  });
  if (payload.status === 'error') {
    throw new Error(payload.error ?? 'PromQL labels query failed');
  }
  return Array.isArray(payload.data) ? payload.data : [];
}

export async function fetchPromqlSeries(
  matchExpr: string,
  token: string,
  signal?: AbortSignal,
): Promise<Record<string, string>[]> {
  const trimmed = matchExpr.trim();
  const qs = trimmed
    ? `?${new URLSearchParams({ 'match[]': trimmed }).toString()}`
    : '';
  const payload = await apiFetch<PromqlSeriesResponse>(`/api/v1/series${qs}`, token, {
    method: 'GET',
    signal,
  });
  if (payload.status === 'error') {
    throw new Error(payload.error ?? 'PromQL series query failed');
  }
  return Array.isArray(payload.data) ? payload.data : [];
}

export async function fetchPromqlLabelValues(
  labelName: string,
  token: string,
  signal?: AbortSignal,
): Promise<string[]> {
  const encodedName = encodeURIComponent(labelName);
  const payload = await apiFetch<PromqlLabelsResponse>(
    `/api/v1/label/${encodedName}/values`,
    token,
    {
      method: 'GET',
      signal,
    },
  );
  if (payload.status === 'error') {
    throw new Error(payload.error ?? `PromQL label values query failed for ${labelName}`);
  }
  return Array.isArray(payload.data) ? payload.data : [];
}

export async function fetchMetricsQuery(
  params: MetricsQueryParams,
  token: string,
  signal?: AbortSignal,
): Promise<MetricPoint[]> {
  const qs = buildSearchParams({
    metric_name: params.metric_name,
    host_id: params.host_id,
    window: params.window,
  });

  const response = await fetch(`/api/v1/metrics/query?${qs}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
    signal,
  });

  if (!response.ok) {
    throw new Error(`Metrics query failed: HTTP ${response.status}`);
  }

  const payload = (await response.json()) as MetricsQueryResponse | MetricPoint[];
  if (Array.isArray(payload)) {
    return payload;
  }
  return Array.isArray(payload.points) ? payload.points : [];
}

export async function streamMetrics(
  params: MetricsStreamParams,
  token: string,
  onSample: (point: MetricPoint) => void,
  onStatus: (status: StreamStatus) => void,
  signal: AbortSignal,
): Promise<void> {
  const qs = buildSearchParams({
    metric_name: params.metric_name,
    host_id: params.host_id,
    since: params.since,
    source: params.source,
  });

  onStatus('connecting');

  await fetchEventSource(`/api/v1/metrics/stream?${qs}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'text/event-stream',
    },
    signal,
    async onopen(response) {
      if (response.ok) {
        onStatus('live');
        return;
      }
      onStatus('error');
      throw new Error(`SSE stream failed to open: HTTP ${response.status}`);
    },
    onmessage(event) {
      if (event.event !== 'sample' || !event.data) {
        return;
      }
      try {
        const point = JSON.parse(event.data) as MetricPoint;
        onSample(point);
      } catch {
        // Ignore malformed SSE payloads
      }
    },
    onerror(err) {
      if (signal.aborted) {
        return;
      }
      onStatus('error');
      throw err;
    },
    onclose() {
      if (!signal.aborted) {
        onStatus('error');
      }
    },
  });
}
