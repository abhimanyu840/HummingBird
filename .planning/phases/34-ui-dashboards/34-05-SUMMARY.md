---
phase: 34-ui-dashboards
plan: 05
subsystem: ui-mfes
tags: [react, redux-toolkit, saved-views, pinning, url-hydration, csv-hardening, u13]
requires: [34-02]
provides:
  - "Unified Saved Views + sidebar/Home pinning across Servers, Logs, Problems, and Metrics MFEs (U13-04)"
  - "Strict allowlisted URL query/hash hydration on Servers, Problems, and Metrics (T-34-15)"
  - "Tenant-scoped localStorage key hb.problems.savedViews.<tenantId> eliminating cross-tenant leak in incidentsSlice.ts (T-34-14)"
  - "Hardened Metrics CSV formula escaping (/^[=+\\-@\\t\\r]/) and real /api/v1/dashboards chart pinning while preserving hummingbird.pinnedCharts (U13-06)"
  - "Conditional Home PinnedViewsCard rendered only when pinnedHomeViews.length > 0"
affects: [34-06]
tech-stack:
  added: []
  patterns:
    - "Cross-MFE saved views subscribe to @hummingbird/shell savedViewsSlice without eager per-MFE mount fetches (preserves strict mockFetch call counts in MFE unit tests)"
    - "Hash hydration with lastAppliedHashRef / lastAppliedQueryRef + strict enum allowlists so repeated clicks on pinned views apply cleanly without overwriting user edits"
    - "Tenant-scoped localStorage persistence in mfe-incidents (hb.problems.savedViews.<tenantId>) reloaded on activeTenantId change"
key-files:
  created:
    - ui/packages/mfe-overview/src/components/PinnedViewsCard.tsx
  modified:
    - ui/packages/mfe-hosts/src/HostInventoryView.tsx
    - ui/packages/mfe-logs/src/LogExplorerView.tsx
    - ui/packages/mfe-incidents/src/incidentsSlice.ts
    - ui/packages/mfe-incidents/src/IncidentListView.tsx
    - ui/packages/mfe-metrics/src/MetricsView.tsx
    - ui/packages/mfe-overview/src/OverviewView.tsx
key-decisions:
  - "Did not eagerly dispatch fetchSavedViews() inside MFE mount effects because HostInventoryView.test.tsx:103 and IncidentListView.test.tsx:299 assert exact single fetch counts on demo->live transition; MFEs subscribe to shell savedViewsSlice and dispatch createSavedView/togglePinSavedView/removeSavedView on user actions."
  - "Kept IncidentListView.tsx free of react-router useLocation() (hydrating directly from window.location.hash + hashchange) because IncidentListView.test.tsx renders <IncidentListView /> without a Router wrapper."
  - "Preserved synchronous window.localStorage.setItem('hummingbird.pinnedCharts', ...) in MetricsView.handleAddToDashboard so MetricsU6.test.tsx:332-334 stays green, while also persisting a real chart widget to /api/v1/dashboards in live mode with an Open dashboard link."
  - "Deduplicated unified and legacy saved views by case-insensitive name in Servers, Logs, and Problems so legacy synchronous unit tests remain green while unified pin controls appear seamlessly without duplicate chips/options."
patterns-established:
  - "PinnedViewsCard in mfe-overview renders only when selectPinnedHomeViews has items and !wallboardActive, keeping live-mode Home layout unchanged when empty."
requirements-completed: [U13-04, U13-06]
status: complete
metrics:
  duration: ~6m
  completed: 2026-12-13
actuals:
  tokens: 14067
  tasks: 3
  commits: 3
  plan_head_before: 4ea970582573ad7f910a4e9980fb48489e390ee8
  plan_head_after: 6572e88d5d61d8f38d63ae82ac4389fa7a524121
---

# Phase 34 Plan 05: Unified Saved Views, Pinning, and Cross-MFE URL Hydration Summary

