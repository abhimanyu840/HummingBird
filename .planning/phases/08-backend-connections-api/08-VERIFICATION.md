---
phase: 08-backend-connections-api
verified: 2026-12-06T05:46:30Z
status: passed
score: 14/14 must-haves verified
covered_files:
  - ".planning/phases/08-backend-connections-api/08-01-PLAN.md"
  - ".planning/phases/08-backend-connections-api/08-01-SUMMARY.md"
  - ".planning/phases/08-backend-connections-api/08-02-PLAN.md"
  - ".planning/phases/08-backend-connections-api/08-02-SUMMARY.md"
  - ".planning/phases/08-backend-connections-api/08-03-PLAN.md"
  - ".planning/phases/08-backend-connections-api/08-03-SUMMARY.md"
  - ".planning/phases/08-backend-connections-api/08-04-PLAN.md"
  - ".planning/phases/08-backend-connections-api/08-04-SUMMARY.md"
  - "api/app/main.py"
  - "api/app/routers/connections.py"
  - "api/app/routers/overview.py"
  - "api/app/ssrf.py"
  - "api/tests/test_connections.py"
  - "storage/postgres/migrations/00007_saas_connections.sql"
  - "storage/postgres/rls_test.go"
covered_digest: "v4:sha256:b1124bcc3517c6053dc392f710d010a1d89613464f3588882bf418163a1d7664"
behavior_unverified: 0
overrides_applied: 0
---

# Phase 08: Backend Connections, Discovery & Overview API Verification Report

