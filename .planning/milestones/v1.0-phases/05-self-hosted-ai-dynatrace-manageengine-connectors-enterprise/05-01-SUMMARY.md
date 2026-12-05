---
phase: 05-self-hosted-ai-dynatrace-manageengine-connectors-enterprise
plan: 01
subsystem: connectors-and-schema
tags: [postgres, rls, audit-logs, dynatrace, manageengine, entity-resolution, ssrf]
dependency-graph:
  requires:
    - storage/postgres/migrations/00001_init_core.sql
    - storage/postgres/migrations/00004_topology_correlation.sql
    - connectors/canonical/models.py
    - api/app/ssrf.py
  provides:
    - storage/postgres/migrations/00005_rca_resolution_enterprise.sql
    - connectors/resolution/
    - connectors/dynatrace/
    - connectors/manageengine/
  affects:
    - ai/rca/
    - api/app/routers/
    - ui/packages/
tech-stack:
  added: []
  patterns:
    - "Postgres FORCE ROW LEVEL SECURITY + BEFORE UPDATE OR DELETE immutability trigger on audit_logs"
    - "Weighted identity signal scoring (1.0/0.90/0.85/0.65) with per-field source-of-truth precedence"
    - "Async httpx connector clients with validate_webhook_url SSRF guard and 429/5xx backoff"
    - "ThreadingHTTPServer mock servers overriding address_string() for Windows 11 localhost tests"
key-files:
  created:
    - storage/postgres/migrations/00005_rca_resolution_enterprise.sql
    - connectors/resolution/__init__.py
    - connectors/resolution/matcher.py
    - connectors/resolution/precedence.py
    - connectors/resolution/service.py
    - connectors/dynatrace/__init__.py
    - connectors/dynatrace/client.py
    - connectors/dynatrace/mapper.py
    - connectors/dynatrace/sync.py
    - connectors/dynatrace/mock_server.py
    - connectors/manageengine/__init__.py
    - connectors/manageengine/client.py
    - connectors/manageengine/mapper.py
    - connectors/manageengine/sync.py
    - connectors/manageengine/mock_server.py
    - connectors/tests/test_resolution.py
    - connectors/tests/test_dynatrace.py
    - connectors/tests/test_manageengine.py
  modified: []
decisions:
  - "EntityResolutionService matches across compatible host-like entity types ('host', 'cmdb_ci', 'device') so ServiceNow CIs, Dynatrace hosts, OpManager devices, and Rust agents resolve to a single canonical entity."
  - "Manual split restores unmerged entities from entity_source_records snapshots and recomputes canonical entity attributes from remaining active source records."
metrics:
  duration: "~6m"
  completed_date: "2026-12-05"
status: complete
actuals:
  tokens: 29585
  tasks: 3
  commits: 3
---

# Phase 5 Plan 01: Postgres 00005 Schema, Entity Resolution & Dynatrace/ManageEngine Connectors Summary

Delivered the Phase 5 enterprise Postgres migration (`00005_rca_resolution_enterprise.sql` with `rca_results`, `entity_source_records`, `entity_merge_links`, `entity_resolution_candidates`, `sso_providers`, and `trg_audit_logs_immutable`), weighted cross-source entity resolution (`connectors/resolution/`), and read-only Dynatrace Environment v2 and ManageEngine OpManager REST connectors (`connectors/dynatrace/`, `connectors/manageengine/`).

## Tasks Completed

| Task | Name | Commit | Key Files |
| --- | --- | --- | --- |
| 1 | Postgres 00005 migration & weighted entity resolution engine | `4c4ea44` | `00005_rca_resolution_enterprise.sql`, `connectors/resolution/*`, `test_resolution.py` |
| 2 | Read-only Dynatrace Environment v2 / Smartscape connector & mock server | `fe66242` | `connectors/dynatrace/*`, `test_dynatrace.py` |
| 3 | Read-only ManageEngine OpManager REST connector & mock server | `fde68bd` | `connectors/manageengine/*`, `test_manageengine.py` |

## Verification Results

- `api\.venv\Scripts\ruff.exe check connectors` -> exited 0 (`All checks passed!`)
- `api\.venv\Scripts\python.exe -m pytest connectors/tests -q` -> exited 0 (`19 passed in 3.55s`, covering `test_canonical.py`, `test_servicenow.py`, `test_resolution.py`, `test_dynatrace.py`, `test_manageengine.py`)

## Deviations from Plan

None - plan executed as written.

## Self-Check: PASSED

- All 18 created files verified on disk.
- All 3 task commits (`4c4ea44`, `fe66242`, `fde68bd`) verified in git history.
