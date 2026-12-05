# Phase 8: Backend Connections, Discovery & Overview API (`00007`) - Context

**Gathered:** 2026-12-06
**Status:** Ready for planning

<domain>
## Phase Boundary

Deliver tenant-isolated PostgreSQL storage (`storage/postgres/migrations/00007_saas_connections.sql` with `FORCE ROW LEVEL SECURITY`) and FastAPI control-plane endpoints (`api/app/routers/connections.py`, `api/app/routers/overview.py`) for Data Source Connections (ClickHouse, Postgres, Valkey, SeaweedFS), Enterprise Connector configs, short-lived single-use Agent Enrollment Tokens (`SEC-17`), AI/LLM Engine config, and the Executive Overview KPI summary (`SAAS-02a`, `SAAS-02b`, `SEC-17`). Existing draft [08-01-PLAN.md](.planning/phases/08-backend-connections-api/08-01-PLAN.md) is kept intact and supplemented as needed during planning.

</domain>

<decisions>
## Implementation Decisions

### Live Connection Testing & SSRF Rules
- **D-01:** Default `allow_private = false` everywhere (`data_source_connections` and `connector_configs` in `00007_saas_connections.sql`); require an explicit admin toggle to target LAN/RFC1918 endpoints. — **Reversibility:** `one-way` — changing the migration column default after deployment requires a follow-up Postgres migration.
- **D-02:** Always block link-local / cloud metadata IPs (`169.254.0.0/16`, `fd00:ec2::254`, unspecified `0.0.0.0/8`) unconditionally, even when `allow_private = true` is set for an internal RFC1918 host (`SEC-13`).
- **D-03:** `POST /api/v1/connections/sources/{id}/test` runs a protocol-aware health probe with resolved-IP pinning (defending against DNS rebinding) and a strict `3s` timeout (HTTP `/ping` for ClickHouse/SeaweedFS, `psycopg`/TCP for Postgres, RESP `PING` for Valkey), returning sanitized latency/status without raw socket or TLS tracebacks.

### Agent Enrollment Tokens (SEC-17)
- **D-04:** Enforce a short-lived default TTL of `15` minutes, configurable between `5` minutes minimum and `24` hours maximum (`SEC-17`). — **Reversibility:** `costly` — changing max TTL bounds affects schema `CHECK` constraints and API validation across callers.
- **D-05:** Implement atomic Postgres `consume_enrollment_token(token_hash, host_id)` (`SECURITY DEFINER`, enforcing `used_at IS NULL AND revoked_at IS NULL AND expires_at > now()`) plus `POST /api/v1/connections/agents/enroll` in Phase 8 (`00007_saas_connections.sql` + `connections.py`). — **Reversibility:** `one-way` — defines the SQL function signature and enrollment API contract for Phase 10/17.
- **D-06:** `POST /api/v1/connections/agents/enrollment-tokens` returns the plaintext token once alongside OS-specific install commands (`linux_amd64` / `linux_arm64` bash and `windows_amd64` PowerShell with gateway URL + CA pin placeholder), paired with a `GET /api/v1/connections/agents` fleet inventory endpoint for Phase 10's Agent Onboarding tab.

### Credential References & Secret Redaction (SEC-19)
- **D-07:** `secret_ref` accepts pointer-only references matching Vault KV v2 relative keys (e.g. `prod/clickhouse`, compatible with `BuildTenantSecretPath` in `collectors/internal/vault/provider.go:28-46`) or `env:HUMMINGBIRD_*`; reject raw inline secrets, passwords, PEM blocks, and Bearer tokens at API validation (`422`). — **Reversibility:** `one-way` — once enforced, callers and Vault integrations rely on pointer-only semantics.
- **D-08:** Return `secret_ref` pointer string plus `has_secret: bool` in `GET` responses, record only `secret_ref_set: bool` (never secret values) in immutable `audit_logs`, and scrub any URL userinfo from error messages and logs (`SEC-19`).
- **D-09:** Reject `endpoint_url` / `base_url` containing embedded `username:password@` userinfo with `422 Unprocessable Entity` so credentials are forced into `secret_ref`.

### Executive Overview API (`/api/v1/overview`)
- **D-10:** Keep `GET /api/v1/overview` strictly live-only against real Postgres and ClickHouse state (never serve synthetic demo metrics from the backend; the UI `Live | Pitch Demo` toggle handles demo fixtures client-side).
- **D-11:** Return `200 OK` with zeroed telemetry counts and explicit per-subsystem health flags (`healthy` / `degraded` / `unconfigured`) on a fresh install or when ClickHouse is temporarily unreachable so onboarding prompts render cleanly.
- **D-12:** Return the full Executive KPI + Infrastructure Health strip contract: `active_hosts`, `agent_hosts`, `agentless_hosts`, `metrics_per_sec`, `open_incidents`, `alerts_total`, `noise_reduction_ratio`, `data_sources[]`, `connectors[]`, `ai_engine`, and `agent_footprint` (`max_binary_mb`, `max_rss_mb`, `enrolled_agents`). — **Reversibility:** `costly` — Phase 10/11 MFEs bind directly to this response schema.

