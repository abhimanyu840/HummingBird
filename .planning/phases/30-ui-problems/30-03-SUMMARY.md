---
phase: 30-ui-problems
plan: 03
subsystem: api
tags: [fastapi, postgres, rls, incidents, kpi, mttr, status-history]
requires:
  - storage/postgres/migrations/00012_problems_u9.sql
  - api/app/config.py
provides:
  - Enriched Incident DTO (owner, muted_until, mute_reason, is_simulated, affected_count, alerts_grouped)
  - IncidentsSummary & compute_incidents_summary on GET /api/v1/incidents
  - incident_status_history recording on PostgresAlertStore.update_incident_status
affects:
  - api/app/routers/incidents.py
  - ui/packages/mfe-incidents
key-files:
  created: []
  modified:
    - api/app/routers/alerts.py
decisions:
  - "Kept AlertStore Protocol signatures unchanged (list_incidents, update_incident_status) and computed summary via compute_incidents_summary so FakeAlertStore in api/tests/test_alerts.py remains 100% compatible."
  - "Preserved top-level {'incidents': [...]} key on GET /api/v1/incidents and added 'summary' alongside it for e2e/truth.spec.ts and api/tests/test_alerts.py compatibility."
  - "Recorded incident_status_history rows inside the same tenant-scoped PostgresAlertStore._exec transaction as the UPDATE on incidents."
requirements: [U9-01, U9-02, U9-06, U9-08, U9-09]
status: complete
commits: 2
plan_head_before: 0328d1f549b63269bffc6057dca3e2d822352a2d
plan_head_after: a91fe8abc9783f7216b1fd40779eb4bc460542c5
completed: 2026-12-07
---

# Phase 30 Plan 03: Enriched Incidents List, Summary KPIs & Status History Summary

**Enriched `GET /api/v1/incidents` with problem metadata (`owner`, `muted_until`, `mute_reason`, `is_simulated`, `affected_count`, `alerts_grouped`), additive `summary` KPIs/MTTR/noise reduction/sandbox flag, and `incident_status_history` recording on status transitions.**

## Tasks Completed

1. **Task 1: Enrich `Incident` model and `PostgresAlertStore.list_incidents` with problem metadata and summary KPIs `[HUMAN REVIEW]`**
   - File: `api/app/routers/alerts.py`
   - Commit: `6cd78f8` (`feat(30-03): enrich Incident DTO and GET /api/v1/incidents summary KPIs`)
   - Extended `Incident` with `owner`, `muted_until`, `mute_reason`, `is_simulated`, `affected_count`, and `alerts_grouped` with backward-compatible defaults.
   - Added `IncidentsSummary` and `compute_incidents_summary(incidents, sandbox_mode)` computing `open`, `critical`, `acknowledged`, `resolved_24h`, `mttr_seconds` (`None` when `resolved_24h == 0`), `alerts_grouped_total`, `problems_total`, `noise_reduction_pct`, and `sandbox_mode`.
   - Updated `PostgresAlertStore.list_incidents` to left-join aggregated `incident_alerts` (`COUNT(id)` as `alerts_grouped`, `GREATEST(1, COUNT(DISTINCT COALESCE(entity_id::text, host_id)))` as `affected_count`) inside `self._exec(tenant_id, _q)` under `FORCE ROW LEVEL SECURITY`.
   - Updated `GET /api/v1/incidents` to inject `Settings` and return `{"incidents": incidents, "summary": compute_incidents_summary(incidents, settings.sandbox_mode)}`.

2. **Task 2: Record `incident_status_history` on status transitions in `PostgresAlertStore` `[HUMAN REVIEW]`**
   - File: `api/app/routers/alerts.py`
   - Commit: `a91fe8a` (`feat(30-03): record incident_status_history on status transitions`)
   - Updated `PostgresAlertStore.update_incident_status` to fetch the prior `status`, update `incidents` returning all 14 columns, and insert a `status_change` row into `incident_status_history` within the same tenant-scoped RLS transaction while keeping `AlertStore.update_incident_status` signature and `_safe_audit_log` callers unchanged.

## Verification & Command Outputs

- **Task 1 verify:**
  ```powershell
  api\.venv\Scripts\python.exe -m pytest api\tests\test_alerts.py -q ; api\.venv\Scripts\ruff.exe check api\app\routers\alerts.py
  ```
  Output:
  ```
  ............................                                             [100%]
  28 passed, 4 warnings in 4.13s
  All checks passed!
  ```
  Exit code: `0`

- **Task 2 verify:**
  ```powershell
  api\.venv\Scripts\python.exe -m pytest api\tests\test_alerts.py -q ; api\.venv\Scripts\ruff.exe check api\app\routers\alerts.py
  ```
  Output:
  ```
  ............................                                             [100%]
  28 passed, 4 warnings in 3.91s
  All checks passed!
  ```
  Exit code: `0`

- **Summary KPI calculation smoke check:**
  ```powershell
  $env:PYTHONPATH = "api"; api\.venv\Scripts\python.exe -c "from uuid import uuid4; from datetime import UTC, datetime, timedelta; from app.routers.alerts import Incident, compute_incidents_summary; now = datetime.now(UTC); incs = [Incident(id=uuid4(), tenant_id=uuid4(), title='High CPU', status='open', severity='critical', created_at=now, alerts_grouped=20), Incident(id=uuid4(), tenant_id=uuid4(), title='Disk Full', status='resolved', severity='warning', created_at=now - timedelta(minutes=10), resolved_at=now, alerts_grouped=17)]; s = compute_incidents_summary(incs, False); assert s.open == 1 and s.critical == 1 and s.resolved_24h == 1 and s.mttr_seconds == 600.0 and s.alerts_grouped_total == 37 and s.problems_total == 2 and s.noise_reduction_pct == 94.6 and s.sandbox_mode is False; print('OK:', s.model_dump())"
  ```
  Output:
  ```
  OK: {'open': 1, 'critical': 1, 'acknowledged': 0, 'resolved_24h': 1, 'mttr_seconds': 600.0, 'alerts_grouped_total': 37, 'problems_total': 2, 'noise_reduction_pct': 94.6, 'sandbox_mode': False}
  ```
  Exit code: `0`

## `[HUMAN REVIEW]` Notes

- **T-30-05 (`api/app/routers/alerts.py` — `PostgresAlertStore.list_incidents`):** Verify that both `incidents` and the `incident_alerts` aggregation subquery execute inside `self._exec(tenant_id, _q)` with `set_config('app.tenant_id', ..., true)` and `FORCE ROW LEVEL SECURITY` active on both tables.
- **T-30-06 (`api/app/routers/alerts.py` — `PostgresAlertStore.update_incident_status`):** Verify that `incident_status_history` inserts (`event_type='status_change'`, `from_status`, `to_status`) execute inside the same tenant-scoped transaction as `UPDATE incidents`, and that `_safe_audit_log` remains intact on `patch_incident`, `acknowledge_incident`, and `resolve_incident`.

## Deviations from Plan

None - plan executed exactly as written.

## Self-Check: PASSED

- `api/app/routers/alerts.py`: FOUND
- `6cd78f8`: FOUND in HEAD
- `a91fe8a`: FOUND in HEAD
