# Phase 27 (U6): Metrics (replaces Performance) - Research

**Researched:** 2026-12-07
**Domain:** React 19 / TypeScript / StyleX / ECharts 6.1 / FastAPI PromQL & Metrics Streaming UI
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **U6-01: Friendly metric picker (`F-16`)**
  - Searchable catalog with human names (`"CPU usage"`, `"Memory usage"`, `"Disk free space"`, `"Network received"`, `"Load average"`, etc.), categories (`CPU`, `Memory`, `Disk`, `Network`, `Process`, `Custom`), units (`%`, `bytes/s`, `ms`, `count`), and description; raw metric name (`system.cpu.utilization`) available in details/tooltip.
- **U6-02: Target picker (`F-17`)**
  - Searchable multi-select of hosts / groups / tags instead of free text (`dev-host-01`); supports `"Compare servers"` (multi-host overlay on the chart).
- **U6-03: Time controls**
  - Presets (`5m`, `15m`, `1h`, `6h`, `24h`, `7d`, `30d`), custom range picker, `"Compare to previous period / yesterday"` overlay toggle, and auto-refresh toggle with interval selector (`10s`, `30s`, `1m`, `Off`).
- **U6-04: Plain aggregation**
  - `"Show: Each reading / Average / Max / Min / 95th percentile"` (replacing `"Raw (none)"`); `"Group by: None / Host / Tag"`.
- **U6-05: Chart upgrades (`F-25`, `F-35`)**
  - Legend with series toggles, hover tooltip with exact value + formatted timestamp, units on Y-axis, threshold lines (loaded from `/api/v1/alerts/rules` matching the selected metric), zoom/pan + brush-to-select-range, and anomaly/deploy/change markers when events exist.
- **U6-06: Live vs history made automatic (`F-14`)**
  - Remove `"Live Push / ClickHouse"` source selector; auto-use live SSE stream for recent windows (`5m` / `15m` when enabled/available) and historical queries for longer windows; show `"Live"` indicator via `FreshnessBadge` ONLY when stream is connected and error-free.
- **U6-07: Actions from the chart**
  - `"Create alert from this"` (deep-links to `#/alert-rules?metric=...&threshold=...`), `"Add to dashboard"` (saves/pins view or opens feedback), `"Copy link"` (encodes metric/targets/window/agg into URL hash query params), `"Export CSV / PNG"`, and `"Open related logs for this time range"` (deep-links to `#/logs?host=...`).
- **U6-08: Query Studio (advanced)**
  - PromQL editor (`PromqlStudio`) behind an `"Advanced query"` toggle with autocomplete, explain, examples, plain-English error messages, and unsupported-function notes (from `docs/promql-support.md`).
- **U6-09: Table view**
  - `"Instant table"` renamed `"Table"`; sortable, with `Series / Host`, `Latest`, `Min`, `Max`, `Avg` columns.
- **U6-10: Starter views**
  - Prebuilt `"Server health"`, `"Network interface traffic"`, and `"Disk space"` starter views per target type.

