---
phase: 27-ui-metrics
plan: 05
subsystem: ui
tags: [react, stylex, echarts, metrics, promql, u6]
requires:
  - phase: 27-ui-metrics
    provides: "MetricPicker, TargetPicker, MetricChart upgrades, MetricsTable, PromqlStudio, metricCatalog, metricsSlice, metricsApi"
provides:
  - "Complete Phase U6 MetricsView wiring (U6-01..U6-10)"
  - "Updated metrics.stylex.ts layout tokens"
  - "Updated mfe-metrics barrel exports in index.ts"
affects: [27-ui-metrics]
tech-stack:
  added: []
  patterns:
    - "Automatic live-vs-history routing without manual stream source selector"
    - "Safe router bridge using useInRouterContext() with hash fallback"
    - "Stabilized resolvedHostIds reference to prevent redundant query loops"
key-files:
  created: []
  modified:
    - ui/packages/mfe-metrics/src/MetricsView.tsx
    - ui/packages/mfe-metrics/src/metrics.stylex.ts
    - ui/packages/mfe-metrics/src/index.ts
key-decisions:
  - "Stabilized resolvedHostIds array reference via ref comparison so auxiliary fetchMetricTargets updates do not re-trigger runQuery"
  - "Used a conditional RouterBridge child gated by useInRouterContext() so MetricsView works both inside MemoryRouter/HashRouter and in standalone Provider tests"
patterns-established:
  - "URL hash query param hydration with strict allowlist validation and CSV formula-injection neutralization (T-27-06)"
duration: 15m
completed: 2026-12-06
status: complete
---

# Phase 27 Plan 05: MetricsView Integration Summary

**Wired all Wave 1 and Wave 2 Phase U6 components into `MetricsView.tsx`, `metrics.stylex.ts`, and `index.ts` with automatic live-vs-history routing, starter views, chart actions, and URL hash state hydration.**

## Performance

- **Duration:** ~15m
- **Tasks:** 3
- **Files modified:** 3

## Accomplishments

- Extended `ui/packages/mfe-metrics/src/metrics.stylex.ts` with `starterBar`, `starterRow`, `starterLabel`, `customRangeRow`, `dateInput`, `toggleRow`, `actionBar`, and `feedbackBanner` while preserving all existing StyleX tokens.
- Rewrote `ui/packages/mfe-metrics/src/MetricsView.tsx` to implement `U6-01..U6-10`:
  - `STARTER_VIEWS` (`Server health`, `Network interface traffic`, `Disk space`) and `Advanced query` button opening `PromqlStudio`.
  - `MetricPicker` fed by `mergeLiveMetricCatalog(discoveredMetrics)` and `TargetPicker` fed by `DEMO_TARGETS` (demo) or `/api/v1/hosts` (live).
  - Time window presets (`5m`..`30d` + `custom` with `datetime-local` inputs), `Compare to previous period` toggle, and `Auto-refresh` (`Off`/`10s`/`30s`/`1m`).
  - Plain aggregation (`Each reading`, `Average`, `Max`, `Min`, `95th percentile`) and `Group by` (`None`, `Host`, `Tag`).
  - Removed `Stream source` selector; implemented automatic live-vs-history routing (`isAutoLiveMode`) with a single `FreshnessBadge` in `PageHeader`.
  - Wired `MetricChart` with `comparisonSeries`, `thresholds`, `changeMarkers`, `onBrushRangeSelect`, and `onChartReady`, plus chart action bar (`Create alert from this`, `Add to dashboard`, `Copy link`, `Export CSV`, `Export PNG`, `Open related logs`).
  - Switched table view to `MetricsTable` under `"Table"` and preserved `data-testid="metric-chart"`, `ChartSkeleton`, and `<TechnicalDetails>` sample/series counts.
- Updated `ui/packages/mfe-metrics/src/index.ts` to export `MetricPicker`, `TargetPicker`, `MetricsTable`, `metricCatalog` helpers/types, and new slice/API actions and types.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Stabilized `resolvedHostIds` reference in `MetricsView.tsx`**
- **Found during:** Verification (`AppShell.test.tsx`)
- **Issue:** `resolvedHostIds` returned a new array reference whenever `availableTargets` updated after `fetchMetricTargets`, causing `runQuery` -> `useEffect` to re-fire in a loop and OOM Vitest.
- **Fix:** Memoized `resolvedHostIds` against `resolvedHostIdsRef.current` element-wise so identical host ID lists preserve the previous array reference.
- **Files modified:** `ui/packages/mfe-metrics/src/MetricsView.tsx`

## Verification

- `Push-Location ui; npm run lint; Pop-Location`: Passed (`tsc --noEmit`, 0 errors).
- `Push-Location ui; npx vitest run packages/shell/src/AppShell.test.tsx; Pop-Location`: Passed (`1 passed (1)`, `14 passed (14)` in `9.44s`).

## Self-Check: PASSED

- `ui/packages/mfe-metrics/src/MetricsView.tsx` — present and verified.
- `ui/packages/mfe-metrics/src/metrics.stylex.ts` — present and verified.
- `ui/packages/mfe-metrics/src/index.ts` — present and verified.
- `.planning/phases/27-ui-metrics/27-05-SUMMARY.md` — present and verified.
