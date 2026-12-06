# Phase 28 (U7): Logs — Research

**Researched:** 2026-12-06
**Domain:** Logs Explorer MFE (`mfe-logs`), FastAPI Logs & SSE API (`api/`), Go Gateway Live Hub (`gateway/`), ClickHouse `logs` Schema (`storage/`), PII Masking & Audit Logging (`ai/`, `api/`), Playwright E2E (`e2e/`)
**Confidence:** HIGH (all claims grounded in directly read repository files)

## Summary

`ui/packages/mfe-logs` is a minimal Phase 6 prototype (`396` lines in `LogExplorerView.tsx`, `55` lines in `logsSlice.ts`, `54` lines in `logsApi.ts`, and `0` unit/E2E tests). It currently queries only `GET /api/v1/logs/query` (`api/app/routers/logs.py:30-52`) on mount or manual `"Query Logs"` submit, computes KPIs only from the capped `200`-row client array (`LogExplorerView.tsx:124,157-173`), and reads `uiShell.selectedHostId` (`LogExplorerView.tsx:99`) which defaults to `'dev-host-01'` in `uiShellSlice.ts:478` — causing an unintended host filter on initial load and breaking the empty state check (`!search && !hostId` at `LogExplorerView.tsx:305`).

All supporting infrastructure needed for `U7-01`..`U7-09` already exists in sibling subsystems and can be extended cleanly:
- **SSE streaming:** `api/app/routers/metrics.py:110-153` (`EventSourceResponse` + ClickHouse polling + optional `gateway` relay) and `@microsoft/fetch-event-source` `^2.0.1` (`ui/package.json:19`, used in `ui/packages/mfe-metrics/src/metricsApi.ts:384`) handle Bearer-authenticated SSE without `EventSource` header limitations.
- **Volume histogram charting:** `echarts` `^6.1.0` (`ui/package.json:26`, `ui/packages/mfe-metrics/package.json:14`) is already in the workspace for stacked severity bar charts.
- **PII masking & auditing:** `ai/llm/pii.py:38-76` (`mask_pii()`) provides regex + IPv6-validated redaction for private keys, Bearer/API tokens, secret KVs, emails, and IPv4/IPv6; `api/app/audit.py:67-147` (`PostgresAuditLogger`) writes tenant-RLS-enforced `audit_logs` rows; `api/app/rbac.py:12-63,89-106` enforces `require_permission` / `require_role`.
- **ClickHouse logs table:** `storage/clickhouse/migrations/00002_logs_events.sql:3-16` defines `logs (tenant_id UUID, host_id String, timestamp DateTime64(3, 'UTC'), severity LowCardinality(String), source String, body String, attributes Map(String, String))` ordered by `(tenant_id, host_id, timestamp)`.

**Primary recommendation:** Implement U7 as an end-to-end vertical slice across `api/app/storage.py`, `api/app/routers/logs.py`, `gateway/internal/live/hub.go` (optional fast-path for log envelopes), `ui/packages/mfe-logs`, and `e2e/logs.spec.ts`, keeping `PII` masking default-on at the API boundary and gating raw reveal behind `logs:reveal_pii` (`admin`, `auditor`) + mandatory Postgres `audit_logs` write (`[HUMAN REVIEW]`).

---

<user_constraints>
## User Constraints (from `.planning/phases/28-ui-logs/28-CONTEXT.md`)