### Constraints & Hard Rules
- **Truthful data only:** Zero hardcoded metrics/thresholds/anomalies — thresholds come from real `/api/v1/alerts/rules` (or `none` if none exist), hosts/tags come from `/api/v1/hosts`, and metrics catalog merges known friendly definitions with live `/api/v1/metrics/labels` / PromQL series names.
- **Offline / Air-gapped:** Zero external CDNs, fonts, scripts, or images.
- **Preserve U0–U5 guarantees:** Keep `MetricsView.test.tsx`, `ErrorPanel`, `FreshnessBadge`, `PageHeader`, `TechnicalDetails`, `DEMO DATA` isolation, and all Playwright EE/E2E specs passing.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| U6-01 | Friendly metric picker (`F-16`) | Replace `METRIC_OPTIONS` `<Select>` (`MetricsView.tsx:66-73, 460-470`) with searchable catalog merging friendly metadata + `/api/v1/label/__name__/values` (`metricsApi.ts:182-200`) |
| U6-02 | Target picker (`F-17`) | Replace `<Input placeholder="dev-host-01">` (`MetricsView.tsx:488-496`) with searchable multi-select backed by `/api/v1/hosts` (`hosts.py:22-39`, `storage.py:170-191` providing `host_id`, `group`, `tags`, `host_type`) |
| U6-03 | Time controls | Extend `TimeWindow` (`metricsApi.ts:4`) to `'5m' \| '15m' \| '1h' \| '6h' \| '24h' \| '7d' \| '30d' \| 'custom'`, add custom `start`/`end`, `"Compare to previous period / yesterday"` overlay via shifted `fetchPromqlQueryRange`, and auto-refresh timer (`10s`/`30s`/`1m`/`Off`) |
| U6-04 | Plain aggregation | Update `AGGREGATION_OPTIONS` (`MetricsView.tsx:75-81`) to `"Each reading"`, `"Average"`, `"Max"`, `"Min"`, `"95th percentile"` + `"Group by: None / Host / Tag"`; extend `api/app/promql/parser.py:25` & `compiler.py:22-27` for `p95`/`quantile` (or `quantile(0.95, ...)`) |
| U6-05 | Chart upgrades (`F-25`, `F-35`) | Upgrade `MetricChart.tsx:128-156` ECharts config: `legend` toggles, formatted `tooltip`, Y-axis `unit`, `markLine` from `/api/v1/alerts/rules` (`alerts.py:431-437`), `dataZoom` + `brush` (`toolbox`), and `markPoint` for real change/audit events |
| U6-06 | Live vs history made automatic (`F-14`) | Remove `STREAM_SOURCES` (`MetricsView.tsx:84-87, 515-530`); auto-connect `streamMetrics` only for `5m`/`15m` live windows; use `fetchPromqlQueryRange` for longer/custom windows |
| U6-07 | Actions from the chart | Add chart action bar: `"Create alert from this"` (`#/alert-rules?metric=...&threshold=...`), `"Add to dashboard"`, `"Copy link"` (URL hash params), `"Export CSV / PNG"` (`chart.getDataURL()` + CSV blob), `"Open related logs"` (`#/logs?host=...`) |
| U6-08 | Query Studio (advanced) | Rename `"PromQL Studio"` trigger (`MetricsView.tsx:561`) to `"Advanced query"` (or keep accessible alias), add autocomplete, plain-English `PromQLError` translator, examples, and `docs/promql-support.md:5-17` support notes |
| U6-09 | Table view | Rename `"Instant Table"` (`MetricsView.tsx:549`) to `"Table"`; use `DataTable` (`DataTable.tsx:13`) sorting with `Series / Host`, `Latest`, `Min`, `Max`, `Avg` columns computed from `matrixSeries`/`points`/`instantSamples` |
| U6-10 | Starter views | Add `"Server health"`, `"Network interface traffic"`, and `"Disk space"` preset pills that configure metric, aggregation, and window per target type |
</phase_requirements>

## Summary

`ui/packages/mfe-metrics/` already has a clean Redux Toolkit + ECharts 6.1.0 + StyleX + `@hummingbird/design-system` foundation (`MetricsView.tsx`, `MetricChart.tsx`, `PromqlStudio.tsx`, `metricsApi.ts`, `metricsSlice.ts`, `metrics.stylex.ts`), with 5/5 passing Vitest unit tests in `MetricsView.test.tsx`. However, the current UI exposes raw PromQL/ClickHouse concepts (`system.cpu.utilization`, `avg by (host_id)`, `dev-host-01` free-text input, `Live / History` stream source toggle, `PromQL Studio` button, `Instant Table` label, and a single-line ECharts chart with no legend, zoom, threshold lines, or export actions).

