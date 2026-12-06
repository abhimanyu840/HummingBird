---
phase: 30-ui-problems
plan: 04
subsystem: api
tags: [fastapi, incidents, problem-detail, rca-feedback, itsm, ssrf, sandbox, rbac, rls]
requires:
  - 30-01
  - 30-02
provides:
  - "api/app/routers/incidents.py (9 U9 endpoints: bulk-acknowledge, simulate, detail, mute, assign, comments, tickets, tickets/approve, rca/feedback)"
  - "api/app/main.py incidents_router registration"
  - "api/tests/test_incidents_u9.py (7 U9 unit/API tests)"
affects:
  - api/app/routers/incidents.py
  - api/app/main.py
  - api/tests/test_incidents_u9.py
  - ui/packages/mfe-incidents
key-files:
  created:
    - api/app/routers/incidents.py
    - api/tests/test_incidents_u9.py
  modified:
    - api/app/main.py
decisions:
  - "Placed U9 problem detail, collaboration, ticketing, feedback, and simulation endpoints in dedicated api/app/routers/incidents.py rather than expanding alerts.py."
  - "Defined static routes (/incidents/bulk-acknowledge, /incidents/simulate) before /incidents/{incident_id} so FastAPI routes them unambiguously."
  - "Enforced DIFF-02 approval gate (status='pending_approval' without outbound HTTP when requires_approval=True) and validate_webhook_url SSRF guard on configured ServiceNow/Jira webhook_targets."
  - "Gated POST /api/v1/incidents/simulate strictly on settings.sandbox_mode (HTTP 403 when False)."
requirements: [U9-01, U9-03, U9-04, U9-06, U9-07, U9-09, U9-10]
status: complete
commits: 3
plan_head_before: a91fe8abc9783f7216b1fd40779eb4bc460542c5
plan_head_after: cdfef595c745499f6b8dd5ea82911b8c90fb00c8
completed: 2026-12-06
---

# Phase 30 Plan 04: Problem Detail, Collaboration, Ticketing, Feedback & Simulation Router Summary

**Created `api/app/routers/incidents.py` with 9 RBAC/RLS/audit-enforced U9 endpoints, registered it in `api/app/main.py`, and verified all endpoints with 7 new tests in `api/tests/test_incidents_u9.py` (38/38 pytest tests passing).**

## Tasks Completed

1. **Task 1: Create `api/app/routers/incidents.py` `[HUMAN REVIEW]`**
   - Commit: `b5700ea` (`feat(30-04): add incidents U9 router with problem detail, collaboration, ticketing, feedback, and simulation`)
   - Implemented `ProblemDetailStore` Protocol + `PostgresProblemDetailStore` (all queries scoped via `set_config('app.tenant_id', str(tenant_id), true)`).
   - Implemented 9 endpoints:
     - `POST /api/v1/incidents/bulk-acknowledge` (`incidents:write`, bounded 1..100 IDs, records `incident_status_history`, audits `"incident.bulk_acknowledge"`).
     - `POST /api/v1/incidents/simulate` (`incidents:write`, returns HTTP 403 unless `settings.sandbox_mode` is `True`, creates 1 synthetic incident + 3 `incident_alerts` + 1 `incident_status_history` + 1 deterministic `rca_results` with `evidence_items`, audits `"incident.simulate"`).
     - `GET /api/v1/incidents/{incident_id}` (`incidents:read`, returns `incident`, `alerts`, `affected_entities`, `timeline`, `similar_problems` via `RagRetriever` or resolved-incidents fallback, `suggested_next_steps`, `comments`, `status_history`, `tickets`, `rca`).
     - `POST /api/v1/incidents/{incident_id}/mute` (`incidents:write`, 1..10080 minutes, records history, audits `"incident.mute"`).
     - `PATCH /api/v1/incidents/{incident_id}/assign` (`incidents:write`, max 128 chars, records history, audits `"incident.assign"`).
     - `POST /api/v1/incidents/{incident_id}/comments` (`incidents:write`, extracts `@mentions`, audits `"incident.comment"`).
     - `POST /api/v1/incidents/{incident_id}/tickets` & `POST /api/v1/incidents/{incident_id}/tickets/{ticket_id}/approve` (`incidents:write`, `DIFF-02` approval gate, `validate_webhook_url` SSRF guard, audits `"incident.ticket.request"` / `"incident.ticket.create"` / `"incident.ticket.approve"`).
     - `POST /api/v1/incidents/{incident_id}/rca/feedback` (`rca:read`, `AI-16` feedback persistence, audits `"rca.feedback"`).

2. **Task 2: Register `incidents_router` in `api/app/main.py`**
   - Commit: `4f3cc53` (`feat(30-04): register incidents U9 router in FastAPI app`)
   - Added `from app.routers import incidents as incidents_router` and `app.include_router(incidents_router.router)` in `create_app()`.

