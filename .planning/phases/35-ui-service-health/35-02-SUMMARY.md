---
phase: 35-ui-service-health
plan: 02
subsystem: reports-and-e2e
tags: [dashboards, scheduled-reports, slo, capacity-forecast, pdf-1.4, csv, e2e, u14]
requires:
  - api/app/routers/dashboards.py
  - api/app/service_health_math.py
  - api/app/routers/service_health.py
  - api/app/pdf_writer.py
provides:
  - "U13 sla_slo scheduled reports wired to live U14 Service SLO evaluations (with honest empty-state note and zero fabricated SLA %)"
  - "U13 capacity scheduled reports extended with Disk Capacity Forecast section (OLS + Student-t 95% interval or 'Not enough data')"
  - "Tenant-scoped, fail-safe U14 snapshot hydration in PostgresDashboardsStore.gather_telemetry_snapshot"
  - "Regression tests in api/tests/test_dashboards_u13.py for real U14 data, formula-safe CSV, and offline DB fallback"
  - "Cleaned legacy E2E script ui/e2e/verify_critical_flows.py with stale fabricated SLA assertions removed"
affects:
  - api/app/routers/dashboards.py
  - api/tests/test_dashboards_u13.py
  - ui/e2e/verify_critical_flows.py
tech-stack:
  added: []
  patterns:
    - "Backwards-compatible TenantTelemetrySnapshot defaulted fields (slo_evaluations, capacity_forecasts)"
    - "Strict tenant-scoped U14 evaluation reuse via PostgresServiceHealthStore with graceful degradation to [] when DB/CH or migration 00016 is absent"
    - "Explicit n/a and 'Not enough data' rendering in both PDF-1.4 and formula-safe CSV exports"
key-files:
  created: []
  modified:
    - api/app/routers/dashboards.py
    - api/tests/test_dashboards_u13.py
    - ui/e2e/verify_critical_flows.py
key-decisions:
  - "Extended TenantTelemetrySnapshot with field(default_factory=list) for slo_evaluations and capacity_forecasts so all existing callers remain backwards compatible"
  - "Reused compute_error_budget and compute_capacity_forecast in dashboards.py for snapshot normalization alongside PostgresServiceHealthStore tenant-scoped queries"
  - "Updated legacy test_dashboards_u13.py assertion from 'Phase U14' deferral text to 'Service Health (SLOs)' / 'No custom Service SLOs configured yet' after replacing the U14 deferral note"
status: complete
actuals:
  tokens: 7036
  tasks: 2
  commits: 2
  plan_head_before: 3195941223409fe433feba0047a1a152f2f7b7db
  plan_head_after: 5127ac18731679b0c16936a6387b10bc57529c96
metrics:
  completed_date: 2026-12-13
---

# Phase 35 Plan 02: U13 Report Integration & Legacy E2E Cleanup Summary

Wired `api/app/routers/dashboards.py`'s `sla_slo` and `capacity` offline PDF/CSV report builders to consume real U14 Service SLO evaluations and disk capacity forecasts (falling back honestly to `"n/a"` and `"Not enough data"` when absent), added regression coverage in `api/tests/test_dashboards_u13.py`, and removed the stale hardcoded `99.98%` and `Ingestion Headroom` assertions from `ui/e2e/verify_critical_flows.py`.

## Tasks Completed

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | Wire U13 `sla_slo` and `capacity` reports to real U14 data with honest `n/a` fallback | `6fbe813` | `api/app/routers/dashboards.py`, `api/tests/test_dashboards_u13.py` |
| 2 | Remove stale fabricated SLA assertions from legacy `verify_critical_flows.py` | `5127ac1` | `ui/e2e/verify_critical_flows.py` |

## Verification Results

1. **U13 & U14 pytest suites (`test_dashboards_u13.py` + `test_service_health_u14.py`):**
   - Command: `$env:PYTHONPATH='api;.'; api\.venv\Scripts\python.exe -m pytest api/tests/test_dashboards_u13.py api/tests/test_service_health_u14.py -q`
   - Output:
     ```text
     .................                                                        [100%]
     17 passed, 2 warnings in 269.72s (0:04:29)
     ```

