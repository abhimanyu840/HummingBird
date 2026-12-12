---
phase: 34-ui-dashboards
plan: 03
subsystem: backend-api
tags: [fastapi, rbac, rls, kiosk, pdf-1.4, csv, audit-log, u13, offline]
requires:
  - storage/postgres/migrations/00015_u13_dashboards_reports.sql
  - api/app/pdf_writer.py
  - api/app/rbac.py
  - api/app/audit.py
provides:
  - "Complete U13 FastAPI router (api/app/routers/dashboards.py) with 17 OpenAPI path templates (25 HTTP operations) covering templates, teams, dashboards CRUD, duplicate, versions/restore, kiosk tokens, kiosk read-only snapshot, saved views, and offline scheduled reports"
  - "Mounted dashboards router and explicit X-Kiosk-Token CORS allowlist header in api/app/main.py"
  - "Deterministic pytest suite (api/tests/test_dashboards_u13.py) covering U13-01..U13-05, U13-07, RBAC, visibility, kiosk scoping/revocation/expiry, offline PDF/CSV reports, audit logs, and migration 00015 RLS invariants"
affects:
  - api/app/main.py
  - ui/packages/mfe-dashboards
  - ui/packages/shell
tech-stack:
  added: []
  patterns:
    - "Synchronous psycopg transactions wrapped in asyncio.to_thread with SET LOCAL app.tenant_id first"
    - "Header-only X-Kiosk-Token authentication dependency (require_kiosk_token) annotated with __authz__ = True"
    - "Copy-once SHA-256 hashed hbk_ kiosk tokens resolved via SECURITY DEFINER resolve_kiosk_token(TEXT)"
    - "Dependency-injectable DashboardsStore and AuditLogger via request.app.state or FastAPI Depends"
key-files:
  created:
    - api/app/routers/dashboards.py
    - api/tests/test_dashboards_u13.py
  modified:
    - api/app/main.py
key-decisions:
  - "Exposed require_kiosk_token with __authz__ = True reading strictly from X-Kiosk-Token header (rejecting query-string auth) so test_no_endpoint_missing_auth_dependency passes without adding kiosk routes to public_allowlist."
  - "Implemented dependency-injectable DashboardsStore and AuditLogger hooks on request.app.state alongside PostgresDashboardsStore so unit and security tests execute deterministically offline without live DB dependencies."
  - "Computed observed host availability honestly from online_hosts / total_hosts (or 'n/a — no hosts reporting') with explicit Phase U14 Service Health SLO note, never fabricating 99.98% SLA figures."
requirements-completed: [U13-01, U13-02, U13-03, U13-04, U13-05, U13-07]
status: complete
actuals:
  tokens: 43706
  tasks: 3
  commits: 3
  plan_head_before: 4ea970582573ad7f910a4e9980fb48489e390ee8
  plan_head_after: 27b62fdab23825506913285bc08dba697c80016c
metrics:
  completed_date: 2026-12-13
---

# Phase 34 Plan 03: U13 FastAPI Dashboards, Saved Views, Offline Reports, and Kiosk Router Summary

Implemented the complete Phase 34 (`U13`) FastAPI backend router (`api/app/routers/dashboards.py`), wired it with explicit `X-Kiosk-Token` CORS support in `api/app/main.py`, and verified all functional, RBAC, visibility, kiosk security, offline PDF/CSV, and migration 00015 RLS invariants in `api/tests/test_dashboards_u13.py`.

## Tasks Completed

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | Implement `api/app/routers/dashboards.py` covering U13-01..U13-05 and U13-07 `[HUMAN REVIEW]` | `139a117` | `api/app/routers/dashboards.py` |
| 2 | Mount dashboards router and allow `X-Kiosk-Token` in CORS in `api/app/main.py` `[HUMAN REVIEW]` | `21fc1a4` | `api/app/main.py` |
| 3 | Create `api/tests/test_dashboards_u13.py` verifying U13-01..U13-07 and security gates | `27b62fd` | `api/tests/test_dashboards_u13.py` |

