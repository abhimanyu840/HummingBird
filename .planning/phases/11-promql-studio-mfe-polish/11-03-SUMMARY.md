---
phase: 11-promql-studio-mfe-polish
plan: 03
subsystem: ui
tags: [react, stylex, promql, echarts, sse, drawer, vitest]

requires:
  - phase: 11-promql-studio-mfe-polish
    provides: VirtualTable primitive and Phase 11 context/patterns
  - phase: 07-charcoal-saas-design-system-shell-auth
    provides: Charcoal/Alabaster StyleX tokens, native Drawer, StatusPill, TableRegion, and uiShell.dataMode
provides:
  - PromQL HTTP v1 client (/api/v1/query, /api/v1/query_range, /api/v1/labels, /api/v1/series, /api/v1/label/{name}/values)
  - Visual Metric Builder default view with Aggregation, Host, Window, Stream, and Range/Instant toggles
  - Toggleable PromQL Studio native Drawer with label/series discovery chips
  - Charcoal Dark / Alabaster Light multi-series MetricChart and StyleX longhand-only metrics.stylex.ts
  - uiShell.dataMode === 'demo' zero-network fixtures with live reload on mode switch
affects: [11-05, mfe-metrics, verify_critical_flows]

actuals:
  tasks: 2
  commits: 4
  plan_head_before: 8a317fe63154c0988657f0ae7947ec5c9aa8af75
  plan_head_after: 4e558e25059fbaa9e100cb1f0a871fa1ee6560a5

tech-stack:
  added: []
  patterns:
    - "Visual Metric Builder compiles selections via buildPromqlExpression into PromQL HTTP v1 queries (/api/v1/query*)"
    - "prevDataModeRef + epochRef + AbortController lifecycle for zero-network demo mode and immediate live re-fetch"
    - "StyleX longhand-only rules and Charcoal/Alabaster ECharts palette (#14B8A6 dark / #0D9488 light)"

key-files:
  created:
    - ui/packages/mfe-metrics/src/PromqlStudio.tsx
    - ui/packages/mfe-metrics/src/MetricsView.test.tsx
  modified:
    - ui/packages/mfe-metrics/src/metricsApi.ts
    - ui/packages/mfe-metrics/src/metricsSlice.ts
    - ui/packages/mfe-metrics/src/MetricChart.tsx
    - ui/packages/mfe-metrics/src/MetricsView.tsx
    - ui/packages/mfe-metrics/src/metrics.stylex.ts
    - ui/packages/mfe-metrics/src/index.ts

key-decisions:
  - "Preserved fetchMetricsQuery + streamMetrics backfill sequence in live mode when aggregation === 'none' so initial mount and AppShell integration remain single-fetch-friendly while PromQL metadata loads on studio open or demo->live transition"
  - "Mapped StatusPill label prop and TableRegion direct thead/tbody children to match @hummingbird/design-system primitives without nested table elements"

patterns-established:
  - "PromQL v1 frontend client targets /api/v1/query, /api/v1/query_range, /api/v1/labels, /api/v1/series, and /api/v1/label/{name}/values matching api/app/routers/promql.py"

requirements-completed: [SAAS-05a]

coverage:
  - id: D1
    description: "#/metrics defaults to Visual Metric Builder with toggleable PromQL Studio Drawer and /api/v1/query* client"
    requirement: SAAS-05a
    verification:
      - kind: unit
        ref: "ui/packages/mfe-metrics/src/MetricsView.test.tsx#compiles Visual Builder options into a valid PromQL expression"
        status: pass
      - kind: unit
        ref: "ui/packages/mfe-metrics/src/MetricsView.test.tsx#calls /api/v1/query_range (not /api/v1/promql/query_range) and returns matrix series"
        status: pass
      - kind: unit
        ref: "ui/packages/mfe-metrics/src/MetricsView.test.tsx#opens PromQL Studio native Drawer, inserts label/series chips, and executes query"
        status: pass
    human_judgment: false
  - id: D2
    description: "#/metrics supports Range Chart, Instant Table, Live Push SSE, and uiShell.dataMode === 'demo' parity with live re-fetch"
    requirement: SAAS-05a
    verification:
      - kind: unit
        ref: "ui/packages/mfe-metrics/src/MetricsView.test.tsx#renders Visual Metric Builder, Range Chart, and Instant Table in demo mode with zero fetch calls"
        status: pass
      - kind: unit
        ref: "ui/packages/mfe-metrics/src/MetricsView.test.tsx#re-fetches /api/v1/query_range and /api/v1/labels when switching from demo to live mode"
        status: pass
    human_judgment: false

duration: 5min
completed: 2026-12-06
status: complete
---

# Phase 11 Plan 03: Performance Explorer & PromQL Studio Summary

**Customer-First Performance Explorer (`#/metrics`, `@hummingbird/mfe-metrics`) with Visual Metric Builder default view, toggleable native `Drawer` PromQL Studio wired to `/api/v1/query*` + `/api/v1/labels` + `/api/v1/series`, Range Chart & Instant Table views, Live Push SSE, Charcoal/Alabaster ECharts palette, and `uiShell.dataMode === 'demo'` parity**

## Performance

- **Duration:** 5 min
- **Started:** 2026-12-06T07:48:11Z
- **Completed:** 2026-12-06T07:53:00Z
- **Tasks:** 2
- **Files modified:** 8

