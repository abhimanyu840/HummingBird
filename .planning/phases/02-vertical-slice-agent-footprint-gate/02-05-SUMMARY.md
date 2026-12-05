---
phase: 02-vertical-slice-agent-footprint-gate
plan: 05
subsystem: e2e-ci
tags: [e2e, podman-compose, clickhouse, kafka, mtls, sse, footprint-gate, github-actions]
requires:
  - phase: 02-01
    provides: Rust agent workspace and footprint gate script
  - phase: 02-02
    provides: Go mTLS gateway, dev PKI CLI, and ClickHouse BatchWriter
  - phase: 02-03
    provides: Postgres resolve_api_token migration and FastAPI /query + /stream SSE endpoints
  - phase: 02-04
    provides: React 19 + Vite 8 + ECharts 6 UI dashboard
provides:
  - Automated PowerShell E2E vertical slice & footprint gate verification script (scripts/verify-vertical-slice.ps1)
  - Updated GitHub Actions CI workflow (.github/workflows/ci.yml) covering gateway Go tests and ui production build
  - Live-verified Windows ProactorEventLoop & ClickHouse sync-client compatibility fixes in api/
affects: [phase-03-host-collection, ci-pipeline]
tech-stack:
  added: []
  patterns:
    - "Windows ProactorEventLoop fallback to asyncio.to_thread(psycopg.Connection) + SELECT set_config('app.tenant_id', %s, true)"
    - "clickhouse_connect.get_client via asyncio.to_thread avoiding optional aiohttp dependency"
key-files:
  created:
    - scripts/verify-vertical-slice.ps1
  modified:
    - .github/workflows/ci.yml
    - api/app/auth.py
    - api/app/storage.py
decisions:
  - "Fixed PostgresTokenVerifier in api/app/auth.py to use SELECT set_config('app.tenant_id', %s, true) (PostgreSQL rejects $1 bind params in SET LOCAL) and fall back to asyncio.to_thread on Windows ProactorEventLoop."
  - "Switched ClickHouseTelemetryStorage in api/app/storage.py from get_async_client (which requires optional aiohttp) to clickhouse_connect.get_client via asyncio.to_thread."
requirements-completed: [INGEST-01, INGEST-02, INGEST-03, API-01, UI-01]
status: complete
metrics:
  duration: ~17m
  completed_date: 2026-12-05
actuals:
  tokens: 4580
  tasks: 2
  commits: 2
  plan_head_before: 492eea753861899d0bc55e6c1a16524f4a9bf07a
  plan_head_after: 059ab09f3da16cf39a4a626bb9452f556cb3294c
---

# Phase 2 Plan 05: E2E Vertical Slice & CI Verification Summary

**Verified the complete Phase 2 vertical slice (`agent` -> mTLS `gateway` -> Kafka -> `storage/writer` -> ClickHouse `metrics_samples` -> `api` `/query` & `/stream` SSE -> `ui` build) end-to-end against live Podman Compose (`94` ClickHouse rows, `48` `/query` points, live SSE `event: sample`, `2.51 MB` binary, `7.04 MB` idle RSS) and updated `.github/workflows/ci.yml` for `gateway/` and `ui/` build.**

## Tasks Completed

| Task | Name | Commit | Key Files |
|------|------|--------|-----------|
| 1 | Create `scripts/verify-vertical-slice.ps1` and run full live E2E + footprint gate | `f0020c2` | `scripts/verify-vertical-slice.ps1`, `api/app/auth.py`, `api/app/storage.py` |
| 2 | Update `.github/workflows/ci.yml` for `gateway`, `storage/writer`, and `ui` build | `059ab09` | `.github/workflows/ci.yml` |

## Verification Results