### Locked Scope (`U7-01`..`U7-09`)
- **U7-01 (Live tail):** `"Live"` toggle streams new logs in real time (SSE/WebSocket with backpressure); pause/resume; smart auto-scroll (pause auto-scroll when user scrolls up, resume button to jump back); rate-safe buffering/cap so high-volume streams do not freeze the browser.
- **U7-02 (Search and filters):** Free-text search, severity chips (`ERROR`, `WARN`, `INFO`, `DEBUG`, etc.), host/service/source pickers, time range selector, saved searches (per-tenant `localStorage` or API), and match highlighting in displayed log messages; hydrate URL hash query params (`host`, `start`, `end`, `severity`, `search`) for cross-MFE links (e.g. from Metrics or Servers).
- **U7-03 (Auto-run queries):** Remove mandatory `"Query Logs"` click; auto-run on filter/search/time-range changes with debounce; provide an explicit `"Run"` (or `"Refresh"`) button for manual/expensive re-runs and show loading/freshness state clearly.
- **U7-04 (Log detail panel):** Clicking a log line opens a `Drawer` showing full message, parsed structured fields (`attributes`/`labels`), clickable host link (`#/servers/...`), surrounding logs (`"context"` before/after the selected timestamp for the host/service), one-click copy (message + JSON), and `"View metrics at this time"` deep-link (`#/metrics?...`).
- **U7-05 (Volume histogram):** Bar chart of log counts by severity over time buckets; clicking a bar (or bucket) filters the explorer to that time bucket (and/or severity).
- **U7-06 (Empty state with setup help):** When no logs are collected yet for the tenant (total unfiltered count = 0), render `@hummingbird/design-system` `EmptyState` (`"Logs aren't being collected from any server yet"`) with `"Enable log collection"` instructions and copyable sample agent/collector config. Distinguish `"no logs collected at all"` from `"no logs match current filters"` (`"Clear filters"`).
- **U7-07 (Real KPIs):** Summary KPI strip showing real counts: total logs in range, errors, warnings, distinct sources/hosts; hide or omit any KPI not computable from real backend data (Global Rule `F-34`).
- **U7-08 (Export and share):** Download results (CSV/JSONL) with explicit limit awareness (exported row count vs total matched count / capped limit notice) and `"Copy link to query"` sharing URL hash state.
- **U7-09 (PII safety):** Masked fields rendered explicitly as masked with clear explanation (`"Masked for privacy"` / policy badge); reveal action available only for permitted roles and goes through an audited backend endpoint (recording `tenant_id`, `user_id`, log reference, reason/timestamp) — never reveal PII client-side from already-stripped data or bypass RBAC/audit.

### Hard Constraints
- **Multi-tenancy & RBAC:** Every ClickHouse/Postgres query, SSE stream, and PII reveal endpoint must enforce `tenant_id` and `require_role` / `require_permission` (`[HUMAN REVIEW]` gate on PII reveal + RBAC + audit log).
- **Air-gapped / Offline UI:** Zero external CDNs, fonts, scripts, or images.
- **Shared Primitives:** Reuse `@hummingbird/design-system` and `@hummingbird/shell` (`en.json` + `useI18n()` / `t()`, per-tenant `localStorage`).
- **Zero `U8+` scope creep:** Do not touch Alerts, Incidents, Topology, or Admin beyond shared i18n keys if needed.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| U7-01 | Live tail with backpressure, pause/resume, smart auto-scroll | `GET /api/v1/logs/stream` (`EventSourceResponse` pattern from `api/app/routers/metrics.py:110-153`) + `@microsoft/fetch-event-source` + bounded ring buffer (`500` rows) + `DataTable` scroll listener |
| U7-02 | Search, severity chips, host/service/source pickers, time range, saved searches, match highlight, URL hash hydration | `MetricsView.tsx:271-310` hash hydration pattern, `HostDetailView.tsx:323-326` `navigateToHost` interop, `uiShellSlice.ts:595,727` per-tenant `localStorage` |
| U7-03 | Auto-run queries with debounce + explicit Refresh + freshness | Debounced `useEffect` (`300ms`) on `search`/`host`/`service`/`source`/`severity`/`window`/`start`/`end`, `FreshnessBadge`, `AbortController` + epoch guard (`LogExplorerView.tsx:110-148`) |
| U7-04 | Log detail `Drawer` with attributes, `#/servers/:hostId` link, surrounding context, copy, `#/metrics` deep-link | `GET /api/v1/logs/context` querying ClickHouse around `timestamp +/- window` for `host_id` |
| U7-05 | Volume histogram by severity over time buckets; click to filter | `GET /api/v1/logs/query` (or `/histogram`) returning `toStartOfInterval(timestamp, ...)` severity buckets + `echarts` stacked bar chart with `on('click')` |
| U7-06 | Empty state distinguishing zero tenant logs vs zero filter matches + setup snippet | `has_any_logs` / `unfiltered_total` flag from backend + `agent/crates/agent-core/src/lib.rs:135-150,227-234` & `gateway/internal/otlp/server.go:64` config |
| U7-07 | Real KPIs (total, errors, warnings, distinct sources/hosts) | Server-side ClickHouse `count()`, `countIf(...)`, `uniqExact(host_id)`, `uniqExact(source)` in query summary |
| U7-08 | CSV/JSONL export with limit awareness + Copy link to query | Client-side CSV (with formula-injection sanitization per `MetricsView.tsx:892`) & JSONL download showing `exported N of M matched` + hash URL builder |
| U7-09 | Explicit PII masking + RBAC-gated audited reveal | `mask_pii()` (`ai/llm/pii.py:38-76`) applied server-side in `query_logs` / `stream_logs` / `context`; `POST /api/v1/logs/reveal` with `require_permission("logs:reveal_pii")` + `PostgresAuditLogger.log(...)` |
</phase_requirements>

