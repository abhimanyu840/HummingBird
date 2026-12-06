# Phase 09: Babylon.js 3D Fleet & Topology Twins + Command Center & NOC Wallboard - Pattern Map

**Mapped:** 2026-12-06
**Files analyzed:** 20
**Analogs found:** 18 / 20 (2 net-new Babylon.js 3D components have no `@babylonjs/core` analog and follow `09-RESEARCH.md` Pattern 1 + `TopologyGraph.tsx` canvas lifecycle)

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `ui/package.json` | config | static | `ui/package.json` | exact |
| `ui/tsconfig.base.json` | config | static | `ui/tsconfig.base.json` | exact |
| `ui/vite.config.ts` | config | static | `ui/vite.config.ts` | exact |
| `ui/packages/mfe-overview/package.json` | config | static | `ui/packages/mfe-connections/package.json` | exact |
| `ui/packages/mfe-overview/src/index.ts` | barrel | static | `ui/packages/mfe-connections/src/index.ts` | exact |
| `ui/packages/mfe-overview/src/OverviewView.tsx` | component | request-response | `ui/packages/mfe-connections/src/ConnectionsHubView.tsx` + `ui/packages/mfe-topology/src/TopologyView.tsx` | exact |
| `ui/packages/mfe-overview/src/overview.stylex.ts` | style | static | `ui/packages/mfe-topology/src/topology.stylex.ts` | exact |
| `ui/packages/mfe-overview/src/overviewDemo.ts` | fixture | static | `ui/packages/mfe-topology/src/TopologyView.tsx` (`DEMO_TOPOLOGY`, lines 34-90) | role-match |
| `ui/packages/mfe-overview/src/BabylonFleetTwin.tsx` | component | event-driven | `ui/packages/mfe-topology/src/TopologyGraph.tsx` (lifecycle only; no `@babylonjs/core` analog) | role-match |
| `ui/packages/mfe-overview/src/OverviewView.test.tsx` | test | request-response | `ui/packages/mfe-topology/src/TopologyView.test.tsx` | exact |
| `ui/packages/mfe-topology/src/BabylonTopologyTwin.tsx` | component | event-driven | `ui/packages/mfe-topology/src/TopologyGraph.tsx` (lifecycle only; no `@babylonjs/core` analog) | role-match |
| `ui/packages/mfe-topology/src/TopologyView.tsx` | component | request-response | `ui/packages/mfe-topology/src/TopologyView.tsx` | exact |
| `ui/packages/mfe-topology/src/TopologyView.test.tsx` | test | request-response | `ui/packages/mfe-topology/src/TopologyView.test.tsx` | exact |
| `ui/packages/shell/src/api/overviewApi.ts` | service | request-response | `ui/packages/mfe-connections/src/connectionsApi.ts` (lines 149-165, 623-631) | exact |
| `ui/packages/mfe-connections/src/connectionsApi.ts` | service | request-response | `ui/packages/mfe-connections/src/connectionsApi.ts` | exact |
| `ui/packages/shell/src/store/uiShellSlice.ts` | store | event-driven | `ui/packages/shell/src/store/uiShellSlice.ts` | exact |
| `ui/packages/shell/src/router/AppRouter.tsx` | route | request-response | `ui/packages/shell/src/router/AppRouter.tsx` | exact |
| `ui/packages/shell/src/layout/AppShell.tsx` | component | event-driven | `ui/packages/shell/src/layout/AppShell.tsx` | exact |
| `ui/packages/shell/src/AppShell.test.tsx` | test | event-driven | `ui/packages/shell/src/AppShell.test.tsx` | exact |
| `ui/e2e/verify_phase9_showcase.py` | test | request-response | `ui/e2e/verify_phase10_connections.py` | exact |

---

## Pattern Assignments

### `ui/packages/mfe-overview/package.json` (config, static)

**Analog:** `ui/packages/mfe-connections/package.json`

**Package manifest pattern** (`ui/packages/mfe-connections/package.json`, lines 1-16):
```json
{
  "name": "@hummingbird/mfe-connections",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "dependencies": {
    "@hummingbird/design-system": "*",
    "@hummingbird/shell": "*",
    "@reduxjs/toolkit": "^2.16.0",
    "@stylexjs/stylex": "^0.19.2",
    "react": "^19.3.1",
    "react-redux": "^9.3.1"
  }
}
```
Copy for `@hummingbird/mfe-overview` and add `"@babylonjs/core": "^9.38.1"` if workspace dependencies are declared, matching `ui/package.json`.

