---
phase: 30-ui-problems
plan: 01
subsystem: database, api
tags: [postgres, rls, migration, goose, config, sandbox-mode]
requires:
  - storage/postgres/migrations/00011_alert_rules_u8.sql
provides:
  - storage/postgres/migrations/00012_problems_u9.sql
  - Settings.sandbox_mode (HUMMINGBIRD_SANDBOX_MODE)
affects:
  - api/app/routers/incidents.py
  - api/app/routers/rca.py
  - ui/packages/mfe-incidents
key-files:
  created:
    - storage/postgres/migrations/00012_problems_u9.sql
  modified:
    - api/app/config.py
decisions:
  - "Added owner, muted_until, mute_reason, and is_simulated columns to incidents and evidence_items JSONB to rca_results in 00012_problems_u9.sql."
  - "Created incident_comments, incident_status_history, incident_tickets, and rca_feedback with FORCE ROW LEVEL SECURITY and tenant_isolation policies."
  - "Added Settings.sandbox_mode defaulting strictly to False and parsed from HUMMINGBIRD_SANDBOX_MODE."
requirements: [U9-01, U9-03, U9-04, U9-06, U9-07, U9-09]
status: complete
commits: 2
plan_head_before: baf851e6dad3cb8886221f64b31207bb4a06495b
plan_head_after: bb5c4db79687a56291305e30ba93f8b52725cf00
completed: 2026-12-06
---

# Phase 30 Plan 01: PostgreSQL Schema & Sandbox Config Summary

**PostgreSQL migration `00012_problems_u9.sql` with 4 RLS-enforced U9 tables and `Settings.sandbox_mode` (`HUMMINGBIRD_SANDBOX_MODE`) defaulting to `False`.**

## Tasks Completed

1. **Task 1: Create PostgreSQL migration `00012_problems_u9.sql` with `FORCE ROW LEVEL SECURITY` `[HUMAN REVIEW]`**
   - File: `storage/postgres/migrations/00012_problems_u9.sql`
   - Commit: `b900478` (`feat(30-01): add PostgreSQL migration 00012_problems_u9.sql with RLS`)
   - Altered `incidents` (`owner`, `muted_until`, `mute_reason`, `is_simulated`) and `rca_results` (`evidence_items`).
   - Created `incident_comments`, `incident_status_history`, `incident_tickets`, and `rca_feedback` with indexes, `hummingbird_app` grants, `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, and `tenant_isolation` policies, plus complete `-- +goose Down` rollback.

2. **Task 2: Add `sandbox_mode` setting to `api/app/config.py` `[HUMAN REVIEW]`**
   - File: `api/app/config.py`
   - Commit: `bb5c4db` (`feat(30-01): add sandbox_mode setting to api/app/config.py`)
   - Added `sandbox_mode: bool = False` to `Settings` and parsed `HUMMINGBIRD_SANDBOX_MODE` in `Settings.from_env()` with default `"false"`.

## Verification & Command Outputs

- **Task 1 verify:**
  ```powershell
  Select-String -Path storage\postgres\migrations\00012_problems_u9.sql -Pattern "FORCE ROW LEVEL SECURITY" | Measure-Object | ForEach-Object { if ($_.Count -ne 4) { throw "Expected 4 FORCE ROW LEVEL SECURITY statements, got $($_.Count)" } }; Select-String -Path storage\postgres\migrations\00012_problems_u9.sql -Pattern "\+goose Down" -Quiet
  ```
  Output:
  ```
  True
  ```
  Exit code: `0`

- **Task 2 verify:**
  ```powershell
  $env:PYTHONPATH = "api"; api\.venv\Scripts\python.exe -c "import os; os.environ.pop('HUMMINGBIRD_SANDBOX_MODE', None); from app.config import Settings; assert Settings.from_env().sandbox_mode is False; os.environ['HUMMINGBIRD_SANDBOX_MODE'] = 'true'; assert Settings.from_env().sandbox_mode is True; print('OK: sandbox_mode verified')" ; api\.venv\Scripts\ruff.exe check api\app\config.py
  ```
  Output:
  ```
  OK: sandbox_mode verified
  All checks passed!
  ```
  Exit code: `0`

## `[HUMAN REVIEW]` Notes

- **T-30-01 (`storage/postgres/migrations/00012_problems_u9.sql`):** Verify `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, and `tenant_isolation` (`nullif(current_setting('app.tenant_id', true), '')::uuid`) on all 4 new tables (`incident_comments`, `incident_status_history`, `incident_tickets`, `rca_feedback`), as well as `GRANT SELECT, INSERT, UPDATE, DELETE ... TO hummingbird_app`.
- **T-30-02 (`api/app/config.py`):** Verify `Settings.sandbox_mode` defaults strictly to `False` when `HUMMINGBIRD_SANDBOX_MODE` is unset so production environments never expose synthetic problem simulation unless explicitly opted in.

## Deviations from Plan

None - plan executed exactly as written. (Note: `PYTHONPATH=api` was set in the PowerShell verification command so `from app.config import Settings` resolves from repo root.)

## Self-Check: PASSED

- `storage/postgres/migrations/00012_problems_u9.sql`: FOUND
- `api/app/config.py`: FOUND
- `b900478`: FOUND in HEAD
- `bb5c4db`: FOUND in HEAD
