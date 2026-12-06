---
phase: 25-ui-home
plan: 01
subsystem: ui
tags: [react, redux, typescript, i18n, home, mfe-overview, shell]
requires: []
provides:
  - "Home (U4) i18n copy in ui/packages/shell/src/i18n/en.json"
  - "Per-tenant homeSections and configurable wallboardRoutes state in uiShellSlice"
  - "Typed Home secondary API helpers and deterministic attention ranking in homeApi.ts"
  - "Removal of BabylonFleetTwin and synthetic deriveFleetClusters from mfe-overview"
affects: [ui/packages/shell, ui/packages/mfe-overview]
tech-stack:
  added: []
  patterns:
    - "Per-tenant localStorage persistence for Home section visibility (hummingbird.homeSections.<tenantId>)"
    - "Promise.allSettled aggregation with graceful 403 handling in homeApi.ts"
key-files:
  created:
    - ui/packages/mfe-overview/src/homeApi.ts
  modified:
    - ui/packages/shell/src/i18n/en.json
    - ui/packages/shell/src/store/uiShellSlice.ts
    - ui/packages/shell/src/index.ts
    - ui/packages/mfe-overview/src/overviewFixtures.ts
    - ui/packages/mfe-overview/src/index.ts
    - ui/packages/mfe-overview/package.json
    - ui/packages/mfe-overview/src/OverviewView.tsx
  deleted:
    - ui/packages/mfe-overview/src/BabylonFleetTwin.tsx
decisions:
  - "Removed BabylonFleetTwin and deriveFleetClusters references from OverviewView.tsx in Wave 1 (Rule 3) so tsc --noEmit passes cleanly after deleting BabylonFleetTwin.tsx."
  - "Retained @babylonjs/core in root ui/package.json for Phase U10 Service Map 3D view while removing it from ui/packages/mfe-overview/package.json."
metrics:
  tasks: 3
  completed: "2026-12-06"
status: complete
---

# Phase 25 Plan 01: Home Foundation, Secondary APIs & 3D Twin Cleanup Summary

Established the Wave 1 foundation for Phase 25 (U4: Home): centralized `home.*` i18n copy, per-tenant `homeSections` and `wallboardRoutes` Redux state in `@hummingbird/shell`, typed secondary data fetchers and deterministic ranking in `homeApi.ts`, and complete removal of `BabylonFleetTwin` and `deriveFleetClusters` from `@hummingbird/mfe-overview`.

## Tasks Completed

1. **Task 1: Add Home U4 i18n copy and personalization/wallboard state to shell**
   - Added top-level `"home"` dictionary in `ui/packages/shell/src/i18n/en.json` covering `customizeLabel`, `resetLayout`, `sections`, `healthStrip`, `needsAttention`, `recentChanges`, `dataFreshness`, `fleetSummary`, `checklist`, `emptyWorkspace`, and `wallboard`.
   - Added `HomeSectionId`, `HomeSectionsConfig`, `DEFAULT_HOME_SECTIONS`, `WALLBOARD_ROUTE_OPTIONS`, `WallboardRoute`, `homeSections` (persisted per-tenant under `hummingbird.homeSections.<tenantId>` and reloaded on `setActiveTenantId`), `wallboardRoutes` (persisted under `hummingbird.wallboardRoutes`), `toggleHomeSection`, `resetHomeSections`, and `toggleWallboardRoute` (preventing removal of the last remaining route) in `ui/packages/shell/src/store/uiShellSlice.ts`.
   - Re-exported all new symbols and types from `ui/packages/shell/src/index.ts`.

2. **Task 2: Create typed Home secondary API helpers and ranking logic**
   - Created `ui/packages/mfe-overview/src/homeApi.ts` with `rankAttentionItems` (priority-scored sorting capped at 10 items), `fetchAttentionFeed` (`Promise.allSettled` across `/api/v1/incidents?status_filter=open`, `/api/v1/hosts?window=1h`, `/api/v1/auth/tokens`), `fetchRecentChanges` (`/api/v1/audit-logs?limit=15&offset=0` with `403` mapped to `{ status: 'forbidden', items: [] }`), and `acknowledgeIncident`.

3. **Task 3: Remove BabylonFleetTwin and synthetic deriveFleetClusters from mfe-overview**
   - Deleted `ui/packages/mfe-overview/src/BabylonFleetTwin.tsx`.
   - Removed `@babylonjs/core` from `ui/packages/mfe-overview/package.json` while keeping `@babylonjs/core` in root `ui/package.json`.
   - Removed `FleetClusterNode`, `DEMO_FLEET_CLUSTERS`, `CLUSTER_TEMPLATES`, and `deriveFleetClusters` from `ui/packages/mfe-overview/src/overviewFixtures.ts`, and added `DEMO_HOSTS_SUMMARY`, `DEMO_ATTENTION_ITEMS`, and `DEMO_RECENT_CHANGES` for `dataMode === 'demo'`.
   - Removed `FleetClusterNode` re-export from `ui/packages/mfe-overview/src/index.ts`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Removed BabylonFleetTwin and deriveFleetClusters references from OverviewView.tsx**
- **Found during:** Task 3 verification
- **Issue:** `ui/packages/mfe-overview/src/OverviewView.tsx` imported `BabylonFleetTwin`, `deriveFleetClusters`, and `FleetClusterNode`, causing `npm run lint` (`tsc --noEmit`) to fail after deleting `BabylonFleetTwin.tsx` and removing `deriveFleetClusters`.
- **Fix:** Removed the `BabylonFleetTwin` lazy import, `deriveFleetClusters`/`FleetClusterNode` imports, `selectedCluster` state, the `Fleet Cluster Twin` card, and the `selectedCluster` drawer from `ui/packages/mfe-overview/src/OverviewView.tsx`.
- **Files modified:** `ui/packages/mfe-overview/src/OverviewView.tsx`

## Verification Results

- `Push-Location ui; npm run lint; npx vitest run packages/shell/src/__tests__/i18n.test.ts packages/shell/src/AppShell.test.tsx; Pop-Location`
  - `npm run lint` (`tsc --noEmit`): **PASSED** (exit code 0)
  - `packages/shell/src/__tests__/i18n.test.ts`: **8 passed** (31ms)
  - `packages/shell/src/AppShell.test.tsx`: **14 passed** (5885ms)
  - Total: **2 test files passed, 22 tests passed**
- Reference & dependency checks:
  - `BabylonFleetTwin|deriveFleetClusters` in `ui/packages/mfe-overview/src`: **0 matches**
  - `babylonjs` in `ui/packages/mfe-overview/package.json`: **0 matches**
  - `@babylonjs/core` in `ui/package.json`: **1 match** (retained for U10)

## Self-Check: PASSED
