---
phase: 10-connections-data-sources-hub
plan: "10-02"
subsystem: ui
tags: [react, redux-toolkit, stylex, vitest, connections, telemetry, validation]

requires:
  - phase: 07-charcoal-saas-design-system-shell-auth
    provides: "@hummingbird/design-system primitives and @hummingbird/shell rootReducer/apiFetch/AppRouter"
  - phase: 08-backend-connections-api
    provides: "/api/v1/connections/* SSRF/secret_ref/enrollment contracts and /api/v1/telemetry/* mapping profiles"
provides:
  - "@hummingbird/mfe-connections workspace package lazily mounted at #/connections"
  - "FastAPI Pydantic 422 detail array formatting in @hummingbird/shell apiFetch"
  - "27 typed API wrappers in connectionsApi.ts for /api/v1/connections/*, /api/v1/telemetry/*, and /api/v1/overview"
  - "connectionsSlice injected into rootReducer with requestEpoch and resetConnectionsState"
  - "Client-side validateSecretRef, validateEndpointUrl, previewMappingRulesLocally, and Pitch Demo fixtures"
affects: [10-03, 10-04, 10-05]

actuals:
  tokens: 16822
  tasks: 2
  commits: 3
plan_head_before: d6fba8ed5a951b448877bdf3dc223cefd183bca3
plan_head_after: b3396030bc3784e57f4bc8e64833458dbc41d134

tech-stack:
  added: []
  patterns:
    - "combineSlices lazy injection with requestEpoch concurrency guard and resetConnectionsState"
    - "Longhand-only StyleX rules using design-system tokens"
    - "Client-side parity validation for Vault KV v2 / env:HUMMINGBIRD_* pointers and SSRF URLs"

key-files:
  created:
    - ui/packages/mfe-connections/package.json
    - ui/packages/mfe-connections/src/index.ts
    - ui/packages/mfe-connections/src/ConnectionsHubView.tsx
    - ui/packages/mfe-connections/src/connectionsApi.ts
    - ui/packages/mfe-connections/src/connectionsSlice.ts
    - ui/packages/mfe-connections/src/validation.ts
    - ui/packages/mfe-connections/src/demoFixtures.ts
    - ui/packages/mfe-connections/src/validation.test.ts
  modified:
    - ui/vite.config.ts
    - ui/tsconfig.base.json
    - ui/packages/shell/src/api/client.ts
    - ui/packages/shell/src/store/uiShellSlice.ts
    - ui/packages/shell/src/router/AppRouter.tsx
    - ui/packages/shell/src/AppShell.test.tsx

key-decisions:
  - "Omitted ephemeral plaintext hb_enroll_* token fields from connectionsSlice state per D-11"
  - "Normalized npm --prefix ui exec vitest run to run from ui/ working directory so vite.config.ts StyleX plugin compiles tokens.stylex.ts"

patterns-established:
  - "Pydantic 422 detail array formatting in apiFetch prevents [object Object] errors"
  - "resetConnectionsState bumps requestEpoch and clears demo state on demo-to-live transitions"

requirements-completed: [SAAS-04a, AGT-19]

coverage:
  - id: D1
    description: "#/connections lazily mounts @hummingbird/mfe-connections via AppRouter and routeFromHash"
    requirement: SAAS-04a
    verification:
      - kind: unit
        ref: "ui/packages/shell/src/AppShell.test.tsx#navigates lazily to Host Inventory, Log Explorer (XSS-safe), Alert Rules, and Incidents"
        status: pass
    human_judgment: false
  - id: D2
    description: "apiFetch formats FastAPI 422 detail arrays into readable loc: msg strings"
    requirement: SAAS-04a
    verification:
      - kind: unit
        ref: "ui/packages/shell/src/AppShell.test.tsx#formats FastAPI 422 detail arrays in apiFetch without [object Object]"
        status: pass
    human_judgment: false
  - id: D3
    description: "validateSecretRef, validateEndpointUrl, previewMappingRulesLocally, demoFixtures, and connectionsSlice pass unit tests"
    requirement: AGT-19
    verification:
      - kind: unit
        ref: "ui/packages/mfe-connections/src/validation.test.ts"
        status: pass
    human_judgment: false

duration: 4min
completed: 2026-12-06
status: complete
---

# Phase 10 Plan 02: @hummingbird/mfe-connections Tracer, API Client, Slice, Validation & Demo Fixtures Summary

**Scaffolded `@hummingbird/mfe-connections` lazily at `#/connections`, added FastAPI `422` `detail` array formatting to `apiFetch`, and shipped typed API wrappers, Redux slice with `requestEpoch`/`resetConnectionsState`, client-side `secret_ref`/SSRF validation, and MNC Pitch Demo fixtures.**

## Performance

- **Duration:** 4 min
- **Started:** 2026-12-06T01:03:50Z
- **Completed:** 2026-12-06T01:07:40Z
- **Tasks:** 2
- **Files modified:** 14

