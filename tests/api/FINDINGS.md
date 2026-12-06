# Hummingbird API E2E Findings

> Findings discovered during API discovery, E2E testing, tenant isolation, RBAC, security, and contract verification.
> Security fixes touching auth, RBAC, tenancy, SSRF, secrets, or signing are marked **[HUMAN REVIEW]**.

| ID | Severity | Area | Summary | Status | Fix / Commit |
|---|---|---|---|---|---|
| `FINDING-01` | **Critical** | Gateway SSE Auth (`gateway/internal/live/hub.go:180-194`) | Unauthenticated `GET /v1/live/stream?tenant_id=<uuid>` bypasses auth when `internalKey == ""` (default in `gateway/cmd/gateway/main.go:105`) and streams any tenant's live metrics. **[HUMAN REVIEW]** | **Fixed (Pending Human Review)** | `gateway/internal/live/hub.go` + regression test |
| `FINDING-02` | **High** | Control-Plane RBAC (`api/app/routers/alerts.py`, `api/app/routers/topology.py`) | 15 endpoints in `alerts` (11) and `topology` (4) use `get_current_tenant` without `require_role`/`require_permission`, allowing `viewer`/`auditor` to create/delete alert rules, webhooks, ack/resolve incidents, and trigger ServiceNow sync/webhook. **[HUMAN REVIEW]** | **Fixed (Pending Human Review)** | `alerts.py`, `topology.py` + regression tests |
| `FINDING-03` | **Medium** | PromQL Route Mismatch (`scripts/verify-v2.2-universal-telemetry.ps1:70` vs `api/app/routers/promql.py`) | `verify-v2.2-universal-telemetry.ps1:70` calls `/api/v1/promql/query`, which does not exist; `promql.py` serves `/api/v1/query` and `/api/v1/query_range`. | Open | Pending |
| `FINDING-04` | **Low** | Health / Readiness (`api/app/main.py:51-57`) | Missing `/readyz` endpoint checking Postgres/ClickHouse/Valkey readiness; `/metrics` is unauthenticated. | Open | Pending |
| `FINDING-05` | **Low** | Token Lifecycle (`api/app/routers/enterprise.py`) | No REST API endpoints to create, list, or revoke API tokens; tokens can only be managed via direct SQL / migrator. | Open | Pending |
| `FINDING-06` | **High** | RBAC Role Hierarchy (`api/app/routers/telemetry_profiles.py`) | `POST /api/v1/telemetry/profiles/test` uses `require_role("viewer")` (blocking `operator` and `admin`), and `DELETE /api/v1/telemetry/profiles/{profile_id}` uses `require_role("operator")` (blocking `admin`). **[HUMAN REVIEW]** | **Fixed (Pending Human Review)** | `telemetry_profiles.py` + regression tests |
| `FINDING-07` | **Medium** | Secrets Hygiene (`api/app/routers/connections.py`) | `POST /api/v1/connections/sources` accepts inline-looking secrets like `sk-plaintext-inline-secret-12345` as `secret_ref` (201) while rejecting `vault://...`, and echoes `secret_ref` in responses. **[HUMAN REVIEW]** | Open | Pending review |
| `FINDING-08` | **Low** | Contract Inconsistency (`api/app/routers/telemetry_profiles.py` vs `alerts.py`/`connections.py`) | SSRF rejection returns `400` on `/api/v1/telemetry/targets` vs `422` on `/alerts/webhooks` and `/connections/sources`; `DELETE .../enrollment-tokens/{id}` returns `{revoked: true}` vs `{deleted: true}`. | Open | Pending |
| `FINDING-09` | **High** | Error Handling (`api/app/routers/rca.py`) | `POST /api/v1/incidents/{incident_id}/rca` with a nonexistent incident UUID raises an unhandled exception (HTTP 500) instead of returning 404. | **Fixed** | `api/app/routers/rca.py` |
| `FINDING-10` | **Medium** | Performance / Connection Pooling (`api/app/storage.py:166`) | `ClickHouseTelemetryStorage._execute_query_sync` creates a new `clickhouse_connect.get_client()` per request, running `system.settings` handshake each time and triggering `MEMORY_LIMIT_EXCEEDED` (code 241) under bursty queries on 1 GiB ClickHouse container. | **Mitigated** | Thread-local ClickHouse client reuse in `api/app/storage.py` |

---

## Detailed Reproductions

### FINDING-01: Unauthenticated Tenant-Arbitrary SSE Stream Bypass [Critical] **[HUMAN REVIEW]**
- **Location:** `gateway/internal/live/hub.go:180-194`, `gateway/cmd/gateway/main.go:105`
- **Root Cause:** `live.NewHub()` initializes `internalKey = ""`. In `RegisterHTTP`, when `h.internalKey == ""` and the caller omits the `Authorization` header while supplying `?tenant_id=<target-uuid>`, the `else if dualAuth != nil && tenantID == ""` branch is false, so execution falls through to `h.subscribe(tenantID, ...)` without authenticating.
- **Impact:** Any unauthenticated network client reaching `:4318` can subscribe to live metric events for any tenant UUID.
- **Recommended Fix:** Require `dualAuth.AuthenticateHTTP(r)` unconditionally whenever `X-Internal-Live-Key` is not configured or does not match; never trust `?tenant_id=` from an unauthenticated request.

### FINDING-02: Missing RBAC Enforcement on Alerts, Incidents, and Topology Endpoints [High] **[HUMAN REVIEW]**
- **Location:** `api/app/routers/alerts.py` (all 11 routes), `api/app/routers/topology.py` (all 4 routes)
- **Root Cause:** Routes depend only on `get_current_tenant` instead of `require_role(...)` / `require_permission(...)` (unlike `connections.py`, `enterprise.py`, `resolution.py`, `rca.py`, `telemetry_profiles.py`, `overview.py`).
- **Impact:** A `viewer` or `auditor` token can mutate alert rules, register/delete webhook targets, acknowledge/resolve incidents, and trigger ServiceNow sync/webhook ingestion.
- **Recommended Fix:** Enforce `require_permission("alerts:read")` / `require_permission("alerts:write")` / `require_permission("incidents:read")` / `require_permission("incidents:write")` on `alerts.py`, and `require_permission("topology:read")` / `require_permission("connectors:sync")` on `topology.py`.