---

## Current State Inventory

### 1. Frontend (`ui/packages/mfe-logs/`)
- **Package (`ui/packages/mfe-logs/package.json:1-16`):** Depends on `@hummingbird/design-system`, `@hummingbird/shell`, `@reduxjs/toolkit`, `@stylexjs/stylex`, `react`, `react-redux`. Does **not** yet declare `@microsoft/fetch-event-source` or `echarts` (both are already installed at root `ui/package.json:19,26` and used by `ui/packages/mfe-metrics/package.json:11,14`).
- **Slice (`ui/packages/mfe-logs/src/logsSlice.ts:5-55`):** Stores only `{ entries, severity, search, loading, error, lastFetchedAt }`, capping `entries` at `500` (`logsSlice.ts:31`). Missing: `hostFilter`, `serviceFilter`, `sourceFilter`, `window`/`start`/`end`, `live`, `paused`, `savedSearches`, `summary`/`histogram`, `unfilteredTotal`.
- **API client (`ui/packages/mfe-logs/src/logsApi.ts:3-54`):**
  - `LogSeverity = 'ALL' | 'INFO' | 'WARN' | 'ERROR' | 'FATAL'` (`logsApi.ts:3`) — missing `'TRACE'` and `'DEBUG'` (which ClickHouse/agent emit per `storage/writer/writer.go:425-436`).
  - `LogEntry` (`logsApi.ts:5-11`) has `service?: string`, whereas backend `storage.LogEntry` (`api/app/storage.py:145-151`) returns `source: str` and `attributes: dict[str, str]` (no `service` top-level field).
  - Calls only `GET /api/v1/logs/query` (`logsApi.ts:44`).
- **View (`ui/packages/mfe-logs/src/LogExplorerView.tsx:93-396`):**
  - **Bug (`LogExplorerView.tsx:99` + `uiShellSlice.ts:478`):** Reads `uiShell.selectedHostId` directly as the host filter; `uiShellSlice.ts:478` initializes `selectedHostId: 'dev-host-01'`. On fresh load, `LogExplorerView` filters to `'dev-host-01'` instead of all hosts.
  - **KPIs (`LogExplorerView.tsx:157-173`):** Computes `total`, `errors`, `warns`, `activeHosts` client-side over the capped `limit=200` `entries` array (`LogExplorerView.tsx:124`) rather than true ClickHouse totals.
  - **Toolbar (`LogExplorerView.tsx:256-296`):** Only `Host` text input, `Severity` select, `Search` input, and `Query Logs` submit button (`LogExplorerView.tsx:292-294`). Search input is not included in the `useEffect` dependency array (`LogExplorerView.tsx:150`), requiring manual submit.
  - **Drawer (`LogExplorerView.tsx:356-393`):** Renders `StatusPill`, single-line truncated `bodyCell` (`logs.stylex.ts:35-44` has `whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'`), and raw JSON inside `TechnicalDetails`. No attributes table, no surrounding context, no copy button, no `#/servers/:hostId` or `#/metrics` links.
  - **Tests:** `0` Vitest unit test files in `ui/packages/mfe-logs/`.