### 1. Live E2E Vertical Slice (`powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-vertical-slice.ps1`)
- **Exit code:** `0`
- **Podman Compose (`standard` profile):** `postgres`, `kafka`, `clickhouse`, `seaweedfs`, `valkey` all started and reached `Healthy`.
- **Storage migrations & seed:** `goose` up (Postgres v2, ClickHouse v1) and idempotent dev seed (`tenant=00000000-0000-0000-0000-000000000001`) succeeded.
- **Dev mTLS PKI:** Generated `ca`, `gateway`, and `agent` certs (`spiffe://hummingbird/tenant/00000000-0000-0000-0000-000000000001/host/dev-host-01`) into `deploy/certs/`.
- **ClickHouse `metrics_samples`:** **94 rows** ingested via `agent-core` -> mTLS `gateway` (`QUEUE_BACKEND=kafka`) -> Kafka -> `storage/writer`.
- **API auth isolation:** `GET /api/v1/metrics/query` with spoofed `X-Tenant-ID` and no Bearer token returned **HTTP 401**.
- **API `/query`:** `GET /api/v1/metrics/query?metric_name=system.cpu.utilization&window=15m` with dev Bearer token returned **HTTP 200** with **48 points**.
- **API `/stream` SSE:** `GET /api/v1/metrics/stream?metric_name=system.cpu.utilization` returned **HTTP 200** and emitted `: connected | event: sample`.
- **Agent footprint gate (`scripts/check-agent-footprint.ps1`):**
  - Release binary (`agent/target/release/agent-core.exe`): **2,628,608 bytes (2.51 MB)** <= 7,340,032 bytes (7.00 MB)
  - Idle `WorkingSet64`: **7,385,088 bytes (7.04 MB)** <= 10,485,760 bytes (10.00 MB)
  - Idle `PrivateMemorySize64`: **1,314,816 bytes (1.25 MB)**
- **UI production build (`npm run build`):** `tsc -b && vite build` exited `0` (`dist/index.html` 0.33 kB, `dist/assets/index-DPl0OXTb.js` 1,345.87 kB).

### 2. All 4 Language Test/Build Suites
- `gateway`: `go vet ./...` and `go test ./...` — **PASSED** (`auth`, `ingest`, `sink`).
- `storage`: `go test -short ./...` — **PASSED** (`clickhouse`, `postgres`, `writer`).
- `agent`: `cargo test --workspace` — **PASSED** (5/5 tests across `agent_buffer`, `agent_core`, `agent_metrics`).
- `api`: `ruff check .` (`All checks passed!`) and `pytest` (**4/4 passed**).
- `ui`: `npm run lint` (`tsc --noEmit`), `npm test` (3/3 Vitest tests passed), and `npm run build` — **PASSED**.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed Windows `ProactorEventLoop` and `SET LOCAL` parameterized bind in `api/app/auth.py`**
- **Found during:** Task 1 (live E2E `GET /api/v1/metrics/query` returned `500`)
- **Issue:** Under `uvicorn` on Windows, `psycopg.AsyncConnection` raised `InterfaceError` on `ProactorEventLoop`, and PostgreSQL rejected `SET LOCAL app.tenant_id = $1` with `SyntaxError` because `SET LOCAL` does not support bind parameters in extended query protocol.
- **Fix:** Added a `sys.platform == "win32"` `ProactorEventLoop` fallback using `asyncio.to_thread(self._verify_token_sync, token_hash)` and replaced `SET LOCAL app.tenant_id = %s` with `SELECT set_config('app.tenant_id', %s, true)` in both paths, sharing `_parse_token_row`.
- **Files modified:** `api/app/auth.py`
- **Commit:** `f0020c2`

**2. [Rule 1 - Bug] Replaced `clickhouse_connect.get_async_client` with `get_client` via `asyncio.to_thread` in `api/app/storage.py`**
- **Found during:** Task 1 (live E2E `GET /api/v1/metrics/query` returned `500`)
- **Issue:** `clickhouse_connect.get_async_client` raised `ImportError: Async support requires aiohttp` because `aiohttp` is an optional extra not installed in `api/.venv`.
- **Fix:** Switched `ClickHouseTelemetryStorage._execute_query` to call `clickhouse_connect.get_client(...)` inside `asyncio.to_thread(self._execute_query_sync, sql, parameters)` without adding any external dependency.
- **Files modified:** `api/app/storage.py`
- **Commit:** `f0020c2`

## Known Stubs

None.

## Self-Check: PASSED

- Created/modified files exist on disk: `scripts/verify-vertical-slice.ps1`, `.github/workflows/ci.yml`, `api/app/auth.py`, `api/app/storage.py`.
- Commits `f0020c2` and `059ab09` are ancestors of `HEAD`.
- Full E2E vertical slice, agent footprint gate, and all 4 language suites passed after final edits.
