# Phase 11: Problems & RCA Hub, Performance Explorer, Estate & SLA Reports - Pattern Map

**Mapped:** 2026-12-06
**Files analyzed:** 15 (new + modified)
**Analogs found:** 15 / 15

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `ui/packages/design-system/src/primitives/VirtualTable.tsx` | component | transform / windowed-DOM | `ui/packages/design-system/src/primitives/Controls.tsx` (`TableRegion`) | role-match |
| `ui/packages/design-system/src/index.ts` | barrel / export | static | `ui/packages/design-system/src/index.ts` | exact |
| `ui/packages/design-system/src/__tests__/VirtualTable.test.tsx` | test | unit / DOM | `ui/packages/design-system/src/__tests__/Primitives.test.tsx` | exact |
| `ui/packages/mfe-metrics/src/metricsApi.ts` | service / API client | request-response + SSE | `ui/packages/mfe-connections/src/connectionsApi.ts` + `api/app/routers/promql.py` | exact |
| `ui/packages/mfe-metrics/src/PromqlStudio.tsx` | component | request-response | `ui/packages/mfe-connections/src/tabs/UniversalTelemetryTab.tsx` | role-match |
| `ui/packages/mfe-metrics/src/MetricsView.tsx` | component (view) | request-response + SSE + demo | `ui/packages/mfe-connections/src/ConnectionsHubView.tsx` | exact |
| `ui/packages/mfe-metrics/src/metrics.stylex.ts` | style | static tokens | `ui/packages/mfe-connections/src/connections.stylex.ts` | exact |
| `ui/packages/mfe-hosts/src/HostInventoryView.tsx` | component (view) | CRUD / virtualized + demo | `ui/packages/mfe-connections/src/ConnectionsHubView.tsx` + `DatabasesTab.tsx` | exact |
| `ui/packages/mfe-logs/src/LogExplorerView.tsx` | component (view) | request-response / virtualized + demo | `ui/packages/mfe-connections/src/ConnectionsHubView.tsx` + `DatabasesTab.tsx` | exact |
| `ui/packages/mfe-alerts/src/AlertRuleBuilderView.tsx` | component (view) | CRUD + demo | `ui/packages/mfe-connections/src/tabs/DatabasesTab.tsx` | exact |
| `ui/packages/mfe-incidents/src/IncidentListView.tsx` | component (view) | CRUD + demo | `ui/packages/mfe-connections/src/ConnectionsHubView.tsx` | exact |
| `ui/packages/mfe-incidents/src/AiEvidenceDrawer.tsx` | component (drawer) | request-response + demo | `ui/packages/design-system/src/primitives/Dialog.tsx` (`Drawer`) + `DatabasesTab.tsx` | exact |
| `ui/packages/mfe-admin/src/AdminView.tsx` | component (view) | CRUD + KPI summary + demo | `ui/packages/mfe-connections/src/ConnectionsHubView.tsx` + `KpiSparkCard.tsx` | exact |
| `ui/packages/mfe-topology/src/TopologyView.tsx` | component (view) | graph / read-only + demo | `ui/packages/mfe-topology/src/TopologyView.tsx` (preserve 2D Cytoscape default) | exact |
| `ui/e2e/verify_critical_flows.py` | test (E2E) | Playwright + mock backend | `ui/e2e/verify_phase10_connections.py` | exact |

---

## Pattern Assignments

### 1. `ui/packages/design-system/src/primitives/VirtualTable.tsx` (component, windowed-DOM)

**Analog:** `ui/packages/design-system/src/primitives/Controls.tsx` (`TableRegion`, lines 108-129, 189-201)

**Imports & StyleX longhand pattern** (`Controls.tsx` lines 1-13, 108-129):
```typescript
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import { tokens } from '../tokens.stylex';
```
- **Region wrapper** (`Controls.tsx` lines 108-122):
  ```typescript
  tableRegion: {
    overflowX: 'auto',
    maxWidth: '100%',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: tokens.borderSubtle,
    borderRadius: tokens.radiusMd,
    backgroundColor: tokens.bgSurface,
    ':focus-visible': {
      outlineWidth: '2px',
      outlineStyle: 'solid',
      outlineColor: tokens.accentPrimary,
      outlineOffset: '2px',
    },
  },
  ```
