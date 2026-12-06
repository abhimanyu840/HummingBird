import {
  apiFetch,
  fetchOverview,
  type AgentFootprintSummary,
  type OverviewResponse,
} from '@hummingbird/shell';

export { fetchOverview, type AgentFootprintSummary, type OverviewResponse };

export type DataSourceKind = 'clickhouse' | 'postgres' | 'valkey' | 'seaweedfs';
export type TlsMode = 'disable' | 'require' | 'verify-full';
export type ConnectorKind =
  | 'servicenow'
  | 'dynatrace'
  | 'manageengine'
  | 'snmp'
  | 'winrm'
  | 'ssh'
  | 'k8s'
  | 'cloud'
  | 'otlp';
export type OsTarget = 'linux_amd64' | 'linux_arm64' | 'windows_amd64';
export type AiProvider = 'vllm' | 'ollama' | 'template';
export type VendorFamily =
  | 'redfish'
  | 'hitachi_ops_center'
  | 'netapp_ontap'
  | 'switch_rest'
  | 'custom_json';

export interface DataSourceConnection {
  id: string;
  tenant_id: string;
  kind: DataSourceKind;
  name: string;
  endpoint_url: string;
  secret_ref: string;
  has_secret: boolean;
  tls_mode: TlsMode;
  allow_private: boolean;
  last_status: string;
  last_latency_ms: number | null;
  last_checked_at: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface DataSourceInput {
  kind: DataSourceKind;
  name: string;
  endpoint_url: string;
  secret_ref: string;
  tls_mode: TlsMode;
  allow_private: boolean;
}

export interface SourceProbeResult {
  id?: string;
  status: string;
  latency_ms: number | null;
  checked_at?: string | null;
  detail?: string;
}

export interface ConnectorConfig {
  id: string;
  tenant_id: string;
  kind: ConnectorKind;
  name: string;
  base_url: string;
  secret_ref: string;
  has_secret: boolean;
  allow_private: boolean;
  enabled: boolean;
  last_sync_at: string | null;
  last_status: string;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface ConnectorInput {
  kind: ConnectorKind;
  name: string;
  base_url: string;
  secret_ref: string;
  allow_private: boolean;
  enabled: boolean;
}

export interface ConnectorSyncResult {
  id?: string;
  status: string;
  synced_at?: string | null;
  detail?: string;
}

export interface ConnectorTestRequest {
  kind: ConnectorKind;
  base_url: string;
  secret_ref: string;
  allow_private: boolean;
}

export interface ConnectorTestResult {
  status: 'healthy' | 'unreachable';
  latency_ms: number | null;
  checked_at: string;
  resolved_ip?: string | null;
  error: string | null;
}

export interface HostPollItem {
  host_id: string;
  hostname?: string | null;
  last_seen?: string | null;
}

export interface EnrollmentTokenRecord {
  id: string;
  os_target: OsTarget;
  expires_at: string;
  created_at: string;
  used_at?: string | null;
  revoked_at?: string | null;
  bound_host_id?: string | null;
}

export interface EnrollmentTokenCreateInput {
  os_target: OsTarget;
  ttl_seconds: number;
}

export interface EnrollmentTokenCreated {
  id: string;
  token_id: string;
  token: string;
  os_target: OsTarget;
  ttl_seconds: number;
  created_at: string;
  expires_at: string;
  install_commands: Record<string, string>;
}

export interface EnrolledAgent {
  id?: string;
  host_id: string;
  hostname?: string | null;
  os_target?: string | null;
  agent_version?: string | null;
  enrolled_at?: string | null;
  last_seen_at?: string | null;
  status?: string;
}

export interface AiEngineConfig {
  provider: AiProvider;
  endpoint_url: string;
  model_name: string;
  secret_ref: string;
  has_secret?: boolean;
  allow_private?: boolean;
  pii_masking_enabled: boolean;
  rag_enabled: boolean;
  updated_at?: string | null;
}

export interface AiEngineUpsertInput {
  provider: AiProvider;
  endpoint_url: string;
  model_name: string;
  secret_ref: string;
  allow_private: boolean;
  pii_masking_enabled: boolean;
  rag_enabled: boolean;
}

export interface AuthConfig {
  type: 'none' | 'basic' | 'bearer_static' | 'oauth2_client_credentials' | 'session_login';
  login_path?: string;
  token_gjson_path?: string;
  header_name?: string;
  header_prefix?: string;
}

export interface PaginationConfig {
  type: 'none' | 'offset' | 'cursor' | 'next_link';
  next_path?: string;
  limit_param?: string;
  offset_param?: string;
  max_pages?: number;
}

export interface MappingRule {
  array_path: string;
  metric_name: string;
  unit: string;
  kind: 'gauge' | 'counter';
  value_expr: string;
  timestamp_path: string;
  labels: Record<string, string>;
}

export interface LabelBudget {
  max_labels: number;
  max_value_bytes: number;
}

export interface MappingProfile {
  id: string;
  name: string;
  vendor_family: VendorFamily;
  description: string;
  auth_config: AuthConfig;
  pagination_config: PaginationConfig;
  mapping_rules: MappingRule[];
  label_budget: LabelBudget;
  version?: number;
  is_builtin?: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface MappingProfileCreateInput {
  name: string;
  vendor_family: VendorFamily;
  description: string;
  auth_config: AuthConfig;
  pagination_config: PaginationConfig;
  mapping_rules: MappingRule[];
  label_budget: LabelBudget;
}

export interface ProfileTestSample {
  metric_name: string;
  unit: string;
  kind: 'gauge' | 'counter';
  value: number;
  timestamp: unknown;
  labels: Record<string, string>;
}

export interface ProfileTestResult {
  samples: ProfileTestSample[];
  warnings: string[];
}

export interface PollTarget {
  id: string;
  site_id: string;
  target_id: string;
  profile_id: string;
  base_url: string;
  endpoint_path: string;
  secret_ref: string;
  allow_private: boolean;
  interval_sec: number;
  enabled: boolean;
}

export interface PollTargetInput {
  site_id: string;
  target_id: string;
  profile_id: string;
  base_url: string;
  endpoint_path: string;
  secret_ref: string;
  allow_private: boolean;
  interval_sec: number;
  enabled: boolean;
}

export interface JsonIngestEndpoint {
  id: string;
  slug: string;
  profile_id: string | null;
  enabled: boolean;
}

export interface JsonIngestEndpointInput {
  slug: string;
  profile_id: string | null;
  enabled: boolean;
}

export async function fetchSources(
  token: string,
  signal?: AbortSignal,
): Promise<DataSourceConnection[]> {
  const payload = await apiFetch<{ sources?: DataSourceConnection[] } | DataSourceConnection[]>(
    '/api/v1/connections/sources',
    token,
    { method: 'GET', signal },
  );
  if (Array.isArray(payload)) {
    return payload;
  }
  return Array.isArray(payload.sources) ? payload.sources : [];
}

export async function createSource(
  input: DataSourceInput,
  token: string,
  signal?: AbortSignal,
): Promise<DataSourceConnection> {
  return apiFetch<DataSourceConnection>('/api/v1/connections/sources', token, {
    method: 'POST',
    body: JSON.stringify(input),
    signal,
  });
}

export async function updateSource(
  id: string,
  input: Partial<DataSourceInput>,
  token: string,
  signal?: AbortSignal,
): Promise<DataSourceConnection> {
  return apiFetch<DataSourceConnection>(
    `/api/v1/connections/sources/${encodeURIComponent(id)}`,
    token,
    {
      method: 'PUT',
      body: JSON.stringify(input),
      signal,
    },
  );
}

export async function deleteSource(
  id: string,
  token: string,
  signal?: AbortSignal,
): Promise<{ deleted: boolean; id: string }> {
  return apiFetch<{ deleted: boolean; id: string }>(
    `/api/v1/connections/sources/${encodeURIComponent(id)}`,
    token,
    { method: 'DELETE', signal },
  );
}

export async function testSource(
  id: string,
  token: string,
  signal?: AbortSignal,
): Promise<SourceProbeResult> {
  return apiFetch<SourceProbeResult>(
    `/api/v1/connections/sources/${encodeURIComponent(id)}/test`,
    token,
    { method: 'POST', signal },
  );
}

export async function fetchConnectors(
  token: string,
  signal?: AbortSignal,
): Promise<ConnectorConfig[]> {
  const payload = await apiFetch<{ connectors?: ConnectorConfig[] } | ConnectorConfig[]>(
    '/api/v1/connections/connectors',
    token,
    { method: 'GET', signal },
  );
  if (Array.isArray(payload)) {
    return payload;
  }
  return Array.isArray(payload.connectors) ? payload.connectors : [];
}

export async function createConnector(
  input: ConnectorInput,
  token: string,
  signal?: AbortSignal,
): Promise<ConnectorConfig> {
  return apiFetch<ConnectorConfig>('/api/v1/connections/connectors', token, {
    method: 'POST',
    body: JSON.stringify(input),
    signal,
  });
}

export async function updateConnector(
  id: string,
  input: Partial<ConnectorInput>,
  token: string,
  signal?: AbortSignal,
): Promise<ConnectorConfig> {
  return apiFetch<ConnectorConfig>(
    `/api/v1/connections/connectors/${encodeURIComponent(id)}`,
    token,
    {
      method: 'PUT',
      body: JSON.stringify(input),
      signal,
    },
  );
}

export async function deleteConnector(
  id: string,
  token: string,
  signal?: AbortSignal,
): Promise<{ deleted: boolean; id: string }> {
  return apiFetch<{ deleted: boolean; id: string }>(
    `/api/v1/connections/connectors/${encodeURIComponent(id)}`,
    token,
    { method: 'DELETE', signal },
  );
}

export async function syncConnector(
  id: string,
  token: string,
  signal?: AbortSignal,
): Promise<ConnectorSyncResult> {
  return apiFetch<ConnectorSyncResult>(
    `/api/v1/connections/connectors/${encodeURIComponent(id)}/sync`,
    token,
    { method: 'POST', signal },
  );
}

export async function testConnectorConnection(
  token: string,
  body: ConnectorTestRequest,
  signal?: AbortSignal,
): Promise<ConnectorTestResult> {
  return apiFetch<ConnectorTestResult>('/api/v1/connections/connectors/test', token, {
    method: 'POST',
    body: JSON.stringify(body),
    signal,
  });
}

export async function fetchHostsCountOrList(
  token: string,
  signal?: AbortSignal,
): Promise<HostPollItem[]> {
  const payload = await apiFetch<{ hosts?: HostPollItem[] } | HostPollItem[]>(
    '/api/v1/hosts?limit=50',
    token,
    { method: 'GET', signal },
  );
  if (Array.isArray(payload)) {
    return payload;
  }
  return Array.isArray(payload.hosts) ? payload.hosts : [];
}

export async function fetchProfiles(
  token: string,
  signal?: AbortSignal,
): Promise<MappingProfile[]> {
  const payload = await apiFetch<{ profiles?: MappingProfile[] } | MappingProfile[]>(
    '/api/v1/telemetry/profiles',
    token,
    { method: 'GET', signal },
  );
  if (Array.isArray(payload)) {
    return payload;
  }
  return Array.isArray(payload.profiles) ? payload.profiles : [];
}

export async function upsertProfile(
  input: MappingProfileCreateInput,
  token: string,
  signal?: AbortSignal,
): Promise<MappingProfile> {
  return apiFetch<MappingProfile>('/api/v1/telemetry/profiles', token, {
    method: 'POST',
    body: JSON.stringify(input),
    signal,
  });
}

export async function seedPresetProfiles(
  token: string,
  signal?: AbortSignal,
): Promise<{ seeded: number; profiles: MappingProfile[] }> {
  return apiFetch<{ seeded: number; profiles: MappingProfile[] }>(
    '/api/v1/telemetry/profiles/seed-presets',
    token,
    { method: 'POST', signal },
  );
}

export async function deleteProfile(
  id: string,
  token: string,
  signal?: AbortSignal,
): Promise<{ deleted: boolean }> {
  return apiFetch<{ deleted: boolean }>(
    `/api/v1/telemetry/profiles/${encodeURIComponent(id)}`,
    token,
    { method: 'DELETE', signal },
  );
}

export async function testProfileMapping(
  input: {
    mapping_rules: MappingRule[];
    label_budget: LabelBudget;
    sample_payload: unknown;
  },
  token: string,
  signal?: AbortSignal,
): Promise<ProfileTestResult> {
  return apiFetch<ProfileTestResult>('/api/v1/telemetry/profiles/test', token, {
    method: 'POST',
    body: JSON.stringify(input),
    signal,
  });
}

export async function fetchPollTargets(
  token: string,
  signal?: AbortSignal,
): Promise<PollTarget[]> {
  const payload = await apiFetch<{ targets?: PollTarget[] } | PollTarget[]>(
    '/api/v1/telemetry/targets',
    token,
    { method: 'GET', signal },
  );
  if (Array.isArray(payload)) {
    return payload;
  }
  return Array.isArray(payload.targets) ? payload.targets : [];
}

export async function upsertPollTarget(
  input: PollTargetInput,
  token: string,
  signal?: AbortSignal,
): Promise<PollTarget> {
  return apiFetch<PollTarget>('/api/v1/telemetry/targets', token, {
    method: 'POST',
    body: JSON.stringify(input),
    signal,
  });
}

export async function deletePollTarget(
  id: string,
  token: string,
  signal?: AbortSignal,
): Promise<{ deleted: boolean }> {
  return apiFetch<{ deleted: boolean }>(
    `/api/v1/telemetry/targets/${encodeURIComponent(id)}`,
    token,
    { method: 'DELETE', signal },
  );
}

export async function fetchJsonEndpoints(
  token: string,
  signal?: AbortSignal,
): Promise<JsonIngestEndpoint[]> {
  const payload = await apiFetch<{ endpoints?: JsonIngestEndpoint[] } | JsonIngestEndpoint[]>(
    '/api/v1/telemetry/json-endpoints',
    token,
    { method: 'GET', signal },
  );
  if (Array.isArray(payload)) {
    return payload;
  }
  return Array.isArray(payload.endpoints) ? payload.endpoints : [];
}

export async function upsertJsonEndpoint(
  input: JsonIngestEndpointInput,
  token: string,
  signal?: AbortSignal,
): Promise<JsonIngestEndpoint> {
  return apiFetch<JsonIngestEndpoint>('/api/v1/telemetry/json-endpoints', token, {
    method: 'POST',
    body: JSON.stringify(input),
    signal,
  });
}

export async function fetchEnrollmentTokens(
  token: string,
  signal?: AbortSignal,
): Promise<EnrollmentTokenRecord[]> {
  const payload = await apiFetch<{ tokens?: EnrollmentTokenRecord[] } | EnrollmentTokenRecord[]>(
    '/api/v1/connections/agents/enrollment-tokens',
    token,
    { method: 'GET', signal },
  );
  if (Array.isArray(payload)) {
    return payload;
  }
  return Array.isArray(payload.tokens) ? payload.tokens : [];
}

export async function createEnrollmentToken(
  input: EnrollmentTokenCreateInput,
  token: string,
  signal?: AbortSignal,
): Promise<EnrollmentTokenCreated> {
  return apiFetch<EnrollmentTokenCreated>(
    '/api/v1/connections/agents/enrollment-tokens',
    token,
    {
      method: 'POST',
      body: JSON.stringify(input),
      signal,
    },
  );
}

export async function revokeEnrollmentToken(
  tokenId: string,
  token: string,
  signal?: AbortSignal,
): Promise<{ revoked: boolean; id: string }> {
  return apiFetch<{ revoked: boolean; id: string }>(
    `/api/v1/connections/agents/enrollment-tokens/${encodeURIComponent(tokenId)}`,
    token,
    { method: 'DELETE', signal },
  );
}

export async function fetchEnrolledAgents(
  token: string,
  signal?: AbortSignal,
): Promise<EnrolledAgent[]> {
  const payload = await apiFetch<{ agents?: EnrolledAgent[] } | EnrolledAgent[]>(
    '/api/v1/connections/agents',
    token,
    { method: 'GET', signal },
  );
  if (Array.isArray(payload)) {
    return payload;
  }
  return Array.isArray(payload.agents) ? payload.agents : [];
}

export async function fetchAiEngine(
  token: string,
  signal?: AbortSignal,
): Promise<AiEngineConfig> {
  return apiFetch<AiEngineConfig>('/api/v1/connections/ai-engine', token, {
    method: 'GET',
    signal,
  });
}

export async function upsertAiEngine(
  input: AiEngineUpsertInput,
  token: string,
  signal?: AbortSignal,
): Promise<AiEngineConfig> {
  return apiFetch<AiEngineConfig>('/api/v1/connections/ai-engine', token, {
    method: 'PUT',
    body: JSON.stringify(input),
    signal,
  });
}
