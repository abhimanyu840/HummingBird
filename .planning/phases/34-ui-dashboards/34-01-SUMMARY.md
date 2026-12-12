---
phase: 34-ui-dashboards
plan: 01
subsystem: backend-foundation
tags: [postgres, rls, security-definer, pdf-1.4, csv, rbac, u13, offline]
requires:
  - storage/postgres/migrations/00008_api_token_lifecycle.sql
  - storage/postgres/migrations/00014_u12_admin_governance.sql
  - api/app/rbac.py
provides:
  - "Postgres migration 00015_u13_dashboards_reports.sql with 6 FORCE ROW LEVEL SECURITY tables and resolve_kiosk_token(TEXT)"
  - "Zero-dependency pure-Python offline PDF-1.4 and formula-safe CSV writer (api/app/pdf_writer.py)"
  - "Least-privilege RBAC permissions for dashboards:*, reports:*, and saved_views:* (api/app/rbac.py)"
affects:
  - api/app/routers/dashboards.py
  - api/tests/test_dashboards_u13.py
tech-stack:
  added: []
  patterns:
    - "FORCE ROW LEVEL SECURITY tenant_isolation policies across all 6 U13 tables"
    - "SECURITY DEFINER resolve_kiosk_token(TEXT) with SET search_path = public"
    - "Zero-dependency stdlib PDF-1.4 writer with Type1 fonts, multi-page pagination, exact xref offsets, and 2 MiB cap"
    - "RFC-4180 CSV writer neutralizing ^[=+\\-@\\t\\r] formula injection prefixes"
key-files:
  created:
    - storage/postgres/migrations/00015_u13_dashboards_reports.sql
    - api/app/pdf_writer.py
  modified:
    - api/app/rbac.py
key-decisions:
  - "Used pure Python stdlib for PDF-1.4 generation (built-in Type1 /Helvetica, /Helvetica-Bold, /Courier) to keep air-gapped/offline report generation at zero external dependencies"
  - "Scoped resolve_kiosk_token(TEXT) as STABLE SECURITY DEFINER returning only non-revoked, non-expired single-dashboard tuples (token_id, tenant_id, dashboard_id, expires_at)"
  - "Granted viewers/auditors read-only dashboards/reports plus personal saved_views:write while restricting dashboards:write and reports:write to operator and admin"
status: complete
actuals:
  tokens: 7729
  tasks: 3
  commits: 3
  plan_head_before: be48ab861b8e30d50a315bc9fbb6ceaca9d6d250
  plan_head_after: 99f26cc49eabc2ba50eb5131fe8a335976824310
metrics:
  completed_date: 2026-12-12
---

# Phase 34 Plan 01: U13 Backend Schema, Offline PDF/CSV Engine, and RBAC Summary

Created the Phase 34 (`U13: Dashboards and Reports`) Postgres RLS schema (`00015_u13_dashboards_reports.sql`), zero-dependency offline PDF-1.4 & formula-safe CSV writer (`api/app/pdf_writer.py`), and least-privilege RBAC permissions (`api/app/rbac.py`).

## Tasks Completed

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | Create Postgres migration `00015_u13_dashboards_reports.sql` with 6 RLS tables and `resolve_kiosk_token` `[HUMAN REVIEW]` | `37a796a` | `storage/postgres/migrations/00015_u13_dashboards_reports.sql` |
| 2 | Build zero-dependency pure-Python offline PDF-1.4 and formula-safe CSV writer `[HUMAN REVIEW]` | `7c2ab6d` | `api/app/pdf_writer.py` |
| 3 | Extend `api/app/rbac.py` with `dashboards`, `reports`, and `saved_views` permissions `[HUMAN REVIEW]` | `99f26cc` | `api/app/rbac.py` |

## Verification Results

1. **Task 1 — Migration `00015_u13_dashboards_reports.sql` assertions:**
   - Command: `$env:PYTHONPATH='api;.'; api\.venv\Scripts\python.exe -c "from pathlib import Path; sql = Path('storage/postgres/migrations/00015_u13_dashboards_reports.sql').read_text(encoding='utf-8'); tables = ['dashboards', 'dashboard_versions', 'dashboard_kiosk_tokens', 'saved_views', 'scheduled_reports', 'report_runs']; assert all(f'ALTER TABLE {t} FORCE ROW LEVEL SECURITY' in sql for t in tables), 'missing FORCE RLS'; assert 'SECURITY DEFINER' in sql and 'resolve_kiosk_token' in sql and 'GRANT EXECUTE ON FUNCTION resolve_kiosk_token(TEXT) TO hummingbird_app' in sql, 'missing resolve_kiosk_token'; assert sql.count('CREATE POLICY tenant_isolation') == 6, 'expected 6 RLS policies'; print('MIGRATION_00015_OK')"`
   - Output: `MIGRATION_00015_OK` (exit 0)