On the backend, `/api/v1/query_range`, `/api/v1/query`, `/api/v1/labels`, `/api/v1/label/{name}/values`, and `/api/v1/series` (`api/app/routers/promql.py`) already support arbitrary `start`/`end`/`step` timestamps, regex matchers (`=~` for multi-host comparison), and `by (...)` grouping (`compiler.py:104-125`). Two small backend gaps exist for full `U6-03`/`U6-04` parity:
1. `api/app/routers/metrics.py:22-40` restricts `window` to `Literal["15m", "1h", "6h"]`, whereas `promql.py:202-243` (`/api/v1/query_range`) already supports any `start`/`end` range (including `5m`, `24h`, `7d`, `30d`, and custom ranges) and selects `metrics_samples` / `metrics_1m` / `metrics_5m` / `metrics_1h` automatically (`compiler.py:39-47`).
2. `api/app/promql/parser.py:25` and `api/app/promql/compiler.py:22-27` only allow `sum`, `avg`, `min`, `max` aggregators — **95th percentile (`p95`) is not yet supported** in the PromQL compiler. Adding `p95` (e.g., `quantile(0.95, ...)` or `p95` aggregation mapped to ClickHouse `quantile(0.95)(r.value)`) is a small, high-value backend extension; otherwise `p95` can be computed client-side when raw samples are fetched, with server-side PromQL `quantile(0.95, ...)` strongly preferred for `24h`/`7d`/`30d` windows.

**Primary recommendation:** Route all historical/aggregated/multi-host/compare queries through `/api/v1/query_range` (`fetchPromqlQueryRange`), use `/api/v1/metrics/query` + `/api/v1/metrics/stream` automatically only for live `5m`/`15m` raw single-stream mode, load hosts/tags from `/api/v1/hosts` and thresholds from `/api/v1/alerts/rules`, and add `quantile` (`0.95`) support in `api/app/promql/` so 95th percentile works server-side across all windows.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Friendly metric catalog & formatting | Browser / Client (`mfe-metrics`) | API (`/api/v1/label/__name__/values`) | Human names, categories, units, and descriptions live in a client catalog merged with live discovered metric names |
| Target discovery (hosts, groups, tags) | API / Backend (`/api/v1/hosts`) | Browser / Client (`mfe-metrics`) | `/api/v1/hosts` (`storage.py:170-191`) already returns `host_id`, `group`, `tags`, `host_type`, `status` |
| Time-series queries & aggregations | API / Backend (`/api/v1/query_range`) | Database (ClickHouse `metrics_samples`, `metrics_1m/5m/1h`) | `compiler.py:39-47` selects optimal rollup table by `step_seconds` and enforces `tenant_id` isolation |
| Live streaming (`5m`/`15m`) | API / Backend (`/api/v1/metrics/stream`) | Browser / Client (`streamMetrics`) | SSE stream relays gateway live hub or ClickHouse polling (`metrics.py:110-153`) |
| Alert threshold lines | API / Backend (`/api/v1/alerts/rules`) | Browser / Client (`MetricChart`) | Existing `GET /api/v1/alerts/rules` (`alerts.py:431-437`) returns `metric_name`, `operator`, `threshold`, `severity`, `enabled` |
| Chart rendering, zoom, brush, export | Browser / Client (`MetricChart.tsx`) | — | ECharts 6.1.0 renders canvas/SVG, `dataZoom`, `brush`, `markLine`, `markPoint`, and `getDataURL()` PNG export |
| Deep-links & URL state | Browser / Client (`mfe-metrics`, `react-router`) | — | Hash query params (`useSearchParams`) enable `"Copy link"`, `"Create alert"`, and `"Open related logs"` |

## Standard Stack