**Unified Saved Views (`U13-04`) wired across Servers, Logs, Problems, and Metrics with sidebar/Home pinning, tenant-scoped `incidentsSlice` storage (`T-34-14`), allowlisted URL/hash hydration (`T-34-15`), hardened Metrics CSV escaping (`U13-06`), real dashboard chart pinning preserving `hummingbird.pinnedCharts`, and conditional Home `PinnedViewsCard`.**

## Performance

- **Duration:** ~6m
- **Completed:** 2026-12-13
- **Tasks:** 3 / 3
- **Files created:** 1 (`PinnedViewsCard.tsx`)
- **Files modified:** 6 (`HostInventoryView.tsx`, `LogExplorerView.tsx`, `incidentsSlice.ts`, `IncidentListView.tsx`, `MetricsView.tsx`, `OverviewView.tsx`)

## Accomplishments

- **Task 1 (`HostInventoryView.tsx`, `LogExplorerView.tsx`):** Added allowlisted URL query/hash hydration (`status`, `type`, `os`, `tag`, `group`, `source`, `search`, `hasOpenProblem`, `outdatedAgents`, `groupBy`) to `HostInventoryView.tsx` using `useLocation` from `'react-router'` plus `hashchange` listener. Wired both Servers (`scope='servers'`) and Logs (`scope='logs'`) to `@hummingbird/shell` `savedViewsSlice` (`createSavedView`, `togglePinSavedView`, `removeSavedView`) with `Pin to sidebar` / `Pin to Home` toggles (`aria-pressed`) alongside legacy store compatibility.
- **Task 2 (`incidentsSlice.ts`, `IncidentListView.tsx`) `[HUMAN REVIEW]`:** Fixed the cross-tenant `localStorage` leak (`T-34-14`) by replacing the global `'hb.problems.savedViews.v1'` key with tenant-scoped `hb.problems.savedViews.<tenantId>` (`storageKeyForTenant`), adding `loadTenantProblemViews(tenantId)` and optional `tenantId` on `saveProblemView` / `deleteProblemView`. Added `window.location.hash` + `hashchange` hydration (`lastAppliedHashRef`, without `useLocation`) with strict enum validation for `status` and `severity`, tenant view reload on `activeTenantId` change, and unified `scope='problems'` saved views + sidebar/Home pinning.
- **Task 3 (`MetricsView.tsx`, `PinnedViewsCard.tsx`, `OverviewView.tsx`):** Replaced one-shot `hashHydratedRef` with `hydrateFromHash` + `hashchange` + `lastAppliedHashRef`, expanded `sanitizeCsvCell` regex to `/^[=+\-@\t\r]/` (`U13-06`), added `data-testid="metrics-saved-views"` wired to `scope='metrics'`, enhanced `handleAddToDashboard` to keep synchronous `hummingbird.pinnedCharts` while also persisting a real `chart` widget to `/api/v1/dashboards` in live mode with an `"Open dashboard"` link (`#/dashboards/<id>`), created `PinnedViewsCard.tsx`, and conditionally rendered it in `OverviewView.tsx` only when `pinnedHomeViews.length > 0 && !wallboardActive`.

## Task Commits

1. **Task 1: Upgrade mfe-hosts and mfe-logs for unified saved views, pinning, and Servers URL hydration** — `ad6daf9` (`feat(34-05): wire unified saved views, pinning, and Servers URL hydration in mfe-hosts and mfe-logs`)
2. **Task 2: Fix cross-tenant localStorage bug in incidentsSlice.ts and upgrade IncidentListView.tsx** — `e417b37` (`fix(34-05): scope problem saved views by tenantId and wire unified saved views + hash hydration in mfe-incidents`)
3. **Task 3: Add Saved Views & real dashboard pinning to MetricsView.tsx and PinnedViewsCard to OverviewView.tsx** — `6572e88` (`feat(34-05): add Metrics saved views, CSV hardening, real dashboard pinning, and Home PinnedViewsCard`)