- **Zero-dependency fixed-row-height windowing contract (D-04):**
  - Props: `label: string`, `rows: readonly T[]`, `columns: readonly VirtualTableColumn<T>[]`, `rowHeight?: number` (default `44`), `viewportHeight?: number` (default `520`), `overscan?: number` (default `8`), `getRowKey: (row: T, index: number) => string`, `onRowActivate?: (row: T, index: number) => void`.
  - Window math: `startIndex = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan)`, `endIndex = Math.min(rows.length, Math.ceil((scrollTop + viewportHeight) / rowHeight) + overscan)`.
  - Spacer rows or `paddingTop` / `paddingBottom` (`startIndex * rowHeight` and `(rows.length - endIndex) * rowHeight`) inside `<tbody>` so native `<table>` semantics (`aria-rowcount={rows.length}`, `aria-rowindex={index + 1}` on each `<tr>`) are preserved.
  - Keyboard navigation on the scrollable container (`tabIndex={0}`, `role="region"`, `aria-label={label}`): `ArrowDown`, `ArrowUp`, `PageDown`, `PageUp`, `Home`, `End`, and `Enter` to invoke `onRowActivate`.

**Barrel export** (`ui/packages/design-system/src/index.ts` lines 8-22):
```typescript
export {
  VirtualTable,
  type VirtualTableColumn,
  type VirtualTableProps,
} from './primitives/VirtualTable';
```

**Unit test analog:** `ui/packages/design-system/src/__tests__/Primitives.test.tsx` (lines 1-65):
- Uses `@testing-library/react`, `@testing-library/jest-dom/vitest`, `vitest` (`describe`, `it`, `expect`, `vi`).
- Verify with 10,000+ rows that only a small window of `<tr>` elements is rendered in the DOM, `aria-rowcount="10000"` and `aria-rowindex` match, and `ArrowDown`/`PageDown` updates active row and scroll offset.

---

### 2. `ui/packages/mfe-metrics/src/metricsApi.ts`, `PromqlStudio.tsx`, `MetricsView.tsx`, `metrics.stylex.ts` (`#/metrics` — `SAAS-05a`)

**Analogs:**
- Backend contract: `api/app/routers/promql.py` (lines 166-307)
- Frontend MFE lifecycle & demo parity: `ui/packages/mfe-connections/src/ConnectionsHubView.tsx` (lines 46-155)
- StyleX longhand tokens: `ui/packages/mfe-connections/src/connections.stylex.ts` (lines 1-160)

**Backend PromQL HTTP API v1 endpoints (`api/app/routers/promql.py`):**
- `GET|POST /api/v1/promql/query?query=...&time=...` (lines 166-196) -> `{ status: "success", data: { resultType: "vector", result: Array<{ metric: Record<string, string>, value: [number, string] }> } }`
- `GET|POST /api/v1/promql/query_range?query=...&start=...&end=...&step=...` (lines 199-242) -> `{ status: "success", data: { resultType: "matrix", result: Array<{ metric: Record<string, string>, values: Array<[number, string]> }> } }`
- `GET|POST /api/v1/promql/series?match[]=...` (lines 245-264) -> `{ status: "success", data: Array<Record<string, string>> }`
- `GET|POST /api/v1/promql/labels?match[]=...` (lines 267-289) -> `{ status: "success", data: string[] }`
- `GET /api/v1/promql/label/{name}/values` (lines 292-307) -> `{ status: "success", data: string[] }`
- Error shape (lines 52-56): HTTP 400 `{ status: "error", errorType: "bad_data", error: string }`.