2. **Global RBAC auth-dependency gate:**
   - Command: `$env:PYTHONPATH='api;.'; api\.venv\Scripts\python.exe -m pytest tests/api/pytest/test_rbac_matrix_api.py -k "test_no_endpoint_missing_auth_dependency" -q`
   - Output:
     ```text
     .                                                                        [100%]
     1 passed, 44 deselected, 1 warning in 0.82s
     ```

3. **Ruff lint check (`dashboards.py` and `test_dashboards_u13.py`):**
   - Command: `api\.venv\Scripts\ruff.exe check api/app/routers/dashboards.py api/tests/test_dashboards_u13.py`
   - Output:
     ```text
     All checks passed!
     ```

4. **Legacy E2E syntax & fabricated SLA literal sweep:**
   - Command: `api\.venv\Scripts\python.exe -m py_compile ui/e2e/verify_critical_flows.py; $files = @(Get-ChildItem -Path ui\packages,api\app -Include *.ts,*.tsx,*.py -Recurse -File | Where-Object { $_.FullName -notmatch '\\node_modules\\|\\dist\\|\\__pycache__\\|\\__tests__\\' -and $_.Name -notmatch '\.test\.' }) + @(Get-Item ui\e2e\verify_critical_flows.py); $hits = $files | Select-String -Pattern "99\.98%|68% headroom|Ingestion Headroom" -ErrorAction SilentlyContinue | Where-Object { $_.Line -notmatch "^\s*//" -and $_.Line -notmatch "^\s*#" }; if ($hits) { $hits | Format-Table -AutoSize; throw "Found stale fabricated SLA strings" } else { Write-Host "ZERO fabricated SLA literals found" }`
   - Output:
     ```text
     ZERO fabricated SLA literals found
     ```
   *(Note: `ui/packages/mfe-dashboards/src/__tests__/DashboardsAndReports.test.tsx` lines 585, 677, and 693 contain negative test assertions `not.toContain('99.98%')`, which were excluded from the production-code sweep above.)*

## `[HUMAN REVIEW]` Security Gate Notes

1. **T-35-07 (`api/app/routers/dashboards.py`):** `PostgresDashboardsStore.gather_telemetry_snapshot` populates `slo_evaluations` and `capacity_forecasts` exclusively via `PostgresServiceHealthStore` (which enforces `set_config('app.tenant_id', ...)` for Postgres RLS and `WHERE tenant_id = %(tenant_id)s` for ClickHouse) and degrades safely to `[]` if tables or DB/ClickHouse are unavailable.
2. **T-35-08 (`api/app/routers/dashboards.py`):** Both `Service SLO Compliance` and `Disk Capacity Forecast` tables render through `build_offline_pdf` and `build_csv_bytes` in `api/app/pdf_writer.py`, preserving PDF escaping, CSV formula-prefix neutralization (`=`, `+`, `-`, `@`), `MAX_REPORT_ROWS`, and `MAX_REPORT_BYTES`.

## Deviations from Plan

1. **Rule 1 - Test assertion alignment (`api/tests/test_dashboards_u13.py:1137`):** Updated `test_offline_reports_pdf_csv_validation_and_honesty`'s empty-SLO PDF assertion from `b"Phase U14"` to `b"Service Health \\(SLOs\\)"` and `b"No custom Service SLOs configured yet"` because Task 1 replaced the old `"Phase U14"` deferral note in `api/app/routers/dashboards.py` and `pdf_writer.py` escapes parentheses in PDF literal strings.

## Known Stubs

None.

## Self-Check: PASSED

- Files verified on disk:
  - `api/app/routers/dashboards.py` (FOUND)
  - `api/tests/test_dashboards_u13.py` (FOUND)
  - `ui/e2e/verify_critical_flows.py` (FOUND)
- Commits verified in HEAD:
  - `6fbe813` (FOUND)
  - `5127ac1` (FOUND)
