---
phase: 35-ui-service-health
plan: 05
subsystem: ui
tags: [react, react-router, stylex, i18n, playwright, axe-core, service-health, slo]
dependency_graph:
  requires:
    - phase: 35-02
      provides: "@hummingbird/mfe-service-health Services & SLOs tabs"
    - phase: 35-04
      provides: "@hummingbird/mfe-service-health Capacity, Changes & Executive tabs"
  provides:
    - "Shell route /slos lazy-loading @hummingbird/mfe-service-health"
    - "Plain-language i18n strings for U14 under slos.*"
    - "Playwright E2E spec e2e/service-health-u14.spec.ts covering U14-01..U14-06 + WCAG 2.2 AA"
  affects:
    - "ui/packages/shell/src/router/AppRouter.tsx"
    - "ui/packages/shell/src/layout/ReportViews.tsx"
    - "ui/packages/shell/src/i18n/en.json"
tech_stack:
  added: []
  patterns:
    - "Lazy MFE route mount via React.lazy(() => import('@hummingbird/mfe-service-health').then(...))"
    - "Deterministic offline Playwright route interception for /api/v1/services, /api/v1/slos, /api/v1/capacity/forecasts, /api/v1/changes*"
key_files:
  created:
    - e2e/service-health-u14.spec.ts
  modified:
    - ui/packages/shell/src/router/AppRouter.tsx
    - ui/packages/shell/src/layout/ReportViews.tsx
    - ui/packages/shell/src/i18n/en.json
decisions:
  - "Preserved nav.slos ('Service Health (SLOs)') and <= 9 viewer primary nav links verbatim in en.json so NavigationAndI18n.test.tsx stays green."
  - "Added slos.tabs, slos.emptyStates, and slos.provenance i18n keys without introducing any U15+ scope."
  - "Used deterministic Playwright API route mocks in e2e/service-health-u14.spec.ts mirroring e2e/dashboards-u13.spec.ts, plus dark/light WCAG 2.2 AA axe-core scans and air-gap URL assertions."
metrics:
  duration: "~10m"
  completed_date: "2026-12-12"
  tasks: 3
  files: 4
  commits: 2
status: complete
---

# Phase 35 Plan 05: Shell Wiring, i18n & E2E Verification Summary

**Wired `@hummingbird/mfe-service-health` into `AppRouter.tsx` at `/slos`, removed the obsolete `ServiceHealthSlosView` placeholder from `ReportViews.tsx`, added `slos.*` plain-language i18n strings to `en.json`, and verified all 5 U14 tabs + WCAG 2.2 AA with Playwright.**

## Accomplishments

1. **Shell Router & Placeholder Cleanup (`2d05346`)**:
   - Updated `ui/packages/shell/src/router/AppRouter.tsx` lines 30–32 to lazy-load `ServiceHealthSlosView` from `@hummingbird/mfe-service-health` instead of `../layout/ReportViews`.
   - Removed the obsolete `ServiceHealthSlosView` placeholder function from `ui/packages/shell/src/layout/ReportViews.tsx` while keeping `DashboardsView` and `ReportsView` intact.
   - Added `slos.tabs`, `slos.emptyStates`, and `slos.provenance` keys to `ui/packages/shell/src/i18n/en.json`, preserving `nav.slos` (`"Service Health (SLOs)"`) and `pages.slos`.
2. **Playwright E2E Spec (`2f40b8b`)**:
   - Created `e2e/service-health-u14.spec.ts` verifying `/#/slos` across all 5 tabs (`Services`, `SLOs & Budgets`, `Capacity Forecasts`, `Change Events`, `Executive Summary`), honest `"No data yet"` / `"Not enough historical data"` states, `"started 4 min after deploy Y"` change correlation annotation, `Export CSV` / `Export PDF` controls, zero fabricated `99.98%` / `headroom` text, air-gap localhost-only guard, and dark/light WCAG 2.2 AA axe-core checks.

## Verification Output (Exact)

