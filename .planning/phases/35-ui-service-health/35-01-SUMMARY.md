---
phase: 35-ui-service-health
plan: 01
subsystem: backend-foundation
tags: [postgres, rls, rbac, slo, capacity-forecast, change-correlation, pdf-1.4, csv, u14]
requires:
  - storage/postgres/migrations/00015_u13_dashboards_reports.sql
  - api/app/rbac.py
  - api/app/audit.py
  - api/app/pdf_writer.py
provides:
  - "Postgres migration 00016_u14_service_health_slos.sql with 3 FORCE ROW LEVEL SECURITY tables (service_definitions, service_slos, change_events)"
  - "RBAC permissions services:read/write, slos:read/write, changes:read/write in api/app/rbac.py"
  - "Zero-dependency pure-Python SLI, error-budget, OLS + Student-t 95% capacity forecast, and change-correlation math (api/app/service_health_math.py)"
  - "Tenant-scoped FastAPI router api/app/routers/service_health.py mounted in api/app/main.py with offline PDF/CSV executive summary export"
  - "Backend test suite api/tests/test_service_health_u14.py"
affects:
  - api/app/routers/dashboards.py
  - ui/packages/mfe-service-health
tech-stack:
  added: []
  patterns:
    - "FORCE ROW LEVEL SECURITY tenant_isolation policies on service_definitions, service_slos, and change_events"
    - "Pure-Python stdlib OLS linear regression + Student-t 95% prediction interval lookup (df=1..30, else 1.96)"
    - "Strict insufficient-data / no-data honesty (days_to_full=None when < 6 points or < 6h span; observed_pct=None when 0 buckets)"
    - "Static /api/v1/services/executive-summary and /api/v1/changes/correlations routes registered ahead of parameterized UUID paths"
key-files:
  created:
    - storage/postgres/migrations/00016_u14_service_health_slos.sql
    - api/app/service_health_math.py
    - api/app/routers/service_health.py
    - api/tests/test_service_health_u14.py
  modified:
    - api/app/rbac.py
    - api/app/main.py
key-decisions:
  - "Implemented all SLI, error-budget, OLS capacity forecast, and change-correlation math in pure Python stdlib (zero numpy/scipy)"
  - "Enforced explicit no_data / insufficient_data states whenever ClickHouse buckets are missing or capacity history has < 6 points or < 6 hours span"
  - "Added minimal audited change_events Postgres table with FORCE ROW LEVEL SECURITY because no prior change/deploy ingest existed"
  - "Coerced window_days as int validated against {7, 14, 30} in FastAPI query params so string query inputs never fail strict Literal[int] coercion"
status: complete
actuals:
  tokens: 38808
  tasks: 3
  commits: 3
  plan_head_before: 76e709eca01d6eba52c38f08cd59d989ac86825e
  plan_head_after: 8cd4dae0730b0a23f175c2e2b9afce3281fdc0c1
metrics:
  completed_date: 2026-12-13
---

# Phase 35 Plan 01: U14 Backend Schema, Pure-Python Math, RBAC & FastAPI Router Summary

Built the complete backend foundation for Phase 35 (`U14: Service Health, SLOs and Capacity`): multi-tenant Postgres migration `00016` with `FORCE ROW LEVEL SECURITY`, U14 RBAC permissions (`services:*`, `slos:*`, `changes:*`), pure-Python deterministic analytics (`api/app/service_health_math.py`), and the FastAPI router (`api/app/routers/service_health.py`) mounted in `api/app/main.py` with offline PDF-1.4 / CSV executive export.

## Tasks Completed

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | Add Goose migration `00016` (RLS) and U14 RBAC permissions `[HUMAN REVIEW]` | `6f18a59` | `storage/postgres/migrations/00016_u14_service_health_slos.sql`, `api/app/rbac.py` |
| 2 | Create pure-Python deterministic math module (`service_health_math.py`) | `40ba145` | `api/app/service_health_math.py` |
| 3 | Create FastAPI `service_health` router, register in `main.py`, and add pytest suite `[HUMAN REVIEW]` | `8cd4dae` | `api/app/routers/service_health.py`, `api/app/main.py`, `api/tests/test_service_health_u14.py` |

## Verification Results

1. **Task 1 — Migration `00016` RLS count & RBAC check:**
   - Command: `$env:PYTHONPATH='api;.'; api\.venv\Scripts\python.exe -c "from app.rbac import ROLE_PERMISSIONS; assert {'services:read','slos:read','changes:read'}.issubset(ROLE_PERMISSIONS['viewer']); assert {'services:write','slos:write','changes:write'}.issubset(ROLE_PERMISSIONS['operator']); assert 'services:write' not in ROLE_PERMISSIONS['viewer']; print('RBAC OK')"; Select-String -Path storage\postgres\migrations\00016_u14_service_health_slos.sql -Pattern "FORCE ROW LEVEL SECURITY" | Measure-Object | ForEach-Object { if ($_.Count -ne 3) { throw "Expected 3 FORCE RLS statements, got $($_.Count)" }; Write-Host "RLS count: $($_.Count)" }; api\.venv\Scripts\ruff.exe check api/app/rbac.py`
   - Output:
     ```text
     RBAC OK
     RLS count: 3
     All checks passed!
     ```

