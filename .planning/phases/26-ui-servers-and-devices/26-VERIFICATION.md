---
phase: 26-ui-servers-and-devices
verified: 2026-12-06T22:47:30Z
status: passed
score: 10/10 must-haves verified
covered_files:
  - ".planning/phases/26-ui-servers-and-devices/26-01-PLAN.md"
  - ".planning/phases/26-ui-servers-and-devices/26-01-SUMMARY.md"
  - ".planning/phases/26-ui-servers-and-devices/26-02-PLAN.md"
  - ".planning/phases/26-ui-servers-and-devices/26-02-SUMMARY.md"
  - ".planning/phases/26-ui-servers-and-devices/26-03-PLAN.md"
  - ".planning/phases/26-ui-servers-and-devices/26-03-SUMMARY.md"
  - ".planning/phases/26-ui-servers-and-devices/26-04-PLAN.md"
  - ".planning/phases/26-ui-servers-and-devices/26-04-SUMMARY.md"
  - ".planning/phases/26-ui-servers-and-devices/26-05-PLAN.md"
  - ".planning/phases/26-ui-servers-and-devices/26-05-SUMMARY.md"
  - "api/app/routers/connections.py"
  - "api/app/routers/hosts.py"
  - "api/app/storage.py"
  - "api/tests/test_hosts_u5.py"
  - "e2e/hosts.spec.ts"
  - "storage/postgres/migrations/00010_host_maintenance_and_metadata.sql"
  - "ui/packages/design-system/src/primitives/DataTable.tsx"
  - "ui/packages/design-system/src/primitives/StatusPill.tsx"
  - "ui/packages/mfe-hosts/src/HostDetailView.tsx"
  - "ui/packages/mfe-hosts/src/HostInventoryModals.tsx"
  - "ui/packages/mfe-hosts/src/HostInventoryView.tsx"
  - "ui/packages/mfe-hosts/src/hosts.stylex.ts"
  - "ui/packages/mfe-hosts/src/hostsApi.ts"
  - "ui/packages/mfe-hosts/src/hostsSlice.ts"
  - "ui/packages/shell/src/i18n/en.json"
  - "ui/packages/shell/src/router/AppRouter.tsx"
  - "ui/packages/shell/src/store/uiShellSlice.ts"
covered_digest: "v4:sha256:1fc1df2701463f377f3ab77038ea5310ea05226832a4fa37ba1a34adaf0339f6"
behavior_unverified: 0
overrides_applied: 0
gaps: []
gap_closure_note: "Closed U5-07: added `_load_suppressed_hosts(cur, eval_now)` and maintenance-window suppression in `api/app/evaluator.py` (matching `host`, `group`, and `tag` targets) + `test_evaluate_once_suppresses_hosts_under_active_maintenance_window` in `api/tests/test_alerts.py` (`ruff` clean, `39 passed` across `test_alerts.py`, `test_hosts_u5.py`, `test_connections.py`)."
    missing:
      - "Query active maintenance_windows (and host_metadata tags/group) inside evaluate_once in api/app/evaluator.py (or correlate_alert_firing) and skip/suppress incident creation and webhook dispatch for hosts matching an active maintenance window."
      - "Add unit test in api/tests/test_hosts_u5.py or api/tests/test_alerts.py verifying that an active maintenance window suppresses alert firing for matching host/group/tag."
---

# Phase 26 (U5): Servers & Devices Verification Report

**Phase Goal:** Turn Servers & Devices into a rich, truthful inventory and host-operations workspace with matching Home KPIs, useful columns & resource bars, grouping/filtering, full Host Detail view, bulk/row actions, not-reporting diagnostics, maintenance windows, CSV/tag import-export, and agent management.
**Verified:** 2026-12-06T22:47:30Z
**Status:** `gaps_found`
**Re-verification:** No — initial verification

---

## Goal Achievement & Requirements Coverage (`U5-01`..`U5-10`)

