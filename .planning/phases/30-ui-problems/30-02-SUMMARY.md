---
phase: 30-ui-problems
plan: 02
subsystem: api
tags: [rca, postgres, rbac, evidence, ai-explainer]
requires: []
provides:
  - "PostgresRcaStore persistence and retrieval of structured evidence_items JSONB"
  - "Permission-based RBAC on RCA endpoints (rca:run, rca:read)"
affects:
  - "api/app/routers/rca.py"
tech-stack:
  added: []
  patterns:
    - "require_permission('rca:run') / require_permission('rca:read') dependency injection"
    - "Pydantic model_dump(mode='json') serialization for evidence_items JSONB"
key-files:
  created: []
  modified:
    - "api/app/routers/rca.py"
key-decisions:
  - "Persist evidence_items in _update_explanation_sync alongside llm_summary, llm_provider, and cited_evidence_ids rather than modifying ai/rca/engine.py."
  - "Replace role-based require_role checks on RCA endpoints with require_permission('rca:run') and require_permission('rca:read') while preserving identical role matrix in api/app/rbac.py."
requirements-completed:
  - U9-04
  - U9-05
status: complete
completed: 2026-12-07
---

# Phase 30 Plan 02: RCA Evidence Persistence & RBAC Alignment Summary

**`PostgresRcaStore` now persists and returns `evidence_items` JSONB across both `POST` and `GET /api/v1/incidents/{incident_id}/rca`, and RCA endpoints enforce `require_permission('rca:run')` and `require_permission('rca:read')`.**

## Performance

- **Tasks:** 2/2 complete
- **Files modified:** 1 (`api/app/routers/rca.py`)
- **Commit:** `0328d1f` (`feat(30-02): persist evidence_items and align RCA RBAC permissions`)

## Accomplishments

1. **Task 1 — Persist and return `evidence_items` in `PostgresRcaStore` (`api/app/routers/rca.py`):**
   - Added `evidence_items: list[dict[str, Any]]` parameter to `_update_explanation_sync` and updated the `UPDATE rca_results` statement to set `evidence_items = %s::jsonb` using `json.dumps(evidence_items)`.
   - Updated `_get_latest_sync` to `SELECT` `evidence_items` from `rca_results` and return `"evidence_items"` (parsing JSON if string, defaulting to `[]`).
   - Updated `run_and_persist_rca` to serialize `serialized_evidence = [item.model_dump(mode="json") for item in rca_result.evidence_items]`, pass it to `_update_explanation_sync`, and include `"evidence_items": serialized_evidence` in the returned dictionary.
   - Preserved `RcaExplainer` (`ai/llm/explainer.py`) PII masking (`mask_pii`) and `[ev:...]` citation validation.

2. **Task 2 — Align RCA endpoint RBAC with `require_permission` (`[HUMAN REVIEW]`):**
   - Replaced `require_role("operator", "admin")` on `POST /api/v1/incidents/{incident_id}/rca` with `require_permission("rca:run")`.
   - Replaced `_ANY_ROLE` (`require_role("viewer", "operator", "admin", "auditor")`) on `GET /api/v1/incidents/{incident_id}/rca` with `require_permission("rca:read")`.

## Verification & Exact Command Outputs

1. **Task 1 Python inspection + Ruff check:**
   ```powershell
   $env:PYTHONPATH="api"; api\.venv\Scripts\python.exe -c "import inspect; from app.routers import rca; src = inspect.getsource(rca.PostgresRcaStore); assert 'evidence_items' in src; print('VERIFY_T1_OK')" ; api\.venv\Scripts\ruff.exe check api\app\routers\rca.py
   ```
   Output:
   - `VERIFY_T1_OK`
   - `All checks passed!`

2. **Security test suite (default environment):**
   ```powershell
   api\.venv\Scripts\python.exe -m pytest api\tests\test_enterprise_security.py -x
   ```
   Output:
   - `2 passed, 1 failed` (`test_rbac_matrix_oidc_saml_and_audit_logging` passed all RCA RBAC assertions at lines 510, 512, 528, 541, and failed at `api/tests/test_enterprise_security.py:617` on `POST /api/v1/sso/saml/exchange` returning `503 Service Unavailable` because `Settings.from_env().saml_enabled` defaults to `False` per `SEC-10a` in `api/app/routers/enterprise.py:403`).

3. **Security test suite (with `$env:HUMMINGBIRD_SAML_ENABLED="true"`):**
   ```powershell
   $env:HUMMINGBIRD_SAML_ENABLED="true"; api\.venv\Scripts\python.exe -m pytest api\tests\test_enterprise_security.py -x
   ```
   Output:
   - `3 passed, 3 warnings in 2.19s`

## `[HUMAN REVIEW]` Notes

- **T-30-03 (Elevation of Privilege / RBAC):** `api/app/routers/rca.py` now enforces `require_permission("rca:run")` on `POST /api/v1/incidents/{incident_id}/rca` and `require_permission("rca:read")` on `GET /api/v1/incidents/{incident_id}/rca`. Verified against `api/tests/test_enterprise_security.py` (viewer/auditor receive 403 on POST, 200 on GET; operator receives 200 on POST).
- **T-30-04 (Information Disclosure / AI Explainer):** `RcaExplainer` (`ai/llm/explainer.py`) remains unmodified in `run_and_persist_rca`, preserving `mask_pii` and `[ev:...]` citation stripping before persisting `llm_summary` and `cited_evidence_ids`.

## Deviations from Plan

None - plan executed as written.

## Self-Check: PASSED

- `api/app/routers/rca.py` exists and contains `evidence_items` persistence/retrieval and `require_permission("rca:run")` / `require_permission("rca:read")`.
- Commit `0328d1f` exists on `main`.
- `ruff check api/app/routers/rca.py` passed (`All checks passed!`).