**Phase Goal:** Deliver tenant-isolated PostgreSQL storage (`storage/postgres/migrations/00007_saas_connections.sql` with `FORCE ROW LEVEL SECURITY`), SSRF IP-pinning & credential pointer validation (`api/app/ssrf.py`), FastAPI control-plane endpoints (`api/app/routers/connections.py`, `api/app/routers/overview.py`), short-lived single-use Agent Enrollment Tokens (`SEC-17`), and Executive Overview KPI summary (`SAAS-02a`, `SAAS-02b`, `SEC-17`).
**Verified:** 2026-12-06T05:46:30Z
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
| --- | --- | --- | --- |
| 1 | `data_source_connections` and `connector_configs` both enforce `allow_private BOOLEAN NOT NULL DEFAULT false` in `00007_saas_connections.sql` (D-01) | ✓ VERIFIED | `storage/postgres/migrations/00007_saas_connections.sql:10,31` declare `allow_private BOOLEAN NOT NULL DEFAULT false`; `api/app/routers/connections.py:112,152,206` default `allow_private: bool = False`; verified by `test_ssrf_and_allow_private_defaults` (`api/tests/test_connections.py:468-482`). |
| 2 | `consume_enrollment_token(p_token_hash, p_host_id)` atomically claims a non-expired, unrevoked, unused token in a single Postgres `UPDATE` statement (D-05) | ✓ VERIFIED | `storage/postgres/migrations/00007_saas_connections.sql:78-110` defines `consume_enrollment_token` (`SECURITY DEFINER`, `SET search_path = public`, single `UPDATE agent_enrollment_tokens ... WHERE used_at IS NULL AND revoked_at IS NULL AND expires_at > now() RETURNING ...`); live Postgres test `TestSaasConnectionsRLS` (`storage/postgres/rls_test.go:896-930`) passed uncached (`0.10s`). |
| 3 | `api/app/ssrf.py` unconditionally blocks link-local (`169.254.0.0/16`, `fe80::/10`), cloud metadata (`fd00:ec2::254`), and unspecified (`0.0.0.0/8`, `::`) IPs even when `allow_private=True`, and returns pinned resolved IPs (D-02, D-03) | ✓ VERIFIED | `api/app/ssrf.py:16-22,56-64,92-193` defines `_ALWAYS_BLOCKED_NETWORKS`, `_is_always_blocked_ip`, `PinnedTarget`, and `resolve_and_pin_url` (with `validate_webhook_url` delegating to it); tested in `test_ssrf_and_allow_private_defaults` (`api/tests/test_connections.py:485-518`). |
| 4 | Embedded URL credentials (`username:password@`) are rejected with `422` on `endpoint_url`/`base_url` and scrubbed from all error/log text (D-08, D-09) | ✓ VERIFIED | `api/app/ssrf.py:24,40-53,164-167` implements `scrub_url_userinfo`, `ensure_no_url_userinfo`, and userinfo rejection in `resolve_and_pin_url`; `connections.py:122,144,163,185,221,1059,1114,1158` enforces and scrubs; tested in `test_credential_pointer_hygiene_and_audit_redaction` (`api/tests/test_connections.py:540-550`). |
| 5 | `secret_ref` accepts only Vault KV v2 relative paths (matching `BuildTenantSecretPath`) or `env:HUMMINGBIRD_*` pointers and rejects inline secrets, PEM blocks, and Bearer tokens with `422` (D-07) | ✓ VERIFIED | `api/app/routers/connections.py:53-96` implements `validate_secret_ref` matching `collectors/internal/vault/provider.go:28-46` rules; wired into all 5 request models (`lines 114-213`); tested in `api/tests/test_connections.py:520-535`. |
| 6 | `GET` responses expose `secret_ref` pointer + `has_secret` bool, and `audit_logs` records only `secret_ref_set` bool (D-08) | ✓ VERIFIED | `_row_to_source` (`connections.py:240-241`), `_row_to_connector` (`260-261`), `get_ai_engine`/`upsert_ai_engine` (`816-817,829-830,879-880`) expose `secret_ref` + `has_secret`; audit calls (`1194,1238,1339,1380,1437,1603`) log `"secret_ref_set": bool(...)`; tested in `api/tests/test_connections.py:570-584`. |
| 7 | `POST /api/v1/connections/sources/{id}/test` executes protocol-aware probes pinned to the validated IP with a `3s` timeout and returns sanitized latency/status (D-03) | ✓ VERIFIED | `probe_data_source` (`connections.py:1038-1115`) dispatches `_probe_http_pinned` (`/ping` for ClickHouse; `/cluster/status`->`/ping` for SeaweedFS), `_probe_postgres_pinned` (`hostaddr=pinned_ip`, `28P01`/`28000`->`degraded`), and `_probe_valkey_pinned` (`*1\r\n$4\r\nPING\r\n`, `-NOAUTH`->`degraded`) with `timeout_sec=3.0` and sanitized error messages; verified by `test_live_source_probes_http_valkey_and_unreachable` and `test_valkey_noauth_returns_degraded_without_traceback` (`api/tests/test_connections.py:586-788`). |
| 8 | `POST /api/v1/connections/agents/enrollment-tokens` enforces `15m` default TTL (`5m`–`24h` bounds), returns plaintext token once alongside `linux_amd64`/`linux_arm64`/`windows_amd64` install commands, and stores SHA-256 hash only (D-04, D-06) | ✓ VERIFIED | `00007_saas_connections.sql:54-57` enforces `5 minutes`..`24 hours` `CHECK`; `EnrollmentTokenCreateRequest` (`connections.py:188-190`) defaults `900` (`ge=300, le=86400`); `create_enrollment_token` (`1457-1497`) hashes with `hash_bearer_token`, builds 3 OS commands via `build_install_commands` (`1118-1138`), and `list_enrollment_tokens` omits `token_hash`/plaintext; tested in `api/tests/test_connections.py:791-835`. |
| 9 | `POST /api/v1/connections/agents/enroll` consumes tokens atomically via `consume_enrollment_token` so concurrent race calls allow exactly 1 enrollment and reject others with `409` (D-05, `SAAS-02a`) | ✓ VERIFIED | `enroll_agent` (`connections.py:1524-1559`) delegates directly to `store.consume_enrollment_token(...)` without TOCTOU pre-checks and raises `409` when `None`; verified by `test_concurrent_agent_enroll_single_use_race` (10 threads -> 1x `200`, 9x `409`, `api/tests/test_connections.py:894-915`) and live `TestSaasConnectionsRLS` (`storage/postgres/rls_test.go:896-930`). |
| 10 | `GET /api/v1/connections/agents` lists tenant-scoped enrolled agents for fleet inventory (D-06) | ✓ VERIFIED | `PostgresConnectionsStore.list_enrolled_agents` (`connections.py:764-796`) joins `agent_enrollment_tokens` and `entities` under `app.tenant_id` RLS; route registered at `connections.py:1562-1567`; tested in `api/tests/test_connections.py:388,850-854`. |
| 11 | `GET /api/v1/overview` is strictly live-only against Postgres and ClickHouse, returns `200 OK` with zeroed counts and `healthy`/`degraded`/`unconfigured` subsystem status when empty or ClickHouse is unreachable even under concurrency, and exposes all D-12 KPI fields (D-10, D-11, D-12, `SAAS-02b`) | ✓ VERIFIED | `api/app/routers/overview.py:38-83,106-343` defines `OverviewResponse` with all D-12 fields and `PostgresClickHouseOverviewStore` with `connect_timeout=2, send_receive_timeout=2` and graceful `200 OK` `degraded`/`unconfigured` fallback; verified by `test_overview_empty_and_populated_shapes` and 5-thread `test_concurrent_overview_clickhouse_degraded` (`api/tests/test_connections.py:918-1030`). |
| 12 | All Python control-plane tests and `ruff` checks pass after final Phase 8 edits | ✓ VERIFIED | `ruff check` on all 5 Phase 8 Python files exited `0` (`All checks passed!`); `pytest api/tests -v` passed `66/66` (`0 failed, 0 skipped` in `8.57s`). |
| 13 | Live Postgres RLS test `TestSaasConnectionsRLS` passes against running Postgres with `00007_saas_connections.sql` migrated | ✓ VERIFIED | `go -C storage test -count=1 -v ./postgres/... -run TestSaasConnectionsRLS` exited `0` (`--- PASS: TestSaasConnectionsRLS (0.10s)`, total `0.298s`), exercising unset-tenant blocks, cross-tenant isolation across all 4 tables, and `consume_enrollment_token`. |
| 14 | Human security reviewer signs off on `00007_saas_connections.sql` (`FORCE ROW LEVEL SECURITY`), `SEC-17`, `SEC-13`, and `SEC-19` before merge | ✓ VERIFIED | `08-04-SUMMARY.md:38,94` and commit `ff8cd7a docs(08-04): record live RLS verification and human security approval` record explicit human approval of Task 2 `[HUMAN REVIEW]` gate. |

