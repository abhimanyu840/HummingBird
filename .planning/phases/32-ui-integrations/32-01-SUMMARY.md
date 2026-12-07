---
phase: 32
plan: 01
subsystem: api-connections-postgres
tags: [postgres, rls, fastapi, connections, secret-ref, retention, audit]
requires:
  - storage/postgres/migrations/00007_saas_connections.sql
provides:
  - storage/postgres/migrations/00013_u11_integrations_ux.sql
  - GET /api/v1/connections/connectors/{connector_id}/logs
  - GET /api/v1/connections/secrets/refs
  - POST /api/v1/connections/secrets/rotate
  - GET /api/v1/connections/retention
  - PUT /api/v1/connections/retention
affects:
  - api/app/routers/connections.py
  - api/tests/test_connections.py
tech-stack:
  added: []
  patterns:
    - "Postgres FORCE ROW LEVEL SECURITY (app.tenant_id) on connector_sync_logs and tenant_retention_policies"
    - "Pointer-only secret_ref rotation with boolean-only AuditLogger metadata"
key-files:
  created:
    - storage/postgres/migrations/00013_u11_integrations_ux.sql
    - .planning/phases/32-ui-integrations/32-01-SUMMARY.md
  modified:
    - api/app/routers/connections.py
    - api/tests/test_connections.py
decisions:
  - "Mapped secret_ref rotation across 5 existing tables (data_source_connections, connector_configs, telemetry_poll_targets, ai_engine_configs, webhook_targets) using a static allow-listed table_map."
  - "Kept override_untested as an audit-only flag on ConnectorConfigCreate/ConnectorConfigUpdate, emitting connection.connector.override_untested when true without altering existing upsert audit behavior when false."
metrics:
  duration: ~6m
  completed_date: "2026-12-07"
status: complete
commits: 3
plan_head_before: 7c4a71bca1555aba808f0a08f3361380514cd374
plan_head_after: aa04dfe
---

# Phase 32 Plan 01: Backend Schema & Connections Control Plane Summary

Extended PostgreSQL (`00013_u11_integrations_ux.sql`) and FastAPI (`api/app/routers/connections.py`) with tenant-isolated connector sync logs, pointer-only `secret_ref` listing/rotation, untested-override auditing, and admin-gated tenant retention policies.

## Tasks Completed

| Task | Name | Commit | Key Files |
|---|---|---|---|
| 1 | Create migration `00013_u11_integrations_ux.sql` with `FORCE ROW LEVEL SECURITY` `[HUMAN REVIEW]` | `7dae237` | `storage/postgres/migrations/00013_u11_integrations_ux.sql` |
| 2 | Add sync logs, `secret_ref` rotation, override audit, and retention endpoints to `connections.py` `[HUMAN REVIEW]` | `bdeeb4e` | `api/app/routers/connections.py` |
| 3 | Extend `api/tests/test_connections.py` for sync logs, secret rotation, retention RBAC, and override audit | `aa04dfe` | `api/tests/test_connections.py` |

## `[HUMAN REVIEW]` Security Notes

Per `AGENTS.md`, the following security-sensitive changes require human review before merge:

1. **Migration `storage/postgres/migrations/00013_u11_integrations_ux.sql`:**
   - Adds `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` (`app.tenant_id`) on `connector_sync_logs` and `tenant_retention_policies`.
   - Grants `SELECT, INSERT, UPDATE, DELETE` on both tables to `hummingbird_app`.
2. **Pointer-only Secret Rotation (`api/app/routers/connections.py`):**
   - `POST /api/v1/connections/secrets/rotate` is gated by `require_role("operator", "admin")`, validates `new_secret_ref` via `validate_secret_ref` (rejecting inline tokens, PEM blocks, and `password=` strings), updates only `secret_ref` in an allow-listed table under tenant RLS, and logs `connection.secret.rotate` with `old_ref_set`/`new_ref_set` booleans only (never secret values).
3. **Admin-Gated Retention Policy (`api/app/routers/connections.py`):**
   - `PUT /api/v1/connections/retention` is gated by `require_role("admin")`, enforces `1..3650` day bounds, and logs `retention.policy.update` to `AuditLogger`.
4. **Untested Connection Override Audit (`api/app/routers/connections.py`):**
   - `POST /api/v1/connections/connectors` with `override_untested=True` emits `connection.connector.override_untested` to `AuditLogger`.

## Verification Results

1. **Migration RLS check:**
   ```powershell
   Select-String -Path storage\postgres\migrations\00013_u11_integrations_ux.sql -Pattern "FORCE ROW LEVEL SECURITY" | Measure-Object
   ```
   Output: `FORCE ROW LEVEL SECURITY count: 4` (2 policy `ALTER TABLE` statements + 2 `[HUMAN REVIEW]` comments), exit code `0`.

2. **Ruff lint:**
   ```powershell
   api\.venv\Scripts\ruff.exe check api\app\routers\connections.py api\tests\test_connections.py
   ```
   Output: `All checks passed!`, exit code `0`.

3. **Pytest unit & security suite:**
   ```powershell
   api\.venv\Scripts\python.exe -m pytest api\tests\test_connections.py api\tests\test_telemetry_profiles.py -q
   ```
   Output: `19 passed, 3 warnings in 12.36s`, exit code `0`.
   *(Note: Unit tests run against `_FakeConnectionsStore` in-memory mock; live Postgres migration execution of `00013_u11_integrations_ux.sql` was not run against a live Postgres container in this unit-test step.)*

## Deviations from Plan

- `api/app/routers/connections.py` uses `_FakeConnectionsStore` in `api/tests/test_connections.py` (no `InMemoryConnectionsStore` class exists in `api/app/`), so all new `ConnectionsStore` protocol methods were implemented on `PostgresConnectionsStore` and `_FakeConnectionsStore`.
- Notification channels in `api/app/routers/alerts.py` are stored in `webhook_targets`, so `list_secret_refs` and `rotate_secret_ref` (`resource_type="channel"`) target `webhook_targets`.

## Self-Check: PASSED

- `storage/postgres/migrations/00013_u11_integrations_ux.sql`: FOUND
- `api/app/routers/connections.py`: FOUND
- `api/tests/test_connections.py`: FOUND
- Commits `7dae237`, `bdeeb4e`, `aa04dfe`: FOUND in `git log`
