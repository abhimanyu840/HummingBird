# Phase 09: Babylon.js 3D Fleet & Topology Twins + Command Center & NOC Wallboard - Research

**Researched:** 2026-12-06
**Domain:** React 19 + TypeScript + Vite 8 + StyleX + Redux Toolkit MFE + Tree-Shaken `@babylonjs/core` 3D Visualization + Air-Gapped Playwright E2E
**Confidence:** MEDIUM-HIGH (in-repo contracts and tooling `[VERIFIED]`; Babylon.js ES6 deep-import tree-shaking `[CITED: doc.babylonjs.com]` / `[VERIFIED: npm registry]`; `@babylonjs/core` flagged `SUS` by legitimacy seam solely due to 5-day-old weekly release `9.38.1`)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Install `@babylonjs/core` in `ui/` (explicitly approved by user during `/gsd-discuss-phase 9`) using tree-shaken ES module imports inside a **lazy-loaded Vite chunk** so operational MFEs (`#/metrics`, `#/hosts`, etc.) stay lightweight, with zero external CDN requests (`external=0` air-gap gate) — **Reversibility:** `costly` — adds `@babylonjs/core` to `ui/package.json` and `package-lock.json`.
- **D-02:** Implement a **graceful 2D Canvas/Summary fallback** whenever WebGL/WebGL2 context creation fails (e.g., restricted browsers or headless environments without GPU), showing a subtle status badge rather than crashing or blocking the view.
- **D-03:** Mount `#/overview` (`Command Center`) lazily in `AppRouter.tsx` (replacing `<Navigate to="/metrics" replace />`), displaying an executive `KpiSparkCard` strip, the interactive **Babylon.js 3D Fleet Twin** (clusters/racks colored by health/alerts with click-to-inspect `Drawer`), and live incident/ingestion summary panels wired to `GET /api/v1/overview` + `dataMode === 'demo'` Pitch Demo fixtures.
- **D-04:** Keep **2D Cytoscape as the default** in `@hummingbird/mfe-topology` (`01-improvements.md §9`, Phase 11 `D-08`) and add an opt-in `2D Cytoscape (Default)` / `3D Service Twin` segmented toggle that mounts a lazy-loaded Babylon.js 3D topology scene sharing the same `nodes`, `edges`, and blast-radius selection.
- **D-05:** Add **NOC Wallboard Mode** (`AppShell` header/command-palette toggle + `#/overview` quick action) that hides navigation chrome, auto-rotates between `#/overview` -> `#/topology` -> `#/incidents` -> `#/metrics` on a configurable `15s`/`30s`/`60s` interval, and provides Pause/Resume controls plus `Escape` to exit.
- **D-06:** Keep `/metrics` as the `*` fallback route (or allow `#/overview` from rail/command-palette) without breaking existing Phase 7/10/11 E2E route assertions, and add `ui/e2e/verify_phase9_showcase.py` verifying `#/overview`, `#/topology` (2D default + 3D toggle), NOC Wallboard auto-rotate/exit, Dark/Light themes, `1440x900` & `375x812`, `woff2_200=6`, `external=0`, and `errors=0`.

### the agent's Discretion
- Package structure (`@hummingbird/mfe-overview` vs co-locating 3D twin components), exact Babylon.js camera/lighting/material tokens matching Charcoal Dark & Alabaster Light, and deterministic demo cluster topology fixtures.

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| SAAS-03a | Command Center (`#/overview`) with Executive KPI strip, live incident/ingestion summaries, and Babylon.js 3D Fleet Cluster Twin (`GET /api/v1/overview` + Pitch Demo parity) | `api/app/routers/overview.py:38-83,338-343` (`OverviewResponse`); `ui/packages/design-system/src/index.ts:20-22` (`KpiSparkCard`, `StatusPill`, `Drawer`); `ui/packages/shell/src/router/AppRouter.tsx:95` |
| SAAS-03b | Opt-in Babylon.js 3D Service Topology Twin toggle in `@hummingbird/mfe-topology` (`#/topology`), keeping 2D Cytoscape as default and sharing `nodes`, `edges`, and selection state | `ui/packages/mfe-topology/src/TopologyView.tsx:128-411`; `ui/packages/mfe-topology/src/topologySlice.ts:8-89`; `ui/packages/mfe-topology/src/topologyApi.ts:5-38` |
| SAAS-03c | NOC Wallboard chrome-free auto-rotate mode (`#/overview` -> `#/topology` -> `#/incidents` -> `#/metrics`), configurable interval (`15s`/`30s`/`60s`), Pause/Resume, `Escape` exit, and air-gapped Playwright E2E gate | `ui/packages/shell/src/layout/AppShell.tsx:151-567`; `ui/packages/shell/src/store/uiShellSlice.ts:3-222`; `ui/e2e/verify_critical_flows.py:19-105,862-885` |
</phase_requirements>

