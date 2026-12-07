---
phase: 31
plan: 03
subsystem: ui-topology
tags: [service-map, cytoscape, svg-icons, bfs, blast-radius, grouping, typescript]
requires:
  - 31-01
  - 31-02
provides:
  - Offline SVG data-URI entity icons (server, database, service, switch, container) in topologyIcons.ts
  - Pure BFS blast-radius, cause-to-impact shortest-path, importance sizing, and collapsible grouping helpers in topologyGraphUtils.ts
  - Upgraded 2D Cytoscape Service Map in TopologyGraph.tsx with zoom/fit controls, legend, label collision handling, and reduced-motion layouts
affects:
  - ui/packages/mfe-topology/src/topologyIcons.ts
  - ui/packages/mfe-topology/src/topologyGraphUtils.ts
  - ui/packages/mfe-topology/src/TopologyGraph.tsx
tech-stack:
  added: []
  patterns:
    - Static encoded SVG data URIs cached per (category, theme) with zero user-string interpolation (T-31-06)
    - Pure graph/grouping/BFS functions in topologyGraphUtils.ts decoupled from Cytoscape DOM
    - Optional TopologyGraphProps extensions preserving backward compatibility with TopologyView.tsx
decisions:
  - "Guarded Cytoscape zoom/fit/batch/nodes/edges/elements calls with typeof checks so existing unit-test mocks without full Cytoscape API continue to pass."
  - "Used cy.zoom(nextZoom) numeric overload to satisfy Cytoscape TypeScript ZoomOptionsRendered signature."
metrics:
  duration: ~4m
  completed: 2026-12-07
status: complete
commits: 2
plan_head_before: ba4f76e
plan_head_after: 171f22c
---

# Phase 31 Plan 03: 2D Cytoscape Service Map, Icons & Grouping Utilities Summary

**Upgraded the 2D Cytoscape Service Map (`TopologyGraph.tsx`) with offline SVG entity-type icons (`topologyIcons.ts`), pure BFS/grouping/sizing utilities (`topologyGraphUtils.ts`), label collision handling, health coloring, blast-radius dimming, cause-to-impact problem path highlighting, collapsible groups, zoom/fit controls, compact legend, and `animate: false` reduced-motion layouts.**

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Create offline SVG entity type icons and pure graph/grouping/BFS utilities | `a5fb145` | `ui/packages/mfe-topology/src/topologyIcons.ts`, `ui/packages/mfe-topology/src/topologyGraphUtils.ts` |
| 2 | Upgrade TopologyGraph.tsx with collision-safe labels, health colors, legend, and zoom/fit controls | `171f22c` | `ui/packages/mfe-topology/src/TopologyGraph.tsx` |

## Verification & Exact Command Outputs

1. **TypeScript lint (`npm --prefix ui run lint`):**
   ```text
   > hummingbird-ui@0.2.0 lint
   > tsc --noEmit

   LINT_EXIT=0
   ```
   Exit code: `0`

2. **External URL check (`Select-String` across all 3 files):**
   Only `http://www.w3.org/2000/svg` XML namespaces in static SVG templates (`topologyIcons.ts:64,66,68,70,73`); zero external image, font, or CDN URLs.

## Deviations from Plan

None - plan executed as written.

## Self-Check: PASSED

- `ui/packages/mfe-topology/src/topologyIcons.ts` — FOUND, committed at `a5fb145`
- `ui/packages/mfe-topology/src/topologyGraphUtils.ts` — FOUND, committed at `a5fb145`
- `ui/packages/mfe-topology/src/TopologyGraph.tsx` — FOUND, committed at `171f22c`