*(Note: Wave 2 plans `34-03` and `34-04` ran concurrently on `main` and interleaved commits `f3d8087`, `139a117`, `21fc1a4`, and `10ba94b`; `34-05`'s 3 commits touched strictly the 7 files in `34-05-PLAN.md`.)*

## Verification Outputs

1. **Task 1 (`mfe-hosts` + `mfe-logs`):**
   ```text
   npm --prefix ui run lint; npm --prefix ui test -- --run packages/mfe-hosts packages/mfe-logs
   -> tsc --noEmit: 0 errors
   -> Test Files  3 passed (3) | Tests  17 passed (17) (exit 0)
   ```
2. **Task 2 (`mfe-incidents`):**
   ```text
   npm --prefix ui run lint; npm --prefix ui test -- --run packages/mfe-incidents
   -> tsc --noEmit: 0 errors
   -> Test Files  2 passed (2) | Tests  11 passed (11) (exit 0)
   ```
3. **Task 3 (`mfe-metrics` + `mfe-overview`):**
   ```text
   npm --prefix ui run lint; npm --prefix ui test -- --run packages/mfe-metrics packages/mfe-overview
   -> tsc --noEmit: 0 errors
   -> Test Files  4 passed (4) | Tests  30 passed (30) (exit 0, including MetricsU6.test.tsx U6-07)
   ```
4. **Full Plan Verification (all 5 MFE packages):**
   ```text
   npm --prefix ui run lint; npm --prefix ui test -- --run packages/mfe-hosts packages/mfe-logs packages/mfe-incidents packages/mfe-metrics packages/mfe-overview
   -> tsc --noEmit: 0 errors
   -> Test Files  9 passed (9) | Tests  58 passed (58) (exit 0)
   ```

## Security & `[HUMAN REVIEW]` Notes

- **`[HUMAN REVIEW]` T-34-14 (Cross-tenant `localStorage` isolation in `incidentsSlice.ts`):** Replaced global `hb.problems.savedViews.v1` with `storageKeyForTenant(tenantId)` -> `hb.problems.savedViews.${safeTenant}` and added `loadTenantProblemViews(activeTenantId)` invoked in `IncidentListView.tsx` on tenant switch. Please review tenant scoping and ensure no legacy global key reads remain.
- **T-34-15 (URL/hash parameter tampering):** `HostInventoryView.tsx` validates `status`, `type`, and `groupBy` against strict `ReadonlySet` allowlists before dispatching; `IncidentListView.tsx` validates `status` and `severity` against `STATUS_FILTERS` / `SEVERITY_FILTERS`; `MetricsView.tsx` validates `metric`, `window`, `agg`, `groupBy`, and `hosts` against `SAFE_METRIC_NAME_RE` and `ALLOWED_*` sets.
- **U13-06 (CSV formula injection hardening):** Updated `MetricsView.tsx` `sanitizeCsvCell` to neutralize leading `=`, `+`, `-`, `@`, `\t`, and `\r`.
- **T-34-SC (Supply Chain):** Zero new npm packages installed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed `Badge` tone prop type in `PinnedViewsCard.tsx`**
- **Found during:** Task 3 lint (`tsc --noEmit`)
- **Issue:** `@hummingbird/design-system` `Badge` accepts `"ok" | "warn" | "crit" | "neutral"`, not `"info"`.
- **Fix:** Updated scope badge in `ui/packages/mfe-overview/src/components/PinnedViewsCard.tsx` to `tone="neutral"`.
- **Files modified:** `ui/packages/mfe-overview/src/components/PinnedViewsCard.tsx`
- **Commit:** `6572e88`

## Known Stubs

None.

## Self-Check: PASSED

- Verified all 7 files in `34-05-PLAN.md` exist on disk and match plan scope.
- Verified all 3 task commits (`ad6daf9`, `e417b37`, `6572e88`) are ancestors of `HEAD`.
- Verified `npm --prefix ui run lint` (0 errors) and `npm --prefix ui test -- --run packages/mfe-hosts packages/mfe-logs packages/mfe-incidents packages/mfe-metrics packages/mfe-overview` (9 test files / 58 tests passed).
