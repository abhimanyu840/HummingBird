---
phase: 04-unified-topology-alert-correlation-servicenow-cmdb
plan: 01
subsystem: connectors
tags: [servicenow, cmdb, otel, pydantic, httpx, postgres, rls]
dependency_graph:
  requires:
    - 00001_init_core.sql (entities, entity_relationships)
    - 00004_topology_correlation.sql (connector_watermarks)
    - api/app/ssrf.py (validate_webhook_url)
  provides:
    - connectors/canonical/models.py (CanonicalEntity, CanonicalRelationship, CanonicalAlert, CanonicalTicket)
    - connectors/servicenow/client.py (ServiceNowClient, ServiceNowConfig)
    - connectors/servicenow/mapper.py (map_cmdb_ci, map_cmdb_rel_ci, parse_servicenow_webhook)
    - connectors/servicenow/sync.py (sync_servicenow_cmdb, ingest_servicenow_webhook)
    - connectors/servicenow/mock_server.py (MockServiceNowServer)
  affects:
    - Phase 5 Dynatrace/ManageEngine connectors and entity resolution
tech_stack:
  added: []
  patterns:
    - OTel semantic attribute normalization (host.name, host.id, net.host.ip, service.name, cloud.provider)
    - Incremental sys_updated_on watermark polling with 429 Retry-After backoff
    - SSRF validation on instance_url with allow_private test override
    - Tenant RLS via SELECT set_config('app.tenant_id', %s, true)
key_files:
  created:
    - connectors/pyproject.toml
    - connectors/__init__.py
    - connectors/canonical/__init__.py
    - connectors/canonical/models.py
    - connectors/servicenow/__init__.py
    - connectors/servicenow/client.py
    - connectors/servicenow/mapper.py
    - connectors/servicenow/sync.py
    - connectors/servicenow/mock_server.py
    - connectors/tests/test_canonical.py
    - connectors/tests/test_servicenow.py
  modified: []
decisions:
  - "Host-to-CI merge matches existing host entities in priority order: normalized FQDN, short hostname, non-loopback IP; unmatched CIs persist as entity_type='cmdb_ci' with external_id='servicenow:<sys_id>'."
  - "Shared _persist_ci_and_rel_batch helper handles both incremental sync_servicenow_cmdb and ingest_servicenow_webhook under app.tenant_id RLS."
metrics:
  duration: "~5m (resumed Task 3)"
  completed_date: "2026-12-05"
status: complete
requirements:
  - TOPO-01
  - CONN-01
commits: 3
---

# Phase 04 Plan 01: Canonical OTel Models & ServiceNow CMDB Connector Summary

**One-liner:** Canonical OTel-aligned `Entity`/`Relationship`/`Alert`/`Ticket` Pydantic v2 models and an incremental ServiceNow CMDB connector with SSRF-guarded pagination, `429 Retry-After` backoff, `MockServiceNowServer`, and Postgres RLS host-to-CI merging.

## What Was Built

- **Canonical Inventory Models (`connectors/canonical/models.py`):** Pydantic v2 models (`CanonicalEntity`, `CanonicalRelationship`, `CanonicalAlert`, `CanonicalTicket`) plus `normalize_fqdn`, `normalize_short_hostname`, `is_routable_ip`, and `normalize_ip` helpers normalizing OTel attributes (`host.name`, `host.id`, `net.host.ip`, `service.name`, `cloud.provider`).
- **ServiceNow Mapper (`connectors/servicenow/mapper.py`):** Pure mapping functions `map_cmdb_ci`, `map_cmdb_rel_ci`, and `parse_servicenow_webhook` converting `cmdb_ci`, `cmdb_rel_ci`, and inbound webhook payloads into canonical entities and relationships.
- **Async ServiceNow Client & Mock Server (`connectors/servicenow/client.py`, `connectors/servicenow/mock_server.py`):** `ServiceNowClient` with `sysparm_limit`/`sysparm_offset` pagination, `sys_updated_on>={watermark}^ORDERBYsys_updated_on` filtering, bounded `429 Retry-After` retry/backoff, `validate_webhook_url` SSRF protection (with `allow_private` for local mock testing), and secret-free logging; `MockServiceNowServer` for in-process HTTP integration tests.
- **Postgres RLS Sync & Host-to-CI Merge (`connectors/servicenow/sync.py`):** `sync_servicenow_cmdb` and `ingest_servicenow_webhook` executing under `SELECT set_config('app.tenant_id', %s, true)`, merging ServiceNow CIs onto existing `host` entities by FQDN/short hostname/non-loopback IP, upserting unmatched CIs as `cmdb_ci`, upserting `entity_relationships`, and advancing `connector_watermarks`.

## Verification Results

- `api\.venv\Scripts\ruff.exe check connectors/` — `All checks passed!` (exit code 0)
- `api\.venv\Scripts\pytest.exe connectors/tests/ -v` — `10 passed in 1.91s` (4 in `test_canonical.py`, 6 in `test_servicenow.py`)

## Deviations from Plan

- Fixed missing imports (`json`, `Any`, `uuid4`, `sync_servicenow_cmdb`, `ingest_servicenow_webhook`) in the pre-existing `connectors/tests/test_servicenow.py` draft so all 6 ServiceNow tests and `ruff` pass.

## Commits

- `5390e0c`: `feat(04-01): add canonical OTel-aligned models and ServiceNow CI mapper`
- `0417a94`: `feat(04-01): add async ServiceNow Table API client and mock server`
- `05075c2`: `feat(04-01): add Postgres RLS ServiceNow sync and host-to-CI merge`

## Self-Check: PASSED

- All 11 files exist on disk under `connectors/`.
- All 3 commits (`5390e0c`, `0417a94`, `05075c2`) are in `git log`.
- `ruff check connectors/` and `pytest connectors/tests/ -v` passed after the final edit.