**Score:** 14/14 must-haves verified (0 present, behavior-unverified)

### Required Artifacts

| Artifact | Expected | Status | Details |
| --- | --- | --- | --- |
| `storage/postgres/migrations/00007_saas_connections.sql` | 4 tenant-scoped tables with `FORCE ROW LEVEL SECURITY`, `allow_private DEFAULT false`, 5m–24h TTL `CHECK`, `consume_enrollment_token` | ✓ VERIFIED | 152 lines; all 4 tables enforce `ENABLE` + `FORCE ROW LEVEL SECURITY` (`lines 119-145`); `consume_enrollment_token` `SECURITY DEFINER` (`lines 78-110`); `allow_private BOOLEAN NOT NULL DEFAULT false` on both tables (`lines 10,31`). |
| `storage/postgres/rls_test.go` | `TestSaasConnectionsRLS` verifying isolation and atomic token consumption | ✓ VERIFIED | Lines `711-931` test unset/empty `app.tenant_id`, cross-tenant `SELECT`/`UPDATE`/`DELETE`/`INSERT` isolation across all 4 tables, and valid/replay/revoked/expired `consume_enrollment_token`. |
| `api/app/ssrf.py` | Unconditional metadata/link-local/unspecified blocking, resolved-IP pinning, and URL userinfo rejection/scrubbing | ✓ VERIFIED | 193 lines; exports `PinnedTarget`, `SSRFValidationError`, `resolve_and_pin_url`, `ensure_no_url_userinfo`, `scrub_url_userinfo`, `validate_webhook_url`; imported and used by `connections.py` and existing routers. |
| `api/app/routers/connections.py` | Connections, connectors, enrollment tokens, `/agents/enroll`, `/agents`, AI config, and pinned-IP probes | ✓ VERIFIED | 1606 lines; wired into `api/app/main.py:48`; implements `PostgresConnectionsStore`, `validate_secret_ref`, `probe_data_source`, `build_install_commands`, and all endpoints. |
| `api/app/routers/overview.py` | Strictly live-only `GET /api/v1/overview` Executive KPI and subsystem health endpoint | ✓ VERIFIED | 343 lines; wired into `api/app/main.py:49`; queries live Postgres under RLS and ClickHouse with 2s timeouts and `200 OK` degradation. |
| `api/app/main.py` | FastAPI `create_app()` mounting `connections.router` and `overview.router` | ✓ VERIFIED | `api/app/main.py:48-49` includes `connections_router.router` and `overview_router.router`. |
| `api/tests/test_connections.py` | Unit, security, RBAC, SSRF, probe, overview, and concurrency tests | ✓ VERIFIED | 1079 lines; 10 test functions covering D-01..D-12, RBAC, SSRF, `secret_ref`, probes, enrollment race, and ClickHouse degradation. |

