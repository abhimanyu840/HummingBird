---
phase: 21-ui-truth-and-trust
plan: 01
subsystem: api
tags: [fastapi, clickhouse, postgresql, hosts, overview, rbac, pytest]
requires: []
provides:
  - "HostSummary with heartbeat-derived status (online/stale/offline), 60s metrics_per_sec, and source tag"
  - "GET /api/v1/hosts?window=...&include_simulated=false excluding load-test/simulated hosts by default"
  - "GET /api/v1/overview with firing_rules, online_hosts, stale_hosts, offline_hosts, and simulated-host exclusion"
  - "Contract and unit tests in api/tests/test_connections.py and api/tests/test_alerts.py"
affects: [ui, mfe-hosts, shell]
tech-stack:
  added: []
  patterns:
    - "Parameterized ClickHouse queries with tenant_id binding and 60s per-host sample rate aggregation"
    - "Heartbeat-age status classification (_compute_host_status: <=2m online, <=15m stale, >15m offline)"
key-files:
  created:
    - .planning/phases/21-ui-truth-and-trust/21-01-SUMMARY.md
  modified:
    - api/app/storage.py
    - api/app/routers/hosts.py
    - api/app/routers/overview.py
    - api/tests/test_connections.py
    - api/tests/test_alerts.py
decisions:
  - "Computed per-host 60s metrics_per_sec via a separate parameterized ClickHouse query (_QUERY_HOST_MPS_SQL) joining metrics_samples to metrics_series FINAL to keep tenant_id filtering explicit on both tables."
  - "Used pg.get('firing_rules', 0) in PostgresClickHouseOverviewStore.get_overview so existing unit-test _fake_pg stubs remain compatible."
metrics:
  duration: "~5m"
  completed: "2026-12-06"
status: complete
---

# Phase 21 Plan 01: Backend Truth Foundation Summary

**Heartbeat-derived host status, real per-host ingestion rates, simulated-host filtering, and `firing_rules` + host-status counts on `/api/v1/overview`.**

## Accomplishments

- **Host status, rate, and source filtering (`api/app/storage.py`, `api/app/routers/hosts.py`):**
  - Added `_compute_host_status(last_seen, now)` (`online` <= 2m, `stale` <= 15m, `offline` > 15m) and extended `HostSummary` with `status`, `metrics_per_sec`, and `source`.
  - Updated `_QUERY_HOSTS_SQL` to extract `any(labels['source'])` (defaulting `load-host-*` to `load-test`, else `agent`) and added `_QUERY_HOST_MPS_SQL` to compute 60s `metrics_per_sec` per `host_id` from `metrics_samples`.
  - Added `include_simulated: bool = False` to `TelemetryStorage.query_hosts`, `ClickHouseTelemetryStorage.query_hosts`, and `GET /api/v1/hosts`.
- **Overview truth metrics (`api/app/routers/overview.py`):**
  - Extended `OverviewResponse` with `firing_rules`, `online_hosts`, `stale_hosts`, and `offline_hosts`.
  - Added `firing_rules` query (`SELECT count(DISTINCT ia.rule_id) FROM incident_alerts ia JOIN incidents i ON i.id = ia.incident_id WHERE i.status IN ('open', 'acknowledged') AND ia.rule_id IS NOT NULL`) under RLS.
  - Excluded `load-test`/`simulated` and `load-host-%` hosts from both Postgres `entities` and ClickHouse `_CH_ACTIVE_HOSTS_SQL`, and bucketed ClickHouse active hosts into `online_hosts`, `stale_hosts`, and `offline_hosts`.
- **Regression & contract tests (`api/tests/test_connections.py`, `api/tests/test_alerts.py`):**
  - Verified `GET /api/v1/overview` (401 unauthenticated, 200 with `firing_rules`, `online_hosts`, `stale_hosts`, `offline_hosts`, `open_incidents`, `active_hosts`, `metrics_per_sec`) and `/api/v1/connections/*` 200 responses for `viewer`.
  - Added `_compute_host_status` threshold tests and `GET /api/v1/hosts` tests for `status`, `metrics_per_sec`, and `include_simulated` filtering.

## Verification

- `api\.venv\Scripts\ruff.exe check api/app/storage.py api/app/routers/hosts.py api/app/routers/overview.py api/tests/test_connections.py api/tests/test_alerts.py` → `All checks passed!`
- `api\.venv\Scripts\python.exe -m pytest api/tests/test_connections.py api/tests/test_alerts.py -v` → `26 passed, 3 warnings in 10.11s`
- Note: Global `python` lacked `psycopg`; `api\.venv\Scripts\python.exe` was used. Live ClickHouse/PostgreSQL integration was not run (tests use fake stores / mocked DB calls as designed in the unit/contract suite).

## Deviations from Plan

- Fixed 3 `ruff` style/import-order issues (`E501`, `I001`) surfaced when linting modified files.
- Git commit intentionally skipped per Wave 1 orchestrator instruction.

## Self-Check: PASSED