## Accomplishments
- Wired `#/connections` end-to-end tracer: `@hummingbird/mfe-connections` workspace manifest, `vite.config.ts` & `tsconfig.base.json` aliases, `uiShellSlice` `MfeRoute` + `routeFromHash`, `AppRouter` lazy route, and `ConnectionsHubView` tracer with 5 tabs, Demo banner, and `ToastRegion`.
- Updated `apiFetch` in `ui/packages/shell/src/api/client.ts` to format FastAPI Pydantic `422` `detail` arrays as `loc: msg; ...` instead of `[object Object]`.
- Implemented `connectionsApi.ts` (27 typed `apiFetch` wrappers), `connectionsSlice.ts` (`combineSlices` injection, `requestEpoch`, `resetConnectionsState`, zero plaintext enrollment token fields), `validation.ts` (`validateSecretRef`, `validateEndpointUrl`, `previewMappingRulesLocally`), and `demoFixtures.ts` (5 built-in presets + `custom_json` payloads).
- Verified `npm --prefix ui run lint` (`tsc --noEmit`) exits `0` and Vitest passes `8/8` tests in `AppShell.test.tsx` plus `7/7` tests in `validation.test.ts` (`15/15` total).

## Task Commits

Each task was committed atomically:

1. **Task 1: End-to-end "#/connections" tracer** - `5b076a2` (feat)
2. **Task 2 (RED): Failing unit tests for validation, demo fixtures, and connectionsSlice** - `e93f7be` (test)
3. **Task 2 (GREEN): Implement connectionsApi, connectionsSlice, validation, and demoFixtures** - `b339603` (feat)

## Files Created/Modified
- `ui/packages/mfe-connections/package.json` - Workspace manifest with zero new external dependencies
- `ui/packages/mfe-connections/src/index.ts` - Barrel exports for view, slice, API, validation, and demo fixtures
- `ui/packages/mfe-connections/src/ConnectionsHubView.tsx` - Wave 1 tracer hub shell with 5 tabs, Demo banner, and ToastRegion
- `ui/packages/mfe-connections/src/connectionsApi.ts` - 27 typed `apiFetch` wrappers with `AbortSignal` and `encodeURIComponent`
- `ui/packages/mfe-connections/src/connectionsSlice.ts` - RTK slice injected into `rootReducer` with `requestEpoch` and `resetConnectionsState`
- `ui/packages/mfe-connections/src/validation.ts` - `validateSecretRef`, `detectSecretRefMode`, `validateEndpointUrl`, `previewMappingRulesLocally`
- `ui/packages/mfe-connections/src/demoFixtures.ts` - `createDemoConnectionsDataset`, `SAMPLE_PAYLOADS_BY_PROFILE`, `getSamplePayloadForProfile`
- `ui/packages/mfe-connections/src/validation.test.ts` - 7 Vitest unit tests covering validation parity, budget warnings, demo fixtures, and slice reset/epoch
- `ui/vite.config.ts` - Added `@hummingbird/mfe-connections` alias
- `ui/tsconfig.base.json` - Added `@hummingbird/mfe-connections` TS path
- `ui/packages/shell/src/api/client.ts` - Formatted FastAPI `422` `detail` arrays
- `ui/packages/shell/src/store/uiShellSlice.ts` - Added `'connections'` to `MfeRoute` and `routeFromHash`
- `ui/packages/shell/src/router/AppRouter.tsx` - Lazy-loaded `ConnectionsHubView` on `/connections`
- `ui/packages/shell/src/AppShell.test.tsx` - Added `#/connections` navigation test and `422` `apiFetch` formatting test

## Decisions Made
- Kept `10-01-PLAN.md` and `ROADMAP.md` untouched per sequential execution instructions (`ROADMAP.md` uses a summary-only format).
- Invoked Vitest from `ui/` (`Push-Location ui; npm exec vitest run ...`) so `ui/vite.config.ts` and its StyleX Vite plugin transform `tokens.stylex.ts`.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
- Running `npm --prefix ui exec vitest run ...` from the repo root resolved `vitest` without `ui/vite.config.ts`, causing `stylex.defineVars` runtime error on `tokens.stylex.ts`. Running `npm exec vitest run` from `ui/` resolved `ui/vite.config.ts` and passed all 15 tests.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- Wave 1 foundation (`@hummingbird/mfe-connections`, API client, slice, validation, demo fixtures) is ready for Waves 2 & 3 (`10-03`, `10-04`, `10-05`).

## Self-Check: PASSED

- All 14 created/modified files verified present on disk.
- All 3 commits (`5b076a2`, `e93f7be`, `b339603`) verified in `git log`.
- `npm --prefix ui run lint` exited `0`; `vitest run packages/shell/src/AppShell.test.tsx packages/mfe-connections/src/validation.test.ts` passed `15/15` tests.

---
*Phase: 10-connections-data-sources-hub*
*Completed: 2026-12-06*
