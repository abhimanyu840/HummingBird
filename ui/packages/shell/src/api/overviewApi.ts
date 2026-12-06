import { apiFetch } from './client';

export type SubsystemStatus = 'healthy' | 'degraded' | 'unconfigured' | 'error';

export interface DataSourceHealthItem {
  id: string;
  kind: string;
  name: string;
  status: SubsystemStatus;
  latency_ms?: number | null;
  last_checked_at?: string | null;
}

export interface ConnectorHealthItem {
  id: string;
  kind: string;
  name: string;
  enabled: boolean;
  status: SubsystemStatus;
  last_sync_at?: string | null;
}

export interface AiEngineHealth {
  provider: string;
  model_name: string;
  pii_masking_enabled: boolean;
  rag_enabled: boolean;
  status: SubsystemStatus;
}

export interface AgentFootprintSummary {
  max_binary_mb: number;
  max_rss_mb: number;
  enrolled_agents: number;
}

export interface OverviewResponse {
  tenant_id: string;
  active_hosts: number;
  online_hosts?: number;
  stale_hosts?: number;
  offline_hosts?: number;
  agent_hosts: number;
  agentless_hosts: number;
  metrics_per_sec: number;
  open_incidents: number;
  firing_rules?: number;
  alerts_total: number;
  noise_reduction_ratio: number;
  data_sources: DataSourceHealthItem[];
  connectors: ConnectorHealthItem[];
  ai_engine: AiEngineHealth;
  agent_footprint: AgentFootprintSummary;
}

export async function fetchOverview(
  token: string,
  signal?: AbortSignal,
): Promise<OverviewResponse> {
  return apiFetch<OverviewResponse>('/api/v1/overview', token, {
    method: 'GET',
    signal,
  });
}
