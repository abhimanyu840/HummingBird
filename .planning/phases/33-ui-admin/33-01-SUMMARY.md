---
phase: 33
plan: 01
subsystem: control-plane-admin
tags: [postgres, rls, fastapi, resolution, audit-logs, api-tokens, sso]
dependency_graph:
  requires: []
  provides:
    - 00014_u12_admin_governance.sql
    - resolution-candidate-enrichment-reject-undo
    - enterprise-audit-filter-export-token-scopes-sso-test
  affects:
    - storage/postgres/migrations/00014_u12_admin_governance.sql
    - api/app/routers/resolution.py
    - api/app/routers/enterprise.py
tech-stack:
  added: []
  patterns:
    - "Postgres FORCE ROW LEVEL SECURITY + tenant_isolation policy on teams, tenant_settings, licenses"
    - "Backward-compatible dual response keys (active_links + merge_links, items + audit_logs)"
    - "Pydantic model_validator(mode='after') for dual ManualMergeRequest payload shapes"
key-files:
  created:
    - storage/postgres/migrations/00014_u12_admin_governance.sql
    - .planning/phases/33-ui-admin/33-01-SUMMARY.md
  modified:
    - api/app/routers/resolution.py
    - api/app/routers/enterprise.py
decisions:
  - "Preserved InMemoryEnterpriseStore and InMemoryResolutionStore compatibility in test_enterprise_security.py by only passing filter kwargs when set and using hasattr(store, ...) for new candidate methods."
  - "Returned both active_links and merge_links from GET /api/v1/resolution/candidates, and both items and audit_logs from GET /api/v1/audit-logs."
status: complete
plan_head_before: 4bba00f5bef7d352edb6a2548cb89f5d2f039ac8
plan_head_after: dc4de7b453f3bdff1b8b93e6ca6d12b4dc1896ba
commits: 3
actuals:
  tasks: 3
  commits: 3
completed: "2026-12-07"
---

# Phase 33 Plan 01: U12 Admin Governance Schema & Contract Fixes Summary

Established the Phase 33 (`U12: Admin`) Postgres governance schema (`00014_u12_admin_governance.sql`) with `FORCE ROW LEVEL SECURITY` and resolved live contract mismatches while adding audited reject/undo, audit log filtering/export, scoped API tokens, and SSRF-validated SSO provider testing in `resolution.py` and `enterprise.py`.

## Tasks Completed

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | Create Postgres migration `00014_u12_admin_governance.sql` `[HUMAN REVIEW]` | `cb828a3` | `storage/postgres/migrations/00014_u12_admin_governance.sql` |
| 2 | Fix `resolution.py` contract mismatches and add reject/undo endpoints for U12-12 `[HUMAN REVIEW]` | `139c537` | `api/app/routers/resolution.py` |
| 3 | Extend `enterprise.py` for audit filters/export (U12-07), token scopes/last_used_at (U12-04), and SSO test (U12-03) `[HUMAN REVIEW]` | `dc4de7b` | `api/app/routers/enterprise.py` |

## Verification & Exact Command Outputs

1. **Migration 00014 DDL check:**
   ```
   api\.venv\Scripts\python.exe -c "from pathlib import Path; sql = Path('storage/postgres/migrations/00014_u12_admin_governance.sql').read_text(encoding='utf-8'); assert 'FORCE ROW LEVEL SECURITY' in sql and 'tenant_settings' in sql and 'licenses' in sql and 'teams' in sql and 'hummingbird_app' in sql, 'missing DDL'; print('OK')"
   ```
   Output: `OK`

2. **Ruff lint check:**
   ```
   api\.venv\Scripts\ruff.exe check api/app/routers/enterprise.py api/app/routers/resolution.py
   ```
   Output: `All checks passed!`

3. **ManualMergeRequest normalization check:**
   ```
   $env:PYTHONPATH='api;.'; api\.venv\Scripts\python.exe -c "from uuid import uuid4; from app.routers.resolution import ManualMergeRequest; a, b, c = uuid4(), uuid4(), uuid4(); r1 = ManualMergeRequest(canonical_entity_id=a, merged_entity_id=b); r2 = ManualMergeRequest(source_entity_id=b, target_entity_id=a, candidate_id=c); assert r1.canonical_entity_id == r2.canonical_entity_id == a and r1.merged_entity_id == r2.merged_entity_id == b; print('ManualMergeRequest OK')"
   ```
   Output: `ManualMergeRequest OK`

4. **Pytest (`test_enterprise.py` & `test_enterprise_security.py`):**
   ```
   $env:PYTHONPATH='api;.'; api\.venv\Scripts\python.exe -m pytest api/tests/test_enterprise.py api/tests/test_enterprise_security.py -v
   ```
   Output: `5 passed, 1 failed` (`api\tests\test_enterprise.py`: 3/3 passed; `api\tests\test_enterprise_security.py`: 2/3 passed, `test_rbac_matrix_oidc_saml_and_audit_logging` failed at pre-existing line 617 `assert 503 == 200` on `POST /api/v1/sso/saml/exchange` because `Settings.from_env()` defaults `saml_enabled=False`, identical to baseline before any edits). All resolution, audit-log, and OIDC assertions in `test_rbac_matrix_oidc_saml_and_audit_logging` passed.

## `[HUMAN REVIEW]` Notes

- **`storage/postgres/migrations/00014_u12_admin_governance.sql`:** Adds `quotas` to `tenants`, `role`/`teams`/`last_active_at`/`token_version` to `users`, `scopes`/`token_kind`/`owner_user_id` to `api_tokens`, and new tables `teams`, `tenant_settings`, and `licenses`. All three new tables enable `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, `tenant_isolation` policy (`tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid`), and least-privilege DML grants to `hummingbird_app`.
- **`api/app/routers/resolution.py`:** Enriches candidates with `source_name`, `target_name`, `source_attributes`, `target_attributes`; returns both `active_links` and `merge_links`; accepts both `{canonical_entity_id, merged_entity_id}` and `{source_entity_id, target_entity_id, candidate_id}`; adds `POST /api/v1/resolution/candidates/{candidate_id}/reject` and `POST /api/v1/resolution/candidates/{candidate_id}/undo` gated by `require_role("operator", "admin")` with `PostgresAuditLogger` entries.
- **`api/app/routers/enterprise.py`:**
  - `GET /api/v1/audit-logs` & `GET /api/v1/audit-logs/export`: parameterized `WHERE` filters (`actor_id`, `action`, `resource_type`, `since`, `until`, `q`), CSV/JSON export gated by `require_role("auditor", "admin")`, and `audit_logs.export` audit log entry.
  - `POST /api/v1/auth/tokens` & `GET /api/v1/auth/tokens`: persists and returns `scopes`, `token_kind`, `owner_user_id`, and `last_used_at`; never returns `token_hash` or raw secret on list.
  - `POST /api/v1/sso/providers/{provider_id}/test`: gated by `require_role("admin")`, enforces `settings.saml_enabled` for SAML, validates `jwks_url` via `validate_webhook_url(..., allow_private=settings.allow_private_sso_urls)` before bounded 5s `httpx` GET, parses SAML PEM via `cryptography.x509`, and logs `sso.provider.test` to `PostgresAuditLogger`.

## Deviations from Plan

None - plan executed as written.

## Self-Check: PASSED

- `storage/postgres/migrations/00014_u12_admin_governance.sql`: FOUND (`cb828a3`)
- `api/app/routers/resolution.py`: FOUND (`139c537`)
- `api/app/routers/enterprise.py`: FOUND (`dc4de7b`)
