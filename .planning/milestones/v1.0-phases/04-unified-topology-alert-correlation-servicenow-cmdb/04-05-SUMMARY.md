---
phase: 04-unified-topology-alert-correlation-servicenow-cmdb
plan: 05
subsystem: verification-and-ci
tags: [postgres, rls, clickhouse, otlp, prometheus, servicenow, correlation, ci, e2e]
dependency_graph:
  requires:
    - 04-01 (connectors/servicenow)
    - 04-02 (gateway OTLP + Prometheus remote-write + DualAuthenticator)
    - 04-03 (00004_topology_correlation.sql, ai/correlation, api/app/routers/topology.py)
    - 04-04 (ui/packages/mfe-topology)
  provides:
    - storage/postgres/rls_test.go (TestRLSPhase4TopologyCorrelation)
    - .github/workflows/ci.yml (ruff + pytest across api, connectors, ai)
    - scripts/verify-phase4-topology.ps1 (Phase 4 live Podman Compose E2E verification)
  affects:
    - Phase 5 RCA & AI narrative generation (verified Phase 4 topology & correlation foundation)
tech_stack:
  added: []
  patterns:
    - Postgres FORCE ROW LEVEL SECURITY verification for incident_alerts and connector_watermarks
    - Live Podman Compose E2E verification covering MockServiceNowServer, OTLP HTTP, Snappy Prometheus remote-write, ClickHouse metrics_samples, 100-alert storm correlation, and /api/v1/topology
key_files:
  created:
    - scripts/verify-phase4-topology.ps1
  modified:
    - storage/postgres/rls_test.go
    - .github/workflows/ci.yml
    - api/app/routers/topology.py
    - api/tests/test_topology.py
decisions:
  - "Added async with ServiceNowClient(config) as client in trigger_servicenow_sync (api/app/routers/topology.py) after live E2E exposed RuntimeError when calling ServiceNowClient outside an async context manager."
  - "Updated scripts/verify-phase4-topology.ps1 ClickHouse query to use IN (SELECT series_id FROM metrics_series ...) instead of FINAL so verification stays well under the 512m ClickHouse container memory limit."
metrics:
  duration: "~27m"
  completed_date: "2026-12-05"
status: complete
requirements:
  - TOPO-01
  - CONN-01
  - INGEST-04
  - AI-01
  - UI-03
commits: 3
plan_head_before: 5241c4aa8103bb424dc62502aab109b62bf7038f
plan_head_after: 5e3ac5f042145866b41e0ac43a7c168b49f91f79
---

# Phase 04 Plan 05: Postgres RLS Tests, CI Updates & Live Phase 4 E2E Verification Summary

**One-liner:** Verified `FORCE ROW LEVEL SECURITY` on `incident_alerts` and `connector_watermarks`, updated CI to lint/test `api`, `connectors`, and `ai`, and passed full live Podman Compose E2E verification across ServiceNow CMDB sync, OTLP/Prometheus ingest, 100-alert correlation (`2` incidents, `100` evidence rows), and `/api/v1/topology`.

## What Was Built

- **Postgres `00004` RLS Tests (`storage/postgres/rls_test.go`):** Added `TestRLSPhase4TopologyCorrelation` proving `hummingbird_app` cannot `SELECT` or `INSERT` into `incident_alerts` or `connector_watermarks` when `app.tenant_id` is unset/empty, and Tenant A cannot `SELECT`, `UPDATE`, `DELETE`, or spoof `INSERT` for Tenant B's rows.
- **CI Python Job Update (`.github/workflows/ci.yml`):** Updated the `python` job to run from repo root with `ruff check api connectors ai` and `PYTHONPATH=.:api pytest api/tests connectors/tests ai/tests`.
- **Live Phase 4 E2E Script (`scripts/verify-phase4-topology.ps1`):** End-to-end Windows PowerShell 5.1 verification against live Podman Compose (`kafka`, `clickhouse`, `postgres`, `valkey`, `seaweedfs`).

