---
phase: 21-ui-truth-and-trust
plan: 05
subsystem: ui
tags: [react, redux, error-handling, freshness, demo-isolation, mfe-incidents, mfe-alerts, mfe-logs, mfe-metrics, mfe-topology]
requires:
  - phase: 21-02
    provides: ErrorPanel, FreshnessBadge, SerializedApiError, serializeApiError
provides:
  - IncidentsState, AlertsState, LogsState, MetricsState, TopologyState with SerializedApiError | string | null and lastFetchedAt
  - IncidentListView, AlertRuleBuilderView, LogExplorerView, MetricsView, TopologyView wired to ErrorPanel and FreshnessBadge
  - Removal of all fabricated sparkline arrays and hardcoded MTTR 11m
  - Strict demo-vs-live isolation and gated Live chip in MetricsView
affects: [ui, mfe-incidents, mfe-alerts, mfe-logs, mfe-metrics, mfe-topology]
tech-stack:
  added: []
  patterns:
    - "MFE slice pattern: error: SerializedApiError | string | null and lastFetchedAt: number | null updated on data land"
    - "MFE view pattern: component-scoped abortable load callback passed to ErrorPanel onRetry, FreshnessBadge in toolbar"
key-files:
  created: []
  modified:
    - ui/packages/mfe-incidents/src/incidentsSlice.ts
    - ui/packages/mfe-incidents/src/IncidentListView.tsx
    - ui/packages/mfe-alerts/src/alertsSlice.ts
    - ui/packages/mfe-alerts/src/AlertRuleBuilderView.tsx
    - ui/packages/mfe-logs/src/logsSlice.ts
    - ui/packages/mfe-logs/src/LogExplorerView.tsx
    - ui/packages/mfe-metrics/src/metricsSlice.ts
    - ui/packages/mfe-metrics/src/MetricsView.tsx
    - ui/packages/mfe-topology/src/topologySlice.ts
    - ui/packages/mfe-topology/src/TopologyView.tsx
key-decisions:
  - "MetricsView formats SerializedApiError to string when passing error to PromqlStudio drawer prop"
  - "LogExplorerView renders ErrorPanel instead of DataTable when error is set rather than passing raw errorMessage into DataTable"
patterns-established:
  - "Every MFE slice stores SerializedApiError | string | null and lastFetchedAt: number | null"
requirements-completed: [U0-03, U0-07, U0-11, U0-12]
status: complete
---

# Phase 21 Plan 05: Secondary MFE Truth & Error/Freshness Wiring Summary

**Removed all fabricated sparklines and hardcoded `MTTR 11m` across the 5 secondary MFE views (`mfe-incidents`, `mfe-alerts`, `mfe-logs`, `mfe-metrics`, `mfe-topology`), enforced strict demo-vs-live isolation, and wired `SerializedApiError`, `ErrorPanel`, and `FreshnessBadge`.**

## Performance

- **Tasks:** 3/3 completed
- **Files modified:** 10

## Accomplishments

- **Task 1 (`mfe-incidents`, `mfe-alerts`):**
  - Updated `IncidentsState` (`incidentsSlice.ts`) and `AlertsState` (`alertsSlice.ts`) to store `SerializedApiError | string | null` and `lastFetchedAt: number | null` (set on `setIncidents` / `setRules`).
  - Removed all 4 fabricated `sparkline` arrays and `delta="MTTR 11m"` from `IncidentListView.tsx`, and all 4 fabricated `sparkline` arrays from `AlertRuleBuilderView.tsx`.
  - Replaced static `Live Evaluator` / `Demo Evaluator` `StatusPill` in `AlertRuleBuilderView.tsx` with `<FreshnessBadge updatedAt={lastFetchedAt} hasError={Boolean(error)} />` and added `FreshnessBadge` to `IncidentListView.tsx`.
  - Extracted abortable `loadIncidents` and `loadRules` callbacks and wired `<ErrorPanel />` on both views.
- **Task 2 (`mfe-logs`, `mfe-metrics`):**
  - Updated `LogsState` (`logsSlice.ts`) and `MetricsState` (`metricsSlice.ts`) to store `SerializedApiError | string | null` and `lastFetchedAt: number | null` (updated on `setLogs`, `setBackfill`, `setMatrixSeries`, `setInstantSamples`, `appendSample`; cleared on `resetPromqlData`).
  - Removed all 4 fabricated `sparkline` arrays from `LogExplorerView.tsx`, added `<FreshnessBadge updatedAt={lastFetchedAt} hasError={Boolean(error)} />`, and replaced `DataTable` raw `errorMessage` with `<ErrorPanel error={error} onRetry={() => void runQuery()} context="Log Stream" />`.
  - Extracted `runQuery` in `MetricsView.tsx`, replaced raw error banner with `<ErrorPanel error={queryError} onRetry={() => void runQuery()} context="Performance" />`, and wired `<FreshnessBadge updatedAt={lastFetchedAt} streamConnected={streamStatus === 'live' && dataMode === 'live'} hasError={Boolean(queryError)} />`.
- **Task 3 (`mfe-topology`):**
  - Updated `TopologyState` (`topologySlice.ts`) to store `SerializedApiError | string | null` and `lastFetchedAt: number | null` (set on `setTopologyData`).
  - Extracted `loadTopology` callback in `TopologyView.tsx`, kept `DEMO_TOPOLOGY` / `DEMO_CMDB_DIFF` strictly gated to `dataMode === 'demo'`, added `<FreshnessBadge updatedAt={lastFetchedAt} hasError={Boolean(error)} />`, and replaced raw error banner with `<ErrorPanel error={error} onRetry={() => void loadTopology()} context="Service Topology" />`.

## Deviations from Plan

None - plan executed as written.

## Verification

Ran in `ui/`:
- `npm run lint` (`tsc --noEmit`): exited 0.
- `npm test -- packages/mfe-incidents packages/mfe-alerts packages/mfe-logs packages/mfe-metrics packages/mfe-topology`:
  - `packages/mfe-incidents/src/IncidentListView.test.tsx`: 3 passed
  - `packages/mfe-metrics/src/MetricsView.test.tsx`: 5 passed
  - `packages/mfe-topology/src/TopologyView.test.tsx`: 5 passed
  - Total: 3 test files passed (13 tests). (`packages/mfe-alerts` and `packages/mfe-logs` have no existing Vitest test files in the repo; both passed `tsc --noEmit`).
- `Select-String` across all 5 views for `sparkline|MTTR 11m`: 0 matches.

## Self-Check: PASSED

- All 10 modified files and `.planning/phases/21-ui-truth-and-trust/21-05-SUMMARY.md` exist on disk.
- `tsc --noEmit` and `vitest run` passed after final edits.
