---
phase: 08-backend-connections-api
plan: "03"
subsystem: api-connections-overview-tests
tags: [connections, probes, enrollment, overview, rbac, ssrf, concurrency, saas-02a, saas-02b, sec-17]

# Dependency graph
requires:
  - phase: 08-backend-connections-api
    plan: "02"
    provides: Hardened 00007_saas_connections.sql schema contracts and consolidated app.ssrf IP pinning
provides:
  - Verified protocol-aware pinned-IP source probes (_probe_http_pinned, _probe_postgres_pinned, _probe_valkey_pinned)
  - Single-use enrollment token lifecycle, atomic consume_enrollment_token /agents/enroll, and /agents inventory
  - Strictly live-only GET /api/v1/overview Executive KPI and subsystem health endpoint
  - Full unit, RBAC, SSRF, credential redaction, and concurrency test coverage in api/tests/test_connections.py
affects: [08-04-PLAN, 10-connections-data-sources-hub, 11-promql-studio-mfe-polish]

# Actuals
actuals:
  tokens: 23816
  tasks: 3
  commits: 2
commits: 2
plan_head_before: 931fca3
plan_head_after: dfbedff

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Async _probe_postgres_pinned wrapper delegating psycopg hostaddr pinning to asyncio.to_thread for ProactorEventLoop safety"
    - "Valkey TLS negotiation whenever scheme == 'rediss' or tls_mode != 'disable'"

key-files:
  created: []
  modified:
    - api/app/routers/connections.py
    - api/tests/test_connections.py

key-decisions:
  - "Added async _probe_postgres_pinned wrapper around _probe_postgres_sync and aligned _probe_valkey_pinned TLS gating to (scheme == 'rediss' or tls_mode != 'disable') per 08-03-PLAN.md."
  - "Left api/app/main.py and storage/postgres/rls_test.go unstaged on disk to preserve pre-existing uncommitted HK-01 hunks; overview.py and main.py already satisfied Task 2 with zero edits required."

patterns-established:
  - "All four data source probe kinds (clickhouse, seaweedfs, postgres, valkey) verify pinned IP, 3s bounded timeout, sanitized error messages, and auth-required degraded state"

requirements-completed: [SAAS-02a, SAAS-02b, SEC-17]

# Metrics
duration: 5min
completed: 2026-12-06
status: complete
---

# Phase 08 Plan 03: Protocol Probes, Enrollment Lifecycle, Live Overview & Concurrency Tests Summary

**Completed Wave 3 verification and gap fixes for pinned-IP source probing (`connections.py`), strictly live-only `/api/v1/overview` (`overview.py`), and comprehensive RBAC/probe/concurrency tests (`test_connections.py`).**

## Performance

- **Duration:** 5 min
- **Started:** 2026-12-06T05:38:53+05:30
- **Completed:** 2026-12-06T05:42:00+05:30
- **Tasks:** 3
- **Files modified:** 2 (`api/app/routers/connections.py`, `api/tests/test_connections.py`; `api/app/routers/overview.py` and `api/app/main.py` verified compliant without edits; `api/app/main.py` and `storage/postgres/rls_test.go` left unstaged for `HK-01` preservation)

## Accomplishments
- Audited [connections.py](api/app/routers/connections.py) against `08-03-PLAN.md` Task 1, added the missing `_probe_postgres_pinned` async helper delegating to `_probe_postgres_sync` via `asyncio.to_thread` with `hostaddr=pinned.pinned_ip`, and fixed `_probe_valkey_pinned` to wrap TLS whenever `scheme == "rediss" or tls_mode != "disable"`.
- Verified [overview.py](api/app/routers/overview.py) and [main.py](api/app/main.py) against `08-03-PLAN.md` Task 2: `OverviewResponse` exposes all 12 D-12 fields, `PostgresClickHouseOverviewStore` uses `asyncio.to_thread` and `connect_timeout=2, send_receive_timeout=2` on ClickHouse with graceful `200 OK` `degraded`/`unconfigured` fallback, and `create_app()` mounts both `connections.router` and `overview.router`.
- Expanded [test_connections.py](api/tests/test_connections.py) to cover `viewer` `403` enforcement across `/sources/{id}/test`, `/sources/{id}` `PUT`/`DELETE`, `/connectors` `POST`, and `/connectors/{id}/sync`; `seaweedfs` `/cluster/status` -> `/ping` fallback; `postgres` `hostaddr=pinned_ip` + SQLSTATE `28P01` `degraded`; and `valkey` `-NOAUTH` `degraded` alongside the existing 10-thread `test_concurrent_agent_enroll_single_use_race` and 5-thread `test_concurrent_overview_clickhouse_degraded` concurrency probes.

