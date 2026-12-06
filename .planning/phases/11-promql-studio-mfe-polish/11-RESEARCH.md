# Phase 11: Problems & RCA Hub, Performance Explorer, Estate & SLA Reports - Research

**Researched:** 2026-12-06
**Domain:** React 19 / TypeScript / StyleX MFE Performance Explorer (`PromQL Studio`), Zero-Dependency Virtualized Tables (`10,000+` rows), Operational MFE Polish, and Playwright E2E Verification
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Present a **Visual Metric Builder** (metric selector, aggregation, host/label filters) as the default view in `#/metrics`, with a toggleable **PromQL Studio** drawer/mode providing raw PromQL expression input and autocomplete/discovery wired to `GET /api/v1/promql/labels` and `GET /api/v1/promql/series`.
- **D-02:** Support both **Range Chart** (`GET|POST /api/v1/promql/query_range`) and **Instant Table** (`GET|POST /api/v1/promql/query`) result views, plus a toggleable **Live Push SSE** switch (`/api/v1/metrics/stream?source=gateway`) and `ClickHouse` historical backfill parity.
- **D-03:** Honor `uiShell.dataMode === 'demo'` in `#/metrics` with deterministic client-side range/instant series and label/series autocomplete fixtures (re-fetching live endpoints immediately when switched back to `'live'`).
- **D-04:** Implement a shared zero-dependency `VirtualTable` primitive in `@hummingbird/design-system` using fixed-row-height windowing with keyboard navigation (`ArrowUp`/`ArrowDown`/`PageUp`/`PageDown`) and ARIA `rowindex` attributes — **Reversibility:** `costly` — adding a shared primitive in `@hummingbird/design-system` exports a new public component consumed by both `mfe-hosts` and `mfe-logs`.
- **D-05:** Wire `VirtualTable` into `HostInventoryView.tsx` (`mfe-hosts`) and `LogExplorerView.tsx` (`mfe-logs`), and include a deterministic `10,000+`-host Pitch Demo dataset when `uiShell.dataMode === 'demo'` so smooth virtualized scrolling and filtering work offline.
- **D-06:** Apply full Charcoal Dark / Alabaster Light StyleX polish, `StatusPill`/`KpiSparkCard` summary strips, native `Drawer`/`Modal` inspection, and `uiShell.dataMode === 'demo'` Pitch Demo fixtures across `mfe-hosts`, `mfe-logs`, `mfe-alerts`, `mfe-incidents` (`IncidentListView.tsx` + `AiEvidenceDrawer.tsx`), and `mfe-admin` (`AdminView.tsx`).
- **D-07:** Add **SLA & Capacity Reports** summary cards (`KpiSparkCard` / `StatusPill` compliance & headroom view) to `AdminView.tsx` (`mfe-admin`) alongside existing entity resolution controls.
- **D-08:** Preserve **2D Cytoscape** as the default topology view with blast-radius highlighting in `@hummingbird/mfe-topology` (`01-improvements.md §9`).
- **D-09:** Create `ui/e2e/verify_critical_flows.py` covering all 6 critical journeys against `vite preview`: (1) `SignInModal` (`API Bearer` + `MNC Demo`), (2) `#/connections` onboarding/dry-run, (3) `#/metrics` Visual Builder + PromQL Studio `query_range` + Live Push toggle, (4) `#/hosts` `10,000+` virtualized scroll/filter, (5) `#/alerts` -> `#/incidents` -> `AiEvidenceDrawer` inspection, and (6) `#/admin` SLA cards + `#/topology` 2D Cytoscape default — asserting `0` external requests, `0` console/page errors, Dark & Light themes, and `1440x900` + `375x812` viewports.
- **D-10:** Keep `11-01-PLAN.md` intact on disk as the architectural overview draft and generate verified executable wave plans (`11-02..11-0N-PLAN.md`) during `/gsd-plan-phase 11` (matching Phase 10's approach).

### the agent's Discretion
- Exact StyleX spacing tokens, virtual overscan row count, deterministic 10k-host generator fields, and SLA/Capacity demo metric values.

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| **SAAS-05a** | Customer-first Performance Explorer (`#/metrics`, visual builder + optional PromQL drawer), Problems & Guided RCA (`#/incidents` + `AiEvidenceDrawer`) | Exact FastAPI PromQL routes (`api/app/routers/promql.py:29-307`), parser capabilities (`api/app/promql/parser.py:25-26`), SSE gateway stream (`api/app/routers/metrics.py:109-152`, `ui/packages/mfe-metrics/src/metricsApi.ts:73-128`), and `AiEvidenceDrawer.tsx` migration to native `Drawer`. |
| **SAAS-05b** | Monitored Estate (`#/hosts`), SLA & Capacity Reports (`#/admin`), virtualized 10k+ host tables (`#/hosts`, `#/logs`), operational MFE Charcoal/Alabaster polish + `dataMode === 'demo'` parity, 2D Cytoscape default (`#/topology`), and Python Playwright E2E tests (`ui/e2e/verify_critical_flows.py`) | Zero-dependency `VirtualTable` design in `@hummingbird/design-system`, `KpiSparkCard`/`StatusPill`/`Drawer` primitives, `10,000+` deterministic demo fixtures, and Playwright `vite preview` harness (`ui/e2e/verify_phase10_connections.py`). |
</phase_requirements>

---

## Project Constraints (from AGENTS.md)

- **Multi-tenancy everywhere:** Every API call must pass `tenant_id` / bearer token via `@hummingbird/shell`'s `apiFetch` (`ui/packages/shell/src/index.ts:1`).
- **Air-gap / Zero external network assets:** All fonts (`@fontsource/jetbrains-mono`, `@fontsource/plus-jakarta-sans`) and styles are bundled locally; `vite preview` E2E must assert `external=0` (`ui/e2e/verify_phase10_connections.py:20-25`).
- **StyleX discipline:** Use `@hummingbird/design-system/tokens.stylex` (`tokens.*`) with longhand CSS properties (`borderWidth`, `borderStyle`, `borderColor`, `paddingBlock`, `paddingInline`) — avoid CSS shorthands that StyleX compiler rejects or warns on.
- **Honest reporting:** Never claim scale, HA, or test results that were not run end to end; always report exact commands and observed outputs.

---

## Summary

Phase 11 upgrades the existing operational MFEs (`mfe-metrics`, `mfe-hosts`, `mfe-logs`, `mfe-alerts`, `mfe-incidents`, `mfe-admin`, and `mfe-topology`) to match the Phase 7/10 Charcoal Dark & Alabaster Light SaaS standard, adds a Customer-First Performance Explorer & PromQL Studio (`#/metrics`), introduces a shared zero-dependency `VirtualTable` primitive in `@hummingbird/design-system` for `10,000+` row rendering (`#/hosts` and `#/logs`), adds SLA & Capacity summary cards to `#/admin`, and delivers a consolidated 6-journey Playwright E2E suite (`ui/e2e/verify_critical_flows.py`).

**Critical Backend Route Discovery:** `11-CONTEXT.md` (D-01, D-02) and `11-01-PLAN.md` reference `/api/v1/promql/query`, `/api/v1/promql/query_range`, `/api/v1/promql/labels`, and `/api/v1/promql/series`. However, inspection of the actual FastAPI router (`api/app/routers/promql.py:29` and `api/app/main.py:39`) proves that `promql_router.router` is declared with `prefix="/api/v1"` — **not** `/api/v1/promql`! The live backend endpoints are:
- `GET|POST /api/v1/query` (`api/app/routers/promql.py:166-167`)
- `GET|POST /api/v1/query_range` (`api/app/routers/promql.py:199-200`)
- `GET|POST /api/v1/series` (`api/app/routers/promql.py:245-246`)
- `GET|POST /api/v1/labels` (`api/app/routers/promql.py:267-268`)
- `GET /api/v1/label/{name}/values` (`api/app/routers/promql.py:292`)

The frontend `promqlApi.ts` client **must** call `/api/v1/query`, `/api/v1/query_range`, `/api/v1/series`, `/api/v1/labels`, and `/api/v1/label/{name}/values` to match the real FastAPI backend.

**Primary recommendation:** Build Phase 11 in 4 focused waves: (1) `@hummingbird/design-system` `VirtualTable` + unit tests, (2) `#/metrics` Visual Metric Builder + PromQL Studio Drawer + Range/Instant/SSE + demo fixtures, (3) Operational MFE polish + `VirtualTable` wiring in `mfe-hosts` & `mfe-logs` + `AiEvidenceDrawer` native `Drawer` migration + `AdminView` SLA & Capacity cards + `mfe-topology` blast-radius preservation, and (4) `ui/e2e/verify_critical_flows.py` + full Vitest/tsc/vite build/Playwright verification.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| `VirtualTable` fixed-height windowing & ARIA keyboard nav | `@hummingbird/design-system` (Browser / Client) | `mfe-hosts`, `mfe-logs` | Shared zero-dependency primitive ensures consistent Charcoal/Alabaster styling, `rowindex` semantics, and O(viewport) DOM nodes across 10k+ row tables. |
| Visual Metric Builder & PromQL Studio (`#/metrics`) | `@hummingbird/mfe-metrics` (Browser / Client) | `api/app/routers/promql.py` + `metrics.py` | UI compiles visual selections (metric, aggregation, label filters) into valid PromQL expressions (`avg`, `sum`, `min`, `max`, `rate`, `avg_over_time`) or accepts raw PromQL; FastAPI compiles to parameterized ClickHouse SQL. |
| Live Push SSE streaming (`source=gateway`) | `api/app/routers/metrics.py` (API / Backend) | `@hummingbird/mfe-metrics` | Gateway SSE relay (`/api/v1/metrics/stream?source=gateway`) with automatic ClickHouse polling fallback (`metrics.py:126-152`) appends `event: sample` points to `metricsSlice`. |
| Guided RCA & Evidence Inspection (`#/incidents`) | `@hummingbird/mfe-incidents` (`AiEvidenceDrawer`) | `@hummingbird/design-system` `Drawer` | Migrating `AiEvidenceDrawer.tsx` from custom `<aside>` to native `<dialog closedby="any">` `Drawer` unifies Esc/backdrop dismissal and focus management. |
| SLA & Capacity Reports (`#/admin`) | `@hummingbird/mfe-admin` (`AdminView.tsx`) | `@hummingbird/design-system` `KpiSparkCard` | Renders compliance & capacity headroom summary strips alongside Entity Resolution, Audit Logs, and SSO Providers with `dataMode === 'demo'` parity. |
| Critical-Flow Air-Gap Verification | `ui/e2e/verify_critical_flows.py` (Playwright) | `vite preview` | Verifies all 6 journeys offline with `0` external requests, `0` console/page errors, Dark & Light themes, and desktop/mobile viewports. |

---

## Standard Stack

No new external npm or Python dependencies are required for Phase 11. All required packages are already installed and verified in `ui/package.json:15-40` and Python 3.11.9.

### Core (Already Installed)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `react` / `react-dom` | `^19.3.1` (`ui/package.json:23-24`) | MFE component rendering | Workspace runtime |
| `@stylexjs/stylex` | `^0.19.2` (`ui/package.json:20`) | Atomic CSS with `tokens.*` | Zero-runtime-injection StyleX build (`ui/vite.config.ts:33`) |
| `@reduxjs/toolkit` | `^2.16.0` (`ui/package.json:19`) | `combineSlices` lazy MFE state | Used by all MFE slices (`metricsSlice.ts`, `hostsSlice.ts`, etc.) |
| `echarts` | `^6.1.0` (`ui/package.json:22`) | Multi-series Range Chart in `MetricChart.tsx` | Already bundled in `mfe-metrics` (`MetricChart.tsx:2`) |
| `cytoscape` | `^3.35.0` (`ui/package.json:21`) | 2D Topology Graph (`TopologyGraph.tsx:2`) | Default 2D topology per `01-improvements.md §9` |
| `@microsoft/fetch-event-source` | `^2.0.1` (`ui/package.json:18`) | Auth-header SSE client (`metricsApi.ts:1`) | Supports `Authorization: Bearer` unlike native `EventSource` |
| `vitest` / `@testing-library/react` | `^5.1.2` / `^16.3.0` (`ui/package.json:32,39`) | Unit & component tests in `jsdom` | `npm --prefix ui test` |
| `playwright` (Python) | Installed (`python -c "import playwright"`) | Offline `vite preview` E2E verification | Matches `ui/e2e/verify_phase10_connections.py:17` |

**Installation:** None required (`0` new packages).

---

## Architecture Patterns

### System Architecture Diagram

```
[Browser: HashRouter]
   ├── #/metrics ──► Visual Metric Builder (default) + PromQL Studio Drawer
   │                    ├── uiShell.dataMode === 'demo' ──► Deterministic PromQL & SSE Fixtures
   │                    └── uiShell.dataMode === 'live' ──► /api/v1/query_range | /api/v1/query
   │                                                      + /api/v1/labels | /api/v1/series
   │                                                      + /api/v1/metrics/stream?source=gateway (SSE)
   ├── #/hosts   ──► HostInventoryView ──► VirtualTable (10,000+ rows, O(viewport) DOM)
   ├── #/logs    ──► LogExplorerView   ──► VirtualTable (keyboard nav + ARIA rowindex)
   ├── #/alerts  ──► AlertRuleBuilderView + KpiSparkCard/StatusPill + demoFixtures
   ├── #/incidents ► IncidentListView  ──► AiEvidenceDrawer (native <dialog> Drawer)
   ├── #/admin   ──► AdminView         ──► SLA & Capacity KpiSparkCard strip + Tabs
   └── #/topology  ► TopologyView      ──► 2D Cytoscape (default) + Blast-Radius highlight
```

### Pattern 1: PromQL API Contract (`api/app/routers/promql.py`)
Verified directly from `api/app/routers/promql.py:29-307` and `api/app/main.py:39`:
- **Router mount:** `prefix="/api/v1"` (`promql.py:29`), included directly in `create_app()` (`main.py:39`).
- **Supported PromQL syntax (`api/app/promql/parser.py:25-26`):**
  - Aggregators: `sum`, `avg`, `min`, `max` (with `by (...)`)
  - Range functions: `rate`, `avg_over_time`
  - Matchers: `=`, `!=`, `=~`, `!~` (with ReDoS guard)
- **Endpoints & exact JSON response shapes:**
  1. `GET|POST /api/v1/query` (`query`, optional `time`) → `{"status": "success", "data": {"resultType": "vector", "result": [{"metric": {"__name__": "...", "host_id": "...", ...}, "value": [float_ts, "str_val"]}]}}` (`promql.py:166-196`)
  2. `GET|POST /api/v1/query_range` (`query`, `start`, `end`, `step`) → `{"status": "success", "data": {"resultType": "matrix", "result": [{"metric": {...}, "values": [[float_ts, "str_val"], ...]}]}}` (`promql.py:199-242`)
  3. `GET|POST /api/v1/series` (`match[]`) → `{"status": "success", "data": [{"__name__": "...", "host_id": "...", ...}]}` (`promql.py:245-264`)
  4. `GET|POST /api/v1/labels` (`match[]`) → `{"status": "success", "data": ["__name__", "host_id", ...]}` (`promql.py:267-289`)
  5. `GET /api/v1/label/{name}/values` (`match[]`) → `{"status": "success", "data": ["val1", ...]}` (`promql.py:292-307`)
  - Error response (`400`): `{"status": "error", "errorType": "bad_data", "error": "..."}` (`promql.py:52-56`)
- **Live Push SSE (`api/app/routers/metrics.py:109-152` & `ui/packages/mfe-metrics/src/metricsApi.ts:73-128`):**
  - Endpoint: `GET /api/v1/metrics/stream?metric_name=...&host_id=...&since=...&source=gateway`
  - Emits `event: sample` with JSON payload `MetricPoint` (`{ timestamp, value, host_id, metric_name, unit }`).

### Pattern 2: Zero-Dependency `VirtualTable` in `@hummingbird/design-system`
To support `10,000+` rows smoothly without adding `@tanstack/react-virtual`:
- **Fixed-row-height windowing:**
  - Props: `rows: readonly T[]`, `columns: readonly VirtualTableColumn<T>[]`, `rowHeight?: number` (default `44`), `height?: number` (default `520`), `overscan?: number` (default `6`), `label: string`, `getRowKey: (row: T, index: number) => string`, `onRowActivate?: (row: T, index: number) => void`.
  - Scroll container (`role="region"`, `aria-label={label}`, `tabIndex={0}`, `style={{ height, overflowY: 'auto' }}`) tracks `scrollTop` via `onScroll`.
  - Window calculation:
    - `startIndex = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan)`
    - `visibleCount = Math.ceil(viewportHeight / rowHeight) + overscan * 2`
    - `endIndex = Math.min(rows.length, startIndex + visibleCount)`
    - `topSpacerHeight = startIndex * rowHeight`
    - `bottomSpacerHeight = Math.max(0, (rows.length - endIndex) * rowHeight)`
  - **ARIA & Keyboard Navigation (`D-04`):**
    - `<table role="grid" aria-rowcount={rows.length}>` with sticky `<thead>` (`position: 'sticky', top: 0, zIndex: 1`).
    - Each visible `<tr aria-rowindex={index + 1} data-row-index={index} tabIndex={activeIndex === index ? 0 : -1}>`.
    - `onKeyDown` on the container/tbody handles:
      - `ArrowDown`: `next = Math.min(rows.length - 1, activeIndex + 1)`
      - `ArrowUp`: `next = Math.max(0, activeIndex - 1)`
      - `PageDown`: `next = Math.min(rows.length - 1, activeIndex + pageStep)`
      - `PageUp`: `next = Math.max(0, activeIndex - pageStep)`
      - `Home` / `End`: `0` / `rows.length - 1`
      - `Enter` / `Space`: invokes `onRowActivate?.(rows[activeIndex], activeIndex)`
    - Auto-scrolls `scrollTop` if `next * rowHeight` falls outside `[scrollTop, scrollTop + viewportHeight - rowHeight]`.
  - **jsdom / Vitest compatibility:** In jsdom, `el.clientHeight` is `0` unless mocked, so fallback `const viewportHeight = containerHeight > 0 ? containerHeight : height` ensures Vitest renders the initial window (`0..~18` rows) deterministically without needing `ResizeObserver` mocks!

### Pattern 3: `uiShell.dataMode === 'demo'` & Native `Drawer` Parity
Following `ConnectionsHubView.tsx:48-86` (`mfe-connections`):
- Every operational MFE (`mfe-metrics`, `mfe-hosts`, `mfe-logs`, `mfe-alerts`, `mfe-incidents`, `mfe-admin`, `mfe-topology`) should read `const dataMode = useAppSelector((s) => s.uiShell.dataMode);`.
- When `dataMode === 'demo'`, load deterministic client-side fixtures immediately (including `10,000+` hosts in `mfe-hosts` via a fast deterministic generator `generateDemoHosts(10000)` and `2,500+` log entries in `mfe-logs`).
- When switching from `'demo'` back to `'live'`, immediately re-fetch live endpoints (using an `AbortController` + epoch guard as in `ConnectionsHubView.tsx:84-91`).
- In `AiEvidenceDrawer.tsx` (`mfe-incidents`), replace the custom `<div className="drawerBackdrop"><aside role="dialog">` (`AiEvidenceDrawer.tsx:86-92`) with `@hummingbird/design-system`'s `<Drawer open onClose={onClose} title="AI Root Cause Evidence" ...>` (`Dialog.tsx:16-25`) so Esc/backdrop (`closedby="any"`) works natively.

### Anti-Patterns to Avoid
- **Wrong PromQL URL prefix:** Do NOT call `/api/v1/promql/query*` — `api/app/routers/promql.py:29` mounts at `/api/v1/query*`, `/api/v1/labels`, `/api/v1/series`, `/api/v1/label/{name}/values`.
- **Rendering 10,000 `<tr>` nodes directly:** Never `.map()` over 10k rows without `VirtualTable` windowing.
- **StyleX shorthand properties:** Never use `border: '1px solid ...'`, `margin: '0 8px'`, or `padding: '4px 8px'` in `*.stylex.ts` — always use longhands (`borderWidth`, `borderStyle`, `borderColor`, `paddingBlock`, `paddingInline`, `marginTop`, etc.).
- **Replacing 2D Cytoscape default:** Keep `TopologyGraph` (2D Cytoscape) as the default in `mfe-topology` (`01-improvements.md §9`).

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Slide-over drawers & modals | Custom `<div backdrop><aside>` (`AiEvidenceDrawer.tsx:86`) | `Drawer` / `Modal` from `@hummingbird/design-system` | Native `<dialog closedby="any">`, focus trap, Esc handling, consistent Charcoal/Alabaster styling |
| KPI & SLA summary cards | Custom flex boxes with inline SVGs | `KpiSparkCard` & `StatusPill` from `@hummingbird/design-system` | Built-in `Sparkline`, tabular-nums mono typography, `prefers-reduced-motion` |
| Auth-header SSE streaming | Custom `fetch` stream reader or `EventSource` | `streamMetrics` (`@microsoft/fetch-event-source` in `metricsApi.ts:73`) | Handles `Authorization: Bearer`, reconnect/abort, `event: sample` parsing |
| Table virtualization library | Installing `@tanstack/react-virtual` or `react-window` | Zero-dependency `VirtualTable` in `@hummingbird/design-system` | Air-gap friendly, zero new dependencies, exact StyleX + ARIA `rowindex` control |

---

## Common Pitfalls

### Pitfall 1: PromQL Router Prefix Mismatch (`/api/v1/` vs `/api/v1/promql/`)
**What goes wrong:** Frontend calls `/api/v1/promql/query_range` and receives `404 Not Found` from FastAPI.
**Why it happens:** `11-CONTEXT.md` D-01/D-02 and `11-01-PLAN.md` wrote `/api/v1/promql/*`, but `api/app/routers/promql.py:29` defines `APIRouter(prefix="/api/v1", tags=["promql"])` and `api/app/main.py:39` mounts it without an extra prefix.
**How to avoid:** Use `/api/v1/query`, `/api/v1/query_range`, `/api/v1/series`, `/api/v1/labels`, and `/api/v1/label/{name}/values` in `metricsApi.ts` / `promqlApi.ts`.

### Pitfall 2: `VirtualTable` Rendering 0 Rows in Vitest `jsdom`
**What goes wrong:** `containerRef.current.clientHeight` is `0` in `jsdom`, causing `visibleCount = 0` and an empty `<tbody>` in unit tests.
**Why it happens:** `jsdom` does not perform layout, so `clientHeight` and `scrollHeight` return `0`.
**How to avoid:** Fallback to the `height` prop (`const effectiveHeight = measuredHeight > 0 ? measuredHeight : height`) when computing `visibleCount`.

### Pitfall 3: `VirtualTable` Sticky Header vs Table Layout
**What goes wrong:** Using `<div>` flex rows breaks `<table>` semantics or column alignment; using `<tbody>` spacers with `borderCollapse: 'collapse'` causes border artifacts.
**How to avoid:** Use `<table role="grid" aria-rowcount={rows.length}>` with `borderCollapse: 'separate'`, `borderSpacing: 0` (matching `Controls.tsx:125-126`), fixed `height` on `<tr style={{ height: rowHeight }}>`, and `<tr aria-hidden="true" style={{ height: topSpacerHeight }} />` / `bottomSpacerHeight` spacers.

### Pitfall 4: `MetricChart.tsx` Hardcoded Colors
**What goes wrong:** `MetricChart.tsx:52-63` currently uses hardcoded Tailwind slate/sky hexes (`#38bdf8`, `#0f172a`, `#1e293b`) instead of Charcoal/Alabaster palette (`#14B8A6` teal accent, `#181B20`/`#1E2228` surfaces).
**How to avoid:** Align `MetricChart.tsx` dark/light chart colors with `tokens.stylex.ts` Charcoal/Alabaster values and support multi-series `matrix` results from `/api/v1/query_range`.

---

## Code Examples

### PromQL Range Query Client (`metricsApi.ts`)
```typescript
// Source: api/app/routers/promql.py:199-242
export interface PromqlMatrixSeries {
  metric: Record<string, string>;
  values: [number, string][];
}

export interface PromqlQueryRangeResponse {
  status: 'success' | 'error';
  data?: {
    resultType: 'matrix';
    result: PromqlMatrixSeries[];
  };
  error?: string;
}

export async function fetchPromqlQueryRange(
  params: { query: string; start: string; end: string; step: string },
  token: string,
  signal?: AbortSignal,
): Promise<PromqlMatrixSeries[]> {
  const qs = new URLSearchParams(params).toString();
  const payload = await apiFetch<PromqlQueryRangeResponse>(`/api/v1/query_range?${qs}`, token, {
    method: 'GET',
    signal,
  });
  return payload.data?.result ?? [];
}
```

### Visual Builder Expression Compiler
```typescript
// Source: api/app/promql/parser.py:25-26 (_AGGREGATORS = sum|avg|min|max)
export function buildPromqlExpression(opts: {
  metric: string;
  aggregation: 'none' | 'avg' | 'sum' | 'min' | 'max';
  hostId?: string;
  byLabel?: string;
}): string {
  const matcher = opts.hostId?.trim() ? `{host_id="${opts.hostId.trim()}"}` : '';
  const selector = `${opts.metric}${matcher}`;
  if (opts.aggregation === 'none') {
    return selector;
  }
  const byClause = opts.byLabel?.trim() ? ` by (${opts.byLabel.trim()})` : '';
  return `${opts.aggregation}${byClause}(${selector})`;
}
```

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js & npm | UI lint, Vitest, Vite build | ✓ | Verified (`npm --prefix ui test` & `build` passed) | — |
| TypeScript (`tsc`) | `npm --prefix ui run lint` | ✓ | `^5.8.0` (`ui/package.json:37`) | — |
| Vitest + jsdom | `npm --prefix ui test` | ✓ | `^5.1.2` (`ui/package.json:39`) | — |
| Vite preview | `ui/e2e/verify_critical_flows.py` | ✓ | `^8.4.1` (`ui/package.json:38`) | — |
| Python + Playwright | `ui/e2e/verify_critical_flows.py` | ✓ | Python `3.11.9`, `playwright ok` | — |

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Unit / Component Framework | Vitest `5.1.2` + `@testing-library/react` `16.3.0` + `jsdom` `26.1.0` |
| Config file | `ui/vite.config.ts` (`test` block at lines `54-59`) |
| Quick run command | `npm --prefix ui test` |
| Full UI gate command | `npm --prefix ui run lint; if ($LASTEXITCODE -eq 0) { npm --prefix ui test }; if ($LASTEXITCODE -eq 0) { npm --prefix ui run build }` |
| E2E command | `python ui/e2e/verify_critical_flows.py` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| SAAS-05b | `VirtualTable` windowing, `rowindex`, `ArrowUp`/`ArrowDown`/`PageUp`/`PageDown` | unit | `npm --prefix ui test -- packages/design-system/src/__tests__/VirtualTable.test.tsx` | ❌ Wave 1 |
| SAAS-05a | `#/metrics` Visual Builder, PromQL Studio drawer, `/api/v1/query_range`, `/api/v1/query`, Live Push SSE, `dataMode === 'demo'` | unit | `npm --prefix ui test -- packages/mfe-metrics/src/MetricsView.test.tsx` | ❌ Wave 2 |
| SAAS-05b | `mfe-hosts` 10k+ demo dataset + `VirtualTable`, `mfe-logs` `VirtualTable`, `mfe-incidents` `AiEvidenceDrawer` native `Drawer`, `mfe-admin` SLA cards | unit | `npm --prefix ui test` | ⚠️ Partial (`AdminView.test.tsx` exists; new/updated tests in Wave 3) |
| SAAS-05a, SAAS-05b | 6 critical journeys against `vite preview` (`external=0`, `errors=0`, Dark/Light, `1440x900` + `375x812`) | e2e | `python ui/e2e/verify_critical_flows.py` | ❌ Wave 4 |

### Sampling Rate
- **Per task commit:** `npm --prefix ui run lint; npm --prefix ui test`
- **Per wave merge:** `npm --prefix ui run lint; npm --prefix ui test; npm --prefix ui run build`
- **Phase gate:** Full UI gate + `python ui/e2e/verify_critical_flows.py` green before `/gsd:verify-work`

### Wave 0 Gaps
- No Wave 0 infrastructure gaps — Vitest (`7` test files, `38` tests passing), `tsc --noEmit`, `vite build`, Python `3.11.9`, and Playwright are all operational on disk.

---

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | In-memory `auth.token` via `@hummingbird/shell` (`SignInModal`); zero `localStorage` token persistence |
| V5 Input Validation | yes | PromQL expressions sent as query params (`URLSearchParams`) to `api/app/routers/promql.py` (which enforces identifier allowlist + ReDoS guards in `parser.py:29-45`); React auto-escaping for all log/host/evidence strings (no `dangerouslySetInnerHTML`) |
| V6 Cryptography | no | Handled server-side |

### Known Threat Patterns for Frontend MFE Stack
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Stored/Reflected XSS in log bodies, host IDs, or topology labels | Tampering | React JSX text rendering only; verify XSS payloads (`<script>`, `onerror=`) render as literal text in `AppShell.test.tsx` & `TopologyView.test.tsx` |
| Air-gap exfiltration via external CDN fonts/scripts | Information Disclosure | All assets bundled locally; `verify_critical_flows.py` fails on any request outside `127.0.0.1:4173` / `localhost:4173` / `data:` / `blob:` |

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `PromqlStudio` should call `/api/v1/query*`, `/api/v1/labels`, `/api/v1/series` (matching `api/app/routers/promql.py:29`) rather than `/api/v1/promql/*` (written in `11-CONTEXT.md` D-01/D-02) | Summary, Architecture Patterns, Pitfall 1 | If a reverse proxy rewrote `/api/v1/promql/*`, `/api/v1/*` wouldn't match; however `ui/vite.config.ts:48` proxies `/api` directly to `127.0.0.1:8000`, so FastAPI's `/api/v1/query*` is the exact live route. |

---

## Sources

### Primary (HIGH confidence)
- `api/app/routers/promql.py:29-307` — Exact PromQL endpoint paths, query/POST form parameters, and JSON response schemas
- `api/app/main.py:39` — Router mount prefix verification
- `api/app/promql/parser.py:25-26` — Supported PromQL aggregators (`sum`, `avg`, `min`, `max`) and range functions (`rate`, `avg_over_time`)
- `api/app/routers/metrics.py:109-152` & `ui/packages/mfe-metrics/src/metricsApi.ts:73-128` — SSE `event: sample` stream contract
- `ui/packages/design-system/src/index.ts`, `Controls.tsx`, `Dialog.tsx`, `KpiSparkCard.tsx`, `StatusPill.tsx`, `tokens.stylex.ts` — Design system primitives and tokens
- `ui/packages/mfe-hosts/src/HostInventoryView.tsx`, `mfe-logs/src/LogExplorerView.tsx`, `mfe-alerts/src/AlertRuleBuilderView.tsx`, `mfe-incidents/src/IncidentListView.tsx`, `AiEvidenceDrawer.tsx`, `mfe-admin/src/AdminView.tsx`, `mfe-topology/src/TopologyView.tsx`, `TopologyGraph.tsx` — Current MFE implementations
- `ui/e2e/verify_phase10_connections.py` — Playwright `vite preview` air-gap E2E harness pattern
- Verified commands run in this session: `npm --prefix ui run lint`, `npm --prefix ui test` (7 files, 38 tests passed), `npm --prefix ui run build` (built in 3.73s), `python --version` (3.11.9), `python -c "import playwright; print('playwright ok')"`.

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all packages verified in `ui/package.json` and executed via `vitest` / `tsc` / `vite build`.
- Architecture: HIGH — every backend router, MFE component, and design-system primitive was read directly on disk.
- Pitfalls: HIGH — uncovered the `/api/v1/query*` vs `/api/v1/promql/*` prefix discrepancy and `AiEvidenceDrawer.tsx` custom `<aside>` migration need.

**Research date:** 2026-12-06
**Valid until:** 2027-01-05 (stable internal codebase)
