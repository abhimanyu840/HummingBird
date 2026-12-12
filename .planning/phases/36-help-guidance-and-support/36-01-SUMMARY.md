---
phase: 36-help-guidance-and-support
plan: 01
subsystem: api
tags: [fastapi, rbac, health-probe, workspace-status, u15]
dependency-graph:
  requires: []
  provides:
    - "Shared async component health probe in api/app/services/health_probe.py"
    - "Sanitized authenticated GET /api/v1/workspace-status endpoint in api/app/routers/overview.py"
  affects:
    - api/app/routers/admin.py
    - api/app/routers/overview.py
    - tests/api/pytest/test_rbac_matrix_api.py
tech-stack:
  added: []
  patterns:
    - "Shared probe_system_health + sanitize_workspace_status service layer"
    - "require_role('viewer', 'operator', 'auditor', 'admin') (__authz__ = True) on /api/v1/workspace-status"
key-files:
  created:
    - api/app/services/__init__.py
    - api/app/services/health_probe.py
    - api/tests/test_workspace_status_u15.py
  modified:
    - api/app/routers/overview.py
    - api/app/routers/admin.py
    - tests/api/pytest/test_rbac_matrix_api.py
decisions:
  - "Extracted probe_system_health into api/app/services/health_probe.py and kept _probe_system_health = probe_system_health alias in api/app/routers/admin.py for compatibility."
  - "Mapped failed/unhealthy probes to 'unavailable' with generic detail strings, stripping internal hostnames, ports, DSNs, URLs, and raw exception names."
metrics:
  tasks: 2
  commits: 2
  plan_head_before: 707a0c07dfe71e2bb0491df7e14db8cdf58f861d
  plan_head_after: cd4fae35e3e9bb7bf28c392cc545624c4615a289
  completed_date: "2026-12-13"
status: complete
---

# Phase 36 Plan 01: Workspace Status Endpoint & Shared Health Probe Summary

Extracted `_probe_system_health` from `api/app/routers/admin.py` into `api/app/services/health_probe.py` and exposed a sanitized, role-authenticated `GET /api/v1/workspace-status` endpoint in `api/app/routers/overview.py` (`U15-07`).

## Tasks Completed

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | Extract shared health_probe service and wire GET /api/v1/workspace-status | `cee5712` | `api/app/services/__init__.py`, `api/app/services/health_probe.py`, `api/app/routers/overview.py` |
| 2 | Deduplicate admin.py health probe and add RBAC + workspace-status pytest coverage | `cd4fae3` | `api/app/routers/admin.py`, `tests/api/pytest/test_rbac_matrix_api.py`, `api/tests/test_workspace_status_u15.py` |

## Deviations from Plan

None - plan executed as written.

## Verification Output

1. `api/tests/test_workspace_status_u15.py`:
```text
$env:PYTHONPATH='api;.'; api\.venv\Scripts\python.exe -m pytest api/tests/test_workspace_status_u15.py -v
8 passed, 2 warnings in 2.15s
```

2. `tests/api/pytest/test_rbac_matrix_api.py` (`test_no_endpoint_missing_auth_dependency`):
```text
$env:PYTHONPATH='api;.'; api\.venv\Scripts\python.exe -m pytest tests/api/pytest/test_rbac_matrix_api.py -k test_no_endpoint_missing_auth_dependency -v
1 passed, 48 deselected, 1 warning in 0.80s
```

3. `ruff check`:
```text
api\.venv\Scripts\python.exe -m ruff check api/app/services/health_probe.py api/app/routers/admin.py api/app/routers/overview.py api/tests/test_workspace_status_u15.py
All checks passed!
```

## Self-Check: PASSED

- Created/modified files exist on disk and are committed in `cee5712` and `cd4fae3`.
- Untouched pre-existing dirty/untracked files (`.planning/STATE.md`, `.planning/state.json`, `docs/onboarding.md`, `scripts/start-all.ps1`, `test-results/`) were left unstaged.