**API client pattern** (`ui/packages/mfe-connections/src/connectionsApi.ts` line 1 + `mfe-metrics/src/metricsApi.ts` lines 1-120):
- Use `apiFetch` from `@hummingbird/shell` (or `fetch` with `Authorization: Bearer ${token}` as in `metricsApi.ts` lines 53-60) and preserve `streamMetrics` (`@microsoft/fetch-event-source`, lines 73-120) for `/api/v1/metrics/stream?source=gateway`.

**`dataMode === 'demo'` + `AbortController` + epoch guard pattern** (`ConnectionsHubView.tsx` lines 48-154):
```typescript
const dataMode = useAppSelector((s) => s.uiShell.dataMode);
const activeTenantId = useAppSelector((s) => s.uiShell.activeTenantId);
const token = useAppSelector((s) => s.auth.token);
const prevDataModeRef = useRef(dataMode);
const epochRef = useRef(0);

useEffect(() => {
  const prevMode = prevDataModeRef.current;
  prevDataModeRef.current = dataMode;

  if (dataMode === 'demo') {
    epochRef.current += 1;
    // Dispatch deterministic client-side fixtures (0 network calls)
    return;
  }

  if (prevMode === 'demo') {
    // Reset demo state before live fetch
  }

  epochRef.current += 1;
  const currentEpoch = epochRef.current;
  const controller = new AbortController();
  // Fetch live endpoints, guarding with: if (controller.signal.aborted || currentEpoch !== epochRef.current) return;
  return () => {
    controller.abort();
  };
}, [dataMode, activeTenantId, token, dispatch]);
```
- **Visual Metric Builder (default) + PromQL Studio drawer/mode (D-01, D-02):**
  - Default view: Visual Metric Builder (metric selector, aggregation `avg`/`max`/`min`/`sum`/`rate`, host/label filters) + `MetricChart` (Range Chart) + Instant Table (`TableRegion` or `VirtualTable`) + Live Push SSE toggle (`/api/v1/metrics/stream?source=gateway` vs `clickhouse` backfill).
  - Toggleable **PromQL Studio** (`PromqlStudio.tsx`, rendered inline or inside `@hummingbird/design-system` `Drawer`) with raw PromQL expression input, label/series autocomplete chips from `/api/v1/promql/labels` and `/api/v1/promql/series`, and Range Chart / Instant Table execution.

**StyleX cleanup required in `metrics.stylex.ts`:**
- Line 40: replace `padding: tokens.spaceMd` with `paddingBlock: tokens.spaceMd, paddingInline: tokens.spaceMd`.
- Line 56: replace `margin: 0` with `marginTop: 0, marginRight: 0, marginBottom: 0, marginLeft: 0`.

---

### 3. `ui/packages/mfe-hosts/src/HostInventoryView.tsx` & `hosts.stylex.ts` (`#/hosts` — `SAAS-05b`)

**Analogs:**
- `ui/packages/mfe-connections/src/ConnectionsHubView.tsx` (lines 48-154 for `dataMode === 'demo'` & `kpiStrip`)
- `ui/packages/design-system/src/primitives/VirtualTable.tsx` (D-04, D-05)
- `ui/packages/design-system/src/primitives/KpiSparkCard.tsx` & `StatusPill.tsx` & `Drawer` (`Dialog.tsx` lines 271-323)

**Pattern upgrades:**
- Add `KpiSparkCard` summary strip (Total Hosts, Online, Stale/Offline, Total Metrics/s) using `connectionsStyles.kpiStrip` (`gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))'`).
- Replace `TableRegion` + `.map()` (`HostInventoryView.tsx` lines 93-125) with `VirtualTable` so `10,000+` hosts render with constant DOM node count.
- Replace `Badge` (`HostInventoryView.tsx` line 111) with `StatusPill` (`pulse={host.status === 'online'}`).
- Add native `<dialog closedby="any">` `Drawer` (`@hummingbird/design-system`) for host detail inspection (OS, agent version, last seen, quick drill buttons to `#/metrics` and `#/logs`).
- When `uiShell.dataMode === 'demo'`, generate a deterministic `10,000+`-host dataset (e.g., `10_000` hosts: `prod-core-00001`..`prod-core-10000`) client-side with zero API calls, and re-fetch `/api/v1/hosts` immediately when switched back to `'live'`.
- **StyleX cleanup in `hosts.stylex.ts`:** replace `margin: 0` (line 18) and `padding: tokens.spaceMd` (line 51) with longhand properties.