## Verification Results

1. **Storage `go vet` & short tests (`storage/`):**
   - `go vet ./...` — exited 0.
   - `go test -short -v ./...` — exited 0 (`storage/writer` 4/4 passed; DB integration tests skipped in `-short` mode).
2. **Python `ruff` & `pytest` (`api`, `connectors`, `ai`):**
   - `api\.venv\Scripts\ruff.exe check api connectors ai` — `All checks passed!` (exit 0).
   - `PYTHONPATH=".;api" api\.venv\Scripts\pytest.exe api/tests connectors/tests ai/tests -q` — `35 passed, 4 warnings in 2.84s` (exit 0).
3. **Live Podman Compose E2E (`scripts/verify-phase4-topology.ps1`):**
   - `go run ./cmd/migrate up` & `seed` — migrated to version `4` (`00004_topology_correlation.sql`), dev tenant/role/token seeded.
   - `go test -v ./postgres/...` — 4/4 passed (`TestPGVectorHNSWExists`, `TestRLSBlocksUnsetTenant`, `TestRLSCrossTenantIsolation`, `TestRLSPhase4TopologyCorrelation`).
   - `ui/` build (`npm run build`) — `668 modules transformed`, built in `1.45s`.
   - ServiceNow CMDB sync (`POST /api/v1/connectors/servicenow/sync` against `MockServiceNowServer`): `cis_fetched=3`, `hosts_matched=1`, `cis_created_or_updated=2`, `relationships_upserted=2`.
   - CMDB Diff (`GET /api/v1/topology/cmdb-diff`): `matched_count=1`, `monitored_missing_from_cmdb=1`, `cmdb_unmonitored=2`.
   - Gateway Auth Rejection: `401` confirmed for unauthenticated `/v1/metrics` and `X-Tenant-ID`-only `/api/v1/write`.
   - ClickHouse `metrics_samples` ingest (OTLP HTTP `/v1/metrics` + Snappy Prometheus `/api/v1/write`): `otlp_rows=1`, `prom_rows=1`.
   - 100-Alert Storm Correlation (`correlate_alert_firing`): `incidents=2` (`<= 5`), `evidence_rows=100` in `incident_alerts`.
   - Unified Topology (`GET /api/v1/topology`): `nodes=14`, `edges=10`, `incidents=2`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed missing `async with ServiceNowClient(config)` context manager in `trigger_servicenow_sync`**
- **Found during:** Task 3 live E2E verification (`POST /api/v1/connectors/servicenow/sync` returned HTTP 500 with `RuntimeError: ServiceNowClient must be used as an async context manager`).
- **Fix:** Wrapped `ServiceNowClient(config)` in `async with ServiceNowClient(config) as client:` in `api/app/routers/topology.py` and added `__aenter__`/`__aexit__` to `_StubClient` in `api/tests/test_topology.py`.
- **Files modified:** `api/app/routers/topology.py`, `api/tests/test_topology.py`
- **Commit:** `5e3ac5f`

## Commits

- `5bcb9b1`: `test(04-05): add Postgres RLS isolation tests for incident_alerts and connector_watermarks`
- `165197d`: `ci(04-05): lint and test connectors and ai alongside api`
- `5e3ac5f`: `test(04-05): add Phase 4 live Compose E2E verification script and fix ServiceNowClient context manager`

## Self-Check: PASSED

- `storage/postgres/rls_test.go`, `.github/workflows/ci.yml`, `scripts/verify-phase4-topology.ps1`, `api/app/routers/topology.py`, and `api/tests/test_topology.py` exist on disk and are committed.
- Commits `5bcb9b1`, `165197d`, and `5e3ac5f` are in `git log` (`5241c4a..5e3ac5f` = 3 commits).
- `ruff check api connectors ai`, `pytest api/tests connectors/tests ai/tests -q`, and `scripts/verify-phase4-topology.ps1` all exited 0 after final edits.
