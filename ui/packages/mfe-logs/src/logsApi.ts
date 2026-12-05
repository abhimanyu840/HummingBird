import { apiFetch } from '@hummingbird/shell';

export type LogSeverity = 'ALL' | 'INFO' | 'WARN' | 'ERROR' | 'FATAL';

export interface LogEntry {
  timestamp: string;
  host_id: string;
  severity: string;
  service?: string;
  body: string;
}

export interface LogsQueryParams {
  host_id?: string;
  severity?: LogSeverity;
  search?: string;
  limit?: number;
}

interface LogsResponse {
  logs?: LogEntry[];
}

export async function fetchLogs(
  params: LogsQueryParams,
  token: string,
  signal?: AbortSignal,
): Promise<LogEntry[]> {
  const qs = new URLSearchParams();
  if (params.host_id?.trim()) {
    qs.set('host_id', params.host_id.trim());
  }
  if (params.severity && params.severity !== 'ALL') {
    qs.set('severity', params.severity);
  }
  if (params.search?.trim()) {
    qs.set('search', params.search.trim());
  }
  if (params.limit) {
    qs.set('limit', String(params.limit));
  }

  const query = qs.toString();
  const path = query ? `/api/v1/logs/query?${query}` : '/api/v1/logs/query';
  const payload = await apiFetch<LogsResponse | LogEntry[]>(path, token, {
    method: 'GET',
    signal,
  });

  if (Array.isArray(payload)) {
    return payload;
  }
  return Array.isArray(payload.logs) ? payload.logs : [];
}
