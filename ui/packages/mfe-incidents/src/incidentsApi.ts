import { apiFetch } from '@hummingbird/shell';

export type IncidentStatus = 'open' | 'acknowledged' | 'resolved';

export interface Incident {
  id: string;
  title: string;
  severity: 'info' | 'warning' | 'critical';
  status: IncidentStatus;
  host_id?: string;
  created_at: string;
}

interface IncidentsResponse {
  incidents?: Incident[];
}

export async function fetchIncidents(token: string, signal?: AbortSignal): Promise<Incident[]> {
  const payload = await apiFetch<IncidentsResponse | Incident[]>('/api/v1/incidents', token, {
    method: 'GET',
    signal,
  });
  if (Array.isArray(payload)) {
    return payload;
  }
  return Array.isArray(payload.incidents) ? payload.incidents : [];
}

export async function updateIncidentStatus(
  id: string,
  status: IncidentStatus,
  token: string,
): Promise<Incident> {
  return apiFetch<Incident>(`/api/v1/incidents/${encodeURIComponent(id)}`, token, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}
