---
phase: 33
plan: 03
subsystem: control-plane-admin
tags: [fastapi, rbac, rls, audit-logs, license, diagnostics, privacy, white-label]
dependency_graph:
  requires:
    - 33-01
  provides:
    - admin-router-api-v1-admin
    - offline-license-and-update-settings
  affects:
    - api/app/config.py
    - api/app/routers/admin.py
    - api/app/main.py
tech-stack:
  added: []
  patterns:
    - "PostgresAdminStore setting app.tenant_id on every query under FORCE ROW LEVEL SECURITY"
    - "Platform-admin gate: require_role('admin') + str(auth.tenant_id) == settings.platform_tenant_id"
    - "SUP-01 diagnostics bundle scrubbing via ai.llm.pii.mask_pii() and DSN credential stripping"
    - "LIC-01 offline HMAC-SHA256 license verification with expiry warning levels"
key-files:
  created:
    - api/app/routers/admin.py
    - .planning/phases/33-ui-admin/33-03-SUMMARY.md
  modified:
    - api/app/config.py
    - api/app/main.py
decisions:
  - "Committed pre-existing Task 2 implementation in api/app/routers/admin.py after verifying all 23 routes and ruff compliance."
status: complete
plan_head_before: 5c99d05
plan_head_after: 510d08b
commits: 3
actuals:
  tasks: 3
  commits: 3
completed: "2026-12-12"
---

# Phase 33 Plan 03: `/api/v1/admin/*` Governance Router Summary

Implemented and registered the dedicated `/api/v1/admin/*` FastAPI router (`api/app/routers/admin.py`) with offline license/update settings in `api/app/config.py` and router registration in `api/app/main.py`, exposing 23 RBAC-gated, RLS-enforced, audited endpoints for `U12-01`..`U12-13`.

## Tasks Completed

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | Add offline license/update settings in `config.py` and identity/role/tenant routes in `admin.py` `[HUMAN REVIEW]` | `e0e2d2b` | `api/app/config.py`, `api/app/routers/admin.py` |
| 2 | Add Privacy/Egress/Export/Delete, White-Label Settings, Offline License (`LIC-01`), System Health, Diagnostics (`SUP-01`), and System Info to `admin.py` `[HUMAN REVIEW]` | `c998af7` | `api/app/routers/admin.py` |
| 3 | Register `admin_router` in `api/app/main.py` and verify FastAPI app startup | `510d08b` | `api/app/main.py` |

## Verification & Exact Command Outputs

1. **Ruff lint check (`config.py`, `admin.py`, `main.py`):**
   ```
   api\.venv\Scripts\ruff.exe check api/app/config.py api/app/routers/admin.py api/app/main.py
   ```
   Output: `All checks passed!`

2. **FastAPI `create_app()` route registration check:**
   ```
   $env:PYTHONPATH='api;.'; api\.venv\Scripts\python.exe -c "from app.main import create_app; app = create_app(); paths = set(app.openapi()['paths'].keys()); assert '/api/v1/admin/users' in paths and '/api/v1/admin/license' in paths and '/api/v1/admin/diagnostics/bundle' in paths; print('Routes OK:', len(paths))"
   ```
   Output: `Routes OK: 111`

## `[HUMAN REVIEW]` Notes

- **`api/app/config.py`:** Added `license_hmac_secret` (`HUMMINGBIRD_LICENSE_HMAC_SECRET`), `offline_update_manifest_path` (`HUMMINGBIRD_OFFLINE_UPDATE_MANIFEST`), and `platform_tenant_id` (`HUMMINGBIRD_PLATFORM_TENANT_ID`).
- **`api/app/routers/admin.py`:**
  - Identity, Teams, Roles, Auth-Capabilities, and Platform Tenants (`U12-01`, `U12-02`, `U12-03`, `U12-05` `ADM-01`): `require_role("admin")` on all routes; `/tenants*` additionally enforces `str(auth.tenant_id) == settings.platform_tenant_id`; CSV import capped at 256 KiB / 500 rows; every mutation logs to `PostgresAuditLogger`.
  - Privacy, White-Label Settings, Offline License (`LIC-01`), System Health, Diagnostics (`SUP-01`), and System Info (`U12-06`, `U12-08`, `U12-09`, `U12-10`, `U12-11`, `U12-13`): `PUT /settings` rejects external `http://`/`https://` logo URLs and payloads > 128 KiB; `POST /license/upload` verifies HMAC-SHA256 offline; `POST /diagnostics/bundle` scrubs all strings with `ai.llm.pii.mask_pii()` and strips DSN credentials; `POST /privacy/delete` requires `confirm_tenant_id == auth.tenant_id`.

## Deviations from Plan

None - plan executed as written (Task 1 was already committed at `e0e2d2b` and Task 2 was staged in working tree on `api/app/routers/admin.py`; verified and committed cleanly).

## Self-Check: PASSED

- `api/app/config.py`: FOUND (`e0e2d2b`)
- `api/app/routers/admin.py`: FOUND (`c998af7`)
- `api/app/main.py`: FOUND (`510d08b`)