---

### `ui/tsconfig.base.json` & `ui/vite.config.ts` (config, static)

**Analogs:** `ui/tsconfig.base.json` (lines 20-34) & `ui/vite.config.ts` (lines 14-27)

**Path alias sync pattern** (`ui/tsconfig.base.json`, lines 24-33):
```json
      "@hummingbird/shell": ["packages/shell/src/index.ts"],
      "@hummingbird/mfe-metrics": ["packages/mfe-metrics/src/index.ts"],
      "@hummingbird/mfe-topology": ["packages/mfe-topology/src/index.ts"],
      "@hummingbird/mfe-connections": ["packages/mfe-connections/src/index.ts"]
```

**Vite alias pattern** (`ui/vite.config.ts`, lines 14-27):
```typescript
const aliases = {
  '@hummingbird/design-system/tokens.stylex': fromRoot('./packages/design-system/src/tokens.stylex.ts'),
  '@hummingbird/design-system/themes.stylex': fromRoot('./packages/design-system/src/themes.stylex.ts'),
  '@hummingbird/design-system': fromRoot('./packages/design-system/src/index.ts'),
  '@hummingbird/shell': fromRoot('./packages/shell/src/index.ts'),
  '@hummingbird/mfe-metrics': fromRoot('./packages/mfe-metrics/src/index.ts'),
  // ...
  '@hummingbird/mfe-connections': fromRoot('./packages/mfe-connections/src/index.ts'),
};
```
Add `"@hummingbird/mfe-overview": ["packages/mfe-overview/src/index.ts"]` to `ui/tsconfig.base.json` and `'@hummingbird/mfe-overview': fromRoot('./packages/mfe-overview/src/index.ts')` to `ui/vite.config.ts`.

---

### `ui/packages/mfe-overview/src/OverviewView.tsx` (component, request-response)

**Analogs:** `ui/packages/mfe-connections/src/ConnectionsHubView.tsx` & `ui/packages/mfe-topology/src/TopologyView.tsx`

**Imports pattern** (`TopologyView.tsx`, lines 1-17 & `design-system/src/index.ts`, lines 1-23):
```typescript
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Badge,
  Button,
  Card,
  CardListSkeleton,
  Drawer,
  KpiSparkCard,
  StatusPill,
} from '@hummingbird/design-system';
import {
  fetchOverview,
  resolveTheme,
  useAppDispatch,
  useAppSelector,
  type OverviewResponse,
} from '@hummingbird/shell';
```

**Demo/Live parity + AbortController + Epoch guard pattern** (`TopologyView.tsx`, lines 151-204):
```typescript
  const prevDataModeRef = useRef(dataMode);
  const epochRef = useRef(0);

  useEffect(() => {
    const prevMode = prevDataModeRef.current;
    prevDataModeRef.current = dataMode;

    if (dataMode === 'demo') {
      epochRef.current += 1;
      dispatch(setTopologyData({ topology: DEMO_TOPOLOGY, cmdbDiff: DEMO_CMDB_DIFF }));
      return;
    }

    if (prevMode === 'demo') {
      // reset demo state before fetching live API
    }

    epochRef.current += 1;
    const currentEpoch = epochRef.current;
    const controller = new AbortController();

    async function load() {
      // set loading = true
      try {
        const data = await fetchOverview(token, controller.signal);
        if (!controller.signal.aborted && currentEpoch === epochRef.current) {
          // commit data
        }
      } catch (err) {
        if (!controller.signal.aborted && currentEpoch === epochRef.current) {
          // commit error message
        }
      }
    }

    void load();
    return () => {
      controller.abort();
    };
  }, [dataMode, activeTenantId, dispatch, token]);
```

**Lazy 3D Twin isolation pattern** (`AppRouter.tsx`, lines 10-33):
```typescript
const BabylonFleetTwin = lazy(() =>
  import('./BabylonFleetTwin').then((m) => ({ default: m.BabylonFleetTwin })),
);
```
Wrap `<BabylonFleetTwin />` in `<Suspense fallback={<ChartSkeleton />}>` so `@babylonjs/core` stays in an async Vite chunk.

---

### `ui/packages/mfe-overview/src/overview.stylex.ts` (style, static)

**Analog:** `ui/packages/mfe-topology/src/topology.stylex.ts`

