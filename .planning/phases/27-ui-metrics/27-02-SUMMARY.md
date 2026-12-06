---
phase: 27-ui-metrics
plan: 02
subsystem: ui
tags: [react, redux, typescript, i18n, promql, mfe-metrics]
requires: []
provides:
  - "`metrics.*` plain-language i18n copy in `ui/packages/shell/src/i18n/en.json`"
  - "`KNOWN_METRIC_CATALOG`, `mergeLiveMetricCatalog`, `formatMetricValue`, and `STARTER_VIEWS` in `ui/packages/mfe-metrics/src/metricCatalog.ts`"
  - "Extended U6 types, `buildMetricsPromql`, `computeTimeBounds`, `fetchMetricTargets`, `fetchMetricThresholds`, `fetchMetricChangeMarkers`, and `translatePromqlError` in `ui/packages/mfe-metrics/src/metricsApi.ts`"
  - "Extended `MetricsState`, demo builders (`p95`, multi-host, `DEMO_TARGETS`, `DEMO_THRESHOLDS`, `buildDemoComparisonMatrix`), and U6 reducers in `ui/packages/mfe-metrics/src/metricsSlice.ts`"
affects:
  - ui/packages/shell/src/i18n/en.json
  - ui/packages/mfe-metrics/src/metricCatalog.ts
  - ui/packages/mfe-metrics/src/metricsApi.ts
  - ui/packages/mfe-metrics/src/metricsSlice.ts
tech-stack:
  added: []
  patterns:
    - "Regex-escaped multi-host PromQL selector builder (`host_id=~\"h1|h2\"`) and `quantile(0.95, ...)` mapping"
    - "Graceful `403`/`404` fallback to `[]` in `fetchMetricChangeMarkers` for non-admin roles"
decisions:
  - "Preserved all existing exports (`buildPromqlExpression`, `setStreamSource`, `setStudioOpen`, `ResultViewMode` including `'instant'`) so `MetricsView.test.tsx` and Wave 2/3 plans compile without breakage."
status: complete
actuals:
  tasks: 3
  commits: 0
---

# Phase 27 Plan 02: Metrics i18n, Catalog, API & Redux Foundation Summary

**Plain-language `metrics.*` i18n keys, friendly metric catalog with live metric merging and starter views, PromQL/target/threshold/change API helpers, and U6 Redux slice state.**

## Accomplishments

- **Task 1 (`ui/packages/shell/src/i18n/en.json`, `ui/packages/mfe-metrics/src/metricCatalog.ts`):**
  - Added top-level `metrics` object to `en.json` with plain-language labels for pickers, aggregations (`aggEach`, `aggAvg`, `aggMax`, `aggMin`, `aggP95`), group-by modes (`groupNone`, `groupHost`, `groupTag`), chart actions, and table columns.
  - Created `metricCatalog.ts` exporting `MetricCategory`, `MetricCatalogEntry`, `KNOWN_METRIC_CATALOG`, `mergeLiveMetricCatalog`, `findCatalogMetric`, `formatMetricValue`, `StarterViewPreset`, and `STARTER_VIEWS` (`Server health`, `Network interface traffic`, `Disk space`).
- **Task 2 (`ui/packages/mfe-metrics/src/metricsApi.ts`):**
  - Extended `TimeWindow` (`5m`..`30d`, `custom`), `PromqlAggregation` (added `p95`), `GroupByMode`, `AutoRefreshInterval`, `ResultViewMode` (`range` | `table` | `instant`), `TargetFilterState`, `MetricTargetOption`, `MetricThresholdLine`, and `MetricChangeMarker`.
  - Implemented `buildMetricsPromql` with PromQL literal/regex escaping for multi-host and tag matchers plus `quantile[ by (...)](0.95, ...)` support, `computeTimeBounds`, `fetchMetricTargets`, `fetchMetricThresholds`, `fetchMetricChangeMarkers` (`403`/`404`-safe), and `translatePromqlError`.
- **Task 3 (`ui/packages/mfe-metrics/src/metricsSlice.ts`):**
  - Extended `MetricsState` with `groupBy`, `groupTagKey`, `targets`, `customStart`, `customEnd`, `comparePrevious`, `autoRefreshSec`, `availableTargets`, `thresholds`, `changeMarkers`, `comparisonSeries`, and `discoveredMetrics`, plus corresponding reducers/actions.
  - Updated `buildDemoPoints`, `buildDemoMatrix`, and `buildDemoVector` for all `TimeWindow` values, `p95`, and multi-host arrays; added `DEMO_TARGETS`, `DEMO_THRESHOLDS`, and `buildDemoComparisonMatrix`.

## Verification

- `node -e "JSON.parse(require('fs').readFileSync('ui/packages/shell/src/i18n/en.json','utf8')); console.log('en.json OK')"` -> `en.json OK` (exit 0)
- `Push-Location ui; npm run lint; Pop-Location` (`tsc --noEmit`) -> exit 0
- `Push-Location ui; npx vitest run packages/shell/src/__tests__/i18n.test.ts; Pop-Location` -> 1 passed, 8 tests passed (exit 0)
- `Push-Location ui; npx vitest run packages/mfe-metrics/src/MetricsView.test.tsx; Pop-Location` -> 1 passed, 5 tests passed (exit 0)

## Deviations from Plan

- `npx --prefix ui tsc --noEmit -p ui\packages\mfe-metrics\tsconfig.json` failed with `TS5058` because `ui/packages/mfe-metrics/tsconfig.json` does not exist in this monorepo (the workspace uses the root `ui/tsconfig.json` via `npm run lint`). Verified full TypeScript compilation via `Push-Location ui; npm run lint; Pop-Location`.
- Per caller instructions, no `git commit` or `git push` was run (`commits: 0`).

## Self-Check: PASSED