All required libraries are already installed in `ui/package.json` and `ui/packages/mfe-metrics/package.json` — **zero new external packages** are needed.

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `react` / `react-dom` | `^19.3.1` (`ui/package.json:27-28`) | UI rendering | Project standard |
| `@reduxjs/toolkit` | `^2.16.0` (`ui/package.json:20`) | `metricsSlice` lazy-injected state | Project standard (`combineSlices`) |
| `@stylexjs/stylex` | `^0.19.2` (`ui/package.json:21`) | Zero-runtime CSS-in-JS | Project standard (`metrics.stylex.ts`) |
| `echarts` | `^6.1.0` (`ui/package.json:26`) | Interactive time-series chart, `dataZoom`, `brush`, `markLine`, `markPoint`, PNG export | Already used in `MetricChart.tsx:2` |
| `@microsoft/fetch-event-source` | `^2.0.1` (`ui/package.json:19`) | Authenticated SSE live streaming | Already used in `metricsApi.ts:1` |
| `@hummingbird/design-system` | `*` (`mfe-metrics/package.json:9`) | `PageHeader`, `Card`, `Button`, `Input`, `Select`, `DataTable`, `Drawer`, `ErrorPanel`, `FreshnessBadge`, `TechnicalDetails`, `EmptyState`, `PopoverMenu`, `ToastRegion` | Project design system (`design-system/src/index.ts:1-73`) |
| `react-router` | `^8.5.3` (`ui/package.json:30`) | `useNavigate`, `useSearchParams` for deep-links and URL state | Project router (`AppRouter.tsx`) |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| ECharts `dataZoom` + `brush` | Custom SVG overlay | Hand-rolling zoom/brush/tooltip breaks canvas performance and theme parity; ECharts 6.1.0 has built-in support |
| Client-side `p95` on raw samples | Server-side ClickHouse `quantile(0.95)` in `compiler.py` | Client-side `p95` fails on rollup windows (`24h`/`7d`/`30d` use `metrics_1m`/`5m`/`1h`); server-side is accurate and fast |

## Architecture Patterns

### 1. Current `mfe-metrics` Architecture (`ui/packages/mfe-metrics/src/`)

- **`MetricsView.tsx` (649 lines):**
  - **Metric Selector (`MetricsView.tsx:66-73, 458-471`):** Hardcoded `METRIC_OPTIONS` (6 raw names: `system.cpu.utilization`, `system.memory.utilization`, `system.disk.utilization`, `system.network.rx_bytes_per_sec`, `system.network.tx_bytes_per_sec`, `system.load.1m`) in a native `<Select>`.
  - **Aggregation Selector (`MetricsView.tsx:75-81, 473-486`):** `AGGREGATION_OPTIONS` with `none` (`t('common.aggregationEach')` = `"Each reading"`), `avg by (host_id)`, `sum by (host_id)`, `min by (host_id)`, `max by (host_id)`. No `p95` and no `Group by` selector (`None / Host / Tag`).
  - **Host Input (`MetricsView.tsx:488-496`):** Plain `<Input aria-label="Host" placeholder="dev-host-01" />` bound to `uiShell.selectedHostId` (`MetricsView.tsx:113, 493`). No multi-host, group, or tag selection.
  - **Window & Stream Source (`MetricsView.tsx:83-87, 498-530`):** `TIME_WINDOWS = ['15m', '1h', '6h']`, `STREAM_SOURCES = ['gateway', 'clickhouse']` rendered as button groups (`"Live"`, `"History"`).
  - **Result View Toggle (`MetricsView.tsx:532-552`):** `"Range Chart"` vs `"Instant Table"`.
  - **PromQL Studio Trigger (`MetricsView.tsx:555-568`):** `"PromQL Studio"` button + duplicate `FreshnessBadge` (already in `PageHeader` at `447-451` AND in toolbar at `563-567`).
  - **Query Execution (`MetricsView.tsx:161-293`):**
    - In `demo` mode (`165-192`), builds deterministic `points`, `matrixSeries`, `instantSamples`, `DEMO_LABELS`, `DEMO_SERIES` with zero `fetch` calls.
    - In `live` mode (`204-272`), calls `fetchPromqlQueryRange` + `fetchPromqlQuery` + `fetchPromqlLabels` + `fetchPromqlSeries` when `aggregation !== 'none' || resultView === 'instant'`, and always calls `fetchMetricsQuery` + `streamMetrics` for SSE live samples.
  - **Instant Table (`MetricsView.tsx:397-439, 613-622`):** Uses `DataTable` with 4 columns (`Series`, `Host`, `Value`, `Timestamp` in raw ISO string).

- **`MetricChart.tsx` (166 lines):**
  - Initializes ECharts instance with `ResizeObserver` (`37-58`).
  - Renders either `matrixSeries` (`75-104`) or single `points` series (`105-126`).
  - `setOption` (`128-156`) configures `tooltip: { trigger: 'axis' }`, `grid`, `xAxis: { type: 'time' }`, `yAxis: { type: 'value', name: unit }`.
  - Missing: `legend`, `dataZoom`, `brush` / `toolbox`, `markLine` (thresholds), `markPoint` (anomaly/change markers), formatted tooltip value+timestamp, comparison overlay series (dashed line for previous period).