*(Note: Wave 2 sibling plans `34-04` and `34-05` ran concurrently on `main` and interleaved commits; `34-03`'s 3 commits touched strictly `api/app/routers/dashboards.py`, `api/app/main.py`, and `api/tests/test_dashboards_u13.py`.)*

## Verification Outputs

1. **Task 1 — `ruff check api/app/routers/dashboards.py`:**
   ```text
   $env:PYTHONPATH='api;.'; api\.venv\Scripts\ruff.exe check api/app/routers/dashboards.py
   -> All checks passed! (exit 0)
   ```

2. **Task 2 — `ruff`, OpenAPI path verification, and `test_no_endpoint_missing_auth_dependency`:**
   ```text
   $env:PYTHONPATH='api;.'; api\.venv\Scripts\ruff.exe check api/app/main.py
   -> All checks passed! (exit 0)

   OpenAPI paths assertion (17 path templates):
   -> OPENAPI_U13_ROUTES_OK 17 (exit 0)

   api\.venv\Scripts\python.exe -m pytest tests/api/pytest/test_rbac_matrix_api.py -k test_no_endpoint_missing_auth_dependency -v
   -> tests/api/pytest/test_rbac_matrix_api.py::test_no_endpoint_missing_auth_dependency PASSED [100%]
   -> 1 passed, 44 deselected, 1 warning in 0.93s (exit 0)
   ```

3. **Task 3 & Plan Verification — `ruff` + `test_dashboards_u13.py` + `test_enterprise_security.py` + RBAC authz gate:**
   ```text
   $env:PYTHONPATH='api;.'; api\.venv\Scripts\ruff.exe check api/app/routers/dashboards.py api/app/main.py api/tests/test_dashboards_u13.py
   -> All checks passed! (exit 0)

   api\.venv\Scripts\python.exe -m pytest api/tests/test_dashboards_u13.py -v
   -> api\tests\test_dashboards_u13.py::test_templates_and_dashboard_crud PASSED [ 16%]
   -> api\tests\test_dashboards_u13.py::test_rbac_visibility_duplicate_versions_and_audit PASSED [ 33%]
   -> api\tests\test_dashboards_u13.py::test_saved_views_scopes_pinning_rbac_and_tenant_isolation PASSED [ 50%]
   -> api\tests\test_dashboards_u13.py::test_offline_reports_pdf_csv_validation_and_honesty PASSED [ 66%]
   -> api\tests\test_dashboards_u13.py::test_kiosk_token_security_lifecycle_and_cors PASSED [ 83%]
   -> api\tests\test_dashboards_u13.py::test_migration_00015_rls_and_security_definer_invariants PASSED [100%]
   -> 6 passed, 2 warnings in 3.24s (exit 0)

   api\.venv\Scripts\python.exe -m pytest api/tests/test_dashboards_u13.py api/tests/test_enterprise_security.py -q
   -> 9 passed, 3 warnings in 4.27s (exit 0)

   api\.venv\Scripts\python.exe -m pytest tests/api/pytest/test_rbac_matrix_api.py -k test_no_endpoint_missing_auth_dependency -v
   -> 1 passed, 44 deselected, 1 warning in 0.81s (exit 0)
   ```

## `[HUMAN REVIEW]` Security Gate Notes

Per `AGENTS.md` and `34-03-PLAN.md` `<threat_model>`, the following security-sensitive changes require human review before merge:

1. **T-34-07 (`api/app/routers/dashboards.py` — Visibility & RLS Enforcement):** `_can_view_dashboard` and `_can_edit_dashboard` enforce `private` (owner/admin only), `team` (owner/admin/team membership via `users.teams` + `teams`), and `workspace` access on top of Postgres `FORCE ROW LEVEL SECURITY` (`SELECT set_config('app.tenant_id', %s, true)` inside every transaction).
2. **T-34-08 (`api/app/routers/dashboards.py` — Scoped Kiosk Token Lifecycle & Auth):** Copy-once `hbk_` tokens are SHA-256 hashed before storage; list endpoints omit `token_hash` and raw secrets; `require_kiosk_token` (`__authz__ = True`) reads strictly from the `X-Kiosk-Token` header (rejecting query-string-only requests with `401`), resolves via `resolve_kiosk_token(TEXT)` (filtering expired/revoked tokens), and enforces strict single-dashboard scoping (`403` on cross-dashboard mismatch).
3. **T-34-09 (`api/app/main.py` — CORS `allow_headers`):** Added explicit `"X-Kiosk-Token"` alongside `"Authorization"`, `"Content-Type"`, and `"X-SAML-Assertion"` with `allow_credentials=True` (no wildcard `*`).
4. **T-34-10 (`api/app/routers/dashboards.py` — Bounded Resources):** Enforced hard caps: `<= 40` widgets per dashboard, `<= 50` version history rows, `<= 50` validated email recipients per report, and `<= 2 MiB` report artifact size (`MAX_REPORT_BYTES`).
5. **T-34-11 (`api/app/routers/dashboards.py` — Audit Trail):** Immutable `PostgresAuditLogger` entries emitted for `dashboard.create`, `dashboard.update`, `dashboard.visibility.change`, `dashboard.delete`, `dashboard.duplicate`, `dashboard.version.restore`, `dashboard.kiosk_token.create`, `dashboard.kiosk_token.revoke`, `report.schedule.create`, `report.schedule.update`, `report.schedule.delete`, and `report.run.trigger`.
6. **T-34-SC (Supply Chain):** Zero new Python packages installed; reuses stdlib + existing `fastapi`, `pydantic`, `psycopg`, and `api/app/pdf_writer.py`.

## Deviations from Plan

None — plan executed as written. (Minor ruff line-length/B008 cleanups and `Settings` positional args in the test fixture were resolved inline during verification.)

## Known Stubs

None.

## Self-Check: PASSED

- Verified files exist on disk:
  - `api/app/routers/dashboards.py` (FOUND)
  - `api/app/main.py` (FOUND)
  - `api/tests/test_dashboards_u13.py` (FOUND)
- Verified commits are ancestors of `HEAD`:
  - `139a117` (FOUND)
  - `21fc1a4` (FOUND)
  - `27b62fd` (FOUND)
