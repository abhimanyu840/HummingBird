---
phase: 02-vertical-slice-agent-footprint-gate
plan: 03
subsystem: api
tags: [fastapi, postgres, rls, clickhouse, sse, prometheus, pytest, ruff]
requires:
  - phase: 01-foundations-contracts-dev-stack
    provides: Postgres api_tokens schema (FORCE RLS) and ClickHouse metrics_series/metrics_samples tables
provides:
  - Postgres SECURITY DEFINER resolve_api_token(TEXT) migration for RLS-safe Bearer token lookup
  - FastAPI control plane (api/) with /healthz, /metrics, /api/v1/metrics/query, and /api/v1/metrics/stream (SSE)
  - ClickHouseTelemetryStorage parameterized query abstraction and pytest unit suite
affects: [02-04-ui, 02-05-e2e]
tech-stack:
  added: [fastapi==0.165.1, uvicorn==0.55.0, pydantic==2.14.4, clickhouse-connect==1.14.0, psycopg==3.3.9, prometheus-client==0.26.0, pytest==9.2.0, ruff==0.17.6]
  patterns: [SECURITY DEFINER token lookup before SET LOCAL app.tenant_id, parameterized ClickHouse bindings, FastAPI EventSourceResponse SSE]
key-files:
  created:
    - storage/postgres/migrations/00002_auth_token_lookup.sql
    - api/pyproject.toml
    - api/requirements.txt
    - api/app/__init__.py
    - api/app/config.py
    - api/app/auth.py
    - api/app/storage.py
    - api/app/routers/__init__.py
    - api/app/routers/metrics.py
    - api/app/main.py
    - api/tests/test_api.py
  modified: []
key-decisions:
  - "Added goose StatementBegin/StatementEnd guards in 00002_auth_token_lookup.sql for the SQL function body"
  - "Added pythonpath = [\".\"] in api/pyproject.toml so pytest.exe resolves app/ without editable install"
  - "Made sse_poll_interval_seconds configurable in Settings (default 1.5s) for deterministic SSE testing"
patterns-established:
  - "Bearer SHA-256 auth via TokenVerifier protocol + get_current_tenant dependency; X-Tenant-ID headers ignored"
  - "Static parameterized SQL templates in ClickHouseTelemetryStorage with zero f-string interpolation"
requirements-completed: [API-01]
status: complete
commits: 3
plan_head_before: 71a3406258a091482c4243521e869b2885bea6a1
plan_head_after: 791c21a113a8623c414bb5460714a95af61072fa
actuals:
  tokens: 5369
  tasks: 3
  commits: 3
metrics:
  duration: 5m
  completed_date: 2026-12-05
---

# Phase 2 Plan 3: Postgres Token Lookup Migration & FastAPI Control Plane Summary

**Implemented Postgres `SECURITY DEFINER resolve_api_token(TEXT)` migration and tenant-authenticated FastAPI `api/` serving ClickHouse `/api/v1/metrics/query` backfill and `/api/v1/metrics/stream` SSE updates.**

## Performance

- **Duration:** ~5 min
- **Completed:** 2026-12-05
- **Tasks:** 3 (1 human-verified package checkpoint + 2 auto tasks)
- **Files created:** 11

## Accomplishments

- **Task 1 (Approved):** Created `api/.venv` and installed human-approved PyPI dependencies (`fastapi==0.165.1`, `uvicorn[standard]==0.55.0`, `pydantic==2.14.4`, `clickhouse-connect==1.14.0`, `psycopg[binary]==3.3.9`, `prometheus-client==0.26.0`, `httpx`, `pytest`, `ruff`).
- **Task 2 (`9b22caf`):** Created `storage/postgres/migrations/00002_auth_token_lookup.sql` with `resolve_api_token(p_token_hash TEXT)` (`SECURITY DEFINER`, `GRANT EXECUTE ... TO hummingbird_app`) and scaffolded `api/` with `Settings`, `PostgresTokenVerifier`, `get_current_tenant` (SHA-256 Bearer lookup, ignoring `X-Tenant-ID`), `/healthz`, `/metrics`, and CORS.
- **Task 3 (`791c21a`):** Implemented `ClickHouseTelemetryStorage` with parameterized `%(name)s` bindings, `GET /api/v1/metrics/query` (`15m`/`1h`/`6h`), `GET /api/v1/metrics/stream` (`fastapi.sse.EventSourceResponse`), and `api/tests/test_api.py` (4/4 passing).

## Task Commits

1. **Task 2:** `9b22caf` — `feat(02-03): add Postgres resolve_api_token migration and FastAPI auth skeleton`
2. **Task 3:** `791c21a` — `feat(02-03): implement ClickHouse TelemetryStorage, /query and /stream SSE, and pytest suite`

*(Note: `git rev-list --count 71a3406..791c21a` is `3` because parallel Wave 1 plan `02-02` committed `3d54ab1` between `9b22caf` and `791c21a`.)*

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Added `pythonpath = ["."]` to `api/pyproject.toml`**
- **Found during:** Task 3 (TDD RED `pytest -v`)
- **Issue:** Invoking `api\.venv\Scripts\pytest.exe` directly failed collection with `ModuleNotFoundError: No module named 'app'` and emitted a warning for unused `asyncio_default_fixture_loop_scope`.
- **Fix:** Replaced `asyncio_default_fixture_loop_scope` with `pythonpath = ["."]` in `api/pyproject.toml`.
- **Files modified:** `api/pyproject.toml`
- **Commit:** `791c21a`

## Verification

- `cd api; .\.venv\Scripts\ruff.exe check .` -> `All checks passed!` (exit 0)
- `cd api; .\.venv\Scripts\pytest.exe -v` -> `4 passed, 2 warnings in 4.64s` (exit 0):
  - `test_healthz_and_metrics_unauthenticated` PASSED
  - `test_query_rejects_missing_or_invalid_bearer_even_with_spoofed_header` PASSED
  - `test_query_uses_authenticated_tenant_id_and_ignores_spoof_header` PASSED
  - `test_stream_yields_sse_sample_events` PASSED
- Live Postgres/ClickHouse integration was not run in this unit-only plan (covered in end-to-end verification).

## Self-Check: PASSED

- All 11 created files exist on disk.
- Commits `9b22caf` and `791c21a` are ancestors of `HEAD`.
- `api/.venv/` is untracked/ignored by `.gitignore`.
