# Phase 9: Babylon.js 3D Fleet & Topology Twins + Command Center & NOC Wallboard - Context

**Gathered:** 2026-12-06
**Status:** Ready for planning

<domain>
## Phase Boundary

Deliver the `#/overview` **Command Center** (`@hummingbird/mfe-overview` or shell/MFE route mounted lazily at `#/overview` and wired to `GET /api/v1/overview` + `uiShell.dataMode === 'demo'`), **Babylon.js 3D Fleet Twin** (`#/overview`), opt-in **Babylon.js 3D Service Topology Twin** (`#/topology`, retaining **2D Cytoscape as default** per `01-improvements.md §9` and Phase 11 `D-08`), and **NOC Wallboard** chrome-free auto-rotate mode (`SAAS-03a`, `SAAS-03b`, `SAAS-03c`), verified with offline `vite build` and Playwright E2E (`external=0`, `errors=0`).

</domain>

<decisions>
## Implementation Decisions

### 3D Engine & Air-Gap Bundling
- **D-01:** Install `@babylonjs/core` in `ui/` (explicitly approved by user during `/gsd-discuss-phase 9`) using tree-shaken ES module imports inside a **lazy-loaded Vite chunk** so operational MFEs (`#/metrics`, `#/hosts`, etc.) stay lightweight, with zero external CDN requests (`external=0` air-gap gate) — **Reversibility:** `costly` — adds `@babylonjs/core` to `ui/package.json` and `package-lock.json`.
- **D-02:** Implement a **graceful 2D Canvas/Summary fallback** whenever WebGL/WebGL2 context creation fails (e.g., restricted browsers or headless environments without GPU), showing a subtle status badge rather than crashing or blocking the view.

### Command Center (`#/overview`), 3D Topology Twin (`#/topology`) & NOC Wallboard (Agent Defaults)
- **D-03:** Mount `#/overview` (`Command Center`) lazily in `AppRouter.tsx` (replacing `<Navigate to="/metrics" replace />`), displaying an executive `KpiSparkCard` strip, the interactive **Babylon.js 3D Fleet Twin** (clusters/racks colored by health/alerts with click-to-inspect `Drawer`), and live incident/ingestion summary panels wired to `GET /api/v1/overview` + `dataMode === 'demo'` Pitch Demo fixtures.
- **D-04:** Keep **2D Cytoscape as the default** in `@hummingbird/mfe-topology` (`01-improvements.md §9`, Phase 11 `D-08`) and add an opt-in `2D Cytoscape (Default)` / `3D Service Twin` segmented toggle that mounts a lazy-loaded Babylon.js 3D topology scene sharing the same `nodes`, `edges`, and blast-radius selection.
- **D-05:** Add **NOC Wallboard Mode** (`AppShell` header/command-palette toggle + `#/overview` quick action) that hides navigation chrome, auto-rotates between `#/overview` -> `#/topology` -> `#/incidents` -> `#/metrics` on a configurable `15s`/`30s`/`60s` interval, and provides Pause/Resume controls plus `Escape` to exit.
- **D-06:** Keep `/metrics` as the `*` fallback route (or allow `#/overview` from rail/command-palette) without breaking existing Phase 7/10/11 E2E route assertions, and add `ui/e2e/verify_phase9_showcase.py` verifying `#/overview`, `#/topology` (2D default + 3D toggle), NOC Wallboard auto-rotate/exit, Dark/Light themes, `1440x900` & `375x812`, `woff2_200=6`, `external=0`, and `errors=0`.

### the agent's Discretion
- Package structure (`@hummingbird/mfe-overview` vs co-locating 3D twin components), exact Babylon.js camera/lighting/material tokens matching Charcoal Dark & Alabaster Light, and deterministic demo cluster topology fixtures.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Planning & Specs
- `ai-workspace/prompts/specs/01-improvements.md` §9 — 2D Cytoscape default topology requirement
- `ai-workspace/plans/hummingbird-v2-saas-ui-plan.md` — Phase 9 Babylon.js 3D twins, Command Center, and NOC Wallboard scope
- `.planning/REQUIREMENTS.md` — `SAAS-03a`, `SAAS-03b`, `SAAS-03c`
- `.planning/phases/11-promql-studio-mfe-polish/11-CONTEXT.md` — Phase 11 `D-08` (2D Cytoscape default) & Charcoal/Alabaster StyleX longhand rules

### Existing Codebase Contracts
- `api/app/routers/overview.py` — `GET /api/v1/overview` (`OverviewResponse`)
- `ui/packages/shell/src/router/AppRouter.tsx` — Replace `/overview` redirect (`line 95`) with lazy `#/overview` route
- `ui/packages/shell/src/layout/AppShell.tsx` — Left rail `/overview` entry (`line 47`) and topbar/wallboard chrome
- `ui/packages/mfe-topology/src/TopologyView.tsx` — Existing 2D Cytoscape topology view
- `ui/packages/design-system/src/index.ts` — `KpiSparkCard`, `StatusPill`, `Drawer`, `ToastRegion`, `Card`, `Button`, `Badge`
- `ui/e2e/verify_critical_flows.py` & `ui/e2e/verify_phase10_connections.py` — Offline `vite preview` Playwright E2E patterns

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `api/app/routers/overview.py:338`: Live FastAPI `GET /api/v1/overview` endpoint already implemented.
- `ui/packages/shell/src/layout/AppShell.tsx:47`: `overview` navigation item already registered in the `Command` rail group and `CommandPalette`.
- `ui/packages/mfe-topology/src/TopologyView.tsx`: Existing 2D Cytoscape topology view with blast-radius highlighting and `dataMode === 'demo'` parity.

### Established Patterns
- StyleX longhand-only CSS rules using `tokens.*` (zero shorthand properties, zero external CDN assets).
- Lazy MFE code splitting via `React.lazy(...)` in `AppRouter.tsx` and `rootReducer.inject(...)`.
- Offline `vite preview` Playwright E2E verification (`woff2_200=6`, `external=0`, `errors=0`, `1440x900` & `375x812`).

### Integration Points
- `ui/package.json`: Install `@babylonjs/core` (explicitly approved in `D-01`).
- `ui/packages/shell/src/router/AppRouter.tsx:95`: Replace `/overview` redirect with lazy Command Center view.
- `ui/packages/shell/src/store/uiShellSlice.ts` & `AppShell.tsx`: NOC Wallboard mode state and chrome-free auto-rotate overlay/controls.

</code_context>

<specifics>
## Specific Ideas

- Keep `@babylonjs/core` isolated in lazy-loaded chunks so non-3D routes do not pay the 3D bundle cost.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 09-babylon-js-3d-fleet-topology-twins-command-center-noc-wallboard*
*Context gathered: 2026-12-06*