---

### 4. `ui/packages/mfe-logs/src/LogExplorerView.tsx` & `logs.stylex.ts` (`#/logs` — `SAAS-05b`)

**Analogs:**
- `ui/packages/mfe-connections/src/ConnectionsHubView.tsx` (`dataMode === 'demo'`)
- `ui/packages/design-system/src/primitives/VirtualTable.tsx` (D-05)
- `ui/packages/design-system/src/primitives/Dialog.tsx` (`Drawer`) & `StatusPill.tsx`

**Pattern upgrades:**
- Add `KpiSparkCard` summary strip (Total Logs, Errors/Fatal, Warnings, Active Hosts).
- Replace `TableRegion` (`LogExplorerView.tsx` line 119) with `VirtualTable` for virtualized log row rendering.
- Replace `Badge` with `StatusPill` for severity (`FATAL`/`ERROR` -> `crit`, `WARN` -> `warn`, `INFO` -> `info`).
- Add native `Drawer` to inspect full structured JSON/attributes of a selected log line.
- Honor `uiShell.dataMode === 'demo'` with deterministic log fixtures (including `ERROR`/`FATAL` entries matching `hostId` and `severity` filters).

---

### 5. `ui/packages/mfe-alerts/src/AlertRuleBuilderView.tsx` & `alerts.stylex.ts` (`#/alerts`)

**Analogs:**
- `ui/packages/mfe-connections/src/tabs/DatabasesTab.tsx` (lines 48-150: `StatusPill`, native `Drawer` for rule creation/editing, `ToastRegion` notifications, `dataMode === 'demo'` local mutations)

**Pattern upgrades:**
- Add `KpiSparkCard` summary strip (Active Rules, Firing/Critical, Warning, Muted/Disabled).
- Replace `Badge` with `StatusPill` (`enabled` -> `ok` + `pulse`, disabled -> `neutral`; severity -> `crit`/`warn`/`info`).
- Support `Drawer` or `Modal` for rule creation/preview and `ToastRegion` for create/toggle/delete feedback.
- Honor `uiShell.dataMode === 'demo'` with deterministic alert rule fixtures and local state mutations (create/toggle/delete without API calls), re-fetching on switch to `'live'`.

---

### 6. `ui/packages/mfe-incidents/src/IncidentListView.tsx`, `AiEvidenceDrawer.tsx`, `incidents.stylex.ts` (`#/incidents`)

**Analogs:**
- `ui/packages/design-system/src/primitives/Dialog.tsx` (`Drawer`, lines 271-323)
- `ui/packages/mfe-connections/src/ConnectionsHubView.tsx` (`dataMode === 'demo'`)

**Critical replacement in `AiEvidenceDrawer.tsx`:**
- Currently `AiEvidenceDrawer.tsx` lines 85-92 use a hand-rolled `<div {...stylex.props(incidentsStyles.drawerBackdrop)}><aside role="dialog" aria-modal="true" ...>`.
- **Replace** with `@hummingbird/design-system` `Drawer` (`open={Boolean(incident)}`, `onClose={onClose}`, `title="AI Root Cause Evidence"`, `description={...}`, `side="right"`, `footer={...}`), which renders native `<dialog closedby="any">` in the browser top layer with Esc/backdrop close and focus management.
- **StyleX cleanup in `incidents.stylex.ts`:** remove obsolete `drawerBackdrop`/`drawerPanel` or convert `margin: 0` (lines 18, 35), `margin: '4px 0 0'` (line 41), `padding: tokens.spaceMd` (line 53), `padding: tokens.spaceLg` (line 78) to longhand properties.
- Honor `uiShell.dataMode === 'demo'` in both `IncidentListView.tsx` and `AiEvidenceDrawer.tsx` (deterministic incidents + deterministic RCA summary, confidence, root cause entity, and cited evidence IDs with 0 network calls).
- Add `KpiSparkCard` summary strip and `StatusPill` for incident severity & status.