## Project Constraints (from AGENTS.md)

- **Multi-tenancy everywhere:** Every API call and view respects `tenant_id` (`activeTenantId` in `uiShellSlice.ts`); `GET /api/v1/overview` is tenant-scoped via `require_role("viewer", "operator", "admin", "auditor")` (`api/app/routers/overview.py:338-343`).
- **Self-hosted assets only (zero CDN):** Zero external network requests (`external=0`) in `vite preview` and production builds (`ui/e2e/verify_critical_flows.py:20-25,879`).
- **2D Cytoscape default:** `2D Cytoscape` MUST remain the default topology renderer in `#/topology`; 3D is opt-in only (`ai-workspace/prompts/specs/01-improvements.md:188`).
- **Accessibility & reduced motion:** Keyboard navigation, WCAG AA contrast, and `prefers-reduced-motion` support (`ai-workspace/plans/hummingbird-v2-saas-ui-plan.md:17`).
- **StyleX longhand-only + `tokens.*`:** New StyleX rules must use `tokens.*` from `@hummingbird/design-system/tokens.stylex` and longhand CSS properties (no shorthand `margin`/`padding`/`border` in new styles; `Charcoal Dark` `#121417` and `Alabaster Light` `#F5F6F8`).
- **Honest reporting:** Never claim tests or builds pass without running them and pasting output.

## Summary

Hummingbird's frontend (`ui/`) is an npm-workspaces monorepo (`react@19.3.1`, `vite@8.4.1`, `@stylexjs/stylex@0.19.2`, `@reduxjs/toolkit@2.16.0`, `react-router@8.5.3`) with lazy-loaded MFE routes in `ui/packages/shell/src/router/AppRouter.tsx` (`[VERIFIED: ui/package.json:6-27]`, `[VERIFIED: ui/packages/shell/src/router/AppRouter.tsx:10-33]`). The backend `GET /api/v1/overview` endpoint (`api/app/routers/overview.py:338-343`) is already implemented and returns `OverviewResponse` with active/agent/agentless host counts, `metrics_per_sec`, `open_incidents`, `alerts_total`, `noise_reduction_ratio`, `data_sources`, `connectors`, `ai_engine`, and `agent_footprint`. Furthermore, `NAV_ITEMS` in `AppShell.tsx:47-53` already registers `overview` ("Command Center") in the `COMMAND` rail section and `CommandPalette`.

To satisfy `D-01` through `D-06` cleanly:
1. Create a dedicated workspace package `@hummingbird/mfe-overview` (`ui/packages/mfe-overview/`) for `#/overview` (Command Center) AND a shared lazy-loaded `@babylonjs/core` wrapper (either inside `mfe-overview` or as a lazy-imported module in `@hummingbird/design-system` / `@hummingbird/shell` — keeping `@babylonjs/core` out of the eager barrel export so `index.js` stays unaffected). Putting the reusable `BabylonTwinCanvas` inside a lazy-loaded subpath or a dedicated internal module imported via `React.lazy(...)` in both `mfe-overview` and `mfe-topology` guarantees Vite places `@babylonjs/core` into its own async chunk (`D-01`).
2. Use strict tree-shaken ES6 deep imports from `@babylonjs/core/*` (`Engines/engine`, `scene`, `Cameras/arcRotateCamera`, `Lights/hemisphericLight`, `Lights/directionalLight`, `Meshes/meshBuilder`, `Materials/standardMaterial`, `Maths/math.vector`, `Maths/math.color`, `Actions/actionManager`, `Actions/directActions`, `Culling/ray`) and avoid `SceneLoader`, `DracoCompression`, `KhronosTextureContainer2`, or `CreateDefaultEnvironment` so zero external CDN requests are ever issued (`external=0`).
3. Detect WebGL/WebGL2 availability before constructing `new Engine(canvas, ...)` (and wrap `Engine` construction in `try/catch`) to render a crisp 2D Canvas/Summary fallback with a subtle status badge (`2D Fallback · WebGL unavailable`) whenever WebGL is absent (`D-02`).