### 2. Backend (`api/` & `gateway/`)
- **Router (`api/app/routers/logs.py:1-52`):** Mounted in `api/app/main.py:50`. Exposes only `GET /api/v1/logs/query` with `host_id`, `severity`, `search`, `window: Literal["15m", "1h", "6h", "24h"] = "1h"`, `limit: int = Query(default=200, ge=1, le=1000)`, protected by `require_permission("logs:read")` (`logs.py:37`). Does **not** support `start`/`end` ISO bounds, `source`, `service` (attribute), summary KPIs, histogram buckets, SSE streaming, surrounding context, or PII masking/reveal.
- **Storage (`api/app/storage.py:145-151,210-218,370-417`):**
  - `LogEntry` (`storage.py:145-151`): `timestamp: datetime`, `host_id: str`, `severity: str`, `source: str`, `body: str`, `attributes: dict[str, str]`.
  - `ClickHouseTelemetryStorage.query_logs` (`storage.py:370-417`): Queries `FROM logs WHERE tenant_id = %(tenant_id)s AND timestamp >= %(since)s ... ORDER BY timestamp DESC LIMIT %(limit)s`.
  - **Case-sensitivity note:** `severity = %(severity)s` (`storage.py:390`) is exact match; `storage/writer/writer.go:423-436` writes uppercase (`TRACE`, `DEBUG`, `INFO`, `WARN`, `ERROR`, `FATAL`), while `api/tests/test_alerts.py:269` passes `severity="error"`. Using `upper(severity) = upper(%(severity)s)` (or normalizing uppercase in ClickHouse query) avoids case mismatches.
- **SSE Pattern (`api/app/routers/metrics.py:58-153`):**
  - `stream_metrics` (`metrics.py:110-153`) uses `fastapi.sse.EventSourceResponse` and `ServerSentEvent`, supports `source: Literal["clickhouse", "gateway"]`, relays `gateway` `/v1/live/stream` via `httpx.AsyncClient` with `X-Internal-Live-Key` or forwarded `Authorization`, and falls back to polling ClickHouse every `sse_poll_interval_seconds` (`1.5s` default in `api/app/config.py:22`).
- **Gateway Live Hub (`gateway/internal/live/hub.go:42-251`):**
  - `Hub.PublishEnvelope` (`hub.go:85-92`) currently checks `mb := env.GetMetrics()` and returns early if no metrics — it does **not** broadcast `env.GetLogs()` yet.
  - `RegisterHTTP` (`hub.go:148-231`) mounts `GET /v1/live/stream` with `defaultSubscriberBuffer = 64` and non-blocking `select { case sub.ch <- evt: default: }` drop-on-full backpressure (`hub.go:138-142`).
- **RBAC & Audit (`api/app/rbac.py`, `api/app/audit.py`):**
  - `ROLE_PERMISSIONS` (`rbac.py:14-63`): `viewer`, `operator`, `auditor`, `admin`. Currently `logs:read` is in `_VIEWER_PERMISSIONS` (`rbac.py:17`). There is no `logs:reveal_pii` permission yet.
  - `PostgresAuditLogger.log(...)` (`audit.py:126-144`) inserts into `audit_logs (tenant_id, actor_id, action, resource_type, resource_id, metadata)` under `app.tenant_id` RLS (`audit.py:42-64`).
- **PII Masking (`ai/llm/pii.py:9-76`):**
  - `mask_pii(text: str) -> PiiMaskResult` redacts `private_key`, `bearer_token`, `api_token`, `secret_kv`, `email`, `ipv4`, and `ipv6` (using `ipaddress.IPv6Address` validation), returning `masked_text` and `redaction_counts`.
  - Note: `api/` imports `ai.llm.pii` or can extract/import `mask_pii` directly (let's verify `api/` import path: repo root is on `PYTHONPATH` or `ai/` is a sibling package; `api/app/routers/rca.py` already imports from `ai/` — let's keep a clean fallback or direct import).
- **Existing API Tests:** `api/tests/test_alerts.py:258-276` tests `GET /api/v1/logs/query` tenant isolation with a fake storage; `api/tests/test_hosts_u5.py:93-105` also mocks `query_logs`. Note: adding optional parameters with defaults to `query_logs` or adding new `TelemetryStorage` methods must preserve backward compatibility with `FakeStorage` in `test_alerts.py` and `test_hosts_u5.py`!

### 3. Storage Schema (`storage/clickhouse/migrations/00002_logs_events.sql:3-16`)
```sql
CREATE TABLE IF NOT EXISTS logs
(
    tenant_id  UUID,
    host_id    String,
    timestamp  DateTime64(3, 'UTC') CODEC(Delta(8), ZSTD(1)),
    severity   LowCardinality(String),
    source     String,
    body       String CODEC(ZSTD(1)),
    attributes Map(String, String)
)
ENGINE = MergeTree()
PARTITION BY toYYYYMM(timestamp)
ORDER BY (tenant_id, host_id, timestamp)
TTL toDateTime(timestamp) + INTERVAL 30 DAY DELETE;
```
- **Key observation:** There is no surrogate `log_id` column in ClickHouse `logs`. A log row is uniquely addressed for context/PII-reveal by `(tenant_id, host_id, timestamp, source)` plus a deterministic content hash (e.g., `cityHash64(body)` or SHA-256 of `(host_id, timestamp, source, body)`).

