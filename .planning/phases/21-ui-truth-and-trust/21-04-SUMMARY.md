---
phase: 21-ui-truth-and-trust
plan: 04
subsystem: ui
tags: [react, redux, stylex, overview, connections, hosts, error-handling, freshness]
requires:
  - phase: 21-01
    provides: ErrorPanel, FreshnessBadge, SerializedApiError, summarySlice
  - phase: 21-02
    provides: Backend /api/v1/overview and /api/v1/hosts (status, metrics_per_sec, source, include_simulated)
provides:
  - Truthful Command Center (OverviewView.tsx) without DEMO_OVERVIEW fallback or fake sparklines
  - Integrations Hub (ConnectionsHubView.tsx, connectionsSlice.ts) surfacing partial Promise.allSettled failures via ErrorPanel
  - Host Inventory (hostsApi.ts, hostsSlice.ts, HostInventoryView.tsx) aligned with backend HostSummary, include_simulated filter, and ErrorPanel + FreshnessBadge
affects: [21-06]
tech-stack:
  added: []
  patterns:
    - "useFleetSummary / useProblemSummary / useAlertSummary with standalone mount fallback when lastFetchedAt === null"
    - "Promise.allSettled partial-error collection into SerializedApiError[] rendered via ErrorPanel"
    - "FreshnessBadge replacing static Live API / Live mTLS pills"
key-files:
  created:
    - .planning/phases/21-ui-truth-and-trust/21-04-SUMMARY.md
  modified:
    - ui/packages/mfe-overview/src/OverviewView.tsx
    - ui/packages/mfe-connections/src/connectionsSlice.ts
    - ui/packages/mfe-connections/src/ConnectionsHubView.tsx
    - ui/packages/mfe-hosts/src/hostsApi.ts
    - ui/packages/mfe-hosts/src/hostsSlice.ts
    - ui/packages/mfe-hosts/src/hosts.stylex.ts
    - ui/packages/mfe-hosts/src/HostInventoryView.tsx
key-decisions:
  - "Preserved Pitch Demo badge in demo mode on OverviewView and Demo Fleet (10,000) pill in demo mode on HostInventoryView so existing demo-mode expectations remain intact while Live mode renders FreshnessBadge."
  - "Added hostsStyles.toolbarControls and hostsStyles.checkboxLabel to hosts.stylex.ts for the include_simulated filter toggle."
patterns-established:
  - "Views with summarySlice integration check summary.lastFetchedAt !== null before overriding local view data, preserving standalone component mount tests."
requirements-completed: [U0-01, U0-02, U0-03, U0-04, U0-06, U0-07, U0-08, U0-11, U0-12]
duration: 4m
completed: 2026-12-06
status: complete
---

# Phase 21 Plan 04: P0 Views Truth & Trust Summary

**Removed silent `DEMO_OVERVIEW` fallback, surfaced partial `Promise.allSettled` rejections via `ErrorPanel`, aligned `HostSummary` with backend heartbeat status/rates, and wired `FreshnessBadge` + `include_simulated` filtering across `OverviewView`, `ConnectionsHubView`, and `HostInventoryView`.**

## Performance

- **Duration:** ~4m
- **Tasks:** 3
- **Files modified:** 7

## Accomplishments

- **Command Center (`OverviewView.tsx`):** Removed `const data = overview ?? DEMO_OVERVIEW;` silent fallback, isolated `DEMO_OVERVIEW` strictly to `dataMode === 'demo'`, extracted `reload` (`useCallback`), wired `useFleetSummary()`, `useProblemSummary()`, and `useAlertSummary()` (when `lastFetchedAt !== null`), removed 4 fabricated sparklines and `"Gorilla+ZSTD"` / `"Deterministic RCA"` jargon deltas, and wired `<ErrorPanel />`, `<EmptyState />`, and `<FreshnessBadge />`.
- **Integrations Hub (`connectionsSlice.ts`, `ConnectionsHubView.tsx`):** Added `partialErrors: ConnectionsPartialError[]` and `lastFetchedAt: number | null` to `ConnectionsState`, updated `error` to `SerializedApiError | string | null`, collected all rejected `Promise.allSettled` endpoints with endpoint labels into `partialErrors`, extracted `reload`, and rendered `<ErrorPanel />` + `<FreshnessBadge />`.
- **Host Inventory (`hostsApi.ts`, `hostsSlice.ts`, `hosts.stylex.ts`, `HostInventoryView.tsx`):** Updated `HostSummary` to `{ host_id, last_seen, series_count, status, metrics_per_sec, source, os? }`, updated `fetchHosts` to pass `?include_simulated=...`, added `lastFetchedAt` and `SerializedApiError` to `HostsState`, added `"Show simulated / load-test hosts"` checkbox and `source` badge column, derived online/degraded counts and `metrics_per_sec` from real fields (or `useFleetSummary()` when fetched), removed fake sparklines and `"mTLS :9443"`, and rendered `<ErrorPanel />` + `<FreshnessBadge />`.