### 1. TypeScript Lint (`tsc --noEmit`) & Vitest
```text
> hummingbird-ui@0.2.0 lint
> tsc --noEmit

> hummingbird-ui@0.2.0 test
> vitest run --run packages/shell/src/__tests__/NavigationAndI18n.test.tsx packages/mfe-dashboards/src/__tests__/DashboardsAndReports.test.tsx packages/mfe-service-health

 ✓ packages/mfe-service-health/src/__tests__/ServiceHealthSlos.test.tsx (7 tests) 490ms
 ✓ packages/shell/src/__tests__/NavigationAndI18n.test.tsx (9 tests) 2406ms
 ✓ packages/mfe-dashboards/src/__tests__/DashboardsAndReports.test.tsx (8 tests) 2770ms

 Test Files  3 passed (3)
      Tests  24 passed (24)
```

### 2. Production Vite Build (`npm --prefix ui run build`)
```text
> hummingbird-ui@0.2.0 build
> tsc -b && vite build

vite v8.4.1 building client environment for production...
transforming...
✓ 1396 modules transformed.
rendering chunks...
computing gzip size...
...
✓ built in 8.04s
```

### 3. Playwright E2E Suite (`npx playwright test`)
```text
Running 36 tests using 2 workers
...
  ok 30 [chromium] › ..\e2e\navigation.spec.ts:31:3 › Navigation & Shell › navigates all sidebar links, highlights active route, omits Demos, and renders 1 visible logo (6.9s)
  ok 32 [chromium] › ..\e2e\service-health-u14.spec.ts:314:3 › Phase 35 Service Health, SLOs & Capacity (U14-01..U14-06) › U14-01..U14-06: renders all 5 tabs, honest SLO/capacity states, change correlation, and executive exports with zero fabricated SLA text (4.5s)
  ok 33 [chromium] › ..\e2e\service-health-u14.spec.ts:376:5 › Phase 35 Service Health, SLOs & Capacity (U14-01..U14-06) › WCAG 2.2 AA & screenshots (dark): #/slos (2.5s)
  ok 34 [chromium] › ..\e2e\service-health-u14.spec.ts:376:5 › Phase 35 Service Health, SLOs & Capacity (U14-01..U14-06) › WCAG 2.2 AA & screenshots (light): #/slos (2.5s)
  ok 36 [chromium] › ..\e2e\truth.spec.ts:239:3 › Phase U0 Truth Parity (U0-13) › hides sidebar badges when counts are 0 and renders ErrorPanel without Live chip on 500 (2.1s)
  ok 35 [chromium] › ..\e2e\truth.spec.ts:117:3 › Phase U0 Truth Parity (U0-13) › displays exact seeded counts across Home, Servers & Devices, Problems, Alert Rules, and Sidebar badges + dark/light screenshots (3.9s)

  36 passed (54.4s)
```

### 4. Backend Pytest & Ruff
- `$env:PYTHONPATH='api;.'; api\.venv\Scripts\python.exe -m pytest api/tests/test_service_health_u14.py api/tests/test_dashboards_u13.py tests/api/pytest/test_rbac_matrix_api.py -q`:
  - `api/tests/test_service_health_u14.py` + `api/tests/test_dashboards_u13.py`: **18 passed** (TestClient in-process).
  - `tests/api/pytest/test_rbac_matrix_api.py`: **44 failed** with `httpcore.ConnectError: [WinError 10061] No connection could be made because the target machine actively refused it` (`http://127.0.0.1:8000` live API server not running in this environment).
- `api\.venv\Scripts\ruff.exe check api/tests/test_service_health_u14.py api/tests/test_dashboards_u13.py tests/api/pytest/test_rbac_matrix_api.py`:
  - Zero errors in `test_service_health_u14.py` and `test_dashboards_u13.py`.
  - 2 pre-existing errors in `tests/api/pytest/test_rbac_matrix_api.py` (`I001` import sorting, `FURB192` `min()` over `sorted()`).

## Deviations from Plan

None — plan executed as written.

## Self-Check: PASSED

- `ui/packages/shell/src/router/AppRouter.tsx` — modified and committed (`2d05346`)
- `ui/packages/shell/src/layout/ReportViews.tsx` — modified and committed (`2d05346`)
- `ui/packages/shell/src/i18n/en.json` — modified and committed (`2d05346`)
- `e2e/service-health-u14.spec.ts` — created and committed (`2f40b8b`)
