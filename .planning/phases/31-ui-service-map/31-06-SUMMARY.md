---
phase: 31
plan: 06
subsystem: ui-topology
tags: [service-map, topology, cytoscape, drawer, cmdb, vitest, stylex, typescript]
requires:
  - 31-03 (2D TopologyGraph with icons, zoom/fit, legend, blast-radius, grouping)
  - 31-04 (Non-blocking TopologyDrawer with Sparkline, dependencies, blast radius)
  - 31-05 (CmdbDiffTab Inventory Check with CSV/JSON export and CMDB write-back modal)
provides:
  - Integrated Service Map MFE (TopologyView.tsx + topology.stylex.ts) wiring 2D/3D views, search/filters, grouping, problem overlay, TopologyDrawer, CmdbDiffTab, and U10-10 empty state
  - Expanded Vitest suite (TopologyView.test.tsx) covering U10-01..U10-10 and backward-compatible regression checks
affects:
  - ui/packages/mfe-topology/src/TopologyView.tsx
  - ui/packages/mfe-topology/src/topology.stylex.ts
  - ui/packages/mfe-topology/src/TopologyView.test.tsx
tech-stack:
  added: []
  patterns:
    - Normalized demo and live topology nodes via normalizeTopologyNode
    - Memoized client-side filtering (search, type, health, environment, tag) and cause-to-impact BFS path computation
    - RBAC-gated CMDB write-back callback (operator/admin) with topology reload
key-files:
  created: []
  modified:
    - ui/packages/mfe-topology/src/TopologyView.tsx
    - ui/packages/mfe-topology/src/topology.stylex.ts
    - ui/packages/mfe-topology/src/TopologyView.test.tsx
decisions:
  - "Used n.name ?? n.label when mapping local.affectedServices to BlastRadiusAffectedService so both normalized and raw TopologyNode fixtures satisfy TypeScript strictness."
  - "Scoped TopologyView.test.tsx assertions to within(dialog) / within(topology-3d-fallback) and used Dropdown combobox/listbox interactions matching @hummingbird/design-system Select."
metrics:
  duration: ~8m
  completed: 2026-12-07
status: complete
commits: 2
plan_head_before: 171f22c08b7db22291f689a5ed65fcb48f81683b
plan_head_after: 6e75c464acd33bf1caf20f3d0a1b3eb48abd52bc
---

# Phase 31 Plan 06: Service Map Integration & Verification Summary

**Integrated `TopologyGraph`, `TopologyDrawer`, `CmdbDiffTab`, lazy `BabylonTopologyTwin`, search/type/health/environment/tag filters, `Group by` (`None`, `Environment`, `Site`, `Service`), problem overlay (`"Show path from cause to impact"`), and `U10-10` empty state (`"No relationships discovered yet"` / `"Connect your CMDB"`) in `TopologyView.tsx` + `topology.stylex.ts`, and expanded `TopologyView.test.tsx` to 7 passing tests covering `U10-01`..`U10-10`.**

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Wire TopologyView.tsx and topology.stylex.ts for U10-01..U10-10 | `a8957dc` | `ui/packages/mfe-topology/src/TopologyView.tsx`, `ui/packages/mfe-topology/src/topology.stylex.ts` |
| 2 | Expand TopologyView.test.tsx to cover U10-01..U10-10 | `6e75c46` | `ui/packages/mfe-topology/src/TopologyView.test.tsx` |

## Deviations from Plan

- **[Rule 1 - Type Safety]** Mapped `local.affectedServices` with `name: n.name ?? n.label` in `TopologyView.tsx` to satisfy `BlastRadiusAffectedService.name: string` (`tsc --noEmit`).
- **[Rule 3 - Test Harness Compatibility]** Updated `mockCyInstance.edges` in `TopologyView.test.tsx` with `forEach: vi.fn()` to match `TopologyGraph.tsx:461`, and mocked `URL.createObjectURL` / `URL.revokeObjectURL` via `Object.defineProperty` instead of `vi.stubGlobal('URL', ...)` so Vite's internal `new URL(...)` calls remain intact.

## Verification & Exact Command Outputs

1. **Unit tests (`npm --prefix ui test -- packages/mfe-topology/src/TopologyView.test.tsx`):**
   ```text
    ✓ packages/mfe-topology/src/TopologyView.test.tsx (7 tests) 2010ms
      ✓ @hummingbird/mfe-topology (7)
        ✓ shows Skeleton while loading, fetches with Bearer auth, and calls cy.destroy() on unmount
        ✓ opens XSS-safe inspector drawer on node tap with Possible duplicate badge, neighbors, blast radius, and server link (U10-03, U10-04, U10-06)
        ✓ switches to Inventory check tab, renders plain headings, exports CSV/JSON, and opens Create CMDB record modal (U10-07)
        ✓ defaults to 2D Map without mounting 3D Service Twin (U10-09)
        ✓ toggles to 3D Service Twin with WebGL 2D fallback and shares selection across modes (U10-09)
        ✓ supports plain layout names, search/health/type filters, Group by selector, and problem path toggle (U10-02, U10-05, U10-08)
        ✓ renders U10-10 empty state with Connect your CMDB action when no relationships are discovered

   Test Files  1 passed (1)
        Tests  7 passed (7)
   ```
   Exit code: `0`

2. **TypeScript lint (`npm --prefix ui run lint`):**
   ```text
   > hummingbird-ui@0.2.0 lint
   > tsc --noEmit
   ```
   Exit code: `0`

3. **Production build (`npm --prefix ui run build`):**
   ```text
   > hummingbird-ui@0.2.0 build
   > tsc -b && vite build

   vite v8.4.1 building client environment for production...
   transforming...
   ✓ 1359 modules transformed.
   ✓ built in 9.04s
   ```
   Exit code: `0`

## Self-Check: PASSED

- `ui/packages/mfe-topology/src/TopologyView.tsx` — FOUND, committed at `a8957dc`
- `ui/packages/mfe-topology/src/topology.stylex.ts` — FOUND, committed at `a8957dc`
- `ui/packages/mfe-topology/src/TopologyView.test.tsx` — FOUND, committed at `6e75c46`
- `git merge-base --is-ancestor 6e75c46 HEAD` — PASSED (commits on `main`)