2. **Task 2 — `api/app/pdf_writer.py` ruff + PDF/CSV + xref assertions:**
   - Command: `$env:PYTHONPATH='api;.'; api\.venv\Scripts\ruff.exe check api/app/pdf_writer.py`
   - Output: `All checks passed!` (exit 0)
   - Command: Task 2 inline PDF-1.4 & CSV verification script
   - Output: `PDF_CSV_WRITER_OK 5712` (exit 0)
   - Additional structural check: verified exact byte offsets in `xref` table against every object header and verified control-byte stripping + `\`, `(`, `)` escaping
   - Output: `XREF_AND_ESCAPE_OK 9 objects` (exit 0)

3. **Task 3 — `api/app/rbac.py` ruff + RBAC matrix + enterprise security pytest:**
   - Command: `$env:PYTHONPATH='api;.'; api\.venv\Scripts\ruff.exe check api/app/rbac.py api/app/pdf_writer.py`
   - Output: `All checks passed!` (exit 0)
   - Command: Task 3 inline RBAC matrix assertion
   - Output: `RBAC_U13_OK` (exit 0)
   - Command: `$env:PYTHONPATH='api;.'; api\.venv\Scripts\python.exe -m pytest api/tests/test_enterprise_security.py -q`
   - Output: `3 passed, 3 warnings in 3.29s` (exit 0)

## `[HUMAN REVIEW]` Security Gate Notes

Per `AGENTS.md` and `34-01-PLAN.md` `<threat_model>`, the following security-sensitive changes require human review prior to merge:

1. **T-34-01 (`storage/postgres/migrations/00015_u13_dashboards_reports.sql`):** `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, `tenant_isolation` policies (`app.tenant_id`), and least-privilege `SELECT, INSERT, UPDATE, DELETE` grants to `hummingbird_app` on all 6 tables (`dashboards`, `dashboard_versions`, `dashboard_kiosk_tokens`, `saved_views`, `scheduled_reports`, `report_runs`).
2. **T-34-02 (`storage/postgres/migrations/00015_u13_dashboards_reports.sql`):** `SECURITY DEFINER` function `resolve_kiosk_token(p_token_hash TEXT)` with `SET search_path = public` and `GRANT EXECUTE ... TO hummingbird_app`, filtering `revoked_at IS NULL AND expires_at > now()` and returning only `(token_id, tenant_id, dashboard_id, expires_at)`.
3. **T-34-03 (`api/app/pdf_writer.py`):** PDF literal string escaping (`\`, `(`, `)`, stripping control bytes `< 0x20` and `0x7F`, mapping non-ASCII to safe ASCII), CSV formula-injection neutralization (`^[=+\-@\t\r]` prefixed with `'`), and hard resource caps (`MAX_REPORT_BYTES = 2 MiB`, `MAX_REPORT_ROWS = 5000`).
4. **T-34-04 (`api/app/rbac.py`):** Least-privilege RBAC split granting `dashboards:read`, `reports:read`, `saved_views:read`, `saved_views:write` to `viewer` (and inherited `auditor`) and restricting `dashboards:write`, `reports:write` to `operator` and `admin`.

## Deviations from Plan

None — plan executed as written. (Minor ruff import-sort, `UP017` `datetime.UTC`, and line-length fixes were applied inline during Task 2 verification before committing.)

## Known Stubs

None.

## Self-Check: PASSED

- Verified files exist on disk:
  - `storage/postgres/migrations/00015_u13_dashboards_reports.sql` (FOUND)
  - `api/app/pdf_writer.py` (FOUND)
  - `api/app/rbac.py` (FOUND)
- Verified commits exist in HEAD:
  - `37a796a` (FOUND)
  - `7c2ab6d` (FOUND)
  - `99f26cc` (FOUND)
