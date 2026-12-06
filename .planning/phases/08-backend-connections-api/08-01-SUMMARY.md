---
phase: 08-backend-connections-api
plan: "01"
subsystem: api-postgres-connections
tags: [postgres, rls, fastapi, ssrf, sec-17, sec-19, overview]

# Dependency graph
requires:
  - phase: 07-charcoal-saas-design-system-shell-auth
    provides: Charcoal SaaS Shell and SignInModal expecting /api/v1/connections/* and /api/v1/overview
provides:
  - Postgres 00007_saas_connections.sql with 4 FORCE ROW LEVEL SECURITY tables and consume_enrollment_token
  - FastAPI /api/v1/connections/* and /api/v1/overview routers wired into api/app/main.py
  - TestSaasConnectionsRLS in storage/postgres/rls_test.go and api/tests/test_connections.py
affects: [08-02-PLAN, 08-03-PLAN, 08-04-PLAN, 10-connections-data-sources-hub, 11-promql-studio-mfe-polish]

# Actuals
actuals:
  tokens: 31000
  tasks: 3
  commits: 3
commits: 3
plan_head_before: 46a7b37
plan_head_after: 218364f

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "FORCE ROW LEVEL SECURITY across data_source_connections, connector_configs, agent_enrollment_tokens, ai_engine_configs"
    - "Atomic PL/pgSQL consume_enrollment_token(p_token_hash, p_host_id) SECURITY DEFINER function"
    - "Live-only /api/v1/overview with graceful 200 OK ClickHouse degradation"

key-files:
  created:
    - storage/postgres/migrations/00007_saas_connections.sql
    - api/app/routers/connections.py
    - api/app/routers/overview.py
    - api/tests/test_connections.py
  modified:
    - storage/postgres/rls_test.go
    - api/app/main.py

key-decisions:
  - "Applied 08-CONTEXT.md D-01..D-12 contracts directly while leaving api/app/main.py and storage/postgres/rls_test.go unstaged in the working tree so pending HK-01 diffs remain intact until human review."

patterns-established:
  - "Pointer-only secret_ref validation and userinfo URL scrubbing in connections.py"

requirements-completed: [SAAS-02a, SAAS-02b, SEC-17]

# Metrics
duration: 7min
completed: 2026-12-06
status: complete
---

# Phase 08 Plan 01: Base `00007` Migration, Connections & Overview Routers Summary

**Delivered the initial `00007_saas_connections.sql` migration, `TestSaasConnectionsRLS`, `/api/v1/connections/*` & `/api/v1/overview` FastAPI routers, and 9 passing unit/security/concurrency tests.**

## Performance

- **Duration:** 7 min
- **Started:** 2026-12-06T05:23:19+05:30
- **Completed:** 2026-12-06T05:32:42+05:30
- **Tasks:** 3
- **Files modified:** 6 (`main.py` and `rls_test.go` left unstaged alongside pending `HK-01` changes)

## Accomplishments
- Created [00007_saas_connections.sql](storage/postgres/migrations/00007_saas_connections.sql) with `data_source_connections`, `connector_configs`, `agent_enrollment_tokens` (5m–24h TTL `CHECK`), `ai_engine_configs`, `FORCE ROW LEVEL SECURITY`, and `consume_enrollment_token(p_token_hash, p_host_id)`.
- Added `TestSaasConnectionsRLS` to [rls_test.go](storage/postgres/rls_test.go) verifying unset-tenant blocks, cross-tenant isolation, and single-use/revoked/expired token consumption.
- Implemented [connections.py](api/app/routers/connections.py) and [overview.py](api/app/routers/overview.py), wired into [main.py](api/app/main.py), and verified `20/20` Python tests + `ruff check` + `go -C storage test -short ./postgres/...`.

## Task Commits
1. **Task 1: `00007_saas_connections.sql` & `TestSaasConnectionsRLS`** - `8482efb` (`feat`)
2. **Task 2: `connections.py` & `overview.py` routers** - `502faa2` (`feat`)
3. **Task 3: `api/tests/test_connections.py`** - `218364f` (`test`)

## Issues Encountered
- Wave 1 executor hit a transient `RESOURCE_EXHAUSTED (429)` after committing all 3 tasks; orchestrator reconciled disk/git state and verified `ruff check`, `20/20` pytest, and `go -C storage test -short ./postgres/...` cleanly.
- Live Postgres `TestSaasConnectionsRLS` execution was not run in Wave 1 (deferred to Wave 4 verification / live Postgres check).

## Self-Check: PASSED
- Commits `8482efb`, `502faa2`, `218364f` verified in `git log`.
- `ruff check` passed (`All checks passed!`), `pytest` passed `20/20`, `go -C storage test -short ./postgres/...` exited `0`.