- **`PromqlStudio.tsx` (170 lines):**
  - Native `<Drawer>` (`62-76`) with `<textarea aria-label="PromQL Expression">` (`80-86`), `Range` / `Instant` toggle (`90-107`), `Run Query` button (`109-116`), raw `errorBanner` (`119-123`), clickable `Discovered Labels` chips (`125-143`), and `Active Series` chips (`145-166`).
  - Missing: autocomplete suggestions, `"Explain"` plain-English breakdown, curated examples, plain-English error messages, and `docs/promql-support.md` unsupported-function notes.

- **`metricsApi.ts` (288 lines) & `metricsSlice.ts` (271 lines):**
  - `metricsApi.ts` exports `buildPromqlExpression`, `fetchPromqlQuery`, `fetchPromqlQueryRange`, `fetchPromqlLabels`, `fetchPromqlSeries`, `fetchPromqlLabelValues`, `fetchMetricsQuery`, `streamMetrics`.
  - `metricsSlice.ts` exports `MAX_CHART_POINTS = 2000`, demo builders (`buildDemoPoints`, `buildDemoMatrix`, `buildDemoVector`), and reducers.

### 2. Backend Metrics & PromQL APIs (`api/app/routers/`, `api/app/promql/`)

1. **`api/app/routers/metrics.py` (153 lines):**
   - `GET /api/v1/metrics/query` (`36-55`): Accepts `metric_name`, `host_id: str | None`, `window: Literal["15m", "1h", "6h"] = "15m"`. Does **not** support `5m`, `24h`, `7d`, `30d`, custom `start`/`end`, `aggregation`, `group_by`, or multi-host arrays.
   - `GET /api/v1/metrics/stream` (`110-153`): SSE stream with `metric_name`, `host_id`, `since`, `source: Literal["clickhouse", "gateway"] = "clickhouse"`. Relays gateway live hub (`58-108`) with automatic ClickHouse polling fallback (`135-153`).

2. **`api/app/routers/promql.py` (308 lines) & `api/app/promql/`:**
   - `GET/POST /api/v1/query` (`167-197`) & `GET/POST /api/v1/query_range` (`200-243`): Supports arbitrary `start`, `end` (Unix seconds or ISO8601), `step` (e.g., `15s`, `60s`, `300s`, `3600s`), and `query` PromQL expression.
   - `GET/POST /api/v1/labels` (`268-290`), `GET /api/v1/label/{name}/values` (`293-308`), `GET/POST /api/v1/series` (`246-265`): Returns discovered labels, metric names (`__name__`), `host_id` values, and active series.
   - **Multi-host / tag filtering:** `compiler.py:68-98` supports `=`, `!=`, `=~`, `!~` on `host_id` and any label in `m.labels[k]`. Thus `system.cpu.utilization{host_id=~"host-a|host-b"}` already works natively!
   - **Grouping:** `compiler.py:104-125` supports `by (host_id)` or `by (<any_tag>)`!
   - **Gap — 95th percentile (`p95`):** `parser.py:25` defines `_AGGREGATORS = frozenset({"sum", "avg", "min", "max"})` and `compiler.py:22-27` defines `_ALLOWED_AGGR_SQL = {"sum": "sum", "avg": "avg", "min": "min", "max": "max"}`. `quantile` / `p95` is **not** implemented yet. Adding `p95` (e.g. `p95` or `quantile` in `parser.py` + `quantile(0.95)(r.value)` on `metrics_samples` / `quantileMerge` or `avgMerge` fallback on rollup tables in `compiler.py`) is a small, clean backend extension.
   - **Note on `docs/promql-support.md`:** Line 10 lists `rate(...)`, `sum(...)`, `avg(...)`, `min(...)`, `max(...)`, `count(...)` with `by (...)` grouping; note that `count` is actually missing from `_AGGREGATORS` in `parser.py:25` as well (good to note in `PromqlStudio` unsupported-function docs or add alongside `p95`).