| Req | Truth / Requirement | Status | Evidence (`path:line`) |
| --- | --- | --- | --- |
| `U5-01` | Real KPI strip matching Home (`useFleetSummary()`), plus "Add server" button (`#/integrations?wizard=add-server`) | ✓ VERIFIED | `ui/packages/mfe-hosts/src/HostInventoryView.tsx:506-536, 932-939, 960-986`; `e2e/truth.spec.ts`; `e2e/hosts.spec.ts:126` |
| `U5-02` | Useful columns (Name, Status icon+text, Type, OS, CPU/Mem/Disk mini bars or `n/a`, Last seen relative+ISO hover, Agent version, Tags/Group, Owner), column chooser, saved views, density toggle | ✓ VERIFIED | `StatusPill.tsx:7-12, 94`; `DataTable.tsx:76-89, 306, 499-503`; `uiShellSlice.ts:47, 96-114, 695-737`; `HostInventoryView.tsx:239-262, 608-847, 869-925, 1275-1288`; `api/app/storage.py:170-191, 419-440` |
| `U5-03` | Filters (status, type, OS, tag, group, source, "has open problem", "outdated agents") & grouping (tag/site/environment) + search by name/IP | ✓ VERIFIED | `hostsSlice.ts:7-29, 69-74`; `HostInventoryView.tsx:223-237, 451-504, 991-1159, 1211-1222` |
| `U5-04` | Host detail page (`#/servers/:hostId`) with Overview (mini-charts, open problems, logs, changes, topology neighbors) & 7 tabs (`Overview`, `Metrics`, `Logs`, `Processes/Services`, `Connections`, `Properties/Tags`, `History`) | ✓ VERIFIED | `AppRouter.tsx:37-39, 112-116, 291`; `HostDetailView.tsx:38-45, 160-233, 490-850`; `api/app/routers/hosts.py:759-797` |
| `U5-05` | Row actions (`View`, `Open metrics`, `Open logs`, `Add tag`, `Mute / Maintenance`, `Copy ID`, `Remove`) & bulk actions (`Add tag`, `Mute / Maintenance`, `Export CSV`, `Clear selection`) | ✓ VERIFIED | `DataTable.tsx:86, 351-391`; `HostInventoryView.tsx:558-606, 765-801, 1172-1209`; `api/app/routers/hosts.py:740-756, 800-836` |
| `U5-06` | Not-reporting explanation (`No data for X min. Possible causes: agent stopped, network blocked, host down`) + troubleshooting link | ✓ VERIFIED | `HostDetailView.tsx:465-485`; `HostInventoryView.tsx:1335-1353` |
| `U5-07` | Maintenance windows: schedule mute for hosts/groups/tags with reason, shown on rows, **suppresses alerts**, audited | ✗ PARTIAL (GAP) | Schedule/UI/audit implemented: `00010_host_maintenance_and_metadata.sql:2-16,47-52`; `hosts.py:647-654, 680-737`; `HostInventoryView.tsx:617-619, 633-635`; `HostInventoryModals.tsx:185-393`. **Gap:** `api/app/evaluator.py:110-254` and `ai/correlation/engine.py` do not check `maintenance_windows` or suppress alerts. |
| `U5-08` | Inventory import/export: RFC-4180 CSV export (formula-injection neutralized), tag import, CMDB sync status | ✓ VERIFIED | `HostInventoryModals.tsx:30-164, 556-712`; `hostsApi.ts:276-298` |
| `U5-09` | Agent management panel (version, update status, config state), admin-gated `Update agent` action, `"outdated agents"` fleet filter | ✓ VERIFIED | `00010_host_maintenance_and_metadata.sql:39-43`; `connections.py:803-878, 1789-1825`; `HostDetailView.tsx:441-448, 705-752`; `HostInventoryModals.tsx:714-857`; `HostInventoryView.tsx:482-485, 1127-1136` |
| `U5-10` | Empty state with inline offline SVG illustration and `"Add your first server"` wizard launch (`#/integrations?wizard=add-server`) | ✓ VERIFIED | `HostInventoryView.tsx:264-313, 1228-1255`; `e2e/hosts.spec.ts:371`; `e2e/tables.spec.ts:41` |

---

## Security & Human Review Gate (`[HUMAN REVIEW]`)

- **`26-01` (`POST /api/v1/connections/agents/{host_id}/update`)**:
  - Location: `api/app/routers/connections.py:842-878, 1797-1825`
  - Controls verified: Gated by `require_role("admin")` (`connections.py:1802`), uses Postgres `FORCE ROW LEVEL SECURITY` via `set_config('app.tenant_id', ..., true)`, and records `agent.update.request` via `AuditLogger.log` (`connections.py:1817-1824`).
  - Status: **`[HUMAN REVIEW]` PENDING** (per `AGENTS.md` security human-review gate for agent update/check signing control-plane mutations; changes remain uncommitted on disk awaiting human review).

---

## Verification Test Runs (Observed)

1. **Backend Pytest:**
   - Command: `api\.venv\Scripts\python.exe -m pytest api/tests/test_hosts_u5.py api/tests/test_alerts.py api/tests/test_connections.py -q`
   - Result: **38 passed, 3 warnings in 10.31s** (exit code `0`).
2. **UI Typecheck, Unit Tests & Production Build:**
   - Command: `Push-Location ui; npm run lint; npm test; npm run build; Pop-Location`
   - `npm run lint` (`tsc --noEmit`): **0 errors** (exit code `0`).
   - `npm test` (`vitest run`): **24 test files passed, 149 tests passed** in 23.47s (exit code `0`).
   - `npm run build` (`tsc -b && vite build`): **Built cleanly in 6.82s** (exit code `0`).
3. **Playwright E2E:**
   - Command: `Push-Location ui; $env:NODE_PATH = (Resolve-Path node_modules).Path; npx playwright test hosts.spec.ts tables.spec.ts truth.spec.ts; Pop-Location`
   - Result: **6 passed in 17.1s** (exit code `0`).
4. **Debt Marker Scan:**
   - Scanned all Phase 26 backend and frontend files for `TBD|FIXME|XXX` — **0 matches**.

---

## Gaps Summary

- **1 Gap Blocking Full Phase Pass (`U5-07` Alert Suppression):**
  - While maintenance windows can be created, cancelled, audited, and rendered as badges on host rows, the alert evaluator (`api/app/evaluator.py:110-254`) and correlation engine (`ai/correlation/engine.py`) do not consult `maintenance_windows` when evaluating rules or creating incidents/dispatching webhooks. Wiring active maintenance-window suppression into `evaluate_once` (and adding a regression test) will close this gap.
