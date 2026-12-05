import { apiFetch } from '@hummingbird/shell';

export type TopologySeverity = 'critical' | 'warning' | 'info' | 'ok' | string;

export interface TopologyNode {
  id: string;
  label: string;
  entity_type: string;
  external_id?: string;
  severity?: TopologySeverity;
  incident_count?: number;
  attributes?: Record<string, unknown>;
}

export interface TopologyEdge {
  id: string;
  source: string;
  target: string;
  relationship_type: string;
  label?: string;
  attributes?: Record<string, unknown>;
}

export interface CorrelatedIncidentSummary {
  id: string;
  title: string;
  severity: string;
  status: string;
  root_cause_entity_id?: string | null;
  alert_count?: number;
  updated_at?: string;
}

export interface TopologyGraphData {
  nodes: TopologyNode[];
  edges: TopologyEdge[];
  incidents: CorrelatedIncidentSummary[];
}

export interface CmdbDiffItem {
  id: string;
  name: string;
  entity_type: string;
  external_id?: string;
  fqdn?: string;
  ip_address?: string;
  cmdb_sys_id?: string;
  cmdb_class?: string;
  attributes?: Record<string, unknown>;
}

export interface CmdbDiffData {
  monitored_missing_from_cmdb: CmdbDiffItem[];
  cmdb_unmonitored: CmdbDiffItem[];
  matched_count: number;
}

export interface ServiceNowSyncRequest {
  instance_url: string;
  username?: string;
  password?: string;
  limit?: number;
}

export interface ServiceNowSyncResponse {
  synced_cis: number;
  synced_relationships: number;
  matched_hosts: number;
  watermark?: string | null;
}

export async function fetchTopology(
  token: string,
  signal?: AbortSignal,
): Promise<TopologyGraphData> {
  const payload = await apiFetch<Partial<TopologyGraphData>>('/api/v1/topology', token, {
    method: 'GET',
    signal,
  });
  return {
    nodes: Array.isArray(payload.nodes) ? payload.nodes : [],
    edges: Array.isArray(payload.edges) ? payload.edges : [],
    incidents: Array.isArray(payload.incidents) ? payload.incidents : [],
  };
}

export async function fetchCmdbDiff(
  token: string,
  signal?: AbortSignal,
): Promise<CmdbDiffData> {
  const payload = await apiFetch<Partial<CmdbDiffData>>('/api/v1/topology/cmdb-diff', token, {
    method: 'GET',
    signal,
  });
  return {
    monitored_missing_from_cmdb: Array.isArray(payload.monitored_missing_from_cmdb)
      ? payload.monitored_missing_from_cmdb
      : [],
    cmdb_unmonitored: Array.isArray(payload.cmdb_unmonitored) ? payload.cmdb_unmonitored : [],
    matched_count: typeof payload.matched_count === 'number' ? payload.matched_count : 0,
  };
}

export async function triggerServiceNowSync(
  token: string,
  body: ServiceNowSyncRequest,
  signal?: AbortSignal,
): Promise<ServiceNowSyncResponse> {
  return apiFetch<ServiceNowSyncResponse>('/api/v1/connectors/servicenow/sync', token, {
    method: 'POST',
    body: JSON.stringify(body),
    signal,
  });
}
