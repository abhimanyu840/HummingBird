import { apiFetch } from '@hummingbird/shell';

export interface HostSummary {
  host_id: string;
  last_seen: string;
  metric_count: number;
  status?: 'online' | 'stale' | 'offline';
  os?: string;
}

interface HostsResponse {
  hosts?: HostSummary[];
}

export async function fetchHosts(token: string, signal?: AbortSignal): Promise<HostSummary[]> {
  const payload = await apiFetch<HostsResponse | HostSummary[]>('/api/v1/hosts', token, {
    method: 'GET',
    signal,
  });
  if (Array.isArray(payload)) {
    return payload;
  }
  return Array.isArray(payload.hosts) ? payload.hosts : [];
}
