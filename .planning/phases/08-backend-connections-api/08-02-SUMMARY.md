---
phase: 08-backend-connections-api
plan: "02"
subsystem: api-ssrf-postgres-contracts
tags: [ssrf, ip-pinning, postgres, rls, pydantic, sec-17, sec-19]

# Dependency graph
requires:
  - phase: 08-backend-connections-api
    plan: "01"
    provides: Base 00007_saas_connections.sql migration, TestSaasConnectionsRLS, connections.py, and test_connections.py
provides:
  - Normalized 00007_saas_connections.sql schema contracts for D-01, D-04, D-05, D-07, and FORCE ROW LEVEL SECURITY
  - Consolidated SSRF IP pinning, unconditional link-local/metadata/unspecified blocking, and URL userinfo scrubbing in api/app/ssrf.py
  - Deduplicated connections.py SSRF and credential pointer validation backed by app.ssrf
affects: [08-03-PLAN, 08-04-PLAN, 10-connections-data-sources-hub]

# Actuals
actuals:
  tokens: 5592
  tasks: 3
  commits: 2
commits: 2
plan_head_before: 8fdb281
plan_head_after: ce397c5

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Shared app.ssrf PinnedTarget / _resolve_host_and_pin / resolve_and_pin_url / scrub_url_userinfo with validate_webhook_url delegation"
    - "Unconditional DNS resolution and link-local/metadata/unspecified IP blocking even when allow_private=True"

key-files:
  created: []
  modified:
    - storage/postgres/migrations/00007_saas_connections.sql
    - api/app/ssrf.py
    - api/app/routers/connections.py
    - api/tests/test_connections.py

key-decisions:
  - "Consolidated all SSRF IP-blocking, DNS resolution, IP pinning, and URL userinfo scrubbing into api/app/ssrf.py so validate_webhook_url and connections.py share one implementation without duplicate logic."
  - "Updated test_connections.py DNS patches from app.routers.connections.socket.getaddrinfo to socket.getaddrinfo after removing the unused socket import from connections.py, leaving pre-existing HK-01 diffs in main.py and rls_test.go untouched."

patterns-established:
  - "All SSRF-guarded URLs (webhooks, OIDC JWKS, telemetry targets, connectors, data sources, AI engine) route through app.ssrf.resolve_and_pin_url"

requirements-completed: [SAAS-02a, SEC-17]

# Metrics
duration: 6min
completed: 2026-12-06
status: complete
---

# Phase 08 Plan 02: Schema Contract Hardening & SSRF IP Pinning Summary

**Consolidated unconditional metadata/link-local/unspecified IP blocking, DNS-pinned `PinnedTarget` resolution, and URL userinfo scrubbing into `api/app/ssrf.py` while hardening `00007_saas_connections.sql` and `api/app/routers/connections.py`.**

## Performance

- **Duration:** 6 min
- **Started:** 2026-12-06T05:33:42+05:30
- **Completed:** 2026-12-06T05:39:00+05:30
- **Tasks:** 3 (Task 1 pre-approved; Tasks 2 & 3 executed)
- **Files modified:** 4 (`00007_saas_connections.sql`, `ssrf.py`, `connections.py`, `test_connections.py`; `main.py` and `rls_test.go` left untouched for `HK-01` preservation)

## Accomplishments
- Verified and normalized [00007_saas_connections.sql](storage/postgres/migrations/00007_saas_connections.sql) so both `data_source_connections` and `connector_configs` declare `allow_private BOOLEAN NOT NULL DEFAULT false`, `agent_enrollment_tokens` enforces the 5m–24h TTL `CHECK`, all 4 tables enforce `FORCE ROW LEVEL SECURITY`, and `consume_enrollment_token(p_token_hash, p_host_id)` executes atomically under `SECURITY DEFINER`.
- Implemented `PinnedTarget`, `_ALWAYS_BLOCKED_NETWORKS`, `_is_always_blocked_ip`, `_resolve_host_and_pin`, `resolve_and_pin_url`, `ensure_no_url_userinfo`, and `scrub_url_userinfo` in [ssrf.py](api/app/ssrf.py), and updated `validate_webhook_url` to delegate to `resolve_and_pin_url` so every existing caller inherits unconditional metadata/link-local/unspecified IP blocking and embedded-userinfo rejection.
- Removed duplicated SSRF/userinfo helpers from [connections.py](api/app/routers/connections.py), routed `_validate_url_or_422` and `probe_data_source` through `app.ssrf`, and added direct `PinnedTarget`/`resolve_and_pin_url`/`scrub_url_userinfo`/`validate_webhook_url` assertions in [test_connections.py](api/tests/test_connections.py).