## Files Created/Modified

- `ui/packages/mfe-overview/src/OverviewView.tsx` - Removed `DEMO_OVERVIEW` fallback, wired summary hooks, `ErrorPanel`, `EmptyState`, `FreshnessBadge`, and removed fake sparklines/jargon.
- `ui/packages/mfe-connections/src/connectionsSlice.ts` - Added `ConnectionsPartialError`, `partialErrors`, `lastFetchedAt`, and `SerializedApiError` support.
- `ui/packages/mfe-connections/src/ConnectionsHubView.tsx` - Extracted `reload`, collected partial `Promise.allSettled` rejections, wired `ErrorPanel` and `FreshnessBadge`.
- `ui/packages/mfe-hosts/src/hostsApi.ts` - Aligned `HostSummary` with backend (`series_count`, `status`, `metrics_per_sec`, `source`) and added `includeSimulated` query parameter.
- `ui/packages/mfe-hosts/src/hostsSlice.ts` - Added `lastFetchedAt` and `SerializedApiError` support.
- `ui/packages/mfe-hosts/src/hosts.stylex.ts` - Added `toolbarControls` and `checkboxLabel` styles for the simulated host filter toggle.
- `ui/packages/mfe-hosts/src/HostInventoryView.tsx` - Wired `useFleetSummary()`, `includeSimulated` toggle, `source` badge column, real `status`/`metrics_per_sec` KPIs, `ErrorPanel`, and `FreshnessBadge`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Styling] Added `toolbarControls` and `checkboxLabel` to `hosts.stylex.ts`**
- **Found during:** Task 3 (`HostInventoryView.tsx`)
- **Issue:** `hosts.stylex.ts` lacked layout styles for the new `"Show simulated / load-test hosts"` checkbox alongside the search input.
- **Fix:** Added `toolbarControls` and `checkboxLabel` StyleX rules in `ui/packages/mfe-hosts/src/hosts.stylex.ts`.
- **Files modified:** `ui/packages/mfe-hosts/src/hosts.stylex.ts`

## Verification Results

Ran `Push-Location ui; npm run lint; npm test -- packages/mfe-connections packages/mfe-hosts packages/mfe-overview; Pop-Location`:
- `tsc --noEmit`: exited with code `0` (`LINT_EXIT=0`).
- `vitest run packages/mfe-connections packages/mfe-hosts packages/mfe-overview`: 4 test files passed, 22/22 tests passed (`TEST_EXIT=0`).
  - `packages/mfe-connections/src/validation.test.ts` (7 tests)
  - `packages/mfe-hosts/src/HostInventoryView.test.tsx` (3 tests)
  - `packages/mfe-overview/src/OverviewView.test.tsx` (5 tests)
  - `packages/mfe-connections/src/ConnectionsHub.test.tsx` (7 tests)

Note: Wave 3 (`21-06`) should update `HostInventoryView.test.tsx` mock payload from `metric_count` to `series_count`/`metrics_per_sec`/`source` and add new regression tests for `ErrorPanel`, partial `Promise.allSettled` failures, and `include_simulated`.

## Next Phase Readiness

- All 3 Wave 2 P0 views are updated and lint/tests are green; ready for Wave 2 atomic commit by the orchestrator and Wave 3 (`21-06`) regression test expansion.

## Self-Check: PASSED

- All 7 modified files and `21-04-SUMMARY.md` exist on disk.
- `tsc --noEmit` and all 22 Vitest tests in `mfe-connections`, `mfe-hosts`, and `mfe-overview` passed after final edits.