### 4. Design System & Shell Reuse
- **Design System (`ui/packages/design-system/src/index.ts:1-73`):** Exports `Card`, `Button`, `Input`, `Select`, `Badge`, `EmptyState`, `Dropdown`, `Icon`, `PageHeader`, `TechnicalDetails`, `KpiSparkCard`, `StatusPill`, `ErrorPanel`, `FreshnessBadge`, `Modal`, `Drawer`, `ToastRegion`, `DataTable`, `paginateArray`, `SkeletonBlock`/`TableSkeleton`.
  - `DataTable.tsx:539-545` renders `ref={scrollRef}` with `data-testid="datatable-scroll"`, but does not currently accept `onScroll` or `scrollContainerRef` props. Exposing an optional `onScroll` / `scrollRef` on `DataTableProps` enables `U7-01` smart auto-scroll without reimplementing virtualization.
- **Shell & Deep Linking:**
  - `AppRouter.tsx:112-117,128-142` mounts `/servers/:hostId`, `/metrics`, `/logs`, `/integrations`.
  - `MetricsView.tsx:930-943` navigates to `/logs?start=<ISO>&end=<ISO>&host=<hostId>` (`U6` `"Open related logs for this time range"`).
  - `HostDetailView.tsx:323-326` dispatches `navigateToHost({ hostId, route: 'logs' })` and navigates to `/logs`.
  - `en.json:48-51,512-515,552-558` already defines `pages.logs.*`, `help.topics.logs.*`, `emptyStates.logs.*`.
  - `uiShellSlice.ts:595,727` scopes per-tenant `localStorage` keys with `.${state.activeTenantId}`.

### 5. E2E Infrastructure (`e2e/`)
- `e2e/console.spec.ts:11`, `e2e/a11y.spec.ts:13`, `e2e/responsive.spec.ts:11`, and `e2e/navigation.spec.ts:8` already visit `/#/logs` for smoke/a11y/console/responsive checks.
- `e2e/metrics.spec.ts:55-100` demonstrates the Playwright `page.route('**/api/v1/**', ...)` mock pattern with `assertLocalUrl` (`e2e/metrics.spec.ts:7-11`).
- There is no `e2e/logs.spec.ts` yet.

---

## Gap Analysis (`U7-01`..`U7-09`)