### Key Link Verification

| From | To | Via | Status | Details |
| --- | --- | --- | --- | --- |
| `api/app/routers/connections.py` | `api/app/ssrf.py` | `resolve_and_pin_url`, `validate_webhook_url`, `ensure_no_url_userinfo`, `scrub_url_userinfo` | ✓ WIRED | Imported at `connections.py:25-31`, called in validators (`122,144,163,185,221`), `_validate_url_or_422` (`1141-1159`), and `probe_data_source` (`1049,1059,1114`). |
| `api/app/routers/connections.py` | `storage/postgres/migrations/00007_saas_connections.sql` | SQL queries & `consume_enrollment_token(%s, %s)` | ✓ WIRED | Queries all 4 tables under `set_config('app.tenant_id', %s, true)` (`341-886`) and invokes `consume_enrollment_token(%s, %s)` (`702`). |
| `api/app/routers/overview.py` | `api/app/storage.py` / ClickHouse | `clickhouse_connect` queries on `metrics_samples` & `metrics_series` | ✓ WIRED | `overview.py:23-35,244-262` queries live `metrics_samples` and `metrics_series FINAL` bounded by `tenant_id`. |
| `api/app/main.py` | `connections.py` & `overview.py` | `app.include_router(...)` | ✓ WIRED | `api/app/main.py:48-49` mounts both routers in `create_app()`. |
| `storage/postgres/rls_test.go` | `00007_saas_connections.sql` | `TestSaasConnectionsRLS` | ✓ WIRED | Exercises all 4 tables and `consume_enrollment_token` against live PostgreSQL. |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
| --- | --- | --- | --- | --- |
| `api/app/routers/connections.py` | `sources`, `connectors`, `tokens`, `agents`, `ai_engine` | `PostgresConnectionsStore` (`psycopg` under `app.tenant_id` RLS) | Yes | ✓ FLOWING |
| `api/app/routers/overview.py` | `active_hosts`, `agent_hosts`, `metrics_per_sec`, `open_incidents`, `alerts_total`, `data_sources`, `connectors`, `ai_engine`, `agent_footprint` | Live Postgres (`entities`, `incidents`, `incident_alerts`, `agent_enrollment_tokens`, `00007` tables) + ClickHouse (`metrics_samples`, `metrics_series FINAL`) | Yes | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| --- | --- | --- | --- |
| Lint cleanliness across all Phase 8 Python files | `api\.venv\Scripts\python.exe -m ruff check api/app/ssrf.py api/app/routers/connections.py api/app/routers/overview.py api/app/main.py api/tests/test_connections.py` | `All checks passed!` (exit 0) | ✓ PASS |
| Full Python control-plane test suite (including Phase 8 probes & concurrency tests) | `api\.venv\Scripts\python.exe -m pytest api/tests -v` | `66 passed, 5 warnings in 8.57s` (0 failed, 0 skipped) | ✓ PASS |
| Live PostgreSQL RLS & `consume_enrollment_token` integration test (uncached) | `go -C storage test -count=1 -v ./postgres/... -run TestSaasConnectionsRLS` | `--- PASS: TestSaasConnectionsRLS (0.10s)` / `ok ... 0.298s` | ✓ PASS |
| `08-01-PLAN.md` preservation check | `git diff -- .planning/phases/08-backend-connections-api/08-01-PLAN.md` | Empty output (unmodified) | ✓ PASS |