**StyleX longhand + `tokens.*` pattern** (`topology.stylex.ts`, lines 1-81):
```typescript
import * as stylex from '@stylexjs/stylex';
import { tokens } from '@hummingbird/design-system/tokens.stylex';

export const overviewStyles = stylex.create({
  stack: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spaceLg,
  },
  toolbar: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spaceMd,
  },
  graphCanvas: {
    width: '100%',
    height: '480px',
    borderRadius: tokens.radiusMd,
    backgroundColor: tokens.bgCanvas,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: tokens.borderSubtle,
  },
});
```
Always use longhand CSS properties (`paddingBlock`/`paddingInline`, `borderWidth`/`borderStyle`/`borderColor`, `marginTop`/`marginBottom`) and `tokens.*` from `@hummingbird/design-system/tokens.stylex`.

---

### `ui/packages/mfe-overview/src/OverviewView.test.tsx` (test, request-response)

**Analog:** `ui/packages/mfe-topology/src/TopologyView.test.tsx`

**Test setup & fetch mock pattern** (`TopologyView.test.tsx`, lines 1-34, 103-156):
```typescript
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppStore, setToken } from '@hummingbird/shell';

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
```
Verify:
1. Skeleton during pending `fetch('/api/v1/overview')` + `Authorization: Bearer ...` header.
2. `dataMode === 'demo'` renders deterministic Pitch Demo KPIs & clusters with 0 `fetch` calls.
3. WebGL-unavailable fallback in `jsdom` renders the 2D fallback canvas/summary + status badge with zero console errors.
4. Clicking a cluster opens the XSS-safe `Drawer` inspector.

---

### `ui/packages/shell/src/api/overviewApi.ts` & `ui/packages/mfe-connections/src/connectionsApi.ts` (service, request-response)

**Analogs:** `ui/packages/mfe-connections/src/connectionsApi.ts` (lines 149-165, 623-631) & `api/app/routers/overview.py` (lines 38-83)

**Canonical `OverviewResponse` + `fetchOverview` pattern** (`connectionsApi.ts`, lines 149-165, 623-631 + `overview.py`, lines 38-83):
```typescript
import { apiFetch } from './client';

export type SubsystemStatus = 'healthy' | 'degraded' | 'unconfigured' | 'error';

export interface DataSourceHealthItem {
  id: string;
  kind: string;
  name: string;
  status: SubsystemStatus;
  latency_ms?: number | null;
  last_checked_at?: string | null;
}

export interface ConnectorHealthItem {
  id: string;
  kind: string;
  name: string;
  enabled: boolean;
  status: SubsystemStatus;
  last_sync_at?: string | null;
}

export interface AiEngineHealth {
  provider: string;
  model_name: string;
  pii_masking_enabled: boolean;
  rag_enabled: boolean;
  status: SubsystemStatus;
}

export interface AgentFootprintSummary {
  max_binary_mb: number;
  max_rss_mb: number;
  enrolled_agents: number;
}

export interface OverviewResponse {
  tenant_id: string;
  active_hosts: number;
  agent_hosts: number;
  agentless_hosts: number;
  metrics_per_sec: number;
  open_incidents: number;
  alerts_total: number;
  noise_reduction_ratio: number;
  data_sources: DataSourceHealthItem[];
  connectors: ConnectorHealthItem[];
  ai_engine: AiEngineHealth;
  agent_footprint: AgentFootprintSummary;
}

export async function fetchOverview(
  token: string,
  signal?: AbortSignal,
): Promise<OverviewResponse> {
  return apiFetch<OverviewResponse>('/api/v1/overview', token, {
    method: 'GET',
    signal,
  });
}
```
Export from `ui/packages/shell/src/index.ts` and re-export from `ui/packages/mfe-connections/src/connectionsApi.ts` so both `@hummingbird/mfe-overview` and `@hummingbird/mfe-connections` share one contract.

---

### `ui/packages/shell/src/store/uiShellSlice.ts` (store, event-driven)

**Analog:** `ui/packages/shell/src/store/uiShellSlice.ts`

**Route & state pattern** (`uiShellSlice.ts`, lines 3-11, 113-128, 130-154):
- Add `'overview'` to `MfeRoute` union (lines 3-11) and `routeFromHash` (lines 115-126).
- Add NOC Wallboard fields to `UiShellState`:
  - `wallboardActive: boolean` (default `false`)
  - `wallboardPaused: boolean` (default `false`)
  - `wallboardIntervalSec: 15 | 30 | 60` (default `30`)