---

### 7. `ui/packages/mfe-admin/src/AdminView.tsx` & `admin.stylex.ts` (`#/admin`)

**Analogs:**
- `ui/packages/design-system/src/primitives/KpiSparkCard.tsx` (lines 6-160) & `StatusPill.tsx`
- `ui/packages/mfe-connections/src/ConnectionsHubView.tsx` (`dataMode === 'demo'`)

**Pattern upgrades (D-06, D-07):**
- Add **SLA & Capacity Reports** summary cards (`KpiSparkCard` + `StatusPill`) at the top of `AdminView.tsx` alongside existing Entity Resolution / Audit Logs / SSO Providers tabs:
  - e.g., Fleet SLA Uptime (`99.98%`, `deltaTone="ok"`), Ingestion Headroom (`68%` capacity, `deltaTone="ok"`), Storage Retention (`30d` ClickHouse / `7d` Hot, `deltaTone="neutral"`), Entity Resolution Match Rate (`94.2%`, `deltaTone="ok"`).
- Replace `Badge` with `StatusPill` in resolution candidates, merge links, audit logs, and SSO provider tables.
- Honor `uiShell.dataMode === 'demo'` with deterministic resolution candidates, merge links, audit logs, SSO providers, and SLA/Capacity metrics.

---

### 8. `ui/packages/mfe-topology/src/TopologyView.tsx` (`#/topology` — D-08)

**Analog:** `ui/packages/mfe-topology/src/TopologyView.tsx` (lines 61-65, 108-120)

**Pattern verification & demo parity:**
- Preserve `activeTab = 'map'` (line 61) and `layoutName = 'cose'` (line 64) as the default **2D Cytoscape** (`TopologyGraph`) view with blast-radius highlighting.
- Add `uiShell.dataMode === 'demo'` support so `#/topology` renders a deterministic multi-node/edge topology + CMDB diff offline in Pitch Demo mode (for `verify_critical_flows.py` journey 6) and re-fetches `/api/v1/topology` + `/api/v1/topology/cmdb-diff` when switched to `'live'`.

---

### 9. `ui/e2e/verify_critical_flows.py` (Playwright E2E — D-09)

**Analog:** `ui/e2e/verify_phase10_connections.py` (lines 19-105, 680-882)

**Concrete harness patterns to copy directly:**
- `start_preview_server(ui_dir)` / `stop_preview_server(proc)` / `wait_for_server(BASE_URL)` (`verify_phase10_connections.py` lines 28-76) running `vite preview --port 4173 --strictPort --host 127.0.0.1`.
- Air-gap request interception (`ALLOWED_PREFIXES` lines 20-25): track `external_requests`, `woff2_200_urls`, `console_errors`, `page_errors`.
- `assert_canvas_bg(page, "rgb(18, 20, 23)", "Charcoal Dark")` and `assert_canvas_bg(page, "rgb(245, 246, 248)", "Alabaster Light")` (lines 96-105, 853, 858).
- `assert_no_horizontal_overflow(page, ...)` across `{"width": 1440, "height": 900}` and `{"width": 375, "height": 812}` (lines 78-94, 849-860).
- Stateful mock backend routing `/api/v1/*` (`promql/*`, `metrics/*`, `hosts`, `logs`, `alerts/*`, `incidents/*`, `rca/*`, `resolution/*`, `audit/*`, `sso/*`, `topology/*`, `connections/*`, `telemetry/*`) + 6 journeys per D-09:
  1. `SignInModal` (`API Bearer` + `MNC Demo`)
  2. `#/connections` onboarding / dry-run test
  3. `#/metrics` Visual Builder + PromQL Studio `query_range` + Live Push toggle
  4. `#/hosts` `10,000+` virtualized scroll/filter (`aria-rowcount` + DOM row count bounded)
  5. `#/alerts` -> `#/incidents` -> `AiEvidenceDrawer` (`dialog[open][closedby="any"]`) inspection
  6. `#/admin` SLA & Capacity cards + `#/topology` 2D Cytoscape default