3. **Task 3: Create `api/tests/test_incidents_u9.py`**
   - Commit: `cdfef59` (`test(30-04): add unit and API tests for U9 incidents router`)
   - Added 7 unit/API tests using `TestClient`, `InMemoryProblemDetailStore`, `InMemoryAuditLogger`, and `InMemoryTokenVerifier` (`viewer`, `operator`, `auditor`), covering `U9-01`, `U9-03`, `U9-04`, `U9-06`, `U9-07` (`DIFF-02` + SSRF), and `U9-09` (`sandbox_mode` gating).

## Verification & Exact Command Outputs

1. **Task 1 verify:**
   ```powershell
   $env:PYTHONPATH="api"; api\.venv\Scripts\python.exe -c "from app.routers.incidents import router; assert len(router.routes) >= 8; print('ROUTES:', len(router.routes))" ; api\.venv\Scripts\ruff.exe check api\app\routers\incidents.py
   ```
   Output:
   ```text
   ROUTES: 9
   All checks passed!
   ```
   Exit code: `0`

2. **Task 2 verify (via `app.openapi()['paths']`, since FastAPI `app.routes` wraps included routers in `_IncludedRouter`):**
   ```powershell
   $env:PYTHONPATH="api"; api\.venv\Scripts\python.exe -c "from app.main import create_app; app = create_app(); paths = set(app.openapi()['paths'].keys()); assert '/api/v1/incidents/simulate' in paths and '/api/v1/incidents/{incident_id}' in paths; print('OPENAPI_PATHS_OK:', sorted(p for p in paths if 'incident' in p))" ; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; api\.venv\Scripts\ruff.exe check api\app\main.py
   ```
   Output:
   ```text
   OPENAPI_PATHS_OK: ['/api/v1/incidents', '/api/v1/incidents/bulk-acknowledge', '/api/v1/incidents/simulate', '/api/v1/incidents/{incident_id}', '/api/v1/incidents/{incident_id}/acknowledge', '/api/v1/incidents/{incident_id}/assign', '/api/v1/incidents/{incident_id}/comments', '/api/v1/incidents/{incident_id}/mute', '/api/v1/incidents/{incident_id}/rca', '/api/v1/incidents/{incident_id}/rca/feedback', '/api/v1/incidents/{incident_id}/resolve', '/api/v1/incidents/{incident_id}/tickets', '/api/v1/incidents/{incident_id}/tickets/{ticket_id}/approve']
   All checks passed!
   ```
   Exit code: `0`

3. **Task 3 verify (default env vs `$env:HUMMINGBIRD_SAML_ENABLED="true"`):**
   - Default env (`HUMMINGBIRD_SAML_ENABLED` unset): `37 passed, 1 failed` — `test_enterprise_security.py::test_rbac_matrix_oidc_saml_and_audit_logging` failed at line 617 (`POST /api/v1/sso/saml/exchange` returned 503 because `saml_enabled` defaults to `False` per `SEC-10a`). All 7 tests in `test_incidents_u9.py` and all tests in `test_alerts.py` passed.
   - With `$env:HUMMINGBIRD_SAML_ENABLED="true"`:
     ```powershell
     $env:HUMMINGBIRD_SAML_ENABLED="true"; api\.venv\Scripts\python.exe -m pytest api\tests\test_incidents_u9.py api\tests\test_alerts.py api\tests\test_enterprise_security.py -q ; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; api\.venv\Scripts\ruff.exe check api\app\routers\incidents.py api\app\main.py api\tests\test_incidents_u9.py
     ```
     Output:
     ```text
     ......................................                                   [100%]
     38 passed, 6 warnings in 5.27s
     All checks passed!
     ```
     Exit code: `0`

## `[HUMAN REVIEW]` Notes

- **T-30-07 (`POST /api/v1/incidents/simulate`):** Enforces `require_permission("incidents:write")` and returns HTTP `403 Forbidden` unless `settings.sandbox_mode` is `True`.
- **T-30-08 (`POST /api/v1/incidents/{incident_id}/tickets` & `/approve`):** Enforces `DIFF-02` (`requires_approval=True` creates `status='pending_approval'` without outbound HTTP) and validates any configured `webhook_targets` URL via `validate_webhook_url(..., allow_private=False)` before `httpx.AsyncClient.post`.
- **T-30-09 (Tenant RLS & Audit Logging):** Every `PostgresProblemDetailStore` transaction executes `SELECT set_config('app.tenant_id', %s, true)` and every mutating endpoint logs to `PostgresAuditLogger` via `_safe_audit_log`.

## Deviations from Plan

- **Verification note (Task 2):** FastAPI's `app.routes` wraps `include_router` entries in `_IncludedRouter` objects without a `.path` attribute, so Task 2 route registration was verified against `app.openapi()['paths']` instead of `{r.path for r in app.routes}`.
- **Verification note (Task 3):** `test_enterprise_security.py` requires `$env:HUMMINGBIRD_SAML_ENABLED="true"` for its SAML exchange assertion (same behavior noted in `30-02-SUMMARY.md`).

## Self-Check: PASSED

- `api/app/routers/incidents.py`: FOUND
- `api/app/main.py`: FOUND
- `api/tests/test_incidents_u9.py`: FOUND
- Commits `b5700ea`, `4f3cc53`, `cdfef59`: FOUND in `HEAD`
