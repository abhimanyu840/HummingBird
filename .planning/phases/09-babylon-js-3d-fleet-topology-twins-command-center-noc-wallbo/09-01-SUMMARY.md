---
phase: 09-babylon-js-3d-fleet-topology-twins-command-center-noc-wallbo
plan: 01
subsystem: ui
tags: [babylonjs, react, redux-toolkit, typescript, vite, shell, overview]
status: complete

requires:
  - phase: 10-connections-data-sources-hub
    provides: initial fetchOverview and OverviewResponse consumer in mfe-connections
provides:
  - "@babylonjs/core@9.38.1 dependency in ui/"
  - "@hummingbird/mfe-overview TypeScript and Vite alias configuration"
  - "Canonical OverviewResponse, subsystem health types, and fetchOverview in @hummingbird/shell"
  - "'overview' route and NOC Wallboard state/reducers in uiShellSlice"
affects: [09-02, 09-03]

tech-stack:
  added: ["@babylonjs/core@9.38.1"]
  patterns:
    - "Shared API contract promoted to @hummingbird/shell and re-exported by downstream MFEs"
    - "Wallboard mode state centralized in uiShellSlice with auto-reset of wallboardPaused on exit"

key-files:
  created:
    - ui/packages/shell/src/api/overviewApi.ts
  modified:
    - ui/package.json
    - ui/package-lock.json
    - ui/tsconfig.base.json
    - ui/vite.config.ts
    - ui/packages/shell/src/index.ts
    - ui/packages/shell/src/store/uiShellSlice.ts
    - ui/packages/mfe-connections/src/connectionsApi.ts

key-decisions:
  - "Pinned @babylonjs/core to exact 9.38.1 per D-01 and kept it out of eager shell/design-system imports"
  - "Moved full OverviewResponse (including data_sources, connectors, ai_engine) to @hummingbird/shell and re-exported from @hummingbird/mfe-connections"

patterns-established:
  - "Overview API contract: import OverviewResponse and fetchOverview from @hummingbird/shell"
  - "Wallboard Redux state: wallboardActive, wallboardPaused, wallboardIntervalSec (15 | 30 | 60)"

requirements-completed: [SAAS-03a, SAAS-03c]

duration: 4min
completed: 2026-12-06
commits: 3
plan_head_before: 35b9fcfd9db31735848a52ab47566dd670b3fa7f
plan_head_after: 6f91e62
---

# Phase 09 Plan 01: Foundation — Babylon.js Dependency, Overview API Contract & Wallboard State Summary

**Installed `@babylonjs/core@9.38.1`, registered `@hummingbird/mfe-overview` TypeScript/Vite aliases, promoted the canonical `OverviewResponse` contract to `@hummingbird/shell`, and extended `uiShellSlice` with the `'overview'` route and NOC Wallboard state.**

## Performance

- **Duration:** ~4 min
- **Completed:** 2026-12-06
- **Tasks:** 3 / 3
- **Files modified:** 8 (1 created, 7 modified)

## Accomplishments

1. **Task 1 (`d795a86`):** Installed `@babylonjs/core@9.38.1` (`--save-exact`) in `ui/package.json` / `ui/package-lock.json` and registered `@hummingbird/mfe-overview` in `ui/tsconfig.base.json` (`paths`) and `ui/vite.config.ts` (`aliases`).
2. **Task 2 (`49c4ede`):** Created `ui/packages/shell/src/api/overviewApi.ts` matching `api/app/routers/overview.py` (`OverviewResponse`, `SubsystemStatus`, `DataSourceHealthItem`, `ConnectorHealthItem`, `AiEngineHealth`, `AgentFootprintSummary`, `fetchOverview`), exported them from `ui/packages/shell/src/index.ts`, and updated `ui/packages/mfe-connections/src/connectionsApi.ts` to re-export from `@hummingbird/shell`.
3. **Task 3 (`6f91e62`):** Extended `ui/packages/shell/src/store/uiShellSlice.ts` (`MfeRoute` + `routeFromHash` for `'overview'`, `WallboardIntervalSec = 15 | 30 | 60`, `wallboardActive`, `wallboardPaused`, `wallboardIntervalSec`, `setWallboardActive`, `toggleWallboardActive`, `setWallboardPaused`, `setWallboardIntervalSec`) and exported them from `ui/packages/shell/src/index.ts`.

## Task Commits

1. **Task 1: Install @babylonjs/core@9.38.1 and register @hummingbird/mfe-overview aliases** — `d795a86`
2. **Task 2: Promote canonical OverviewResponse and fetchOverview to @hummingbird/shell** — `49c4ede`
3. **Task 3: Extend uiShellSlice with 'overview' route and NOC Wallboard state** — `6f91e62`

## Verification

- `node -e "const p=require('./ui/package.json'); ..."` — exited 0 (`verified: 9.38.1 [ 'packages/mfe-overview/src/index.ts' ]`)
- `npm --prefix ui run lint` (`tsc --noEmit`) — exited 0
- `npm --prefix ui test -- --run packages/shell packages/mfe-connections` — exited 0 (4 test files, 26 tests passed: `validation.test.ts` 7/7, `SignInModal.test.tsx` 4/4, `ConnectionsHub.test.tsx` 7/7, `AppShell.test.tsx` 8/8)

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None.

## Self-Check: PASSED

- `ui/packages/shell/src/api/overviewApi.ts` exists
- Commits `d795a86`, `49c4ede`, `6f91e62` exist in `git log`
