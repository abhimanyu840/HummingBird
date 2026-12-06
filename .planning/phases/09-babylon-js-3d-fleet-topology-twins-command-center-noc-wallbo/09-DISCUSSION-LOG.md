# Phase 9: Babylon.js 3D Fleet & Topology Twins + Command Center & NOC Wallboard - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-06
**Phase:** 09-babylon-js-3d-fleet-topology-twins-command-center-noc-wallboard
**Areas discussed:** 3D Engine & Air-Gap Bundling

---

## 3D Engine & Air-Gap Bundling

| Option | Description | Selected |
|--------|-------------|----------|
| Install `@babylonjs/core` in `ui/` (lazy-loaded Vite chunk) | True Babylon.js 3D Fleet & Topology Twins with tree-shaken ES modules, zero external CDN requests (air-gap safe) | ✓ |
| Zero-dependency Canvas 2.5D/WebGL2 renderer | Avoid adding `@babylonjs/core` to `package.json` | |

| Option | Description | Selected |
|--------|-------------|----------|
| Graceful 2D Canvas/Summary fallback if WebGL2 context fails | Never crash if a browser or headless GPU lacks WebGL, and show a subtle status badge | ✓ |
| Require WebGL2 only (show `EmptyState` error if unavailable) | Hard-fail without WebGL2 | |

**User's choice:** Install `@babylonjs/core` in `ui/` (lazy-loaded Vite chunk) + Graceful 2D Canvas/Summary fallback if WebGL2 context fails.

---

## the agent's Discretion

- Command Center (`#/overview`) KPI & 3D Fleet Twin layout (`D-03`).
- Opt-in `2D Cytoscape (Default)` / `3D Service Twin` toggle in `#/topology` (`D-04`).
- NOC Wallboard auto-rotate interval (`15s`/`30s`/`60s`), Pause/Resume, and `Escape` exit (`D-05`).
- Air-gap Playwright verification script (`ui/e2e/verify_phase9_showcase.py`) preserving existing `*` -> `/metrics` fallback (`D-06`).

## Deferred Ideas

None — discussion stayed within phase scope.
