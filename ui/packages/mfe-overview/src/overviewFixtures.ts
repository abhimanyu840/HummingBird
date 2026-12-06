import type { OverviewResponse } from '@hummingbird/shell';

export interface FleetClusterNode {
  id: string;
  name: string;
  region: string;
  hosts: number;
  agentHosts: number;
  agentlessHosts: number;
  metricsPerSec: number;
  openIncidents: number;
  health: 'healthy' | 'degraded' | 'critical';
  cpuPct: number;
  memoryPct: number;
}

export const DEMO_OVERVIEW: OverviewResponse = {
  tenant_id: 'default',
  active_hosts: 1248,
  agent_hosts: 892,
  agentless_hosts: 356,
  metrics_per_sec: 48620,
  open_incidents: 3,
  alerts_total: 142,
  noise_reduction_ratio: 0.94,
  data_sources: [
    {
      id: 'ds-ch-01',
      kind: 'clickhouse',
      name: 'ClickHouse TSDB (Gorilla+ZSTD)',
      status: 'healthy',
      latency_ms: 4.2,
      last_checked_at: '2026-12-06T07:20:00Z',
    },
    {
      id: 'ds-pg-01',
      kind: 'postgres',
      name: 'PostgreSQL 19 + pgvector',
      status: 'healthy',
      latency_ms: 2.1,
      last_checked_at: '2026-12-06T07:20:00Z',
    },
    {
      id: 'ds-vk-01',
      kind: 'valkey',
      name: 'Valkey Cache & Alert State',
      status: 'healthy',
      latency_ms: 0.8,
      last_checked_at: '2026-12-06T07:20:00Z',
    },
    {
      id: 'ds-kf-01',
      kind: 'kafka',
      name: 'Kafka KRaft Ingestion Bus',
      status: 'degraded',
      latency_ms: 18.7,
      last_checked_at: '2026-12-06T07:20:00Z',
    },
  ],
  connectors: [
    {
      id: 'conn-dt-01',
      kind: 'dynatrace',
      name: 'Dynatrace Enterprise',
      enabled: true,
      status: 'healthy',
      last_sync_at: '2026-12-06T07:19:30Z',
    },
    {
      id: 'conn-sn-01',
      kind: 'servicenow',
      name: 'ServiceNow CMDB',
      enabled: true,
      status: 'healthy',
      last_sync_at: '2026-12-06T07:18:10Z',
    },
    {
      id: 'conn-me-01',
      kind: 'manageengine',
      name: 'ManageEngine OpManager',
      enabled: true,
      status: 'degraded',
      last_sync_at: '2026-12-06T07:12:00Z',
    },
  ],
  ai_engine: {
    provider: 'vllm-airgap',
    model_name: 'llama-3.1-8b-instruct-int4',
    pii_masking_enabled: true,
    rag_enabled: true,
    status: 'healthy',
  },
  agent_footprint: {
    max_binary_mb: 2.75,
    max_rss_mb: 7.36,
    enrolled_agents: 892,
  },
};