**Primary recommendation:** Install `@babylonjs/core@9.38.1` in `ui/` (after confirming the `SUS` `too-new` checkpoint per protocol), create `@hummingbird/mfe-overview` with a lazy-loaded `BabylonSceneHost` component, share `OverviewResponse` + `fetchOverview` from `@hummingbird/shell` (updating `mfe-connections` to re-export it), add the opt-in `3D Service Twin` toggle to `@hummingbird/mfe-topology`, and add `wallboard` state + chrome-free auto-rotate overlay to `uiShellSlice.ts` and `AppShell.tsx`.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Executive KPIs & Subsystem Health (`GET /api/v1/overview`) | API / Backend (`api/app/routers/overview.py`) | Browser / Client (`@hummingbird/mfe-overview` + `dataMode === 'demo'` fixtures) | Backend aggregates tenant-scoped Postgres + ClickHouse counts; client renders live or deterministic Pitch Demo data |
| 3D Fleet Cluster Twin (`#/overview`) & 3D Service Twin (`#/topology`) | Browser / Client (lazy-loaded `@babylonjs/core` chunk) | Browser / Client (2D Canvas/Summary fallback on WebGL failure) | Pure client-side WebGL2/WebGL rendering with zero external asset fetches; 2D fallback guarantees resilience |
| 2D Cytoscape Topology Default & Blast-Radius Selection | Browser / Client (`@hummingbird/mfe-topology`) | API / Backend (`/api/v1/topology`, `/api/v1/topology/cmdb-diff`) | `topologySlice` owns `nodes`, `edges`, `selectedNodeId`, `selectedEdgeId` shared by both 2D and 3D renderers |
| NOC Wallboard Auto-Rotate & Chrome-Free Mode | Browser / Client (`@hummingbird/shell` `uiShellSlice` + `AppShell`) | — | Pure UI navigation/presentation state (`wallboardActive`, `wallboardIntervalSec`, `wallboardPaused`) |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@babylonjs/core` | `9.38.1` | 3D WebGL2/WebGL rendering engine for Fleet Twin & Topology Twin | Explicitly locked in `D-01`; supports ES6 deep-path tree-shaking and inline GPU shaders with zero CDN dependencies `[VERIFIED: npm registry]` `[CITED: doc.babylonjs.com]` |
| `react` / `react-dom` | `^19.3.1` | UI component runtime & `React.lazy` code-splitting | Existing workspace standard `[VERIFIED: ui/package.json:23-24]` |
| `@reduxjs/toolkit` | `^2.16.0` | `uiShellSlice` wallboard state & `combineSlices` lazy MFE injection | Existing workspace standard `[VERIFIED: ui/package.json:19]` |
| `@stylexjs/stylex` | `^0.19.2` | Atomic CSS-in-JS with `tokens.*` (Charcoal Dark / Alabaster Light) | Existing workspace standard `[VERIFIED: ui/package.json:20]` |
| `cytoscape` | `^3.35.0` | Default 2D topology graph renderer (`D-04`) | Existing `@hummingbird/mfe-topology` standard `[VERIFIED: ui/package.json:21]` |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `@hummingbird/design-system` | `*` (workspace) | `KpiSparkCard`, `StatusPill`, `Drawer`, `Card`, `Button`, `Badge`, `Icon` | All UI cards, KPI strips, and click-to-inspect drawers `[VERIFIED: ui/packages/design-system/src/index.ts:8-22]` |
| `vitest` + `@testing-library/react` | `^5.1.2` / `^16.3.0` | Unit & component tests in `jsdom` | Testing `mfe-overview`, `mfe-topology` 3D toggle + WebGL fallback, and `AppShell` wallboard `[VERIFIED: ui/package.json:32,39]` |
| `playwright` (Python) | Installed (`Python 3.11.9`) | Air-gap `vite preview` E2E verification (`ui/e2e/verify_phase9_showcase.py`) | Verifying `#/overview`, `#/topology` 2D/3D, Wallboard, Dark/Light, `external=0`, `errors=0` `[VERIFIED: command output]` |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `@babylonjs/core` | `three` or `@react-three/fiber` | Locked out by `D-01` (explicit user decision to use `@babylonjs/core`) |
| Separate `@hummingbird/mfe-overview` package | Placing Overview inside `@hummingbird/shell` | Dedicated `@hummingbird/mfe-overview` matches all 8 existing MFEs (`mfe-metrics`, `mfe-hosts`, etc.) and keeps `shell` lean |

