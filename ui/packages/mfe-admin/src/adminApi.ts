import { apiFetch } from '@hummingbird/shell';

export interface ResolutionCandidate {
  id: string;
  source_entity_id: string;
  target_entity_id: string;
  source_name?: string;
  target_name?: string;
  confidence: number;
  match_signals: string[];
  status: 'pending' | 'merged' | 'rejected';
  created_at: string;
}

export interface EntityMergeLink {
  id: string;
  canonical_entity_id: string;
  merged_entity_id: string;
  source_system: string;
  confidence: number;
  match_signals: string[];
  status: 'active' | 'split';
  resolved_by: string;
  created_at: string;
}

export interface ResolutionQueueResponse {
  candidates: ResolutionCandidate[];
  merge_links: EntityMergeLink[];
}

export interface AuditLogEntry {
  id: string;
  actor_id: string;
  action: string;
  resource_type: string;
  resource_id: string;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface SsoProviderConfig {
  id: string;
  protocol: 'oidc' | 'saml';
  name: string;
  issuer: string;
  audience: string;
  jwks_url?: string | null;
  saml_cert_pem?: string | null;
  role_claim?: string;
  tenant_claim?: string;
  email_domains?: string[];
  enabled: boolean;
  created_at?: string;
}

export interface CreateSsoProviderInput {
  protocol: 'oidc' | 'saml';
  name: string;
  issuer: string;
  audience: string;
  jwks_url?: string;
  saml_cert_pem?: string;
  role_claim?: string;
  tenant_claim?: string;
  email_domains?: string[];
}

export type InviteRole = 'viewer' | 'operator' | 'auditor' | 'admin';

export interface UserInvite {
  id: string;
  email: string;
  role: InviteRole;
  expires_at: string;
  used_at?: string | null;
  created_by?: string | null;
  created_at: string;
}

export interface CreateInviteInput {
  email: string;
  role: InviteRole;
  ttl_hours?: number;
}

export interface CreateInviteResponse {
  id: string;
  email: string;
  role: InviteRole;
  expires_at: string;
  invite_url: string;
}

export async function fetchResolutionCandidates(
  token: string,
  signal?: AbortSignal,
): Promise<ResolutionQueueResponse> {
  const payload = await apiFetch<Partial<ResolutionQueueResponse>>(
    '/api/v1/resolution/candidates',
    token,
    { method: 'GET', signal },
  );
  return {
    candidates: Array.isArray(payload.candidates) ? payload.candidates : [],
    merge_links: Array.isArray(payload.merge_links) ? payload.merge_links : [],
  };
}

export async function mergeEntities(
  payload: { source_entity_id: string; target_entity_id: string; candidate_id?: string },
  token: string,
): Promise<EntityMergeLink> {
  return apiFetch<EntityMergeLink>('/api/v1/resolution/merge', token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function splitEntityLink(linkId: string, token: string): Promise<EntityMergeLink> {
  return apiFetch<EntityMergeLink>(
    `/api/v1/resolution/${encodeURIComponent(linkId)}/split`,
    token,
    { method: 'POST' },
  );
}

export async function fetchAuditLogs(
  token: string,
  signal?: AbortSignal,
): Promise<AuditLogEntry[]> {
  const payload = await apiFetch<{ audit_logs?: AuditLogEntry[] } | AuditLogEntry[]>(
    '/api/v1/audit-logs',
    token,
    { method: 'GET', signal },
  );
  if (Array.isArray(payload)) {
    return payload;
  }
  return Array.isArray(payload.audit_logs) ? payload.audit_logs : [];
}

export async function fetchSsoProviders(
  token: string,
  signal?: AbortSignal,
): Promise<SsoProviderConfig[]> {
  const payload = await apiFetch<{ providers?: SsoProviderConfig[] } | SsoProviderConfig[]>(
    '/api/v1/sso/providers',
    token,
    { method: 'GET', signal },
  );
  if (Array.isArray(payload)) {
    return payload;
  }
  return Array.isArray(payload.providers) ? payload.providers : [];
}

export async function createSsoProvider(
  input: CreateSsoProviderInput,
  token: string,
): Promise<SsoProviderConfig> {
  return apiFetch<SsoProviderConfig>('/api/v1/sso/providers', token, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function fetchInvites(
  token: string,
  signal?: AbortSignal,
): Promise<UserInvite[]> {
  const payload = await apiFetch<{ invites?: UserInvite[] } | UserInvite[]>(
    '/api/v1/auth/invites',
    token,
    { method: 'GET', signal },
  );
  if (Array.isArray(payload)) {
    return payload;
  }
  return Array.isArray(payload.invites) ? payload.invites : [];
}

export async function createInvite(
  input: CreateInviteInput,
  token: string,
): Promise<CreateInviteResponse> {
  return apiFetch<CreateInviteResponse>('/api/v1/auth/invites', token, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
