---
phase: 31
plan: 07
subsystem: e2e-topology
tags: [playwright, e2e, service-map, topology, cmdb, air-gap, verification]
requires:
  - 31-06 (Integrated TopologyView.tsx + TopologyView.test.tsx)
provides:
  - Playwright E2E suite e2e/service-map-u10.spec.ts covering U10-01..U10-10 in dark and light themes with zero external requests and zero console/page errors
  - Verified Phase 31 end-to-end gate across backend pytest/ruff, frontend lint/vitest/build, and Playwright regressions
affects:
  - e2e/service-map-u10.spec.ts
tech-stack:
  added: []
  patterns:
    - Air-gap E2E request guard (assertLocalUrl) + pageerror/console.error assertions
    - Deterministic single-node Cytoscape tap via search isolation and Fit before restoring full graph
key-files:
  created:
    - e2e/service-map-u10.spec.ts
  modified: []
decisions:
  - "Moved Open server page assertion before 3D Service Twin toggle in e2e/service-map-u10.spec.ts because clicking outside the non-blocking Drawer closes it; 3D Service Twin toggle is verified immediately after returning to #/service-map."
  - "Isolated checkout-host-01 via search + Fit before clicking the Cytoscape canvas center so node selection is deterministic in headless/standard Chromium."
metrics:
  duration: ~9m
  completed: 2026-12-07
status: complete
commits: 1
plan_head_before: 6e75c464acd33bf1caf20f3d0a1b3eb48abd52bc
plan_head_after: e33d5e61b01f00605dfd033d332ac2270401aee5
---

# Phase 31 Plan 07: Service Map Playwright E2E & Full Verification Gate Summary

**Added `e2e/service-map-u10.spec.ts` verifying all `U10-01`..`U10-10` Service Map requirements in dark and light themes with zero external requests and zero console/page errors, and passed the full backend, frontend, and 29-test Playwright regression gate.**

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Write `e2e/service-map-u10.spec.ts` covering `U10-01`..`U10-10` and dark/light screenshots | `e33d5e6` | `e2e/service-map-u10.spec.ts` |
| 2 | Run full Phase 31 verification gate (backend, frontend, E2E regressions) | — | Verification only |

## Deviations from Plan

None — plan executed as written.

## Verification & Exact Command Outputs

1. **Backend pytest (`api\.venv\Scripts\python.exe -m pytest api\tests\test_topology.py api\tests\test_alerts.py -v`):**
   ```text
   40 passed, 7 warnings in 5.26s
   PYTEST_EXIT=0
   ```

2. **Backend ruff (`api\.venv\Scripts\ruff.exe check api\app\routers\topology.py connectors\servicenow\client.py api\tests\test_topology.py`):**
   ```text
   All checks passed!
   RUFF_EXIT=0
   ```

3. **Frontend lint (`npm --prefix ui run lint`):**
   ```text
   > hummingbird-ui@0.2.0 lint
   > tsc --noEmit
   LINT_EXIT=0
   ```

4. **Frontend unit tests (`npm --prefix ui test -- packages/mfe-topology/src/TopologyView.test.tsx`):**
   ```text
    ✓ packages/mfe-topology/src/TopologyView.test.tsx (7 tests) 1495ms
    Test Files  1 passed (1)
         Tests  7 passed (7)
   TEST_EXIT=0
   ```

5. **Frontend production build (`npm --prefix ui run build`):**
   ```text
   > hummingbird-ui@0.2.0 build
   > tsc -b && vite build

   vite v8.4.1 building client environment for production...
   ✓ 1359 modules transformed.
   ✓ built in 8.48s
   BUILD_EXIT=0
   ```

6. **Playwright E2E regression suite (`Push-Location ui ; $env:NODE_PATH = (Resolve-Path node_modules).Path ; npx playwright test ../e2e/service-map-u10.spec.ts ../e2e/truth.spec.ts ../e2e/navigation.spec.ts ../e2e/a11y.spec.ts --reporter=list ; Pop-Location`):**
   ```text
   Running 29 tests using 2 workers
     23 passed (e2e/a11y.spec.ts)
      2 passed (e2e/navigation.spec.ts)
      2 passed (e2e/service-map-u10.spec.ts)
      2 passed (e2e/truth.spec.ts)

   29 passed (48.6s)
   PW_EXIT=0
   ```

## Self-Check: PASSED

- `e2e/service-map-u10.spec.ts` — FOUND, committed at `e33d5e6`
- `ai-workspace/screenshots/u10/service-map-dark.png` — FOUND
- `ai-workspace/screenshots/u10/service-map-light.png` — FOUND
- `git merge-base --is-ancestor e33d5e6 HEAD` — PASSED (`ANCESTOR_EXIT=0`)