**Installation:**
```bash
cd ui && npm install @babylonjs/core@9.38.1
```

**Version verification:**
- `npm view @babylonjs/core version time.modified repository.url scripts.postinstall --json`: `9.38.1`, modified `2026-12-01T22:42:45.922Z`, repo `git+https://github.com/BabylonJS/Babylon.js.git`, `postinstall: null`.

## Package Legitimacy Audit

> Package Legitimacy Gate executed via `node gsd-tools.cjs query package-legitimacy check --ecosystem npm @babylonjs/core`.

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| `@babylonjs/core` `9.38.1` | npm | 5 days (weekly release cadence) | 446,308/wk | `github.com/BabylonJS/Babylon.js` | `[SUS]` (`too-new`) | Flagged — planner must add `checkpoint:human-verify` before `npm install @babylonjs/core` (also pre-approved in `D-01`) |

**Packages removed due to `[SLOP]` verdict:** none.
**Packages flagged as suspicious `[SUS]`:** `` `@babylonjs/core` [WARNING: flagged as suspicious — verify before using.] `` (flagged `too-new` because `9.38.1` was published `2026-12-01`; 446k weekly downloads, official `BabylonJS/Babylon.js` repo, `postinstall: null`).

## Architecture Patterns

### System Architecture Diagram

```
AppShell (uiShellSlice: route, dataMode, theme, wallboardActive/Paused/Interval)
  │
  ├─► AppRouter (React.lazy MFE routes)
  │     ├─► #/overview ──► @hummingbird/mfe-overview (lazy chunk)
  │     │                      ├── GET /api/v1/overview (or Pitch Demo fixtures)
  │     │                      ├── KpiSparkCard strip + Incident/Ingestion panels
  │     │                      └── lazy(() => BabylonFleetTwin) ──► @babylonjs/core chunk
  │     │                                  │ (WebGL2/WebGL check)
  │     │                                  ├─► OK: 3D Cluster Racks + Click -> Drawer
  │     │                                  └─► Fail: 2D Canvas/Summary Fallback + Badge
  │     │
  │     ├─► #/topology ──► @hummingbird/mfe-topology (lazy chunk)
  │     │                      ├── topologySlice (nodes, edges, selectedNodeId/EdgeId)
  │     │                      ├── Default: TopologyGraph (2D Cytoscape)
  │     │                      └── Toggle "3D Service Twin": lazy(() => BabylonTopologyTwin)
  │     │                                  └─► WebGL check -> 3D Nodes/Edges or 2D Fallback
  │     │
  │     └─► #/incidents, #/metrics (wallboard rotation targets)
  │
  └─► Wallboard Overlay (when wallboardActive === true)
        ├── Hides left rail + header chrome
        ├── Auto-rotates: #/overview -> #/topology -> #/incidents -> #/metrics (15s/30s/60s)
        └── Floating HUD: Pause/Resume, Interval selector, Next, Exit (or Escape key)
```

### Recommended Project Structure
```
ui/
├── package.json                          # Add @babylonjs/core@9.38.1
├── tsconfig.base.json                    # Add @hummingbird/mfe-overview path alias
├── vite.config.ts                        # Add @hummingbird/mfe-overview alias
└── packages/
    ├── mfe-overview/                     # NEW workspace package
    │   ├── package.json                  # @hummingbird/mfe-overview
    │   └── src/
    │       ├── index.ts                  # Exports OverviewView, overviewSlice, etc.
    │       ├── OverviewView.tsx          # KpiSparkCard strip, summaries, lazy 3D Fleet Twin, Drawer
    │       ├── overview.stylex.ts        # StyleX longhand-only rules using tokens.*
    │       ├── overviewDemo.ts           # Deterministic Pitch Demo OverviewResponse & cluster racks
    │       ├── overviewSlice.ts          # Optional Redux slice or local state
    │       ├── BabylonFleetTwin.tsx      # Tree-shaken @babylonjs/core Fleet Cluster 3D scene + 2D fallback
    │       └── OverviewView.test.tsx     # Vitest unit tests
    ├── mfe-topology/
    │   └── src/
    │       ├── TopologyView.tsx          # Add 2D Cytoscape (Default) / 3D Service Twin toggle
    │       └── BabylonTopologyTwin.tsx   # Lazy-loaded @babylonjs/core 3D topology + 2D fallback
    └── shell/
        └── src/
            ├── api/overviewApi.ts        # Canonical OverviewResponse + fetchOverview (shared w/ mfe-connections)
            ├── layout/AppShell.tsx       # Wallboard toggle, chrome hiding, auto-rotate HUD, Escape handler
            ├── router/AppRouter.tsx      # Lazy #/overview route replacing Navigate redirect
            └── store/uiShellSlice.ts     # Add 'overview' to MfeRoute + wallboard state/reducers
```

