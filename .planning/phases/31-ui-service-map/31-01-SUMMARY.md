---
phase: 31
plan: 01
subsystem: api-topology-servicenow
tags: [fastapi, servicenow, topology, blast-radius, cmdb, ssrf, rbac, audit]
requires:
  - Phase 04 topology & ServiceNow read-only sync
  - Phase 05 entity_resolution_candidates & PostgresAuditLogger
  - Phase 22 connector_configs schema
provides:
  - ServiceNowClient.create_ci POST /api/now/table/{table} with table-name regex guard and 429/5xx retry
  - Extended TopologyNode (possible_duplicate, duplicate_count, environment, site, service, owner, tags)
  - GET /api/v1/topology/blast-radius bidirectional BFS endpoint
  - POST /api/v1/topology/cmdb-diff/create-record opt-in audited CMDB CI write-back
affects:
  - api/app/routers/topology.py
  - connectors/servicenow/client.py
  - api/tests/test_topology.py
tech-stack:
  added: []
  patterns:
    - Shared _request_with_retry helper in ServiceNowClient for GET/POST 429/5xx backoff
    - Bidirectional BFS (_bfs_traverse) over entity_relationships under Postgres RLS
    - Opt-in CMDB write-back guarded by connectors:sync, validate_webhook_url, and PostgresAuditLogger
key-files:
  created: []
  modified:
    - connectors/servicenow/client.py
    - api/app/routers/topology.py
    - api/tests/test_topology.py
decisions:
  - "Used actual Postgres schema columns source_entity_id and target_entity_id from 00005_rca_resolution_enterprise.sql (instead of left_entity_id/right_entity_id noted in plan prose) when querying entity_resolution_candidates."
  - "Extracted shared _request_with_retry in ServiceNowClient so create_ci and _get_with_retry share 429/5xx backoff logic."
  - "Resolved env:HUMMINGBIRD_* secret_ref pointers in _resolve_servicenow_bearer_token without logging or echoing secrets."
metrics:
  duration: ~6m
  completed: 2026-12-07
status: complete
---

# Phase 31 Plan 01: Topology Backend, Blast Radius & ServiceNow CMDB Write-Back Summary

**Extended the topology backend and ServiceNow client with duplicate-candidate flags, grouping metadata, bidirectional blast-radius BFS, and opt-in audited ServiceNow CMDB CI creation.**

## Performance

- **Duration:** ~6 min
- **Completed:** 2026-12-07
- **Tasks:** 3/3
- **Files modified:** 3

## Accomplishments

1. **Task 1 (`[HUMAN REVIEW]`):** Added `ServiceNowClient.create_ci(payload, table="cmdb_ci_linux_server")` in `connectors/servicenow/client.py`, validating `table` against `^[a-z0-9_]{1,64}$`, sharing 429/5xx retry logic via `_request_with_retry`, and returning the created `result` dict (`sys_id`).
2. **Task 2:** Extended `TopologyNode` in `api/app/routers/topology.py` with `possible_duplicate`, `duplicate_count`, `environment`, `site`, `service`, `owner`, and `tags` (populating duplicate counts from `entity_resolution_candidates WHERE status = 'pending'` without exposing candidate row UUIDs). Added `GET /api/v1/topology/blast-radius?entity_id=...` (`require_permission("topology:read")`) performing bidirectional BFS over `entity_relationships` under tenant RLS.
3. **Task 3 (`[HUMAN REVIEW]`):** Added `POST /api/v1/topology/cmdb-diff/create-record` in `api/app/routers/topology.py` guarded by `require_permission("connectors:sync")`, tenant RLS, `validate_webhook_url(..., allow_private=...)` SSRF validation on `connector_configs.base_url`, `ServiceNowClient.create_ci`, `entities.attributes` JSONB update (`cmdb_sys_id`), and immutable `PostgresAuditLogger.log(..., "cmdb.create_record", ...)`.

## Verification

- `api\.venv\Scripts\python.exe -m pytest api\tests\test_topology.py -q` → **12 passed, 5 warnings** (0 failed).
- `api\.venv\Scripts\ruff.exe check api\app\routers\topology.py connectors\servicenow\client.py api\tests\test_topology.py` → **All checks passed!**.
- Note: `api\.venv\Scripts\ruff.exe check api connectors` (repo-wide) reports 2 pre-existing errors in untouched files (`api\app\routers\promql.py:3` `I001` and `api\app\routers\telemetry_profiles.py:451` `E501`).

## Deviations from Plan

- **[Rule 1 - Bug] Schema column alignment for `entity_resolution_candidates`:** The plan text referenced `left_entity_id, right_entity_id`, whereas `storage/postgres/migrations/00005_rca_resolution_enterprise.sql:56-57` defines `source_entity_id` and `target_entity_id`. Used `source_entity_id, target_entity_id` in `PostgresTopologyStore.get_topology`.

## [HUMAN REVIEW] Security-Sensitive Changes

- `connectors/servicenow/client.py` (`ServiceNowClient.create_ci`): Table-name allowlist regex `^[a-z0-9_]{1,64}$`, SSRF-validated `base_url`, and outbound `POST /api/now/table/{table}`.
- `api/app/routers/topology.py` (`get_topology_blast_radius`, `create_cmdb_record`, `_resolve_servicenow_bearer_token`): Enforces `topology:read` / `connectors:sync` RBAC, Postgres RLS (`set_config('app.tenant_id', ..., true)`), `validate_webhook_url` SSRF check, `env:HUMMINGBIRD_*` `secret_ref` resolution, and `PostgresAuditLogger` entry (`cmdb.create_record`).

## Task Commits

- `b4163d9`: `feat(31-01): add ServiceNowClient.create_ci with table guard and retry`
- `39daece`: `feat(31-01): add duplicate flags, node metadata, and blast-radius endpoint`
- `ba4f76e`: `feat(31-01): add audited POST /api/v1/topology/cmdb-diff/create-record`

## Self-Check: PASSED