| Req | Current State | Gap to Close |
|---|---|---|
| **U7-01 Live tail** | Static `GET /api/v1/logs/query` only; no stream endpoint for logs | Add `GET /api/v1/logs/stream` (`EventSourceResponse`) + `query_logs_since` in `storage.py` (and optional `gateway` `/v1/live/logs/stream` or unified `/v1/live/stream?kind=logs`). Frontend: `"Live"` toggle, `"Pause"`/`"Resume"`, `@microsoft/fetch-event-source` client with `500`-row cap + batched flush (`requestAnimationFrame` / `200ms` buffer), smart auto-scroll with `"Jump to latest"` button when scrolled away. |
| **U7-02 Search & filters** | Only `hostId` (buggy default `'dev-host-01'`), `severity` `<Select>`, `search` `<Input>` | Add multi-severity chips (`FATAL`, `ERROR`, `WARN`, `INFO`, `DEBUG`, `TRACE`), `host` picker (populated from `/api/v1/hosts` + free-text), `service` & `source` pickers (populated from backend facets), time range selector (`15m`, `1h`, `6h`, `24h`, custom `start`/`end`), per-tenant saved searches in `localStorage`, `<mark>` match highlighting in message cells, and URL hash hydration (`host`, `start`, `end`, `severity`, `search`, `service`, `source`, `window`). |
| **U7-03 Auto-run queries** | Requires clicking `"Query Logs"` for `search`; `hostId` & `severity` trigger immediate fetch | Debounce filter/search changes (`300ms`) to auto-run `runQuery`; replace `"Query Logs"` with explicit `"Refresh"` button; show `FreshnessBadge` + loading indicator without clearing existing rows abruptly. |
| **U7-04 Log detail panel** | `Drawer` shows `StatusPill`, truncated single-line `body`, and raw JSON in `TechnicalDetails` | Show full wrapped log message, structured `attributes` key/value table, clickable `host_id` link (`#/servers/${encodeURIComponent(host_id)}`), surrounding context (`GET /api/v1/logs/context` showing +/- 5 min / 10 lines before & after), one-click copy (message + JSON), and `"View metrics at this time"` (`#/metrics?hosts=${host_id}&window=custom&start=...&end=...`). |
| **U7-05 Volume histogram** | None | Add `histogram` buckets (`ts`, `fatal`, `error`, `warn`, `info`, `debug`, `trace`) to `GET /api/v1/logs/query` response; render stacked `echarts` bar chart; clicking a bar filters `start`/`end` to that bucket (and optional severity). |
| **U7-06 Empty state + setup** | Renders `EmptyState` only when `!search && !hostId` (broken by `'dev-host-01'` default) | Backend returns `unfiltered_total` (or `has_any_logs: bool`). When `has_any_logs === false`, render `EmptyState` `"Logs aren't being collected from any server yet"` with `"Enable log collection"` instructions + copyable `agent` env/CLI & OTLP HTTP `/v1/logs` config snippets. When `has_any_logs === true` and `entries.length === 0`, render filtered empty state with `"Clear filters"` action. |
| **U7-07 Real KPIs** | Client-side counts over `200`-row slice | Backend returns `summary: { total, errors, warns, distinct_hosts, distinct_sources }` computed in ClickHouse over the full time/filter scope. |
| **U7-08 Export & share** | None | Add `"Export CSV"` / `"Export JSONL"` (with CSV formula sanitization and explicit `"Exported X of Y matched (capped at Z)"` notice) and `"Copy link to query"` updating `window.location.hash` + copying full URL. |
| **U7-09 PII safety** | Raw `body` and `attributes` returned unmasked | Mask `body` and `attributes` values server-side by default using `mask_pii()` (`ai/llm/pii.py`), attaching `pii_redacted: bool` and `redaction_count: int` + `log_ref` metadata. Render `"Masked for privacy"` badge in table & drawer. Add `POST /api/v1/logs/reveal` gated by `require_permission("logs:reveal_pii")` (`admin`, `auditor`), writing an immutable `audit_logs` record (`action="logs.pii.reveal"`) before returning unmasked text. |

---

## Architecture & Backend Contract Decisions

### 1. `GET /api/v1/logs/query` (Extended Backward-Compatibly)
- **Query params:** `host_id`, `severity` (comma-separated or single, case-insensitive), `search`, `source`, `service`, `window: Literal["15m", "1h", "6h", "24h"] = "1h"`, `start: datetime | None = None`, `end: datetime | None = None`, `limit: int = Query(default=200, ge=1, le=1000)`.
- **Response (`LogsQueryResponse`):** Keeps `tenant_id`, `window`, `logs` (backward-compatible with `api/tests/test_alerts.py:273-274`) and adds:
  - `summary`: `{ total: int, errors: int, warns: int, distinct_hosts: int, distinct_sources: int }`
  - `has_any_logs: bool` (lightweight `SELECT count() > 0 FROM logs WHERE tenant_id = %(tenant_id)s LIMIT 1` or `EXISTS`)
  - `facets`: `{ hosts: list[str], sources: list[str], services: list[str] }` (bounded `LIMIT 100`)
  - `histogram`: `list[{ bucket: datetime, fatal: int, error: int, warn: int, info: int, debug: int, trace: int }]` (24–60 adaptive buckets via ClickHouse `toStartOfInterval`)
  - `truncated: bool` (`summary.total > len(logs)`)
- **Storage compatibility:** Keep `query_logs(...)` signature backward-compatible with `FakeStorage` in `api/tests/test_alerts.py:75` and `api/tests/test_hosts_u5.py:93`, and add new methods (or `getattr`/protocol methods with fallback) for `query_logs_summary`, `query_logs_histogram`, `query_logs_context`, `query_logs_since`, `reveal_log_pii`.

