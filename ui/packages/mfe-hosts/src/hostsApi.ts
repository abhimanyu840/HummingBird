import { apiFetch } from '@hummingbird/shell';

export interface HostSummary {
  host_id: string;
  last_seen: string;
  series_count: number;
  status: 'online' | 'stale' | 'offline';
  metrics_per_sec: number;
  source: string;
  os?: string;
}

interface HostsResponse {
  hosts?: HostSummary[];
}

export async function fetchHosts(
  token: string,
  signal?: AbortSignal,
  includeSimulated = false,
): Promise<HostSummary[]> {
  const query = `?include_simulated=${includeSimulated ? 'true' : 'false'}`;
  const payload = await apiFetch<HostsResponse | HostSummary[]>(`/api/v1/hosts${query}`, token, {
    method: 'GET',
    signal,
  });
  if (Array.isArray(payload)) {
    return payload;
  }
  return Array.isArray(payload.hosts) ? payload.hosts : [];
}
