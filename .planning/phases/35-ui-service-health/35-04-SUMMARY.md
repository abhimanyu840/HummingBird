---
phase: 35-ui-service-health
plan: 04
subsystem: ui
tags: [react, stylex, echarts, vitest, capacity-forecast, change-correlation, executive-summary, rbac]
requires:
  - phase: 35-03
    provides: ServiceHealthSlosView shell, serviceHealthApi client, ServicesTab, SlosTab
provides:
  - ForecastChart (air-gapped ECharts historical + OLS projection + 95% confidence band)
  - CapacityTab (U14-04, DIFF-04) with metric/window/horizon selectors and honest insufficient-data state
  - ChangesTab (U14-05, DIFF-01) with correlated problems and role-gated Record Change Event form
  - ExecutiveTab (U14-06) with print-friendly summary, trend chart, and offline PDF/CSV export
  - ServiceHealthSlos.test.tsx Vitest unit suite covering all 5 tabs and honesty invariants
affects: [mfe-service-health, ui]
tech-stack:
  added: []
  patterns:
    - Air-gapped ECharts stacked confidence band + OLS projection with richText plain-text tooltips
    - Role-gated operator/admin change-event ingest drawer and delete actions
    - Print-friendly StyleX executive layout with offline blob export
key-files:
  created:
    - ui/packages/mfe-service-health/src/charts/ForecastChart.tsx
    - ui/packages/mfe-service-health/src/tabs/CapacityTab.tsx
    - ui/packages/mfe-service-health/src/tabs/ChangesTab.tsx
    - ui/packages/mfe-service-health/src/tabs/ExecutiveTab.tsx
    - ui/packages/mfe-service-health/src/__tests__/ServiceHealthSlos.test.tsx
  modified:
    - ui/packages/mfe-service-health/src/ServiceHealthSlosView.tsx
decisions:
  - Used stacked confidence-band ECharts line series (`low_pct` base + `high_pct - low_pct` shaded delta) with `renderMode: 'richText'` plain-text tooltips (T-35-11).
  - Kept all 5 U14 tabs strictly honest: `'Not enough historical data'` for `insufficient_data` forecasts, `'No data yet'` for null SLO observations, and `'n/a — no SLOs reporting'` when `availability_avg_pct` is null.
metrics:
  duration: ~6m
  completed: "2026-12-12"
  tasks: 3
  commits: 3
status: complete
---

# Phase 35 Plan 04: Capacity Forecasts, Change Correlation, Executive Summary & Vitest Suite Summary

Completed the remaining three tabs of `@hummingbird/mfe-service-health` (`CapacityTab`, `ChangesTab`, `ExecutiveTab`), wired all five U14 tabs into `ServiceHealthSlosView.tsx`, and added a 7-test Vitest suite verifying all tabs, RBAC gating, empty/insufficient-data honesty, and zero fabricated SLA literals.

## What Was Built

1. **ForecastChart & CapacityTab (`U14-04`, `DIFF-04`)** — `90247a5`
   - `ui/packages/mfe-service-health/src/charts/ForecastChart.tsx`: ECharts historical + OLS linear projection + 95% confidence band + 100% saturation threshold `markLine`, plain-text `richText` tooltip formatter, and `ResizeObserver`/instance cleanup on unmount.
   - `ui/packages/mfe-service-health/src/tabs/CapacityTab.tsx`: Metric (`disk` | `cpu` | `memory`), Lookback Window (`7d` | `14d` | `30d`), and Forecast Horizon (`14` | `30` | `60` | `90` days) selectors, utilization/slope/R² stats, expandable `ForecastChart`, and honest `"Not enough historical data"` state.

2. **ChangesTab (`U14-05`, `DIFF-01`), ExecutiveTab (`U14-06`) & View Wiring** — `b467235`
   - `ui/packages/mfe-service-health/src/tabs/ChangesTab.tsx`: Explicit provenance note (`"Correlations use recorded change events (manual API/UI ingest)."`), correlated problems with backend annotation badges (e.g. `"started 4 min after deploy Y"`) and match scope, plus role-gated (`operator` | `admin`) Record Change Event drawer and delete action.
   - `ui/packages/mfe-service-health/src/tabs/ExecutiveTab.tsx`: Print-friendly (`@media print`) one-page executive summary with Availability vs Target (`"n/a — no SLOs reporting"` fallback), Services Posture, SLO Budgets, Open Problems by Severity, Top Risks, ECharts Incidents & Changes trend chart, and offline **Export CSV** / **Export PDF** buttons calling `downloadExecutiveExport`.
   - `ui/packages/mfe-service-health/src/ServiceHealthSlosView.tsx`: Replaced placeholder panels with `CapacityTab`, `ChangesTab`, and `ExecutiveTab`.

3. **Vitest Unit Suite (`U14-01`..`U14-06`)** — `cb1d4d8`
   - `ui/packages/mfe-service-health/src/__tests__/ServiceHealthSlos.test.tsx`: 7 unit tests covering all 5 tabs inside `MemoryRouter` (from `'react-router'`), viewer RBAC hiding of CRUD/change-ingest controls, null/insufficient-data honesty, PDF/CSV export triggers, and explicit assertions against fabricated SLA percentages or headroom strings.

## Deviations from Plan

- **Button & EmptyState prop alignment (Rule 1 - TypeScript check):** Initial draft of `CapacityTab.tsx`, `ChangesTab.tsx`, and `ExecutiveTab.tsx` used `size="sm"` / `variant="ghost"` on `Button` and `icon="services"` on `EmptyState`, which are not supported by `@hummingbird/design-system`. Removed `size`, switched to `'secondary'` / `'danger'`, and used `icon="report"` before committing.

## Verification

- `npm --prefix ui run lint` (`tsc --noEmit`): **PASSED** (0 errors)
- `npm --prefix ui test -- --run packages/mfe-service-health`: **PASSED** (`1 passed (1)`, `7 passed (7)`, 1.88s)
- `npm --prefix ui test -- --run`: **PASSED** (`31 passed (31)`, `209 passed (209)`, 18.93s)

```text
> hummingbird-ui@0.2.0 lint
> tsc --noEmit

> hummingbird-ui@0.2.0 test
> vitest run --run packages/mfe-service-health

 ✓ packages/mfe-service-health/src/__tests__/ServiceHealthSlos.test.tsx (7 tests) 400ms
 Test Files  1 passed (1)
      Tests  7 passed (7)

> hummingbird-ui@0.2.0 test
> vitest run --run

 Test Files  31 passed (31)
      Tests  209 passed (209)
```

## Self-Check: PASSED

- All 6 source/test files verified on disk and committed (`90247a5`, `b467235`, `cb1d4d8`).
- Zero new npm packages added; `react-router` used exclusively.