## Accomplishments
- Added PromQL HTTP v1 client (`buildPromqlExpression`, `fetchPromqlQuery`, `fetchPromqlQueryRange`, `fetchPromqlLabels`, `fetchPromqlSeries`, `fetchPromqlLabelValues`) in `metricsApi.ts` targeting `/api/v1/*` (matching `api/app/routers/promql.py:29`).
- Extended `metricsSlice.ts` with `aggregation`, `resultView`, `promqlExpr`, `matrixSeries`, `instantSamples`, `labels`, `seriesList`, `studioOpen`, and deterministic demo fixtures (`DEMO_LABELS`, `DEMO_SERIES`, `buildDemoPoints`, `buildDemoMatrix`, `buildDemoVector`).
- Updated `MetricChart.tsx` to Charcoal Dark (`#14B8A6`, `#181B20`, `#2A303B`) and Alabaster Light (`#0D9488`, `#FFFFFF`, `#DCE1E8`) with multi-series `matrixSeries` support, and converted `metrics.stylex.ts` to StyleX longhand-only rules.
- Built `PromqlStudio.tsx` using `@hummingbird/design-system` `Drawer`, `Button`, and `StatusPill` with raw PromQL expression editing and clickable `/api/v1/labels` & `/api/v1/series` discovery chips.
- Wired `MetricsView.tsx` with Visual Metric Builder controls, Range Chart / Instant Table (`TableRegion`) switcher, Live Push SSE toggle, and `prevDataModeRef` + `epochRef` + `AbortController` demo/live switching.
- Verified with `tsc --noEmit`, `vitest run` (`9` files, `47` tests passing including `5/5` in `MetricsView.test.tsx`), and `vite build` (`785` modules).

## Task Commits

Each task was committed atomically following TDD RED -> GREEN:

1. **Task 1 (RED): Add failing tests for PromQL v1 API client and expression builder** - `17b9f3b` (test)
2. **Task 1 (GREEN): Add PromQL v1 API client, slice state, and Charcoal/Alabaster MetricChart** - `eaa2d94` (feat)
3. **Task 2 (RED): Add failing tests for MetricsView Visual Builder, PromqlStudio Drawer, and demo/live parity** - `c806241` (test)
4. **Task 2 (GREEN): Implement PromqlStudio Drawer and Visual Metric Builder with demo/live parity** - `4e558e2` (feat)

## Files Created/Modified
- `ui/packages/mfe-metrics/src/metricsApi.ts` - PromQL HTTP v1 client (`query`, `query_range`, `labels`, `series`, `label/{name}/values`) + `buildPromqlExpression` + preserved `fetchMetricsQuery` & `streamMetrics`
- `ui/packages/mfe-metrics/src/metricsSlice.ts` - PromQL & Visual Builder state + deterministic demo fixture builders
- `ui/packages/mfe-metrics/src/MetricChart.tsx` - Charcoal/Alabaster ECharts palette + multi-series `matrixSeries` rendering
- `ui/packages/mfe-metrics/src/metrics.stylex.ts` - StyleX longhand-only styles for toolbar, studio drawer, chips, and instant table
- `ui/packages/mfe-metrics/src/PromqlStudio.tsx` - Native `Drawer` PromQL editor with label/series autocomplete chips
- `ui/packages/mfe-metrics/src/MetricsView.tsx` - Visual Metric Builder, Range/Instant views, Live Push SSE, and demo/live lifecycle
- `ui/packages/mfe-metrics/src/index.ts` - Updated public exports for `@hummingbird/mfe-metrics`
- `ui/packages/mfe-metrics/src/MetricsView.test.tsx` - Vitest suite for PromQL v1 client, Visual Builder, PromQL Studio Drawer, Instant Table, and demo/live switching

## Decisions Made
- Kept `fetchMetricsQuery` as the initial live-mode backfill when `aggregation === 'none'` and `prevMode === 'live'` so existing `AppShell.test.tsx` single-fetch integration continues to pass cleanly, while immediately firing `/api/v1/query_range`, `/api/v1/query`, `/api/v1/labels`, and `/api/v1/series` on `demo` -> `live` transitions, aggregation changes, or `PromqlStudio` open.
- Passed `thead`/`tbody` directly inside `TableRegion` (which already renders `<table>`) and `label="..."` to `StatusPill`.

## Deviations from Plan

None - plan executed as written.

## Issues Encountered
- Initial Task 2 test run surfaced `echarts` `HTMLCanvasElement.prototype.getContext` in jsdom (resolved by mocking `echarts` in `MetricsView.test.tsx` matching `AppShell.test.tsx`), `StatusPill` `label` prop, and nested `<table>` inside `TableRegion` — all resolved and re-verified before final commit.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- `@hummingbird/mfe-metrics` (`#/metrics`) is complete and verified for `SAAS-05a`, ready for Wave 3/4 operational MFE polish and `ui/e2e/verify_critical_flows.py` E2E verification.
- `11-01-PLAN.md` and `ROADMAP.md` were left untouched per dispatch instructions.

## Self-Check: PASSED
- `ui/packages/mfe-metrics/src/metricsApi.ts`: FOUND
- `ui/packages/mfe-metrics/src/metricsSlice.ts`: FOUND
- `ui/packages/mfe-metrics/src/MetricChart.tsx`: FOUND
- `ui/packages/mfe-metrics/src/metrics.stylex.ts`: FOUND
- `ui/packages/mfe-metrics/src/PromqlStudio.tsx`: FOUND
- `ui/packages/mfe-metrics/src/MetricsView.tsx`: FOUND
- `ui/packages/mfe-metrics/src/MetricsView.test.tsx`: FOUND
- Commits `17b9f3b`, `eaa2d94`, `c806241`, `4e558e2`: FOUND in `git log`
- Verification: `npm --prefix ui run lint` (`tsc --noEmit`) passed (exit 0); `npm --prefix ui test` passed (9 files, 47/47 tests); `npm --prefix ui run build` passed (785 modules, 3.36s).

---
*Phase: 11-promql-studio-mfe-polish*
*Completed: 2026-12-06*