- Add reducers `setWallboardActive`, `toggleWallboardActive`, `setWallboardPaused`, `setWallboardIntervalSec` and export them from `ui/packages/shell/src/index.ts`.

---

### `ui/packages/shell/src/router/AppRouter.tsx` (route, request-response)

**Analog:** `ui/packages/shell/src/router/AppRouter.tsx`

**Lazy route pattern** (`AppRouter.tsx`, lines 10-33, 95-104):
```typescript
const OverviewView = lazy(() =>
  import('@hummingbird/mfe-overview').then((m) => ({ default: m.OverviewView })),
);
```
Replace line 95 (`<Route path="/overview" element={<Navigate to="/metrics" replace />} />`) with:
```tsx
      <Route
        path="/overview"
        element={
          <Suspense fallback={<CardListSkeleton cards={4} label="Loading command center" />}>
            <OverviewView />
          </Suspense>
        }
      />
```
Keep `<Route path="*" element={<Navigate to="/metrics" replace />} />` at line 104 intact so existing Phase 7/10/11 E2E tests are unaffected.

---

### `ui/packages/shell/src/layout/AppShell.tsx` (component, event-driven)

**Analog:** `ui/packages/shell/src/layout/AppShell.tsx`

**Keyboard shortcut & CommandPalette pattern** (`AppShell.tsx`, lines 199-208, 244-305):
- Extend `keydown` listener (lines 199-208) to handle `event.key === 'Escape'` when `wallboardActive` is `true` -> `dispatch(setWallboardActive(false))`.
- Append `{ id: 'action:toggle-wallboard', label: ..., group: 'Actions', icon: 'metrics', keywords: ['wallboard', 'noc', 'kiosk', 'rotate'] }` at the **end** of `commandItems` (lines 274-281) so `NAV_ITEMS` order and existing `ArrowDown` indices remain unchanged.
- Add Wallboard toggle button in header `controls` (lines 453-533), hide `<aside>` rail + `<header>` when `wallboardActive` is `true`, run `setInterval` auto-rotation across `['/overview', '/topology', '/incidents', '/metrics']` when `wallboardActive && !wallboardPaused`, and render floating Wallboard HUD (Pause/Resume, `15s`/`30s`/`60s` interval selector, Next, Exit).

---

### `ui/packages/mfe-topology/src/TopologyView.tsx` (component, request-response)

**Analog:** `ui/packages/mfe-topology/src/TopologyView.tsx`

**Toolbar + shared selection pattern** (`TopologyView.tsx`, lines 235-273, 302-312):
- Keep 2D `TopologyGraph` as default (`rendererMode: '2d' | '3d'`, initialized to `'2d'`).
- Add segmented toggle buttons (`2D Cytoscape (Default)` / `3D Service Twin`) in `topologyStyles.controls` (lines 235-273) when `activeTab === 'map'`.
- Lazily import `BabylonTopologyTwin` via `React.lazy(...)` wrapped in `<Suspense fallback={<ChartSkeleton />}>` and pass the exact same `topology.nodes`, `topology.edges`, `resolvedTheme`, `selectedNodeId`, `onSelectNode`, and `onSelectEdge` props as `TopologyGraph` (lines 303-311).

---

### `ui/e2e/verify_phase9_showcase.py` (test, request-response)

**Analog:** `ui/e2e/verify_phase10_connections.py`

**Offline `vite preview` + Air-Gap & Console Gate pattern** (`verify_phase10_connections.py`, lines 19-25, 40-105, 848-870):
```python
BASE_URL = "http://127.0.0.1:4173"
ALLOWED_PREFIXES = (
    "http://127.0.0.1:4173/",
    "http://localhost:4173/",
    "data:",
    "blob:",
)
```
Reuse `start_preview_server`, `stop_preview_server`, `wait_for_server`, `assert_no_horizontal_overflow`, `assert_canvas_bg`, and the final assertions:
- `len(woff2_200_urls) >= 1` (`woff2_200=6`)
- `len(external_requests) == 0` (`external=0`)
- `len(console_errors) == 0` (`errors=0`)
- `len(page_errors) == 0`
- Viewport parity at `1440x900` & `375x812` in both `Dark` (`rgb(18, 20, 23)`) and `Light` (`rgb(245, 246, 248)`).

---

## Shared Patterns

