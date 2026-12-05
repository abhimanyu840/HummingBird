---
phase: 04-unified-topology-alert-correlation-servicenow-cmdb
plan: 04
subsystem: ui
tags: [cytoscape, react, redux-toolkit, stylex, topology, cmdb]
requires:
  - phase: 03-mvp-host-collection-agentless-collectors-alerting
    provides: "@hummingbird/design-system StyleX tokens/primitives and @hummingbird/shell combineSlices + AppRouter"
provides:
  - "@hummingbird/mfe-topology interactive Cytoscape.js 3.35.0 topology graph, XSS-safe inspector drawer, and CMDB Accuracy Diff tab"
  - "#/topology lazy-loaded route and Topology nav button in @hummingbird/shell"
affects: [ui, mfe-topology, shell]
tech-stack:
  added: [cytoscape@3.35.0]
  patterns: [Cytoscape.js cose/breadthfirst layout with cy.destroy() cleanup, StyleX Dark/Light theme sync, Redux Toolkit combineSlices lazy injection]
key-files:
  created:
    - ui/packages/mfe-topology/package.json
    - ui/packages/mfe-topology/src/index.ts
    - ui/packages/mfe-topology/src/topologyApi.ts
    - ui/packages/mfe-topology/src/topologySlice.ts
    - ui/packages/mfe-topology/src/topology.stylex.ts
    - ui/packages/mfe-topology/src/TopologyGraph.tsx
    - ui/packages/mfe-topology/src/CmdbDiffTab.tsx
    - ui/packages/mfe-topology/src/TopologyView.tsx
    - ui/packages/mfe-topology/src/TopologyView.test.tsx
  modified:
    - ui/package.json
    - ui/package-lock.json
    - ui/vite.config.ts
    - ui/tsconfig.base.json
    - ui/packages/shell/src/store/uiShellSlice.ts
    - ui/packages/shell/src/router/AppRouter.tsx
    - ui/packages/shell/src/layout/AppShell.tsx
    - ui/packages/shell/src/AppShell.test.tsx
decisions:
  - "Installed cytoscape@3.35.0 with bundled index.d.ts and excluded deprecated @types/cytoscape."
  - "Rendered Cytoscape node/edge labels as plain text (data(label)) and inspector fields as React JSX to prevent stored XSS."
metrics:
  tasks: 3
  commits: 3
  completed_date: 2026-12-05
status: complete
---

# Phase 4 Plan 4: `@hummingbird/mfe-topology` & `#/topology` Route Summary

**Interactive Cytoscape.js 3.35.0 topology map, XSS-safe node/edge inspector drawer with host drilldown, and CMDB Accuracy Diff tab registered at `#/topology` in `@hummingbird/shell`.**

## Tasks Completed

1. **Task 1 (Approved):** Installed `cytoscape@3.35.0` in `ui/` without deprecated `@types/cytoscape`.
2. **Task 2 (`5bed673`):** Created `ui/packages/mfe-topology/` (`topologyApi.ts`, `topologySlice.ts`, `topology.stylex.ts`, `TopologyGraph.tsx`, `CmdbDiffTab.tsx`, `TopologyView.tsx`, `TopologyView.test.tsx`) with `cose`/`breadthfirst` layout toggle, Dark/Light StyleX theme sync, `cy.destroy()` cleanup, Bearer-authenticated fetches, and 3 passing Vitest tests.
3. **Task 3 (`17834a6`):** Registered `@hummingbird/mfe-topology` in `ui/vite.config.ts`, `ui/tsconfig.base.json`, `uiShellSlice.ts`, `AppRouter.tsx`, `AppShell.tsx`, and `AppShell.test.tsx` at `#/topology`.

## Verification

Ran in `ui/` after final edits:
- `npm run lint` (`tsc --noEmit`): exited 0
- `npm test` (`vitest run`): 2 test files passed, 6 tests passed (`TopologyView.test.tsx` 3/3, `AppShell.test.tsx` 3/3)
- `npm run build` (`tsc -b && vite build`): exited 0, 668 modules transformed, built in 1.42s

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Added `@hummingbird/mfe-topology` path mapping to `ui/tsconfig.base.json` and removed unsupported `label` prop on `ChartSkeleton`**
- **Found during:** Task 3 (`npm run lint`)
- **Issue:** `tsc --noEmit` reported `TS2307` for `@hummingbird/mfe-topology` because `ui/tsconfig.base.json` lacked the new workspace path alias, and `ChartSkeleton` does not accept a `label` prop.
- **Fix:** Added `"@hummingbird/mfe-topology": ["packages/mfe-topology/src/index.ts"]` to `ui/tsconfig.base.json` and changed `<ChartSkeleton label="..." />` to `<ChartSkeleton />` in `TopologyView.tsx` and `AppRouter.tsx`.
- **Files modified:** `ui/tsconfig.base.json`, `ui/packages/mfe-topology/src/TopologyView.tsx`, `ui/packages/shell/src/router/AppRouter.tsx`
- **Commit:** `17834a6`, `524fa7f`

## Self-Check: PASSED

- Created files exist in `ui/packages/mfe-topology/`
- Commits `5bed673`, `17834a6`, and `524fa7f` exist on `main`
- `npm run lint`, `npm test`, and `npm run build` all exited 0