### 2. `GET /api/v1/logs/stream` (SSE Live Tail with Backpressure)
- Mirrors `api/app/routers/metrics.py:110-153` (`EventSourceResponse`, `require_permission("logs:read")`).
- Query params: `host_id`, `severity`, `search`, `source`, `service`, `since`.
- Polls ClickHouse `query_logs_since(tenant_id, since_ts, ...)` every `sse_poll_interval_seconds` (`1.5s`), capped at `LIMIT 200` per tick, applying `mask_pii()` to every emitted `LogEntry` before yielding `ServerSentEvent(event="log", id=..., data=...)`.
- **Frontend backpressure:** `@microsoft/fetch-event-source` buffers incoming `log` events in a ref queue and flushes to Redux/state at most every `200ms` (max `100` items/flush, ring-capped at `500` rows in `logsSlice`). When `paused === true`, incoming events increment a `pausedDroppedOrBufferedCount` badge without mutating the table.

### 3. `GET /api/v1/logs/context` (Surrounding Logs for `U7-04`)
- Query params: `host_id: str` (required), `timestamp: datetime` (required), `source: str | None = None`, `before: int = Query(default=10, ge=0, le=50)`, `after: int = Query(default=10, ge=0, le=50)`, `window_seconds: int = Query(default=300, ge=10, le=3600)`.
- Executes two bounded ClickHouse queries (`timestamp <= ts ORDER BY timestamp DESC LIMIT before` and `timestamp > ts ORDER BY timestamp ASC LIMIT after`) scoped to `tenant_id` and `host_id`, masks PII on all returned rows, and returns `{ before: list[LogEntry], after: list[LogEntry] }`.

### 4. PII Masking & Audited Reveal (`U7-09`) — `[HUMAN REVIEW]` Gate
- **Masking:** Reuse `mask_pii` from `ai/llm/pii.py:38-76`. Extend `LogEntry` (API response) with `pii_redacted: bool = False` and `redaction_counts: dict[str, int] = {}` and `attributes_redacted: bool = False`. Apply `mask_pii()` to `body` and each value in `attributes` in `/query`, `/stream`, and `/context`.
- **RBAC:** Add `"logs:reveal_pii"` to `_AUDITOR_PERMISSIONS` and `_ADMIN_PERMISSIONS` in `api/app/rbac.py:40-56` (so `viewer` and `operator` cannot reveal PII; `auditor` and `admin` can).
- **Reveal endpoint:** `POST /api/v1/logs/reveal` accepting `{ host_id: str, timestamp: datetime, source: str | None = None, reason: str = Field(min_length=5, max_length=256) }`, protected by `Depends(require_permission("logs:reveal_pii"))`.
  1. Queries ClickHouse for the matching log row scoped by `tenant_id` (`LIMIT 1`).
  2. Writes an immutable audit entry via `AuditLogger.log(tenant_id=auth.tenant_id, actor_id=auth.user_id, action="logs.pii.reveal", resource_type="log", resource_id=f"{host_id}:{timestamp.isoformat()}", metadata={"source": source, "reason": reason})` **before** returning the unmasked `body` and `attributes`. If audit logging fails, fail closed (`500`/`503`) and do **not** return unmasked PII.
  3. Frontend shows `"Reveal PII"` button only when `role === 'admin' || role === 'auditor'`, opens a small confirmation/reason modal or inline input, and displays unmasked text only in local component state (never persisted to `localStorage` or Redux).

### 5. Setup Instructions Config Snippet (`U7-06`)
Grounded in `agent/crates/agent-core/src/lib.rs:135-150,227-234` and `gateway/internal/otlp/server.go:64`:
- **Hummingbird Agent file/syslog tailing:**
  `HUMMINGBIRD_LOG_PATHS=/var/log/syslog,/var/log/auth.log` and `HUMMINGBIRD_ALLOWED_LOG_ROOTS=/var/log` (or CLI `--log-path ... --allowed-log-root ...`), plus syslog listener `HUMMINGBIRD_SYSLOG_ADDR=127.0.0.1:514`.
- **OTLP HTTP Push:**
  `POST http://<gateway>:4318/v1/logs` with `Authorization: Bearer <token>`.

---

## Open Questions (RESOLVED)

1. **Why does `LogExplorerView` filter to `dev-host-01` on initial load?**
   - *Resolved:* `LogExplorerView.tsx:99` reads `s.uiShell.selectedHostId`, which defaults to `'dev-host-01'` (`uiShellSlice.ts:478`). Fix: `mfe-logs` must own its own `hostFilter: string` in `logsSlice` (default `''` = all hosts), hydrated from URL hash `?host=...` first, or from `uiShell.selectedHostId` **only** when navigated via `navigateToHost` (detectable via a `consumePendingHostNavigation` flag or checking if `selectedHostId` differs from default `'dev-host-01'` when `uiShell.route === 'logs'` — cleanest is having `HostDetailView.tsx:325` navigate to `/logs?host=${encodeURIComponent(hostId)}` AND reading URL hash params).