### Pattern 1: Tree-Shaken `@babylonjs/core` + WebGL2/WebGL 2D Fallback
**What:** Wrap WebGL context probing and Babylon.js `Engine` lifecycle in a dedicated component loaded via `React.lazy(...)`, using only deep ES6 imports and disposing `scene` + `engine` + `ResizeObserver` on unmount.
**When to use:** Both `BabylonFleetTwin.tsx` (`#/overview`) and `BabylonTopologyTwin.tsx` (`#/topology`).
**Example:**
```typescript
// Source: https://github.com/babylonjs/documentation/blob/master/content/setup/frameworkPackages/npmSupport.md
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateLines } from '@babylonjs/core/Meshes/Builders/linesBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { ActionManager } from '@babylonjs/core/Actions/actionManager';
import { ExecuteCodeAction } from '@babylonjs/core/Actions/directActions';
import '@babylonjs/core/Culling/ray';
```
**WebGL probe pattern:**
```typescript
function hasWebGLContext(canvas: HTMLCanvasElement): boolean {
  try {
    return Boolean(
      canvas.getContext('webgl2', { antialias: true }) ||
        canvas.getContext('webgl', { antialias: true }),
    );
  } catch {
    return false;
  }
}
```
If `!hasWebGLContext(canvas)` or `new Engine(canvas, true, ...)` throws, immediately set `fallbackReason` state and render the 2D `<canvas>` / interactive summary card with `<Badge tone="warn">2D Fallback · WebGL unavailable</Badge>`.

### Pattern 2: `AppRouter.tsx` & `uiShellSlice.ts` Route Registration
**What:** Add `'overview'` to `MfeRoute` (`uiShellSlice.ts:3-11`) and `routeFromHash` (`uiShellSlice.ts:113-128`), and replace `<Route path="/overview" element={<Navigate to="/metrics" replace />} />` (`AppRouter.tsx:95`) with `<Suspense fallback={...}><OverviewView /></Suspense>`. Keep `<Route path="*" element={<Navigate to="/metrics" replace />} />` (`AppRouter.tsx:104`).
**Why:** Existing Phase 7/10/11 tests that navigate to `/metrics` or `/` continue to work untouched, while `#/overview` and the `Command Center` rail item (`AppShell.tsx:47-53`) now render the Command Center.

### Pattern 3: Canonical `OverviewResponse` Contract
**What:** `api/app/routers/overview.py:70-83` defines:
```python
class OverviewResponse(BaseModel):
    tenant_id: str
    active_hosts: int = 0
    agent_hosts: int = 0
    agentless_hosts: int = 0
    metrics_per_sec: float = 0.0
    open_incidents: int = 0
    alerts_total: int = 0
    noise_reduction_ratio: float = 0.0
    data_sources: list[DataSourceHealthItem] = Field(default_factory=list)
    connectors: list[ConnectorHealthItem] = Field(default_factory=list)
    ai_engine: AiEngineHealth = Field(default_factory=AiEngineHealth)
    agent_footprint: AgentFootprintSummary = Field(default_factory=AgentFootprintSummary)
```
Note that `ui/packages/mfe-connections/src/connectionsApi.ts:155-165` currently has a partial `OverviewResponse` without `data_sources`, `connectors`, and `ai_engine`. Move the full `OverviewResponse` + `fetchOverview` into `@hummingbird/shell` (`src/api/overviewApi.ts`) and re-export from `mfe-connections/src/connectionsApi.ts` so both MFEs share one typed contract.