3. **Supporting Backend APIs for `U6-02`, `U6-05`, `U6-07`:**
   - **Hosts, Groups, Tags (`api/app/routers/hosts.py`, `api/app/storage.py:170-191`):** `GET /api/v1/hosts` returns `HostSummary[]` with `host_id`, `hostname`, `host_type` (`server`, `network_device`, `database`, `container_host`), `tags: dict[str, str]`, `group: str | None`, `status`.
   - **Alert Thresholds (`api/app/routers/alerts.py:431-437`):** `GET /api/v1/alerts/rules` returns `{"rules": AlertRule[]}` where each rule has `metric_name`, `operator`, `threshold`, `severity`, `enabled`.
   - **Change / Audit Events (`api/app/routers/enterprise.py:342`):** `GET /api/v1/audit-logs` returns audit/change events that can populate chart change markers when timestamps fall within `[start, end]` (zero fake anomalies).

### 3. Impacted Tests

| File | Current Behavior & Assertions | Impact of Phase 27 |
|------|-------------------------------|--------------------|
| `ui/packages/mfe-metrics/src/MetricsView.test.tsx` (`248` lines, 5/5 passing) | Asserts `getByLabelText('Metric')`, `getByLabelText('Aggregation')`, `getByLabelText('Host')`, `getByRole('group', { name: 'Time window' })`, `getByRole('group', { name: 'Stream source' })` (line 122!), `getByRole('button', { name: 'PromQL Studio' })` (line 123!), `getByRole('button', { name: 'Instant Table' })` (line 127!), and `getByText('dev-host-01')` (line 129!) | **Must update** test assertions for removed `Stream source` (`U6-06`), renamed `Advanced query` (`U6-08`), renamed `Table` (`U6-09`), and searchable target picker (`U6-02`), while keeping all 5 test scenarios + adding new tests for `U6-01..U6-10` |
| `ui/packages/shell/src/AppShell.test.tsx` (`633` lines) | Line 274/313/411/432/470 check `getByTestId('metric-chart')`; line 315-316 clicks `Show technical details` and checks `${MAX_CHART_POINTS} samples`; line 556 checks Wallboard `Metrics` route | Preserved as long as `data-testid="metric-chart"` and `<TechnicalDetails>` sample count remain intact! |
| `e2e/navigation.spec.ts` (`70` lines) | Navigates to `Metrics` (`/#/metrics`) and checks active link | Preserved |
| `e2e/a11y.spec.ts` (`77` lines) | Runs Axe WCAG 2.2 AA on `/#/metrics` in `dark` and `light` themes | New pickers, popovers, drawers, and chart action buttons must have proper `aria-label`s, contrast, and keyboard support |

## Open Questions (RESOLVED)

1. **How should `5m`, `24h`, `7d`, `30d`, and custom ranges be queried when `/api/v1/metrics/query` only accepts `15m | 1h | 6h`?**
   - **Resolution:** Use `/api/v1/query_range` (`fetchPromqlQueryRange`) as the primary query engine for **all** time windows (`5m`, `15m`, `1h`, `6h`, `24h`, `7d`, `30d`, and custom `[start, end]`), aggregations, and multi-host/group/tag queries. Only use `/api/v1/metrics/query` + `/api/v1/metrics/stream` when in automatic live mode (`5m` or `15m` with `"Each reading"` and single/all host scope) so `MAX_CHART_POINTS` live SSE streaming and `AppShell.test.tsx:315-316` continue to work seamlessly.

2. **How should `"95th percentile"` (`U6-04`) work if `api/app/promql/` only has `sum`, `avg`, `min`, `max`?**
   - **Resolution:** Extend `api/app/promql/parser.py:25` (`_AGGREGATORS`) and `api/app/promql/compiler.py:22-27` (`_ALLOWED_AGGR_SQL`) to support `p95` (or `quantile` syntax, e.g., `p95 by (...) (metric)` / `quantile(0.95, metric)`), compiling to `quantile(0.95)(r.value)` on `metrics_samples` and `quantile(0.95)(avgMerge(r.avg_val))` on rollup tables. Add unit tests in `api/tests/` for `p95`.