---

## Shared Patterns

### 1. Charcoal / Alabaster StyleX Longhand-Only Rules
**Source:** `ui/packages/design-system/src/primitives/Dialog.tsx` (lines 28-43) & `ui/packages/mfe-connections/src/connections.stylex.ts` (lines 1-69)
**Apply to:** All `.stylex.ts` files and `VirtualTable.tsx`
- **NEVER** use CSS shorthand properties (`margin`, `padding`, `border`, `background`, `outline`, `inset`) in `stylex.create({...})`.
- Always use `tokens.*` from `@hummingbird/design-system/tokens.stylex` (zero hardcoded hex colors in MFE styles).
- Always include `fontFamily: tokens.fontMono` and `fontVariantNumeric: 'tabular-nums'` on numeric/timestamp/metric cells.

### 2. Native Top-Layer `Drawer` & `Modal` (`<dialog closedby="any">`)
**Source:** `ui/packages/design-system/src/primitives/Dialog.tsx` (lines 218-323) & `ui/packages/mfe-connections/src/tabs/DatabasesTab.tsx` (lines 75-103)
**Apply to:** `AiEvidenceDrawer.tsx`, `PromqlStudio.tsx` (if drawer mode), `HostInventoryView.tsx`, `LogExplorerView.tsx`, `AlertRuleBuilderView.tsx`
- Import `{ Drawer, Modal }` from `@hummingbird/design-system`. Never hand-roll `position: fixed; inset: 0` backdrop divs.

### 3. `uiShell.dataMode === 'demo'` Pitch Demo Parity + Live Reload
**Source:** `ui/packages/mfe-connections/src/ConnectionsHubView.tsx` (lines 48-154)
**Apply to:** `MetricsView.tsx`, `HostInventoryView.tsx`, `LogExplorerView.tsx`, `AlertRuleBuilderView.tsx`, `IncidentListView.tsx`, `AiEvidenceDrawer.tsx`, `AdminView.tsx`, `TopologyView.tsx`
- Guard every `useEffect` fetch with `if (dataMode === 'demo')` -> load deterministic client-side fixtures (0 network calls).
- Track `prevDataModeRef` and `epochRef` + `AbortController` so toggling back to `'live'` resets demo state and immediately fetches live API endpoints without stale-response races.

### 4. `KpiSparkCard` + `StatusPill` + `ToastRegion` Operational Polish
**Source:** `ui/packages/design-system/src/primitives/KpiSparkCard.tsx` (lines 6-160), `StatusPill.tsx` (lines 4-120), `ConnectionsHubView.tsx` (lines 55-66)
**Apply to:** `HostInventoryView.tsx`, `LogExplorerView.tsx`, `AlertRuleBuilderView.tsx`, `IncidentListView.tsx`, `AdminView.tsx`
- Use `kpiStrip` (`display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: tokens.spaceMd`) for top-of-view KPI & SLA cards.
- Use `StatusPill` (`ok` | `warn` | `crit` | `info` | `neutral`, optional `pulse`) instead of plain `Badge` for live/health/severity states.

---

## Metadata

**Analog search scope:** `ui/packages/design-system/src/`, `ui/packages/mfe-connections/src/`, `ui/packages/mfe-{metrics,hosts,logs,alerts,incidents,admin,topology}/src/`, `ui/e2e/`, `api/app/routers/promql.py`
**Files scanned:** 18
**Pattern extraction date:** 2026-12-06