2. **Task 2 — Pure-Python math assertions & ruff:**
   - Command: `$env:PYTHONPATH='api;.'; api\.venv\Scripts\python.exe -c "from app.service_health_math import compute_error_budget, compute_capacity_forecast; b1 = compute_error_budget(99.9, 99.85); assert b1.burn_rate == 1.5 and b1.error_budget_remaining_pct == 0.0; b2 = compute_error_budget(99.9, 99.95); assert b2.burn_rate == 0.5 and b2.error_budget_remaining_pct == 50.0; f = compute_capacity_forecast([(0, 50), (1, 52)]); assert f.status == 'insufficient_data' and f.days_to_full is None; print('MATH OK')"; api\.venv\Scripts\ruff.exe check api/app/service_health_math.py`
   - Output:
     ```text
     MATH OK
     All checks passed!
     ```

3. **Task 3 — U14 pytest suite, global authz gate, U13 regression check, & ruff:**
   - Command: `$env:PYTHONPATH='api;.'; api\.venv\Scripts\python.exe -m pytest api/tests/test_service_health_u14.py -q`
   - Output:
     ```text
     ........                                                                 [100%]
     8 passed, 2 warnings in 3.05s
     ```
   - Command: `$env:PYTHONPATH='api;.'; api\.venv\Scripts\python.exe -m pytest tests/api/pytest/test_rbac_matrix_api.py -k "test_no_endpoint_missing_auth_dependency" -q`
   - Output:
     ```text
     .                                                                        [100%]
     1 passed, 44 deselected, 1 warning in 0.84s
     ```
     *(Note: `test_rbac_matrix_cells` in `tests/api/pytest/test_rbac_matrix_api.py` requires a live API server listening on `http://127.0.0.1:8000` and was not executed because no live Compose stack is running in this environment.)*
   - Command: `$env:PYTHONPATH='api;.'; api\.venv\Scripts\python.exe -m pytest api/tests/test_dashboards_u13.py -q`
   - Output:
     ```text
     ......                                                                   [100%]
     6 passed, 2 warnings in 3.08s
     ```
   - Command: `api\.venv\Scripts\ruff.exe check api/app/service_health_math.py api/app/routers/service_health.py api/app/main.py api/app/rbac.py api/tests/test_service_health_u14.py`
   - Output:
     ```text
     All checks passed!
     ```

## `[HUMAN REVIEW]` Security Gate Notes

1. **T-35-01 (`storage/postgres/migrations/00016_u14_service_health_slos.sql`):** Enabled and forced `ROW LEVEL SECURITY` (`app.tenant_id`) with `tenant_isolation` policies and least-privilege `SELECT, INSERT, UPDATE, DELETE` grants to `hummingbird_app` on `service_definitions`, `service_slos`, and `change_events`.
2. **T-35-02 (`api/app/rbac.py`, `api/app/routers/service_health.py`):** Added `services:read/write`, `slos:read/write`, `changes:read/write` and enforced `require_permission(...)` (`__authz__ = True`) on every route.
3. **T-35-03 (`api/app/routers/service_health.py`):** Parameterized all ClickHouse queries with mandatory `WHERE tenant_id = %(tenant_id)s` binding and allowlisted/validated metric names.
4. **T-35-04 (`api/app/routers/service_health.py`):** Logged every create/update/delete mutation on `service_definition`, `service_slo`, and `change_event` via `PostgresAuditLogger`.
5. **T-35-05 / T-35-06 (`api/app/routers/service_health.py`):** Enforced bounded query caps (`200` services, `25` SLOs/service, `500` SLOs/tenant, `200` changes, `100` capacity series, `window_days` in `{7, 14, 30}`, `horizon_days <= 90`) and reused `api/app/pdf_writer.py` for offline PDF-1.4 and formula-safe CSV export.

## Deviations from Plan

1. **Rule 1 - Bug (`window_days` query parameter coercion):** FastAPI rejected `?window_days=14` with HTTP 422 when typed directly as `Literal[7, 14, 30]` because URL query params arrive as strings. Typed `window_days: int = 14` and explicitly validated `window_days in (7, 14, 30)` with HTTP 422 on invalid values.
2. **Migration comment wording:** Replaced the duplicated literal phrase `"FORCE ROW LEVEL SECURITY"` inside SQL comment lines in `00016_u14_service_health_slos.sql` so `Select-String -Pattern "FORCE ROW LEVEL SECURITY"` measures the exact `3` DDL statements.

## Known Stubs

None.

## Self-Check: PASSED

- Files verified on disk:
  - `storage/postgres/migrations/00016_u14_service_health_slos.sql` (FOUND)
  - `api/app/rbac.py` (FOUND)
  - `api/app/service_health_math.py` (FOUND)
  - `api/app/routers/service_health.py` (FOUND)
  - `api/app/main.py` (FOUND)
  - `api/tests/test_service_health_u14.py` (FOUND)
- Commits verified in HEAD:
  - `6f18a59` (FOUND)
  - `40ba145` (FOUND)
  - `8cd4dae` (FOUND)
