---
phase: 26-ui-servers-and-devices
plan: 04
subsystem: ui
tags: [react, stylex, redux, mfe-hosts, router, servers]
dependency_graph:
  requires:
    - 26-03
  provides:
    - HostInventoryView (U5-01..U5-10)
    - /servers/:hostId and /hosts/:hostId redirect in AppRouter
  affects:
    - ui/packages/mfe-hosts/src/HostInventoryView.tsx
    - ui/packages/shell/src/router/AppRouter.tsx
tech-stack:
  added: []
  patterns:
    - DataTable 10k-row virtualization with controlled columnVisibility, rowSelection, and density
    - Semver comparison for outdated agent filtering without fabricating live host telemetry
    - Route parameter encoding via encodeURIComponent(hostId)
key-files:
  created: []
  modified:
    - ui/packages/mfe-hosts/src/HostInventoryView.tsx
    - ui/packages/shell/src/router/AppRouter.tsx
decisions:
  - "Render inline offline SVG server-rack illustration above EmptyState inside Card so EmptyState primitive remains unmodified"
  - "Preserve null CPU/Memory/Disk/agent_version as 'n/a' with 'Not yet reported' title on live hosts per T-26-11"
metrics:
  tasks: 2
  completed_date: "2026-12-06"
status: complete
---

# Phase 26 Plan 04: HostInventoryView & AppRouter Integration Summary

Refactored `HostInventoryView.tsx` to integrate all Phase 26 (`U5-01..U5-10`) capabilities while preserving `DataTable` 10k-row virtualization and `<Drawer>` quick-inspect, and registered `/servers/:hostId` (plus `/hosts/:hostId` redirect) in `AppRouter.tsx`.

## What Was Built

1. **Task 1 — `ui/packages/mfe-hosts/src/HostInventoryView.tsx`**:
   - **Demo generator (`generateDemoHosts`)**: Deterministic 10,000-host fleet with `hostname`, `ip_address`, `host_type`, `os`, `cpu_pct`, `memory_pct`, `disk_pct`, `agent_version`, `tags` (`site`, `env`), `group`, `owner`, `open_problems`, and occasional `maintenance_until`.
   - **KPI strip (`U5-01`)**: 4 `KpiSparkCard`s (`Total`, `Healthy`, `Warning`, `Not reporting`) matching `useFleetSummary()` when unfiltered in live mode, plus `"Add server"` primary button (`#/integrations?wizard=add-server`), `"Import / Export"`, and `"Agents"` buttons.
   - **Table & Toolbar (`U5-02`)**: Columns for `Name` (clickable link to `#/servers/${host_id}`, maintenance & open-problem badges), `Status` (`StatusPill` with icon + text), `Type`, `OS`, `CPU %`, `Memory %`, `Disk %` (mini bars or `n/a`), `Last seen` (relative time + ISO `title` tooltip), `Agent version`, `Tags / Group`, `Owner`, and `Actions` (`PopoverMenu` with `View`, `Open metrics`, `Open logs`, `Add tag`, `Mute / Maintenance`, `Copy ID`, `Remove`). Wired `DataTable` with `hostsDensity`, `columnVisibility`, `rowSelection`, and `toolbarExtras` (density toggle + saved views).
   - **Filters, Grouping & Bulk Actions (`U5-03`, `U5-05`, `U5-07`, `U5-09`)**: Search by `host_id` / `hostname` / `ip_address`; filters for `Status`, `Type`, `OS`, `Tag`, `Group`, `Source`, `"Has open problem"`, `"Outdated agents"`, and `Group by` (`None`, `Tag`, `Site`, `Environment`); bulk action bar for `Add tag`, `Mute / Maintenance`, `Export CSV`, and `Clear selection`.
   - **Quick-inspect Drawer & Empty State (`U5-04`, `U5-06`, `U5-10`)**: Drawer with `"View full details"`, `"Open Metrics"`, `"Open Logs"`, and inline not-reporting cause banner for `stale`/`offline` hosts; offline inline SVG server-rack illustration with `"Add your first server"` empty state.

2. **Task 2 — `ui/packages/shell/src/router/AppRouter.tsx`**:
   - Added lazy import for `HostDetailView` from `@hummingbird/mfe-hosts`.
   - Registered `<Route path="/servers/:hostId" ... />` rendering `HostDetailView`.
   - Added `LegacyHostDetailRedirect` for `<Route path="/hosts/:hostId" ... />` redirecting to `/servers/${encodeURIComponent(hostId)}`.

## Verification Results

- `Push-Location ui; npm run lint; npx vitest run packages/mfe-hosts/src/HostInventoryView.test.tsx; Pop-Location` — **PASSED** (exit code 0):
  - `tsc --noEmit`: 0 errors
  - `packages/mfe-hosts/src/HostInventoryView.test.tsx`: 3/3 tests passed (`1979ms`)

## Deviations from Plan

None - plan executed as written (commits skipped per orchestrator instruction).

## Self-Check: PASSED

- `ui/packages/mfe-hosts/src/HostInventoryView.tsx` modified and type-checked.
- `ui/packages/shell/src/router/AppRouter.tsx` modified and type-checked.
- `HostInventoryView.test.tsx` (3/3) passed after final edits.