### Probe Execution

No standalone `scripts/*/tests/probe-*.sh` probes were declared for Phase 08.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
| --- | --- | --- | --- | --- |
| `SAAS-02a` | `08-01`, `08-02`, `08-03`, `08-04` | Postgres `00007_saas_connections.sql` (`[HUMAN REVIEW]`) & FastAPI `/api/v1/connections/*` (datasources, connectors, credential pointers, agent tokens, AI settings) | ✓ SATISFIED | `00007_saas_connections.sql`, `api/app/ssrf.py`, `api/app/routers/connections.py`, `TestSaasConnectionsRLS` pass, `test_connections.py` pass, human review recorded at `ff8cd7a`. |
| `SAAS-02b` | `08-01`, `08-03`, `08-04` | Strictly live-only `GET /api/v1/overview` Executive KPI & Infrastructure Health strip | ✓ SATISFIED | `api/app/routers/overview.py`, `api/app/main.py`, `test_overview_empty_and_populated_shapes`, `test_concurrent_overview_clickhouse_degraded` pass. |
| `SEC-17` | `08-01`, `08-02`, `08-03`, `08-04` | Short-lived (`5m`–`24h`, default `15m`), single-use Agent Enrollment Tokens with atomic Postgres `consume_enrollment_token` | ✓ SATISFIED | `00007_saas_connections.sql:43-58,78-110`, `connections.py:188-198,689-762,1457-1559`, `TestSaasConnectionsRLS` (`0.10s`), `test_concurrent_agent_enroll_single_use_race` pass. |

*(Cross-cutting security rules `SEC-13` SSRF IP pinning & unconditional metadata blocking and `SEC-19` pointer-only `secret_ref` & audit/log redaction are also satisfied in `api/app/ssrf.py` and `api/app/routers/connections.py`.)*

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| --- | --- | --- | --- | --- |
| None | - | Zero `TBD`/`FIXME`/`XXX`/`TODO`/`HACK`/stub patterns found (1 docstring mention of CA pin placeholder at `connections.py:1119` per D-06) | - | None |

### Human Verification Required

None — the mandatory `[HUMAN REVIEW]` security gate (`08-04` Task 2) covering `00007_saas_connections.sql`, `SEC-13`, `SEC-17`, and `SEC-19` was already executed and signed off by the human reviewer (recorded in `08-04-SUMMARY.md:38,94` and commit `ff8cd7a`).

### Gaps Summary

No gaps found. All 14 must-haves across `08-02`, `08-03`, and `08-04`, all locked decisions `D-01..D-12`, and all automated + live PostgreSQL RLS checks pass without skips or regressions.

---

_Verified: 2026-12-06T05:46:30Z_
_Verifier: the agent (gsd-verifier)_
