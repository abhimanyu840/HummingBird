---
phase: 25-ui-home
plan: 02
subsystem: ui
tags: [react, stylex, design-system, mfe-overview, home]
requires:
  - "@hummingbird/design-system"
  - "@hummingbird/shell"
provides:
  - "HealthSummaryStrip (U4-01)"
  - "NeedsAttentionCard (U4-02)"
  - "RecentChangesCard (U4-03)"
  - "CompactFleetMap (U4-06)"
  - "DataFreshnessCard (U4-07)"
affects:
  - "ui/packages/mfe-overview/src/OverviewView.tsx (Wave 2 integration)"
tech-stack:
  added: []
  patterns:
    - "Standalone props-driven StyleX components with zero coupling to homeApi.ts"
    - "Relative timestamps via formatRelativeTime paired with ISO hover title"
key-files:
  created:
    - ui/packages/mfe-overview/src/components/HealthSummaryStrip.tsx
    - ui/packages/mfe-overview/src/components/DataFreshnessCard.tsx
    - ui/packages/mfe-overview/src/components/NeedsAttentionCard.tsx
    - ui/packages/mfe-overview/src/components/RecentChangesCard.tsx
    - ui/packages/mfe-overview/src/components/CompactFleetMap.tsx
  modified: []
decisions:
  - "Kept all five components strictly props-driven with local exported row types (AttentionRowItem, RecentChangeRow, CompactFleetHostItem) to avoid compile-time coupling to homeApi.ts during Wave 1."
  - "Supported both controlled (expanded/onToggleExpand) and uncontrolled expand state in DataFreshnessCard."
metrics:
  tasks: 3
  commits: 0
status: complete
---

# Phase 25 Plan 02: Standalone Home Section Components Summary

Created the five standalone, props-driven Home section components in `ui/packages/mfe-overview/src/components/` using `@hummingbird/design-system` primitives and StyleX (`HealthSummaryStrip`, `DataFreshnessCard`, `NeedsAttentionCard`, `RecentChangesCard`, `CompactFleetMap`).

## Tasks Completed

- **Task 1 (`U4-01`, `U4-07`):**
  - Created `ui/packages/mfe-overview/src/components/HealthSummaryStrip.tsx`: 4 clickable `KpiSparkCard` links (`#/servers`, `#/problems`, `#/alert-rules`, `#/integrations`), derived `dataFlowStatus` (`Yes` / `Delayed` / `Stopped` / `No data`), zero fake sparklines, and `wallboardActive` scaling support.
  - Created `ui/packages/mfe-overview/src/components/DataFreshnessCard.tsx`: `"Data flowing"` summary with `StatusPill`, `FreshnessBadge` (or `"Sample workspace"` in demo mode), and expandable per-source/connector breakdown with relative + ISO hover timestamps.
- **Task 2 (`U4-02`, `U4-03`):**
  - Created `ui/packages/mfe-overview/src/components/NeedsAttentionCard.tsx`: top-10 ranked attention list with severity `Icon` + `StatusPill`, `impact`, relative + ISO hover `since`, `View` link, one-click `Acknowledge` button for open incidents, loading skeleton, empty state, and non-blocking `ackError` banner.
  - Created `ui/packages/mfe-overview/src/components/RecentChangesCard.tsx`: timeline of recent changes with relative + ISO hover timestamps, loading skeleton, `403` calm message (`"Audit activity is visible to auditors and administrators."`), empty state, and non-blocking error state.
- **Task 3 (`U4-06`):**
  - Created `ui/packages/mfe-overview/src/components/CompactFleetMap.tsx`: returns `null` when `activeHosts <= 0`; otherwise renders a compact 2D fleet health bar, `Online`/`Stale`/`Offline` status tiles, agent/remote coverage, and per-source chips when `hosts` are provided.

## Verification

- `Push-Location ui; npm run lint; Pop-Location` (`tsc --noEmit`):
  - **0 errors** in all 5 newly created component files.
  - Exited with code 2 due to 4 pre-existing/concurrent errors in `packages/mfe-overview/src/OverviewView.tsx` (lines 197, 241, 243: `Cannot find name 'Badge'`), which is outside `25-02-PLAN.md` scope and left untouched.

## Deviations from Plan

None — all 5 components were created as specified without touching `OverviewView.tsx` or running `git commit`/`git push`.

## Self-Check: PASSED

All 5 component files exist on disk under `ui/packages/mfe-overview/src/components/`.