## Task Commits

1. **Task 1: Confirm one-way schema and security contracts (`D-01`, `D-05`, `D-07`)** - Pre-approved by user (`approve-contracts`)
2. **Task 2: Harden `00007_saas_connections.sql` schema, TTL bounds, and `TestSaasConnectionsRLS`** - `191f7c7` (`chore`)
3. **Task 3: Consolidate `api/app/ssrf.py` IP pinning & `connections.py` validation** - `ce397c5` (`feat`)

## Files Created/Modified
- `storage/postgres/migrations/00007_saas_connections.sql` - Normalized `allow_private BOOLEAN NOT NULL DEFAULT false` on `data_source_connections` alongside `connector_configs`, TTL `CHECK`, `FORCE ROW LEVEL SECURITY`, and `consume_enrollment_token`.
- `api/app/ssrf.py` - Added `PinnedTarget`, `_ALWAYS_BLOCKED_NETWORKS`, `_is_always_blocked_ip`, `ensure_no_url_userinfo`, `scrub_url_userinfo`, `_resolve_host_and_pin`, `resolve_and_pin_url`, and updated `validate_webhook_url` delegation.
- `api/app/routers/connections.py` - Removed duplicated SSRF/userinfo logic and delegated endpoint validation and pinned probes to `app.ssrf`.
- `api/tests/test_connections.py` - Updated DNS `socket.getaddrinfo` patches and added direct `app.ssrf` assertions.

## Decisions Made
- Consolidated SSRF resolution and userinfo scrubbing solely in `api/app/ssrf.py` instead of keeping parallel helpers in `connections.py`.
- Updated `test_connections.py` to patch `socket.getaddrinfo` directly (matching `test_alerts.py` and `test_topology.py`) rather than keeping an unused `socket` import in `connections.py`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Normalized column spacing in `00007_saas_connections.sql` (`data_source_connections.allow_private`)**
- **Found during:** Task 2 verification
- **Issue:** `data_source_connections` aligned `allow_private   BOOLEAN NOT NULL DEFAULT false` with 3 spaces, failing the strict `sql.count('allow_private BOOLEAN NOT NULL DEFAULT false') >= 2` verification check.
- **Fix:** Normalized to `allow_private BOOLEAN NOT NULL DEFAULT false`.
- **Files modified:** `storage/postgres/migrations/00007_saas_connections.sql`
- **Commit:** `191f7c7`

**2. [Rule 3 - Blocking] Updated `socket.getaddrinfo` patch target in `api/tests/test_connections.py`**
- **Found during:** Task 3 consolidation of DNS resolution into `api/app/ssrf.py`
- **Issue:** `test_connections.py` patched `app.routers.connections.socket.getaddrinfo`, which would raise `AttributeError` once unused `import socket` was removed from `connections.py`.
- **Fix:** Updated both patches to `patch("socket.getaddrinfo")` and added direct `PinnedTarget`/`resolve_and_pin_url`/`scrub_url_userinfo` assertions.
- **Files modified:** `api/tests/test_connections.py`
- **Commit:** `ce397c5`

## Verification

- `go -C storage test -count=1 -short ./postgres/...` -> `ok github.com/abhimanyu840/HummingBird/storage/postgres 0.270s`
- Task 2 SQL assertions (`allow_private BOOLEAN NOT NULL DEFAULT false` >= 2, `consume_enrollment_token`, `FORCE ROW LEVEL SECURITY` >= 4, `5 minutes`..`24 hours` CHECK) -> `TASK2_VERIFY_OK`
- `ruff check api/app/ssrf.py api/app/routers/connections.py api/tests/test_connections.py` -> `All checks passed!`
- Task 3 inline assertions (`validate_secret_ref`, `scrub_url_userinfo`, `resolve_and_pin_url` unconditional blocks + userinfo rejection) -> `SSRF_AND_SECRET_REF_OK`
- `pytest api/tests -v` -> `65 passed, 5 warnings in 8.18s` (0 failed, 0 skipped)

## Self-Check: PASSED
- Commits `191f7c7` and `ce397c5` verified in `git log`.
- `08-01-PLAN.md`, `STATE.md`, `ROADMAP.md`, `api/app/main.py`, and `storage/postgres/rls_test.go` untouched by Wave 2.
