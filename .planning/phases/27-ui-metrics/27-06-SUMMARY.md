---
phase: 27-ui-metrics
plan: 06
subsystem: ui
tags: [react, vitest, playwright, echarts, promql, metrics, air-gap]
requires:
  - phase: 27-ui-metrics
    provides: Metrics U6 implementation (MetricPicker, TargetPicker, MetricChart, MetricsTable, PromqlStudio, MetricsView)
provides:
  - Updated baseline unit tests in MetricsView.test.tsx aligned with U6 controls
  - Comprehensive U6-01..U6-10 unit test suite in MetricsU6.test.tsx
  - Playwright E2E + air-gap zero-external-requests verification in e2e/metrics.spec.ts
affects: [phase-27-verification]
tech-stack:
  added: []
  patterns:
    - "Playwright request listener asserting localhost/127.0.0.1/data:/blob: origins for air-gap compliance"
    - "Vitest coverage of all U6-01..U6-10 requirements with ECharts and SSE mocks"
key-files:
  created:
    - ui/packages/mfe-metrics/src/MetricsU6.test.tsx
    - e2e/metrics.spec.ts
  modified:
    - ui/packages/mfe-metrics/src/MetricsView.test.tsx
key-decisions:
  - "Verified air-gap compliance in e2e/metrics.spec.ts via strict request URL origin check (zero external requests)."
metrics:
  duration: ~7m
  completed: 2026-12-06
status: complete
---

# Phase 27 Plan 06: Metrics U6 Unit & E2E Verification Summary

**Verified all Phase 27 (`U6-01..U6-10`) Metrics behaviors across Vitest unit tests, TypeScript lint, Vite production build, backend PromQL pytest, and Playwright E2E with air-gap compliance.**

## Performance

- **Duration:** ~7m
- **Tasks:** 3
- **Files created/modified:** 3 (`ui/packages/mfe-metrics/src/MetricsView.test.tsx`, `ui/packages/mfe-metrics/src/MetricsU6.test.tsx`, `e2e/metrics.spec.ts`)

## Accomplishments

1. **Task 1 — Unit & Component Tests (`U6-01..U6-10`):**
   - Updated `ui/packages/mfe-metrics/src/MetricsView.test.tsx` with `on`, `off`, and `getDataURL` on the ECharts mock, asserted `Stream source` is absent, asserted `Metric`, `Targets`, `Aggregation`, `Time window`, `Advanced query`, and `Table` controls, and verified `dev-host-01` is not hardcoded in `MetricsView` or `MetricsTable`.
   - Created `ui/packages/mfe-metrics/src/MetricsU6.test.tsx` covering `U6-01` (friendly `MetricPicker` search & unit display), `U6-02` (`TargetPicker` multi-select `Compare servers` & `host_id=~"..."` PromQL), `U6-03` (time presets, `Compare to previous period`, `Auto-refresh`), `U6-04` (`p95` -> `quantile(0.95, ...)` & `Group by` Host/Tag), `U6-05` (`MetricChart` `legend`, `dataZoom`, `brush`, `markLine` thresholds, `markPoint` change markers), `U6-06` (auto live-vs-history routing & `FreshnessBadge` `Live` status), `U6-07` (`Add to dashboard`, `Copy link`, `Export CSV`, `Export PNG`, `Create alert from this`, `Open related logs`), `U6-08` (`PromqlStudio` suggestions, curated examples, `Explain query`, `translatePromqlError`), `U6-09` (`Table` sortable columns), and `U6-10` (starter views).
2. **Task 2 — Playwright E2E & Air-Gap Verification:**
   - Created `e2e/metrics.spec.ts` verifying `/#/metrics` in both `dark` and `light` themes (saving `test-results/screenshots/metrics-dark.png` and `metrics-light.png`), starter views, `MetricPicker`, `TargetPicker`, time presets, `Table` view, `Advanced query` drawer open/close, chart action buttons, zero console/page errors, and zero external network requests.
3. **Task 3 — Full Verification Suite Results:**
   - `api\.venv\Scripts\python.exe -m pytest api/tests/test_promql.py -v`: **36 passed**, 2 warnings in 1.99s (exit 0).
   - `Push-Location ui; npm run lint; Pop-Location` (`tsc --noEmit`): **0 errors** (exit 0).
   - `Push-Location ui; npm test; Pop-Location` (`vitest run`): **25 test files passed (25), 159 tests passed (159)** in 26.35s (exit 0).
   - `Push-Location ui; npm run build; Pop-Location` (`tsc -b && vite build`): **1346 modules transformed**, built in 8.46s (exit 0).
   - `npx playwright test metrics.spec.ts navigation.spec.ts hosts.spec.ts truth.spec.ts`: **7 passed** in 42.0s (exit 0).

## Deviations from Plan

None - plan executed as specified (git commit/push skipped per orchestrator instruction).

## Known Stubs

None.

## Self-Check: PASSED

- `ui/packages/mfe-metrics/src/MetricsView.test.tsx`: FOUND
- `ui/packages/mfe-metrics/src/MetricsU6.test.tsx`: FOUND
- `e2e/metrics.spec.ts`: FOUND
- `.planning/phases/27-ui-metrics/27-06-SUMMARY.md`: FOUND