### 1. StyleX Longhand + `tokens.*` Design System
**Source:** `ui/packages/mfe-topology/src/topology.stylex.ts` (lines 1-81)
**Apply to:** `overview.stylex.ts`, `TopologyView.tsx`, `AppShell.tsx`
- Import `tokens` from `@hummingbird/design-system/tokens.stylex`.
- Use longhand CSS properties (`paddingBlock`, `paddingInline`, `borderWidth`, `borderStyle`, `borderColor`, `marginTop`, `marginBottom`). Never use shorthand `padding`, `margin`, or `border` in new rules.

### 2. Pitch Demo / Live Parity & Race-Safe Fetching
**Source:** `ui/packages/mfe-topology/src/TopologyView.tsx` (lines 151-204)
**Apply to:** `OverviewView.tsx`
- Read `dataMode`, `activeTenantId`, and `token` from Redux (`useAppSelector`).
- Short-circuit with deterministic demo fixtures when `dataMode === 'demo'` (zero `fetch` calls).
- Use `AbortController` + `epochRef` monotonic counter when fetching live `/api/v1/overview`.

### 3. Tree-Shaken `@babylonjs/core` & Graceful 2D WebGL Fallback
**Source:** `09-RESEARCH.md` Pattern 1 (lines 166-200, 267-316) + `TopologyGraph.tsx` unmount disposal
**Apply to:** `BabylonFleetTwin.tsx`, `BabylonTopologyTwin.tsx`
- Load both components via `React.lazy(...)` so `@babylonjs/core` is isolated in an async Vite chunk.
- Use deep ES6 imports only (`@babylonjs/core/Engines/engine`, `@babylonjs/core/scene`, `@babylonjs/core/Cameras/arcRotateCamera`, `@babylonjs/core/Lights/hemisphericLight`, `@babylonjs/core/Maths/math.vector`, `@babylonjs/core/Maths/math.color`, `@babylonjs/core/Meshes/Builders/*`, `@babylonjs/core/Materials/standardMaterial`, `@babylonjs/core/Actions/actionManager`, `@babylonjs/core/Actions/directActions`, `@babylonjs/core/Culling/ray`).
- Never import `SceneLoader`, `DracoCompression`, `KhronosTextureContainer2`, or `CreateDefaultEnvironment` (prevents CDN requests).
- Probe `canvas.getContext('webgl2') || canvas.getContext('webgl')` and wrap `new Engine(...)` in `try/catch`; fall back to a 2D `<canvas>` / interactive summary with `<Badge tone="warn">2D Fallback · WebGL unavailable</Badge>` without logging `console.error`.
- Respect `window.matchMedia('(prefers-reduced-motion: reduce)')` for auto-rotation animations and dispose `ResizeObserver`, `scene`, and `engine` on unmount.

### 4. XSS-Safe Inspector Rendering
**Source:** `ui/packages/mfe-topology/src/TopologyView.tsx` (lines 314-406) & `ui/packages/design-system/src/primitives/Dialog.tsx`
**Apply to:** `OverviewView.tsx` (`Drawer`), `BabylonFleetTwin.tsx`, `BabylonTopologyTwin.tsx`
- Render all cluster/entity labels and metadata via React JSX text nodes; never use `innerHTML` or `dangerouslySetInnerHTML`.

---

## No Analog Found

Files with no close `@babylonjs/core` analog in the codebase (planner should use `09-RESEARCH.md` Pattern 1 + `TopologyGraph.tsx` canvas/ResizeObserver lifecycle):

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `ui/packages/mfe-overview/src/BabylonFleetTwin.tsx` | component | event-driven | First `@babylonjs/core` 3D scene in `ui/`; follow `09-RESEARCH.md` Pattern 1 + `D-02` WebGL fallback |
| `ui/packages/mfe-topology/src/BabylonTopologyTwin.tsx` | component | event-driven | First `@babylonjs/core` 3D scene in `ui/`; follow `09-RESEARCH.md` Pattern 1 + `D-02` WebGL fallback |

---

## Metadata

**Analog search scope:** `ui/package.json`, `ui/tsconfig.base.json`, `ui/vite.config.ts`, `ui/packages/shell/`, `ui/packages/mfe-connections/`, `ui/packages/mfe-topology/`, `ui/packages/design-system/`, `ui/e2e/`, `api/app/routers/overview.py`
**Files scanned:** 16
**Pattern extraction date:** 2026-12-06