export const DEMO_FLEET_CLUSTERS: FleetClusterNode[] = [
  {
    id: 'rack-prod-us-east',
    name: 'prod-us-east-01',
    region: 'us-east-1',
    hosts: 340,
    agentHosts: 264,
    agentlessHosts: 76,
    metricsPerSec: 14200,
    openIncidents: 0,
    health: 'healthy',
    cpuPct: 48.2,
    memoryPct: 61.4,
  },
  {
    id: 'rack-prod-eu-west',
    name: 'prod-eu-west-01',
    region: 'eu-west-1',
    hosts: 280,
    agentHosts: 210,
    agentlessHosts: 70,
    metricsPerSec: 11850,
    openIncidents: 1,
    health: 'degraded',
    cpuPct: 74.6,
    memoryPct: 79.1,
  },
  {
    id: 'rack-core-payments',
    name: 'core-payments-02',
    region: 'us-east-2',
    hosts: 196,
    agentHosts: 148,
    agentlessHosts: 48,
    metricsPerSec: 9420,
    openIncidents: 2,
    health: 'critical',
    cpuPct: 91.3,
    memoryPct: 86.8,
  },
  {
    id: 'rack-edge-ap-south',
    name: 'edge-ap-south-01',
    region: 'ap-south-1',
    hosts: 164,
    agentHosts: 112,
    agentlessHosts: 52,
    metricsPerSec: 5910,
    openIncidents: 0,
    health: 'healthy',
    cpuPct: 42.7,
    memoryPct: 54.0,
  },
  {
    id: 'rack-ai-inference',
    name: 'ai-inference-01',
    region: 'on-prem-dc1',
    hosts: 148,
    agentHosts: 98,
    agentlessHosts: 50,
    metricsPerSec: 4480,
    openIncidents: 0,
    health: 'healthy',
    cpuPct: 63.5,
    memoryPct: 71.2,
  },
  {
    id: 'rack-cmdb-bridge',
    name: 'cmdb-bridge-01',
    region: 'on-prem-dc2',
    hosts: 120,
    agentHosts: 60,
    agentlessHosts: 60,
    metricsPerSec: 2760,
    openIncidents: 0,
    health: 'healthy',
    cpuPct: 35.1,
    memoryPct: 49.5,
  },
];

const CLUSTER_TEMPLATES: Array<{ id: string; name: string; region: string; weight: number }> = [
  { id: 'rack-01', name: 'core-compute-01', region: 'dc-primary', weight: 0.28 },
  { id: 'rack-02', name: 'edge-ingress-02', region: 'dc-edge', weight: 0.22 },
  { id: 'rack-03', name: 'payments-mesh-03', region: 'dc-primary', weight: 0.17 },
  { id: 'rack-04', name: 'telemetry-bus-04', region: 'dc-west', weight: 0.13 },
  { id: 'rack-05', name: 'ai-inference-05', region: 'dc-airgap', weight: 0.11 },
  { id: 'rack-06', name: 'cmdb-collectors-06', region: 'dc-east', weight: 0.09 },
];

export function deriveFleetClusters(overview: OverviewResponse): FleetClusterNode[] {
  if (
    overview.tenant_id === DEMO_OVERVIEW.tenant_id &&
    overview.active_hosts === DEMO_OVERVIEW.active_hosts &&
    overview.metrics_per_sec === DEMO_OVERVIEW.metrics_per_sec
  ) {
    return DEMO_FLEET_CLUSTERS;
  }

  const totalHosts = Math.max(overview.active_hosts, 0);
  const totalAgent = Math.max(overview.agent_hosts, 0);
  const totalAgentless = Math.max(overview.agentless_hosts, 0);
  const totalMetrics = Math.max(overview.metrics_per_sec, 0);
  const totalIncidents = Math.max(overview.open_incidents, 0);

  return CLUSTER_TEMPLATES.map((tpl, idx) => {
    const hosts = totalHosts > 0 ? Math.max(1, Math.round(totalHosts * tpl.weight)) : 0;
    const agentHosts = totalAgent > 0 ? Math.round(totalAgent * tpl.weight) : 0;
    const agentlessHosts = totalAgentless > 0 ? Math.round(totalAgentless * tpl.weight) : 0;
    const metricsPerSec = Math.round(totalMetrics * tpl.weight);
    const openIncidents =
      totalIncidents > 0 && idx < totalIncidents ? (idx === 0 ? Math.ceil(totalIncidents / 2) : 1) : 0;
    const health: FleetClusterNode['health'] =
      openIncidents >= 2 || (idx === 0 && totalIncidents >= 2)
        ? 'critical'
        : openIncidents >= 1
          ? 'degraded'
          : 'healthy';

    return {
      id: tpl.id,
      name: tpl.name,
      region: tpl.region,
      hosts,
      agentHosts,
      agentlessHosts,
      metricsPerSec,
      openIncidents,
      health,
      cpuPct: health === 'critical' ? 88.4 : health === 'degraded' ? 72.1 : 44.0 + idx * 3.5,
      memoryPct: health === 'critical' ? 84.2 : health === 'degraded' ? 76.5 : 52.0 + idx * 2.8,
    };
  });
}
