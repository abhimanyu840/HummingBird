---
phase: 26-ui-servers-and-devices
plan: 05
subsystem: ui-hosts-verification
tags:
  - vitest
  - playwright
  - pytest
  - e2e
  - verification
dependency_graph:
  requires:
    - 26-04
  provides:
    - Unit and E2E verification coverage for U5-01..U5-10
  affects:
    - ui/packages/mfe-hosts/src/HostInventoryView.test.tsx
    - ui/packages/mfe-hosts/src/HostDetailView.test.tsx
    - ui/packages/shell/src/AppShell.test.tsx
    - ui/packages/shell/src/__tests__/NavigationAndI18n.test.tsx
    - e2e/truth.spec.ts
    - e2e/tables.spec.ts
    - e2e/hosts.spec.ts
tech-stack:
  added: []
  patterns:
    - Dropdown combobox/option interaction in Vitest and Playwright
    - Air-gap request origin assertion in e2e/hosts.spec.ts
key-files:
  created:
    - ui/packages/mfe-hosts/src/HostDetailView.test.tsx
    - e2e/hosts.spec.ts
  modified:
    - ui/packages/mfe-hosts/src/HostInventoryView.test.tsx
    - ui/packages/shell/src/AppShell.test.tsx
    - ui/packages/shell/src/__tests__/NavigationAndI18n.test.tsx
    - e2e/truth.spec.ts
    - e2e/tables.spec.ts
decisions:
  - Updated AppShell.test.tsx to drill down to Logs MFE via the Host Drawer ("Open Logs") after row-level inline buttons were consolidated into PopoverMenu/Drawer in 26-04.
  - Added explicit 5000ms wait timeouts on lazy-loaded MFE assertions in AppShell.test.tsx and NavigationAndI18n.test.tsx to eliminate parallel Vitest worker contention flakes.
metrics:
  completed_date: 2026-12-06
  tasks: 3
status: complete
---

# Phase 26 Plan 05: Verification & E2E Coverage Summary

Expanded unit and Playwright end-to-end verification across `U5-01..U5-10` (KPI parity, `n/a` truthfulness, relative timestamps, filters/grouping, density/saved views, row/bulk actions, maintenance windows, CSV/tag import, agent management, 7-tab Host Detail, not-reporting diagnostics, empty state, and air-gap compliance) with all backend, frontend, build, and E2E suites passing.

## Changes Made

### Task 1: Unit Tests (`HostInventoryView.test.tsx` & `HostDetailView.test.tsx`)
- Extended `ui/packages/mfe-hosts/src/HostInventoryView.test.tsx` (10 tests):
  - Preserved existing 10,000-host virtualization, native `<dialog>` Drawer, and demo->live `/api/v1/hosts` fetch tests.
  - Added tests for `U5-01` KPI strip (`Total`, `Healthy`, `Warning`, `Not reporting`, `Add server`), `U5-02` `n/a` rendering when live metrics/agent fields are omitted + ISO hover title on `Last seen` + density toggle (`Comfortable`/`Compact`) + column chooser + saved views, `U5-03` status/has-open-problem/outdated-agents filters + grouping (`Grouped by site`) + reset filters, `U5-05..U5-09` row selection + bulk action bar + maintenance modal + not-reporting diagnostics + CSV Import/Export modal + Agents modal admin gating, and `U5-10` empty state (`No servers or devices reporting yet` + `Add your first server`).
- Created `ui/packages/mfe-hosts/src/HostDetailView.test.tsx` (4 tests):
  - Verified Overview rendering and switching across all 7 tabs (`Overview`, `Metrics`, `Logs`, `Processes / Services`, `Connections`, `Properties / Tags`, `History`).
  - Verified not-reporting diagnostic banner (`No data for X min.` + `Possible causes: agent stopped, network blocked, or host down.`), `ErrorPanel` on 500 response, and admin role gating on `Update agent`.

### Task 2: Playwright E2E Specs (`truth.spec.ts`, `tables.spec.ts`, `hosts.spec.ts`)
- Updated `e2e/truth.spec.ts` to assert `Total=5`, `Healthy=3`, `Warning=1`, `Not reporting=1` on Servers & Devices.
- Updated `e2e/tables.spec.ts` to assert the truthful fleet-empty state (`No servers or devices reporting yet` and `Add your first server`).
- Created `e2e/hosts.spec.ts` (2 tests):
  - Verifies `U5-01..U5-10` end-to-end including `n/a` cells, relative `Last seen` with ISO `title`, density toggle, status filter + grouping + reset, row selection + bulk CSV export + maintenance window creation/closing, `#/servers/:hostId` Host Detail 7-tab navigation + not-reporting banner, dark/light screenshots in `test-results/screenshots/` (`servers-dark.png`, `servers-light.png`, `host-detail-dark.png`, `host-detail-light.png`), and zero external network requests (air-gap compliance).
  - Verifies `U5-10` empty state when live fleet has 0 hosts.

### Task 3: Verification Suite Results
1. **Backend Pytest:**
   `api\.venv\Scripts\python.exe -m pytest api/tests/test_hosts_u5.py api/tests/test_alerts.py api/tests/test_connections.py -v`
   → **38 passed** in 10.79s (`3 warnings`).
2. **UI Typecheck (`npm run lint`):**
   `tsc --noEmit` → **Passed** (0 errors).
3. **UI Unit Tests (`npm test`):**
   `vitest run` → **24 test files passed, 149 tests passed** in 21.43s (including 14/14 in `mfe-hosts`).
4. **UI Production Build (`npm run build`):**
   `vite build` → **Built cleanly** in 6.89s.
5. **Playwright E2E (`hosts.spec.ts`, `tables.spec.ts`, `truth.spec.ts`, `navigation.spec.ts`, `onboarding.spec.ts`, `auth.spec.ts`, `a11y.spec.ts`, `theme.spec.ts`):**
   → **40 passed** (1.2m).

## Deviations from Plan

### Auto-fixed Issues
**1. [Rule 1 - Bug] Updated stale inline-button selector in `AppShell.test.tsx` and lazy-load timeouts**
- **Found during:** Task 3 (`npm test`)
- **Issue:** `ui/packages/shell/src/AppShell.test.tsx:343` clicked `getByRole('button', { name: 'Logs' })` directly on a host row, which was moved into `PopoverMenu` / `Drawer` (`Open Logs`) in Plan 26-04; additionally, lazy-loading `mfe-hosts`/`mfe-logs` under parallel Vitest contention exceeded the default 1000ms `findBy*` timeout in `AppShell.test.tsx` and `NavigationAndI18n.test.tsx`.
- **Fix:** Updated `AppShell.test.tsx` to open the Host Drawer on `edge-node-02` and click `Open Logs`, and added `{ timeout: 5000 }` to the lazy-loaded MFE `findBy*` assertions in `AppShell.test.tsx` and `NavigationAndI18n.test.tsx`.
- **Files modified:** `ui/packages/shell/src/AppShell.test.tsx`, `ui/packages/shell/src/__tests__/NavigationAndI18n.test.tsx`

## Self-Check: PASSED
- `ui/packages/mfe-hosts/src/HostInventoryView.test.tsx` exists and passes (10/10).
- `ui/packages/mfe-hosts/src/HostDetailView.test.tsx` exists and passes (4/4).
- `e2e/hosts.spec.ts`, `e2e/truth.spec.ts`, `e2e/tables.spec.ts` exist and pass in Playwright (40/40 across all 8 specs).
- Dark/light screenshots captured in `test-results/screenshots/`.