### Anti-Patterns to Avoid
- **Barrel import `import * as BABYLON from '@babylonjs/core'`:** Defeats tree-shaking and bloats the chunk by several MB. Always use deep ES6 module paths.
- **Importing `SceneLoader` / `DracoCompression` / `CreateDefaultEnvironment`:** Can trigger runtime fetches to `cdn.babylonjs.com`, failing the `external=0` air-gap gate.
- **Replacing 2D Cytoscape as default in `#/topology`:** Violates `D-04` and `01-improvements.md §9`. Keep 2D Cytoscape as default; 3D is an opt-in segmented toggle.
- **Shorthand CSS in StyleX:** StyleX `@stylexjs/unplugin` rejects or warns on shorthand properties; use `paddingBlock`/`paddingInline` and `marginTop`/`marginBottom`/`borderWidth`/`borderStyle`/`borderColor` consistently.
- **Unbounded render loop when hidden or `prefers-reduced-motion`:** Pause rotation animations when `window.matchMedia('(prefers-reduced-motion: reduce)').matches` is true, and call `engine.dispose()` on unmount.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| 3D WebGL scene, orbit camera, raycasting | Raw WebGL2 shader pipeline | `@babylonjs/core` (tree-shaken ES6) | Matrix math, ArcRotateCamera damping, pointer picking, and disposal are built-in |
| KPI cards, status pills, slide-over drawers | Custom card/drawer markup | `KpiSparkCard`, `StatusPill`, `Drawer`, `Badge` from `@hummingbird/design-system` | Native `<dialog closedby="any">`, WCAG AA tokens, consistent Charcoal/Alabaster styling |
| 2D topology graph | Custom SVG graph | Existing `TopologyGraph` (`cytoscape@3.35.0`) | Already wired to `topologySlice` and tested |
| Command Palette & keyboard shortcuts | Separate modal for wallboard jump | `CommandPalette` in `AppShell.tsx:244-305` | Already handles `Ctrl+K`, filtering, and action dispatch |

## Common Pitfalls

### Pitfall 1: Missing Babylon.js Side-Effect Imports in Production Build
**What goes wrong:** Code works in dev or TypeScript compiles, but `scene.pick` or `ActionManager` click handlers silently fail in `vite build` because tree-shaking stripped `@babylonjs/core/Culling/ray`.
**Why it happens:** Babylon.js attaches raycasting methods to `Scene.prototype` via side-effect modules `[CITED: doc.babylonjs.com]`.
**How to avoid:** Explicitly import `@babylonjs/core/Culling/ray` alongside `ActionManager` and `ExecuteCodeAction`, and verify click-to-inspect in `vite preview` via Playwright.
**Warning signs:** Clicking a 3D rack/node mesh does not open the inspector `Drawer`.

### Pitfall 2: WebGL Context Creation Throwing in Headless/Restricted Browsers
**What goes wrong:** `new Engine(canvas, true)` throws `Error: WebGL not supported` or logs a `console.error`, failing the `errors=0` E2E gate.
**Why it happens:** Headless Chromium or locked-down enterprise VMs may lack GPU acceleration or disable WebGL.
**How to avoid:** Probe `canvas.getContext('webgl2') || canvas.getContext('webgl')` first, wrap `new Engine(...)` in `try/catch`, and pass `{ failIfMajorPerformanceCaveat: false }` so SwiftShader software WebGL works when available while graceful 2D fallback activates cleanly when WebGL is completely unavailable (`D-02`).
**Warning signs:** `console_errors` or `page_errors` non-empty in Playwright.

### Pitfall 3: `AppShell.test.tsx` / `verify_phase7_saas_shell.py` Regressions
**What goes wrong:** Changing `NAV_ITEMS` order or default `*` route breaks existing tests (e.g. `verify_phase7_saas_shell.py:318` presses `ArrowDown` 4 times in CommandPalette expecting `Monitored Estate`, and `AppShell.test.tsx:64` starts at `/metrics`).
**Why it happens:** Existing tests rely on `NAV_ITEMS` ordering and `/metrics` as `*` fallback.
**How to avoid:** Keep `NAV_ITEMS` order intact (`overview` is already item 0 at `AppShell.tsx:47`), keep `<Route path="*" element={<Navigate to="/metrics" replace />} />`, and add a new `action:toggle-wallboard` at the end of `commandItems` (`AppShell.tsx:281`).

### Pitfall 4: `vite.config.ts` & `tsconfig.base.json` Alias Sync
**What goes wrong:** `tsc -b` or `vite build` fails to resolve `@hummingbird/mfe-overview`.
**Why it happens:** Workspace packages require entries in BOTH `ui/tsconfig.base.json` (`paths`) and `ui/vite.config.ts` (`aliases`).
**How to avoid:** Update both files (`ui/tsconfig.base.json:20-33` and `ui/vite.config.ts:14-27`) when adding `@hummingbird/mfe-overview`.

## Code Examples