3. **How do `"Create alert from this"`, `"Add to dashboard"`, and `"Open related logs"` (`U6-07`) integrate with existing MFEs?**
   - **Resolution:**
     - `"Create alert from this"`: Navigate to `/alert-rules?metric=<metricName>&threshold=<suggestedOrCurrent>` (and update `mfe-alerts` if needed, or pass via URL hash query params as specified in `27-CONTEXT.md`).
     - `"Open related logs for this time range"`: Dispatch `setSelectedHostId(primaryHost)` if a single host is selected and navigate to `/logs?host=<host>&start=<start>&end=<end>`.
     - `"Add to dashboard"`: Since `DashboardsView` (`ui/packages/shell/src/layout/ReportViews.tsx:48-65`) is currently a placeholder empty state with no backend dashboard CRUD yet, persist pinned metric cards in `localStorage` (`hummingbird.pinnedCharts`) and show a confirmation `Toast` (and optionally render pinned charts in `DashboardsView` or keep it self-contained in `mfe-metrics` + `ReportViews.tsx`).

4. **How should `"Compare servers"` (`U6-02`) and `"Compare to previous period / yesterday"` (`U6-03`) query data?**
   - **Resolution:**
     - `"Compare servers"`: Multi-select hosts/groups/tags compiles into a PromQL regex matcher `host_id=~"h1|h2|..."` (or tag matchers `{env="prod"}`) passed to `fetchPromqlQueryRange` with `by (host_id)` or unaggregated series per host.
     - `"Compare to previous period / yesterday"`: Fires a second `fetchPromqlQueryRange` with `start - duration` and `end - duration` (or `start - 86400` / `end - 86400` for yesterday), shifts the returned timestamps forward by the offset so they align on the same X-axis, and renders them as dashed comparison series in `MetricChart.tsx`.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Sortable Table View (`U6-09`) | Custom `<table>` sort state | `@hummingbird/design-system` `DataTable` (`DataTable.tsx:13`) | Already uses `@tanstack/react-table` `getSortedRowModel()` with keyboard navigation and virtualization |
| Time-series zoom, pan, brush, PNG export | Custom canvas mouse handlers | ECharts `dataZoom` (`inside` + `slider`), `brush`, `toolbox`, `chart.getDataURL()` | Native to `echarts ^6.1.0`, respects `ResizeObserver` and theme |
| Error display (`Rule 5`) | Custom red `<div>` | `ErrorPanel` from `@hummingbird/design-system` | Consistent cause classification, retry, and copy-diagnostics |

## Common Pitfalls

1. **Duplicate `FreshnessBadge`:** `MetricsView.tsx` currently renders `FreshnessBadge` both in `PageHeader` (`447-451`) and in the toolbar (`563-567`). Consolidate to `PageHeader` only, and ensure `streamConnected={streamStatus === 'live' && dataMode === 'live' && isLiveWindow && !queryError}`.
2. **ECharts `setOption(..., true)` losing zoom state on live SSE ticks:** Calling `chart.setOption(option, true)` (`MetricChart.tsx:155`) resets `dataZoom` on every new SSE sample. Either preserve `dataZoom` start/end or pass `{ notMerge: false, replaceMerge: ['series'] }` when updating live points.
3. **Demo Mode `fetch` isolation:** `MetricsView.test.tsx:105-132` asserts **zero** `fetch()` calls in `demo` mode. Ensure host picker (`/api/v1/hosts`), alert thresholds (`/api/v1/alerts/rules`), and change markers (`/api/v1/audit-logs`) are skipped or use deterministic demo data when `dataMode === 'demo'`.
4. **Hardcoded `dev-host-01` (`F-17`):** Remove `placeholder="dev-host-01"` (`MetricsView.tsx:494`) and replace with `"All servers & devices"` / searchable multi-select.

## Environment Availability