## Task Commits

1. **Task 1: Align `_probe_postgres_pinned` helper and Valkey TLS mode check in `connections.py`** - `93cd9e2` (`fix`)
2. **Task 2: Verify `overview.py` live KPI store and `main.py` wiring** - Already complete in working tree (`api/app/routers/overview.py` committed in Wave 1; `api/app/main.py` kept unstaged for `HK-01` preservation)
3. **Task 3: Expand `test_connections.py` probe, auth-degraded, and RBAC assertions** - `dfbedff` (`test`)

## Files Created/Modified
- `api/app/routers/connections.py` - Added `async def _probe_postgres_pinned(...)`, called it from `probe_data_source`, and aligned `_probe_valkey_pinned` TLS gating to `scheme == "rediss" or tls_mode != "disable"`.
- `api/tests/test_connections.py` - Added `seaweedfs`, `postgres` (`hostaddr` + `28P01`), `valkey` `-NOAUTH`, and full `viewer` RBAC mutation/test assertions (10 tests total).

## Decisions Made
- Exposed `_probe_postgres_pinned` explicitly as an `async` function calling `_probe_postgres_sync` in `asyncio.to_thread` so the exported helper name matches `08-03-PLAN.md` without blocking the Windows `ProactorEventLoop`.
- Preserved pre-existing uncommitted `HK-01` hunks in `api/app/main.py` and `storage/postgres/rls_test.go` by leaving both files unstaged and modifying neither `STATE.md`, `ROADMAP.md`, nor `08-01-PLAN.md`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Exposed `_probe_postgres_pinned` and fixed `_probe_valkey_pinned` TLS check for `tls_mode="require"`**
- **Found during:** Task 1 audit of `api/app/routers/connections.py`
- **Issue:** `connections.py` named the helper `_probe_postgres_sync` rather than `_probe_postgres_pinned`, and `_probe_valkey_pinned` checked `tls_mode == "verify-full"` instead of `tls_mode != "disable"`, skipping TLS when `tls_mode="require"` (the default).
- **Fix:** Added `async def _probe_postgres_pinned(...)` delegating to `_probe_postgres_sync` via `asyncio.to_thread`, and updated `_probe_valkey_pinned` to `if scheme == "rediss" or tls_mode != "disable":`.
- **Files modified:** `api/app/routers/connections.py`
- **Commit:** `93cd9e2`

**2. [Rule 2 - Missing Critical Coverage] Added `seaweedfs`, `postgres`, `valkey` `-NOAUTH`, and full `viewer` RBAC tests**
- **Found during:** Task 3 audit of `api/tests/test_connections.py`
- **Issue:** `test_connections.py` lacked tests for `seaweedfs` `/cluster/status`->`/ping` fallback, `postgres` `hostaddr` pinning + SQLSTATE `28P01` `degraded`, `valkey` `-NOAUTH` `degraded`, and `viewer` `403` on `/sources/{id}/test` and connector mutations.
- **Fix:** Added those assertions in `test_live_source_probes_http_valkey_and_unreachable`, `test_valkey_noauth_returns_degraded_without_traceback`, and `test_rbac_enforcement_across_connections_and_overview`.
- **Files modified:** `api/tests/test_connections.py`
- **Commit:** `dfbedff`

## Verification

- `ruff check api/app/routers/connections.py` + route/helper/install_commands check -> `All checks passed!`, `CONNECTIONS_ROUTES_OK`
- `ruff check api/app/routers/overview.py api/app/main.py` + `create_app().openapi()['paths']` & `OverviewResponse.model_fields` check -> `All checks passed!`, `OVERVIEW_SCHEMA_OK` (note: FastAPI 0.135 wraps included routers in `_IncludedRouter` inside `app.routes`, so OpenAPI paths verify mounted routes)
- `ruff check api/tests/test_connections.py` -> `All checks passed!`
- `pytest api/tests/test_connections.py -v` -> `10 passed, 2 warnings in 6.58s` (0 failed, 0 skipped)
- `pytest api/tests -v` -> `66 passed, 5 warnings in 8.43s` (0 failed, 0 skipped)

## Self-Check: PASSED
- Commits `93cd9e2` and `dfbedff` verified in `git log`.
- `STATE.md`, `ROADMAP.md`, `08-01-PLAN.md`, `api/app/main.py`, and `storage/postgres/rls_test.go` left unmodified/unstaged.