### Babylon.js 3D Scene Setup with Charcoal/Alabaster Theme & Disposal
```typescript
// Source: Context7 /babylonjs/documentation (npmSupport.md + first_scene.md)
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { ActionManager } from '@babylonjs/core/Actions/actionManager';
import { ExecuteCodeAction } from '@babylonjs/core/Actions/directActions';
import '@babylonjs/core/Culling/ray';

// Inside useEffect:
const engine = new Engine(canvas, true, {
  preserveDrawingBuffer: false,
  stencil: false,
  failIfMajorPerformanceCaveat: false,
});
const scene = new Scene(engine);
scene.clearColor =
  theme === 'dark'
    ? new Color4(0x12 / 255, 0x14 / 255, 0x17 / 255, 1) // #121417 Charcoal
    : new Color4(0xf5 / 255, 0xf6 / 255, 0xf8 / 255, 1); // #F5F6F8 Alabaster

const camera = new ArcRotateCamera('cam', -Math.PI / 3, Math.PI / 3, 18, Vector3.Zero(), scene);
camera.attachControl(canvas, true);
new HemisphericLight('hemi', new Vector3(0, 1, 0), scene);

const rack = CreateBox('rack-1', { width: 1.4, height: 2.6, depth: 1.4 }, scene);
const mat = new StandardMaterial('rack-mat', scene);
mat.diffuseColor = Color3.FromHexString('#14B8A6'); // Precision Teal
rack.material = mat;
rack.actionManager = new ActionManager(scene);
rack.actionManager.registerAction(
  new ExecuteCodeAction(ActionManager.OnPickTrigger, () => onSelectCluster('rack-1')),
);

engine.runRenderLoop(() => scene.render());
const ro = new ResizeObserver(() => engine.resize());
ro.observe(canvas);

return () => {
  ro.disconnect();
  scene.dispose();
  engine.dispose();
};
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `import * as BABYLON from 'babylonjs'` | Deep ES6 imports `@babylonjs/core/*` | Babylon.js 4.x–9.x | Enables Vite/Rollup tree-shaking into a single lazy chunk |
| `/overview` redirecting to `/metrics` | Lazy `#/overview` Command Center route | Phase 9 (this phase) | Activates existing `Command Center` rail item (`AppShell.tsx:47-53`) |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `@babylonjs/core@9.38.1` deep ES6 imports produce zero external network requests when `SceneLoader`/`Draco`/`KTX2` are omitted | Summary, Architecture Patterns | Caught immediately by Playwright `external=0` gate in `verify_phase9_showcase.py` |
| A2 | Headless Chromium in Playwright supports WebGL via SwiftShader or triggers the 2D fallback cleanly with zero `console.error` | Common Pitfalls, Validation Architecture | Caught immediately by `verify_phase9_showcase.py` `errors=0` assertion |

## Open Questions (RESOLVED)

1. **RESOLVED: Package placement of `@hummingbird/mfe-overview`** — Creating `ui/packages/mfe-overview` matches the established workspace pattern (`ui/package.json:6-8`) and is registered in `tsconfig.base.json`, `vite.config.ts`, and `AppRouter.tsx`.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | `ui/` build & Vitest | ✓ | `v24.22.1` | — |
| npm | Installing `@babylonjs/core` | ✓ | `11.19.1` | — |
| Python | Playwright E2E scripts | ✓ | `3.11.9` | — |
| `playwright` (Python) | `verify_phase9_showcase.py` | ✓ | Installed | — |

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest `5.1.2` + `@testing-library/react` `16.3.0` (unit); Python Playwright (E2E) |
| Config file | `ui/vite.config.ts` (`test` block: `environment: 'jsdom'`, `setupFiles: ['./packages/shell/src/vitest.setup.ts']`) |
| Quick run command | `cd ui && npx vitest run packages/mfe-overview packages/mfe-topology packages/shell` |
| Full suite command | `cd ui && npm test && npm run lint && npm run build` |
| E2E command | `python ui/e2e/verify_phase9_showcase.py` (plus regression: `python ui/e2e/verify_critical_flows.py`) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| SAAS-03a | `#/overview` renders `KpiSparkCard` strip, incident/ingestion summaries, Pitch Demo & live `/api/v1/overview`, and 3D Fleet Twin / 2D WebGL fallback + click-to-inspect `Drawer` | unit + E2E | `cd ui && npx vitest run packages/mfe-overview` | ❌ Wave 0 |
| SAAS-03b | `#/topology` keeps 2D Cytoscape default, toggles to 3D Service Twin sharing `nodes`/`edges`/selection, and falls back gracefully without WebGL | unit + E2E | `cd ui && npx vitest run packages/mfe-topology` | ✅ (extend `TopologyView.test.tsx`) |
| SAAS-03c | NOC Wallboard hides chrome, auto-rotates `#/overview` -> `#/topology` -> `#/incidents` -> `#/metrics`, supports Pause/Resume + interval + `Escape` exit | unit + E2E | `cd ui && npx vitest run packages/shell` | ✅ (extend `AppShell.test.tsx`) |
| SAAS-03a..c | Full air-gapped `vite preview` verification (`1440x900` & `375x812`, Dark/Light, `woff2_200=6`, `external=0`, `errors=0`) | E2E | `python ui/e2e/verify_phase9_showcase.py` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** `cd ui && npx vitest run packages/mfe-overview packages/mfe-topology packages/shell`
- **Per wave merge:** `cd ui && npm test && npm run lint && npm run build`
- **Phase gate:** Full `npm test`, `npm run lint`, `npm run build`, `python ui/e2e/verify_phase9_showcase.py`, and `python ui/e2e/verify_critical_flows.py` green.

### Wave 0 Gaps
- [ ] `ui/packages/mfe-overview/src/OverviewView.test.tsx` — covers `SAAS-03a` (demo/live parity, WebGL fallback, Drawer)
- [ ] `ui/e2e/verify_phase9_showcase.py` — covers `SAAS-03a`, `SAAS-03b`, `SAAS-03c` end-to-end against `vite preview`

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | Existing `authSlice` Bearer token + `SignInModal` reused |
| V3 Session Management | no | Existing in-memory token |
| V4 Access Control | yes | `GET /api/v1/overview` enforces `require_role("viewer", "operator", "admin", "auditor")` and `tenant_id` RLS (`api/app/routers/overview.py:117,340`) |
| V5 Input Validation | yes | React JSX text escaping on all node/cluster labels and attributes (no `dangerouslySetInnerHTML`) |
| V6 Cryptography | no | Not applicable |

### Known Threat Patterns for Frontend 3D / MFE Stack
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| XSS via untrusted entity/cluster labels in 3D inspector `Drawer` | Tampering | Render all labels as React text nodes; never use `innerHTML` or `dangerouslySetInnerHTML` |
| External CDN asset exfiltration / air-gap break | Information Disclosure / Availability | Deep ES6 `@babylonjs/core` imports only; Playwright `external=0` gate |

## Sources

### Primary (HIGH confidence)
- In-repo files read this session: `api/app/routers/overview.py`, `ui/package.json`, `ui/vite.config.ts`, `ui/tsconfig.base.json`, `ui/packages/shell/src/router/AppRouter.tsx`, `ui/packages/shell/src/layout/AppShell.tsx`, `ui/packages/shell/src/store/uiShellSlice.ts`, `ui/packages/mfe-topology/src/TopologyView.tsx`, `ui/packages/mfe-topology/src/topologySlice.ts`, `ui/packages/mfe-topology/src/topologyApi.ts`, `ui/packages/mfe-connections/src/connectionsApi.ts`, `ui/packages/design-system/src/index.ts`, `ui/e2e/verify_critical_flows.py`, `ui/e2e/verify_phase7_saas_shell.py`.
- npm registry (`npm view @babylonjs/core`): version `9.38.1`, repo `git+https://github.com/BabylonJS/Babylon.js.git`, `postinstall: null`.

### Secondary (MEDIUM confidence)
- Context7 `/babylonjs/documentation` (`npmSupport.md`, `first_scene.md`, `createBabylonJS.md`) — ES6 deep-import paths and scene lifecycle.

### Tertiary (LOW confidence)
- WebSearch (`doc.babylonjs.com`) — Draco/KTX2 CDN override notes (not used when those modules are omitted).

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — `@babylonjs/core@9.38.1` verified on npm and locked in `D-01`; all other packages already installed.
- Architecture: HIGH — all shell, router, topology, overview API, and design-system contracts read directly on disk.
- Pitfalls: MEDIUM-HIGH — Babylon.js raycasting side-effect and WebGL fallback behavior verified against docs; headless WebGL behavior will be confirmed in Playwright during execution.

**Research date:** 2026-12-06
**Valid until:** 2027-01-05 (30 days)