- **Node.js / Vitest:** Available (`npx vitest run packages/mfe-metrics/src/MetricsView.test.tsx` passed 5/5 tests in `2.37s`).
- **Python / FastAPI:** `api/app/promql/` and `api/app/routers/` are local on disk.
- **No external dependencies** required for this phase.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Unit / Component Framework | Vitest `5.1.2` + `@testing-library/react` `16.3.0` (`ui/package.json:38, 45`) |
| E2E Framework | Playwright `1.65.2` + `@axe-core/playwright` `4.14.1` (`ui/package.json:33-34`) |
| Quick run command | `Push-Location ui; npx vitest run packages/mfe-metrics/src/MetricsView.test.tsx; Pop-Location` |
| Full UI suite command | `Push-Location ui; npm test; Pop-Location` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| U6-01..U6-10 | Friendly picker, target multi-select, time/compare/refresh, p95/group_by, ECharts options, auto live/history, chart actions, Advanced query, sortable Table, starter views | unit/component | `Push-Location ui; npx vitest run packages/mfe-metrics/src/MetricsView.test.tsx; Pop-Location` | ✅ (needs update + expansion) |
| U6-05..U6-06 | `AppShell` `metric-chart`, `TechnicalDetails`, Wallboard `/metrics` | integration | `Push-Location ui; npx vitest run packages/shell/src/AppShell.test.tsx; Pop-Location` | ✅ |
| U6-04 | PromQL `p95` / `quantile` parser & ClickHouse compiler | unit (Python) | `pytest api/tests/test_promql.py -x` | ✅ (check/extend) |
| U6-01..U6-10 | E2E navigation & Axe dark/light WCAG 2.2 AA on `/#/metrics` | e2e | `Push-Location ui; npx playwright test e2e/navigation.spec.ts e2e/a11y.spec.ts; Pop-Location` | ✅ |

### Wave 0 Gaps
None — existing Vitest, Playwright, and Python test infrastructure covers all Phase 27 requirements.

## Security Domain

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V5 Input Validation | yes | PromQL expressions validated by `api/app/promql/parser.py:29-33` (`validate_identifier`, `validate_regex` ReDoS guard); URL hash query params sanitized before rendering or compiling PromQL |
| V4 Access Control | yes | All backend routes (`/api/v1/query*`, `/api/v1/metrics/*`, `/api/v1/hosts`, `/api/v1/alerts/rules`) enforce `require_permission(...)` and `tenant_id` scoping |
| V14 Air-gapped / Offline | yes | Zero external CDNs; CSV/PNG export generated client-side (`Blob` + `chart.getDataURL()`) |

## Sources

### Primary (HIGH confidence)
- `ui/packages/mfe-metrics/src/MetricsView.tsx:1-649` — Current Metrics MFE implementation
- `ui/packages/mfe-metrics/src/MetricChart.tsx:1-166` — Current ECharts 6.1 wrapper
- `ui/packages/mfe-metrics/src/PromqlStudio.tsx:1-170` — Current PromQL Studio drawer
- `ui/packages/mfe-metrics/src/metricsApi.ts:1-288` — API client & PromQL expression builder
- `ui/packages/mfe-metrics/src/metricsSlice.ts:1-271` — Redux slice & demo data generators
- `ui/packages/mfe-metrics/src/MetricsView.test.tsx:1-248` — Unit tests (5/5 passing)
- `api/app/routers/metrics.py:1-153` — `/api/v1/metrics/query` & `/api/v1/metrics/stream`
- `api/app/routers/promql.py:1-308` — `/api/v1/query*`, `/api/v1/labels`, `/api/v1/series`
- `api/app/promql/parser.py:1-120` & `api/app/promql/compiler.py:1-434` — PromQL AST & ClickHouse SQL compiler
- `api/app/routers/alerts.py:431-437` & `api/app/storage.py:170-191` — Alert rules & `HostSummary` schemas
- `docs/promql-support.md:1-17` — PromQL support matrix

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — verified in `ui/package.json` and `mfe-metrics/package.json`
- Architecture & APIs: HIGH — read all frontend & backend source files directly
- Pitfalls & Test impact: HIGH — ran `MetricsView.test.tsx` (5/5 pass) and inspected `AppShell.test.tsx`, `e2e/navigation.spec.ts`, `e2e/a11y.spec.ts`

**Research date:** 2026-12-07
**Valid until:** 2027-01-06