2. **How should `MetricsView` (`U6`) and `HostDetailView` (`U5`) link to `Logs` (`U7`)?**
   - *Resolved:* `MetricsView.tsx:932-942` already navigates to `/logs?start=...&end=...&host=...`. Updating `HostDetailView.tsx:323-325` (or supporting both `navigateToHost` and `?host=...`) ensures both entry points work seamlessly.
3. **Should `LogExplorerView` use `EventSource` or `@microsoft/fetch-event-source`?**
   - *Resolved:* `@microsoft/fetch-event-source` (`^2.0.1`, already in `ui/package.json:19` and `mfe-metrics`), because `EventSource` cannot send the `Authorization: Bearer <token>` header.
4. **How should `DataTable` support `U7-01` smart auto-scroll?**
   - *Resolved:* Add optional `onScroll?: (event: UIEvent<HTMLDivElement>) => void` and `scrollContainerRef?: RefObject<HTMLDivElement | null>` props to `DataTableProps` in `ui/packages/design-system/src/primitives/DataTable.tsx` and forward them to `<div ref={...} data-testid="datatable-scroll">`.
5. **Will extending `api/app/routers/logs.py` break existing tests?**
   - *Resolved:* `api/tests/test_alerts.py:258-276` and `api/tests/test_hosts_u5.py:93-105` use `FakeStorage` classes that only implement `query_logs(tenant_id, host_id, severity, search, window_minutes, limit)`. Keep `query_logs` compatible (new params optional with defaults, or separate storage methods with `hasattr` fallback in the router when a test fake doesn't implement the new methods).

---

## Validation Architecture

### Test Framework
| Layer | Framework | Command |
|---|---|---|
| Backend (`api/`) | `pytest` (`api\.venv\Scripts\python.exe -m pytest`) | `api\.venv\Scripts\python.exe -m pytest api\tests\test_logs_u7.py -v` |
| Frontend (`ui/`) | `vitest` (`5.1.2`) + `@testing-library/react` | `cd ui; npm test -- packages/mfe-logs` |
| Typecheck / Build (`ui/`) | `tsc --noEmit` + `vite build` | `cd ui; npm run lint; npm run build` |
| E2E (`e2e/`) | `@playwright/test` (`1.65.2`) | `$env:NODE_PATH = (Resolve-Path ui\node_modules).Path; npx playwright test e2e/logs.spec.ts` |

### Wave 0 Gaps
- [ ] `api/tests/test_logs_u7.py` — unit tests for `/query` (summary, histogram, `has_any_logs`, `start`/`end`, PII masking), `/stream` SSE, `/context`, and `/reveal` (RBAC `403` for viewer/operator, `200` + `audit_logs` write for admin/auditor, fail-closed on audit error).
- [ ] `ui/packages/mfe-logs/src/LogExplorerView.test.tsx` — Vitest unit tests covering `U7-01`..`U7-09`.
- [ ] `e2e/logs.spec.ts` — Playwright E2E spec with mocked `/api/v1/logs/*` routes verifying live tail, filters, histogram click, detail drawer + context, empty state, real KPIs, export, and PII reveal.

---

## Security Domain

| ASVS Category | Applies | Standard Control |
|---|---|---|
| V4 Access Control | **yes** | `require_permission("logs:read")` on `/query`, `/stream`, `/context`; `require_permission("logs:reveal_pii")` (`admin`, `auditor` only) on `/reveal`; `tenant_id` enforced in every ClickHouse `WHERE` clause and Postgres RLS `set_config('app.tenant_id', ...)`. |
| V5 Input Validation | **yes** | Pydantic `Query`/`BaseModel` bounds (`limit <= 1000`, `before/after <= 50`, `reason` length `5..256`); parameterized ClickHouse queries (`%(param)s`, never string interpolation); URL hash allowlist regex validation (`SAFE_ID_RE`) on frontend; CSV formula injection sanitization (`=`, `+`, `-`, `@`). |
| V10 / Audit & Privacy | **yes** | Server-side `mask_pii()` default-on; fail-closed `PostgresAuditLogger.log()` on `/reveal`; no unmasked PII stored in Redux or `localStorage`. |