### the agent's Discretion
- Exact Pydantic schema field names beyond the locked KPI/status fields, ClickHouse/Valkey/Postgres probe helper decomposition, and test fixture structure in `api/tests/`.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Planning & Security Specs
- `ai-workspace/plans/hummingbird-v2-saas-ui-plan.md` — Phase 8 scope, `00007_saas_connections.sql`, `/api/v1/connections/*` & `/api/v1/overview` requirements (`SAAS-02a..b`)
- `ai-workspace/prompts/specs/01-improvements.md` §4, §9 — Security hardening (`SEC-13`, `SEC-17`, `SEC-19`) and re-ranked UI/backend priority
- `.planning/phases/08-backend-connections-api/08-01-PLAN.md` — Existing Phase 8 plan to keep intact and supplement
- `.planning/REQUIREMENTS.md` — `SAAS-02a..b` requirement traceability

### Existing Codebase Contracts
- `storage/postgres/migrations/00001_init_core.sql` — `tenants`, `api_tokens`, `audit_logs`, `hummingbird_app` / `hummingbird_migrator` roles
- `storage/postgres/migrations/00002_auth_token_lookup.sql` — `SECURITY DEFINER` `resolve_api_token(TEXT)` pattern
- `storage/postgres/migrations/00005_rca_resolution_enterprise.sql` — `sso_providers` & `trg_audit_logs_immutable`
- `storage/postgres/migrations/00006_universal_telemetry.sql` — Latest `FORCE ROW LEVEL SECURITY` migration pattern
- `api/app/ssrf.py` — Existing `validate_webhook_url` & `SSRFValidationError`
- `api/app/routers/telemetry_profiles.py` — Recent Postgres RLS store + `asyncio.to_thread` + `AuditLogger` + `require_role` pattern
- `api/app/routers/enterprise.py` — RBAC (`admin`/`operator`/`auditor`) & `audit.log` patterns
- `api/app/storage.py` — Parameterized ClickHouse query patterns (`_QUERY_HOSTS_SQL`)
- `collectors/internal/vault/provider.go` — `BuildTenantSecretPath(tenantID, secretRef)` Vault KV v2 naming convention

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `api/app/ssrf.py`: `validate_webhook_url` and `_is_disallowed_ip` can be extended or wrapped for `allow_private` + unconditional metadata/link-local blocking + resolved-IP return.
- `api/app/audit.py`: `append_audit_log` / `AuditLogger` writes tenant-scoped immutable `audit_logs` with Windows `ProactorEventLoop` `asyncio.to_thread` safety.
- `api/app/rbac.py`: `require_role(...)` enforces `viewer` / `operator` / `admin` / `auditor` permissions.
- `api/app/routers/telemetry_profiles.py`: Demonstrates `psycopg.Connection` per-request `set_config('app.tenant_id', ..., true)` under RLS.

### Established Patterns
- Every tenant-scoped table enables and forces RLS: `ALTER TABLE ... ENABLE ROW LEVEL SECURITY; ALTER TABLE ... FORCE ROW LEVEL SECURITY;` with `nullif(current_setting('app.tenant_id', true), '')::uuid`.
- `storage/postgres/rls_test.go` verifies live cross-tenant isolation via Go tests against Postgres.
- `api/app/main.py` registers FastAPI routers in `create_app()`.

### Integration Points
- `api/app/main.py`: Include `connections.router` and `overview.router`.
- `storage/postgres/migrations/00007_saas_connections.sql`: Next Goose migration after `00006_universal_telemetry.sql`.
- Phase 10 (`#/connections`) and Phase 11 (`#/overview` / `#/metrics`) UIs will consume `/api/v1/connections/*` and `/api/v1/overview`.

</code_context>

<specifics>
## Specific Ideas

- Keep existing draft `08-01-PLAN.md` intact on disk and add supplementary/verified plans alongside it during `/gsd-plan-phase 8` (which runs codebase research first).
- `[HUMAN REVIEW]` gate applies to `00007_saas_connections.sql`, enrollment token generation/consumption (`SEC-17`), and SSRF/credential handling (`SEC-13`, `SEC-19`).

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 08-backend-connections-api*
*Context gathered: 2026-12-06*
