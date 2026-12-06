---
phase: 25-ui-home
plan: 03
subsystem: ui
tags: [react, stylex, redux, mfe-overview, home]
requires:
  - "25-01 (uiShellSlice homeSections, homeApi, overviewFixtures, i18n home.*)"
  - "25-02 (HealthSummaryStrip, NeedsAttentionCard, RecentChangesCard, DataFreshnessCard, CompactFleetMap)"
provides:
  - "SetupChecklistCard with Setup X/6 collapse/expand chip (U4-04)"
  - "Task-oriented Home OverviewView wiring U4-01..U4-10"
  - "Clean overview.stylex.ts for Home grid, Customize panel, EmptyWorkspaceHero, and Wallboard TV mode"
affects:
  - "ui/packages/mfe-overview/src/OverviewView.test.tsx (Wave 3 test update in 25-04)"
tech-stack:
  added: []
  patterns:
    - "Secondary live fetches gated on overview !== null && !loading && dataMode === 'live' && Boolean(token)"
    - "Null-safe OverviewResponse guards for partial/empty {} API mocks"
    - "Per-workspace Home section visibility persisted via uiShellSlice.homeSections"
key-files:
  created: []
  modified:
    - ui/packages/mfe-overview/src/components/SetupChecklistCard.tsx
    - ui/packages/mfe-overview/src/overview.stylex.ts
    - ui/packages/mfe-overview/src/OverviewView.tsx
decisions:
  - "Kept secondary fetches (fetchAttentionFeed, fetchRecentChanges) in a separate useEffect gated on overview !== null && !loading && dataMode === 'live' && Boolean(token) so initial mount strictly fires only GET /api/v1/overview."
  - "Handled Acknowledge in demo mode locally without a network call, while live mode calls acknowledgeIncident and updates item status optimistically after resolve with ackError fallback."
  - "Omitted U4-05 Service health snapshot completely until DIFF-03 exists."
metrics:
  tasks: 3
  commits: 0
status: complete
---

# Phase 25 Plan 03: Wire Task-Oriented Home (`OverviewView`) Summary

Wired Wave 1's state, API helpers, and standalone section components into `OverviewView.tsx`, added `"Setup X/6"` auto-collapse/expand to `SetupChecklistCard.tsx`, and cleaned `overview.stylex.ts` for the task-oriented Home screen (`U4-01..U4-10`).

## Tasks Completed

- **Task 1 (`U4-04`):** Updated `ui/packages/mfe-overview/src/components/SetupChecklistCard.tsx`
  - Added optional `defaultCollapsed?: boolean` prop and `userExpanded: boolean | null` state (`isCollapsed = userExpanded !== null ? !userExpanded : (defaultCollapsed ?? completedCount >= 4)`).
  - Renders `data-testid="setup-checklist-chip"` with `t('home.checklist.chipLabel', { done, total })`, progress badge, `"Expand checklist"` (`aria-expanded={false}`), and `"Dismiss checklist"` when collapsed; renders full 6-step checklist with `"Collapse checklist"` (`aria-expanded={true}`) when expanded.
  - Added null-safe guards for `overview.active_hosts ?? 0` and `overview.connectors ?? []`.
- **Task 2:** Updated `ui/packages/mfe-overview/src/overview.stylex.ts`
  - Removed dead 3D/Babylon and fallback cluster tile styles (`twinCard`, `twinViewport`, `canvasEl`, `fallbackWrap`, `fallbackHeader`, `fallbackCanvas`, `fallbackGrid`, `clusterTile*`, `drawer*`).
  - Added `wallboardStack`, `homeGrid`, `customizeBar`/`customizePopover`/`customizeList`/`customizeOption`, `emptyHero` styles, and `panelHeader`/`scopeLink`.
- **Task 3 (`U4-01..U4-10`):** Refactored `ui/packages/mfe-overview/src/OverviewView.tsx`
  - Preserved initial single-fetch `GET /api/v1/overview` contract; gated `fetchAttentionFeed` and `fetchRecentChanges` in a separate `useEffect` on `overview !== null && !loading && dataMode === 'live' && Boolean(token)`.
  - Wired `HealthSummaryStrip`, `NeedsAttentionCard` (with `onAcknowledge` -> `acknowledgeIncident`), `RecentChangesCard`, `DataFreshnessCard` (expanded when clicking `"Data flowing"`), `CompactFleetMap` (only when `activeHosts > 0`), `SetupChecklistCard` (admin), `WelcomeCard`, `"Customize Home"` section toggles (`homeSections`, `toggleHomeSection`, `resetHomeSections`), `EmptyWorkspaceHero` (`U4-10`), and `wallboardActive` TV scaling (`U4-08`).
  - Kept `U4-05` Service health snapshot hidden (`DIFF-03` absent), preserved `role-focus-operator` / `role-focus-viewer` testids, and guarded all `OverviewResponse` fields with `??` fallbacks.

## Verification

- `Push-Location ui; npm run lint; Pop-Location` (`tsc --noEmit`): **PASSED** (exit code `0`, zero TypeScript errors).
- `Push-Location ui; npx vitest run packages/mfe-overview; Pop-Location`: **3 passed, 5 failed** (exit code `1`):
  - Passed: `dispatches setWallboardActive(true) when Wallboard is clicked`, `renders non-blocking WelcomeCard...`, `switches role-specific starting point for operator and viewer/auditor and wires ? quick help`.
  - Failed on legacy pre-U4 assertions in `OverviewView.test.tsx` (expected before Wave 3 test plan `25-04`):
    1. `calls GET /api/v1/overview...` (`expect(fetchMock).toHaveBeenCalledTimes(1)` passed, then queried removed `'Active Hosts'` KPI label).
    2. `renders deterministic Pitch Demo KPIs and clusters...` (queried removed `'1,248'` / `'prod-us-east-01'` cluster).
    3. `gracefully falls back to 2D Canvas/Summary...` (queried removed `fleet-twin-2d-fallback`).
    4. `opens the XSS-safe Drawer inspector...` (queried removed `'prod-us-east-01'` cluster).
    5. `renders 6-step SetupChecklistCard for admin and dismisses cleanly` (in demo mode 6/6 steps are done, so `SetupChecklistCard` now auto-collapses to `"Setup 6/6"` chip per `U4-04`).

## Deviations from Plan

None — Tasks 1, 2, and 3 were implemented as specified without running `git commit` or `git push`.

## Self-Check: PASSED

All 3 modified files (`SetupChecklistCard.tsx`, `overview.stylex.ts`, `OverviewView.tsx`) and `25-03-SUMMARY.md` exist on disk, `npm run lint` (`tsc --noEmit`) passed with 0 errors, and `OverviewView.tsx` has zero imports of `BabylonFleetTwin` or `deriveFleetClusters`.
