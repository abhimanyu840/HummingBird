---
phase: 27-ui-metrics
plan: 04
subsystem: ui
tags: [echarts, data-table, stylex, metrics, react]

# Dependency graph
requires:
  - phase: 27-ui-metrics
    provides: "metricCatalog.ts (formatMetricValue) and metricsApi.ts (MetricThresholdLine, MetricChangeMarker, PromqlMatrixSeries, PromqlVectorSample)"
provides:
  - "Upgraded ECharts 6.1 MetricChart component (U6-05)"
  - "Sortable MetricsTable summary view component and buildMetricsTableRows helper (U6-09)"
affects: [27-ui-metrics]

# Tech-stack added/patterns
tech-stack:
  added: []
  patterns:
    - "ECharts zoomRangeRef preservation across live SSE updates"
    - "Optional-chained ECharts event bindings (chart.on?. / chart.off?.) for lightweight unit-test mock safety"
    - "HTML-escaped tooltip formatter with formatMetricValue"

key-files:
  created:
    - ui/packages/mfe-metrics/src/MetricsTable.tsx
  modified:
    - ui/packages/mfe-metrics/src/MetricChart.tsx

key-decisions:
  - "Preserved data-testid='metric-chart' and existing MetricChartProps fields for full backwards-compatibility with MetricsView.tsx and AppShell.test.tsx"
  - "Escaped HTML characters in ECharts tooltip formatter strings (mitigates T-27-05)"

patterns-established:
  - "buildMetricsTableRows normalizes PromqlMatrixSeries, MetricPoint[], and PromqlVectorSample[] into uniform sortable rows"

requirements-completed: [U6-05, U6-09]

# Metrics
duration: 2min
completed: 2026-12-06
status: complete
actuals:
  tasks: 2
  commits: 0
---

# Phase 27 Plan 04: MetricChart Upgrades & MetricsTable Summary

**Upgraded ECharts `MetricChart` with interactive legend toggles, HTML-escaped formatted tooltips, Y-axis unit formatting, alert threshold `markLine`s, `dataZoom` state preservation, `brush` range selection, change `markPoint`s, dashed comparison overlays, and PNG export (`U6-05`), plus created sortable `MetricsTable` (`U6-09`).**

## Performance

- **Duration:** ~2 min
- **Tasks:** 2
- **Files modified:** 2 (`MetricChart.tsx` modified, `MetricsTable.tsx` created)

## Accomplishments

- Upgraded `ui/packages/mfe-metrics/src/MetricChart.tsx`:
  - Extended `MetricChartProps` with `comparisonSeries`, `thresholds`, `changeMarkers`, `onBrushRangeSelect`, and `onChartReady` (`getPngDataUrl`).
  - Added `legend` (`type: 'scroll'`, `selectedMode: true`), `tooltip` (`confine: true`, HTML-escaped `formatter` using `formatMetricValue`), and `yAxis` unit formatting.
  - Added `dataZoom` (`inside` + `slider`) with `zoomRangeRef` preservation across live SSE sample updates and `brush` (`lineX`, `clear`) with `brushEnd` callback.
  - Rendered severity-colored `markLine`s for `thresholds`, `markPoint` pins for `changeMarkers`, and dashed `" (prev)"` series for `comparisonSeries`.
  - Guarded `chart.on?.`, `chart.off?.`, and `getDataURL?.` so lightweight `echarts.init` mocks in unit tests never throw.
- Created `ui/packages/mfe-metrics/src/MetricsTable.tsx`:
  - Exported `MetricsTableRow`, `buildMetricsTableRows`, and `MetricsTable`.
  - Computes `latest`, `min`, `max`, `avg`, and `sampleCount` from `matrixSeries`, `points`, or `instantSamples`.
  - Renders `@hummingbird/design-system` `DataTable` (`label="Metrics Table"`) with 5 sortable columns (`Series / Host`, `Latest`, `Min`, `Max`, `Avg`) using `paginateArray` and StyleX tabular-nums monospace cells.

## Task Commits

Per execution instructions, `git commit` and `git push` were not run.

## Files Created/Modified

- `ui/packages/mfe-metrics/src/MetricChart.tsx` — Upgraded ECharts visualization component (`U6-05`)
- `ui/packages/mfe-metrics/src/MetricsTable.tsx` — New sortable summary Table view component (`U6-09`)

## Decisions Made

- Used `escapeHtml` in the ECharts tooltip `formatter` (satisfying `T-27-05`) rather than `renderMode: 'richText'` so multi-series rows with color dots render cleanly without XSS risk.
- Reset `zoomRangeRef.current` only when `metricName` changes, keeping user zoom intact during live SSE ticks.

## Deviations from Plan

None - plan executed as written (note: `npx --prefix ui tsc --noEmit -p ui\packages\mfe-metrics\tsconfig.json` failed because `ui\packages\mfe-metrics\tsconfig.json` does not exist; `npm run lint` in `ui/` runs `tsc --noEmit` against the workspace `tsconfig.json` and passed).

## Issues Encountered

None.

## Self-Check: PASSED

- `ui/packages/mfe-metrics/src/MetricChart.tsx`: FOUND
- `ui/packages/mfe-metrics/src/MetricsTable.tsx`: FOUND
- `Push-Location ui; npm run lint; npx vitest run packages/mfe-metrics/src/MetricsView.test.tsx; Pop-Location`: PASSED (`tsc --noEmit` exited 0; `MetricsView.test.tsx` 1 file passed, 5/5 tests passed)
