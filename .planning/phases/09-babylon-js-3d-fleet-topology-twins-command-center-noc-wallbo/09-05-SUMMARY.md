---
phase: 09-babylon-js-3d-fleet-topology-twins-command-center-noc-wallbo
plan: 05
subsystem: ui-e2e
tags: [playwright, e2e, babylonjs, air-gap, vitest, vite, noc-wallboard]
requires:
  - phase: 09-04
    provides: Lazy #/overview Command Center route and NOC Wallboard HUD in AppShell
provides:
  - Air-gapped Playwright E2E verifier ui/e2e/verify_phase9_showcase.py for SAAS-03a..c
  - Verified production build with lazy @babylonjs/core chunks and zero regressions
affects: [SAAS-03a, SAAS-03b, SAAS-03c, verify_critical_flows]
tech-stack:
  added: []
  patterns:
    - Persistent Babylon.js Engine across React selection/theme updates with offscreen WebGL probing
    - Air-gapped vite preview Playwright E2E gate (woff2_200=6, external=0, errors=0)
key-files:
  created:
    - ui/e2e/verify_phase9_showcase.py
  modified:
    - ui/packages/mfe-overview/src/BabylonFleetTwin.tsx
    - ui/packages/mfe-topology/src/BabylonTopologyTwin.tsx
    - ui/packages/mfe-overview/src/OverviewView.test.tsx
    - ui/packages/mfe-topology/src/TopologyView.test.tsx
decisions:
  - Probe WebGL2/WebGL on an offscreen canvas and keep Babylon.js Engine alive in a ref across selection/theme changes to avoid SwiftShader context-loss crashes on teardown/re-init
metrics:
  completed: 2026-12-06
  status: complete
  commits: 2
  plan_head_before: e1b3675
  plan_head_after: 88f94b0
---

# Phase 09 Plan 05: Air-Gapped Showcase E2E & Regression Gate Summary

**Added `ui/e2e/verify_phase9_showcase.py` and verified `#/overview`, `#/topology` (2D default + 3D toggle), NOC Wallboard, Dark/Light themes, `1440x900` & `375x812`, `woff2_200=6`, `external=0`, and `errors=0` alongside `verify_critical_flows.py` and all 64 Vitest unit tests.**

## Performance

- **Commits:** 2 (`b4b4011`, `88f94b0`)
- **Files created/modified:** 5

## Accomplishments

1. Created `ui/e2e/verify_phase9_showcase.py` against `vite preview` (`127.0.0.1:4173`), verifying:
   - `#/overview` Command Center KPI strip (`Active Hosts`, `Ingestion Rate`, `Open Incidents`, `Noise Reduction`), Fleet Cluster Twin WebGL/2D fallback, and click-to-inspect `Drawer` open/close.
   - Charcoal Dark (`rgb(18, 20, 23)`) and Alabaster Light (`rgb(245, 246, 248)`) theme parity with zero horizontal overflow.
   - `#/topology` defaulting to `2D Cytoscape (Default)` (`aria-pressed="true"`), toggling cleanly to `3D Service Twin`, and returning to 2D.
   - NOC Wallboard mode hiding left rail and header chrome, rotating routes via `Next`, toggling `Pause`/`Resume`, and exiting cleanly on `Escape`.
   - Mobile `375x812` zero horizontal overflow on `#/overview` and `#/topology`.
   - Air-gap & error gate: `woff2_200=6`, `external=0`, `console_errors=0`, `page_errors=0`.
2. Verified `npm --prefix ui test` (12 files, 64 tests passed), `npm --prefix ui run lint` (`tsc --noEmit` exited 0), `npm --prefix ui run build` (lazy `@babylonjs/core` chunks emitted in `ui/dist/assets/`), `python ui/e2e/verify_phase9_showcase.py`, and `python ui/e2e/verify_critical_flows.py`.

## Task Commits

- `b4b4011`: `fix(ui): stabilize Babylon WebGL Engine lifecycle and lazy test timeouts`
- `88f94b0`: `test(e2e): add air-gapped Phase 9 showcase Playwright verifier`

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed Babylon.js `disableAttributeByIndex` WebGL teardown crash on selection/theme change**
- **Found during:** Task 2 (`verify_phase9_showcase.py` headless Chromium run)
- **Issue:** Clicking a 3D rack in `BabylonFleetTwin` triggered `selectedClusterId` change, which disposed and recreated `new Engine(canvas)` on the same `<canvas>` whose attributes had been locked by `hasWebGLContext(canvas)`. In headless Chromium SwiftShader, this threw `TypeError: Cannot set properties of undefined (setting 'active')` at `disableAttributeByIndex` and unmounted the React tree.
- **Fix:** Updated `hasWebGLContext()` in `BabylonFleetTwin.tsx` and `BabylonTopologyTwin.tsx` to probe an offscreen `document.createElement('canvas')`, stored `Engine` in `engineRef` so it persists across selection/theme updates and only disposes on unmount, and wrapped `stopRenderLoop()`/`dispose()` in `try/catch`.
- **Files modified:** `ui/packages/mfe-overview/src/BabylonFleetTwin.tsx`, `ui/packages/mfe-topology/src/BabylonTopologyTwin.tsx`
- **Commit:** `b4b4011`

**2. [Rule 1 - Bug] Increased `findBy*` timeout for cold `React.lazy` `@babylonjs/core` imports in Vitest**
- **Found during:** Task 2 (`npm --prefix ui test`)
- **Issue:** Parallel `vitest run` workers exceeded the default 1000ms `findByText`/`findByTestId` timeout on cold dynamic import of `BabylonFleetTwin` and `BabylonTopologyTwin`.
- **Fix:** Set `{ timeout: 5000 }` on those two lazy-mount queries in `OverviewView.test.tsx` and `TopologyView.test.tsx`.
- **Files modified:** `ui/packages/mfe-overview/src/OverviewView.test.tsx`, `ui/packages/mfe-topology/src/TopologyView.test.tsx`
- **Commit:** `b4b4011`

## Verification Results

- `npm --prefix ui test`: `Test Files  12 passed (12)`, `Tests  64 passed (64)`
- `npm --prefix ui run lint`: `tsc --noEmit` exited 0
- `npm --prefix ui run build`: `tsc -b && vite build` exited 0 (`dist/assets/scene-lSwZtSCX.js`, `dist/assets/BabylonTopologyTwin-ZQBUDsWz.js`, `dist/assets/index-CkGbjdno.js`)
- `python ui/e2e/verify_phase9_showcase.py`: `PASS 1..6 (woff2_200=6, external=0, errors=0)`
- `python ui/e2e/verify_critical_flows.py`: `PASS Journey 1..6`, `PASS Theme & Viewport Gate`, `PASS Air-Gap & Error Gate (woff2_200=6, external=0, errors=0)`

## Self-Check: PASSED
