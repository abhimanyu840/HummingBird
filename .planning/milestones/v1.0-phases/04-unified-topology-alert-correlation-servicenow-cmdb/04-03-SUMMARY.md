---
phase: 04-unified-topology-alert-correlation-servicenow-cmdb
plan: 03
subsystem: api-and-correlation
tags: [postgres, rls, correlation, topology, cmdb, servicenow, fastapi]
dependency_graph:
  requires:
    - 00001_init_core.sql (entities, entity_relationships, tenants)
    - 00003_alerting_extensions.sql (alert_rules, incidents, idx_incidents_open_dedup)
    - connectors/servicenow/client.py (ServiceNowClient, ServiceNowConfig)
    - connectors/servicenow/sync.py (sync_servicenow_cmdb, ingest_servicenow_webhook)
    - api/app/auth.py (get_current_tenant)
    - api/app/ssrf.py (validate_webhook_url)
  provides:
    - storage/postgres/migrations/00004_topology_correlation.sql (incident_alerts, connector_watermarks)
    - ai/correlation/engine.py (AlertFiring, CorrelationResult, find_two_hop_neighborhood, correlate_alert_firing)
    - api/app/evaluator.py (evaluate_once routed through correlate_alert_firing)
    - api/app/routers/topology.py (GET /api/v1/topology, GET /api/v1/topology/cmdb-diff, POST /api/v1/connectors/servicenow/sync, POST /api/v1/connectors/servicenow/webhook)
  affects:
    - mfe-topology (consumes /api/v1/topology and /api/v1/topology/cmdb-diff)
    - Phase 5 RCA & AI narrative generation (reads incident_alerts evidence)
tech_stack:
  added: []
  patterns:
    - 5-minute sliding window + 2-hop undirected topology BFS correlation
    - Bucketed correlation dedup_key (corr:<root>:<bucket>) avoiding idx_incidents_open_dedup collisions
    - Postgres FORCE ROW LEVEL SECURITY + tenant_isolation policy on incident_alerts and connector_watermarks
    - Async transaction helper (run_async_in_tx) for async ServiceNow CMDB sync under RLS
key_files:
  created:
    - storage/postgres/migrations/00004_topology_correlation.sql
    - ai/pyproject.toml
    - ai/correlation/__init__.py
    - ai/correlation/engine.py
    - ai/tests/test_correlation.py
    - api/app/routers/topology.py
    - api/tests/test_topology.py
  modified:
    - api/pyproject.toml
    - api/app/evaluator.py
    - api/app/main.py
decisions:
  - "Correlation engine uses 5-minute sliding window (updated_at >= fired_at - 300s) and 2-hop undirected BFS over entity_relationships, attaching evidence rows to incident_alerts and escalating severity when higher."
  - "Added run_async_in_tx to TopologyStore so async sync_servicenow_cmdb can execute on the FastAPI event loop without nested asyncio.run() calls."
metrics:
  duration: "~5m (resumed Task 3)"
  completed_date: "2026-12-05"
status: complete
requirements:
  - AI-01
commits: 3
---

# Phase 04 Plan 03: Topology Migration, Correlation Engine & Topology API Summary

**One-liner:** Postgres `incident_alerts` & `connector_watermarks` migration with `FORCE ROW LEVEL SECURITY`, 5-minute + 2-hop undirected topology alert correlation engine collapsing 100-alert storms into `<= 5` incidents, evaluator integration, and tenant-scoped `/api/v1/topology`, `/api/v1/topology/cmdb-diff`, and `/api/v1/connectors/servicenow/*` endpoints.

## What Was Built

- **Postgres Migration (`storage/postgres/migrations/00004_topology_correlation.sql`):** Created `incident_alerts` and `connector_watermarks` tables, topology/correlation indexes, `GRANT`s to `hummingbird_app`, and `ENABLE` + `FORCE ROW LEVEL SECURITY` with `tenant_isolation` policies. (Commit `9f6053b`)
- **Correlation Engine (`ai/correlation/engine.py`, `ai/tests/test_correlation.py`):** Implemented `AlertFiring`, `CorrelationResult`, `find_two_hop_neighborhood`, and `correlate_alert_firing` using a 5-minute sliding window and 2-hop undirected BFS over `entity_relationships`, proving 100 correlated alerts across 3 clusters collapse into 3 incidents (`<= 5`) with 100 evidence rows. (Commit `9f6053b`)
- **Evaluator Integration (`api/app/evaluator.py`, `api/pyproject.toml`):** Routed `evaluate_once` alert firings through `correlate_alert_firing` and gated `pending_notifications` on `result.created` to prevent alert-storm webhook floods. (Commit `82e359f`)
- **Topology & ServiceNow Router (`api/app/routers/topology.py`, `api/app/main.py`, `api/tests/test_topology.py`):** Implemented `GET /api/v1/topology`, `GET /api/v1/topology/cmdb-diff`, `POST /api/v1/connectors/servicenow/sync` (with `validate_webhook_url` SSRF guard), and `POST /api/v1/connectors/servicenow/webhook`, all enforcing `get_current_tenant` Bearer auth and `SELECT set_config('app.tenant_id', %s, true)`. (Commit `5241c4a`)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed nested `asyncio.run()` inside `trigger_servicenow_sync` and ruff lint issues**
- **Found during:** Task 3 verification
- **Issue:** `trigger_servicenow_sync` wrapped `sync_servicenow_cmdb` in `asyncio.run(...)` inside `store.run_in_tx`, which raised `RuntimeError: asyncio.run() cannot be called from a running event loop` in `TestClient` with `_FakeTopologyStore`. Also `api/app/evaluator.py` and `api/tests/test_topology.py` had unsorted imports and a 102-char comment line.
- **Fix:** Added `run_async_in_tx` to `TopologyStore`, `PostgresTopologyStore`, and `_FakeTopologyStore` so `sync_servicenow_cmdb` is awaited cleanly, passed `auth.tenant_id` (`UUID`) consistently, and ran `ruff check --fix` + wrapped the long comment.
- **Files modified:** `api/app/routers/topology.py`, `api/tests/test_topology.py`, `api/app/evaluator.py`
- **Commit:** `5241c4a`

## Verification

- `api\.venv\Scripts\ruff.exe check ai/ api/` — `All checks passed!` (exit 0)
- `api\.venv\Scripts\pytest.exe -c api/pyproject.toml api/tests/ ai/tests/ -v` — `25 passed, 4 warnings in 1.10s` (exit 0)

## Self-Check: PASSED

- `storage/postgres/migrations/00004_topology_correlation.sql`: FOUND (`9f6053b`)
- `ai/correlation/engine.py`: FOUND (`9f6053b`)
- `api/app/evaluator.py`: FOUND (`82e359f`, `5241c4a`)
- `api/app/routers/topology.py`: FOUND (`5241c4a`)
- `api/app/main.py`: FOUND (`5241c4a`)
- `api/tests/test_topology.py`: FOUND (`5241c4a`)
