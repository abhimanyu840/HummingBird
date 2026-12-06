---
phase: 26-ui-servers-and-devices
plan: 01
subsystem: api
tags: [fastapi, postgres, clickhouse, rls, rbac, audit, hosts, maintenance]

requires:
  - phase: 08-saas-connections
    provides: "agent_enrollment_tokens, connections router, and AuditLogger"
provides:
  - "Postgres migration 00010_host_maintenance_and_metadata.sql with FORCE ROW LEVEL SECURITY"
  - "Extended HostSummary and ClickHouseTelemetryStorage.query_host_resource_gauges"
  - "Enriched GET /api/v1/hosts, GET /api/v1/hosts/{host_id}, metadata/bulk-tags, decommission, and maintenance window endpoints"
  - "[HUMAN REVIEW] Admin-gated POST /api/v1/connections/agents/{host_id}/update and extended GET /api/v1/connections/agents"
affects:
  - phase-26-ui-servers-and-devices-plan-02
  - phase-26-ui-servers-and-devices-plan-03

tech-stack:
  added: []
  patterns:
    - "HostsMetadataStore Protocol + PostgresHostsMetadataStore with set_config('app.tenant_id', ..., true) RLS"
    - "Truthful None defaults for unreported host metrics and metadata"

key-files:
  created:
    - storage/postgres/migrations/00010_host_maintenance_and_metadata.sql
    - api/tests/test_hosts_u5.py
  modified:
    - api/app/storage.py
    - api/app/routers/hosts.py
    - api/app/routers/connections.py

key-decisions:
  - "Keep unreported cpu_pct, memory_pct, disk_pct, os, ip_address, agent_version, group, owner, and maintenance_until as None (never fabricated)"
  - "Register /maintenance and /bulk-tags routes before /{host_id} in api/app/routers/hosts.py to prevent FastAPI path shadowing"
  - "Flag POST /api/v1/connections/agents/{host_id}/update with [HUMAN REVIEW] and require_role('admin')"

patterns-established:
  - "PostgresHostsMetadataStore gracefully returns empty enrichment if Postgres is unavailable in isolated unit tests while enforcing FORCE ROW LEVEL SECURITY in all DB transactions"

requirements-completed:
  - U5-02
  - U5-03
  - U5-04
  - U5-05
  - U5-06
  - U5-07
  - U5-08
  - U5-09

duration: 4min
completed: 2026-12-06
status: complete
---

# Phase 26 Plan 01: U5 Backend Host Inventory, Maintenance, and Agent Update Summary

**Implemented tenant-isolated Postgres schema, truthful ClickHouse resource gauge enrichment, host detail/metadata/maintenance endpoints, and admin-gated agent update intent for Phase 26 (U5).**

## Accomplishments
- Created `storage/postgres/migrations/00010_host_maintenance_and_metadata.sql` defining `maintenance_windows` and `host_metadata` with `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, `tenant_isolation` policies, `hummingbird_app` grants, and `agent_enrollment_tokens` update-tracking columns (`desired_agent_version`, `update_status`, `update_requested_at`, `update_requested_by`).
- Extended `HostSummary` in `api/app/storage.py` and added `ClickHouseTelemetryStorage.query_host_resource_gauges` (`system.cpu.utilization`, `system.memory.utilization`, `system.filesystem.utilization` over 15m via `argMax`), keeping unreported fields as `None`.
- Expanded `api/app/routers/hosts.py` with `PostgresHostsMetadataStore` (`set_config('app.tenant_id', ..., true)`), enriched `GET /api/v1/hosts`, `GET /api/v1/hosts/{host_id}`, `PATCH /api/v1/hosts/{host_id}/metadata`, `POST /api/v1/hosts/bulk-tags`, `DELETE /api/v1/hosts/{host_id}`, and `GET/POST/DELETE /api/v1/hosts/maintenance` with RBAC and `AuditLogger.log`.
- Extended `PostgresConnectionsStore.list_enrolled_agents` in `api/app/routers/connections.py` with `desired_agent_version`, `update_status`, `update_requested_at`, and `config_state`, and added `[HUMAN REVIEW]` `POST /api/v1/connections/agents/{host_id}/update` gated by `require_role("admin")` with `AuditLogger.log`.
- Added 11 unit/RBAC/RLS/audit tests in `api/tests/test_hosts_u5.py`.

## Verification
- `api\.venv\Scripts\ruff.exe check api/app/storage.py api/app/routers/hosts.py api/app/routers/connections.py api/tests/test_hosts_u5.py` — `All checks passed!` (exit code 0).
- `api\.venv\Scripts\python.exe -m pytest api/tests/test_hosts_u5.py api/tests/test_alerts.py api/tests/test_connections.py -v` — `38 passed, 3 warnings in 11.40s` (exit code 0).

## Deviations from Plan
- Used `settings.pg_app_dsn` in `get_hosts_metadata_store` (matching `api/app/config.py`) instead of `settings.postgres_dsn`.
- Used `@pytest.mark.anyio` in `api/tests/test_hosts_u5.py` (matching the repo's `anyio` pytest plugin).
- Left changes uncommitted (`git commit` / `git push` not run per orchestrator instruction).

## Self-Check: PASSED
- Files verified on disk: `storage/postgres/migrations/00010_host_maintenance_and_metadata.sql`, `api/app/storage.py`, `api/app/routers/hosts.py`, `api/app/routers/connections.py`, `api/tests/test_hosts_u5.py`.
- Both `ruff check` and `pytest` passed after final edits.
