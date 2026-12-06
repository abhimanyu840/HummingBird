# Phase 21 (U0): Truth and Trust — Research

**Researched:** 2026-12-06
**Domain:** React 19 / TypeScript / Redux Toolkit / FastAPI / ClickHouse / Playwright
**Confidence:** HIGH (all findings directly observed in codebase files and Vitest run)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **U0-01**: Fix the `404` on Command Center (`F-01`) — Find which endpoint (`/api/v1/overview`) fails (route not mounted, wrong prefix, stale container, auth scope). Fix backend or client path. Page loads with no error banner. Regression test added.
- **U0-02**: Fix the `404` on Integrations Hub (`F-02`) — Same: `/api/v1/connections/*` responds; add API contract test; UI shows data or a proper empty state.
- **U0-03**: Remove or label all hardcoded values (`F-04`, `F-05`, `F-06`, `F-08`, `F-34`) — Audit every KPI/badge/chip/sparkline; each is either computed from an API or removed. A repo-wide search for numeric literals in dashboard components finds none outside fixtures.
- **U0-04**: Single source of truth for counts (`F-03`, `F-04`, `F-07`) — One `useFleetSummary` / `useProblemSummary` / `useAlertSummary` selector (Redux or query layer) feeds Home, Servers, sidebar badges. Test: change data, all views agree.
- **U0-05**: Sidebar badges come from real counts — Badge hidden when zero; shows open Problems (not total ever created); Alert Rules shows rules **currently firing** (not rule count).
- **U0-06**: Status derived from real heartbeats (`F-07`) — Host "online" = recent data within threshold; "Ingestion rate" is computed; if ingest is 0, hosts are not "100% online".
- **U0-07**: Separate demo fixtures from live (`F-05`, `F-11`, `F-12`, `F-28`) — Fixtures only load in explicit Demo mode; a visible banner is always shown in Demo mode; no fixture can render in Live mode (test enforces).
- **U0-08**: Hide or tag test/load hosts (`F-12`) — Hosts have a `source` tag; `load-test`/`simulated` excluded by default with a filter to show them.
- **U0-09**: Remove unmeasured claims from UI (`F-09`, `F-10`, `F-22`) — Remove "10,000+ hosts / 500k metrics/sec / 100% air-gapped" and static "All systems operational" until backed by reports (`CLAIM-01..03`); replace with true statements or nothing.
- **U0-10**: Remove misleading identity chips (`F-13`) — Header shows user name/email and role. "TOKEN" chip removed (or becomes "Signed in with API token" in profile menu). Sidebar shows "Signed in as …" with Sign out and Switch workspace only when applicable.
- **U0-11**: Global error handling (Rule 5) — One `ErrorPanel` component: plain message, cause class (network / permission / not found / server), retry, request ID, copy-diagnostics. Used on every data view. 404/500 never shown raw.
- **U0-12**: Stale-data guard — Every live view shows "Updated Ns ago"; turns amber if older than threshold; "Live" chip only when the stream is connected and receiving.
- **U0-13**: Playwright "truth test" — Test seeds known data (e.g., 5 hosts, 2 problems, 3 rules) and asserts every page and badge shows exactly those numbers; fails if any literal differs.

### the agent's Discretion
- Implementation details of the shared summary slice/selectors, `ErrorPanel` styling, and `Updated Ns ago` hook/component within the existing `@hummingbird/design-system` and `@hummingbird/shell` architecture.

### Deferred Ideas (OUT OF SCOPE)
- **U3-01** (LDAP removal from login page) and **U1+** tasks (navigation rename, onboarding wizards, etc.) are explicitly out of scope for Phase 21 (U0).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| U0-01 | Fix `404` on Command Center (`/api/v1/overview`) & prevent fallback to `DEMO_OVERVIEW` on error | `api/app/main.py:59` & `api/app/routers/overview.py:338` already mount `/api/v1/overview`; `ui/packages/mfe-overview/src/OverviewView.tsx:129` silently falls back to `DEMO_OVERVIEW` on error |
| U0-02 | Fix `404` on Integrations Hub (`/api/v1/connections/*`) & surface partial errors | `api/app/main.py:57-58`, `connections.py:1170-1586`, `telemetry_profiles.py:355-494` mount all 9 endpoints; `ConnectionsHubView.tsx:122-131` swallows partial rejections |
| U0-03 | Remove/label all hardcoded values, fake sparklines, fake MTTR, and static KPIs | Hardcoded sparklines in 6 MFEs (`OverviewView.tsx`, `HostInventoryView.tsx`, `IncidentListView.tsx`, `AlertRuleBuilderView.tsx`, `LogExplorerView.tsx`, `AdminView.tsx`); hardcoded `MTTR 11m` (`IncidentListView.tsx:175`); hardcoded 4 SLA KPIs (`AdminView.tsx:338-370`); hardcoded badges `'3'`, `'12'` (`AppShell.tsx:74,83`) |
| U0-04 | Single source of truth for fleet/problem/alert counts | `ui/packages/shell/src/store/store.ts:9` only has `authSlice` and `uiShellSlice`; no shared summary slice or `useFleetSummary`/`useProblemSummary`/`useAlertSummary` exists yet |
| U0-05 | Sidebar badges from real counts (hidden when 0; open problems; firing rules) | `AppShell.tsx:74,83` hardcodes `badge: '3'` and `badge: '12'` in `NAV_ITEMS`; `api/app/routers/overview.py:76-78` returns `open_incidents` and `alerts_total` (not firing rules count) |
| U0-06 | Host online status & ingestion rate derived from real heartbeats | `api/app/storage.py:115-119,341-363` `HostSummary` omits `status`, `metric_count`, `source`; `HostInventoryView.tsx:119-125` treats `status === undefined` as `'online'` (100% online) and reads `h.metric_count ?? 0` (always 0) |
| U0-07 | Separate demo fixtures from live; explicit Demo banner; zero fixture leakage in Live mode | `OverviewView.tsx:129` falls back to `DEMO_OVERVIEW` when `overview === null`; `dataMode` lives in `uiShellSlice.ts:181,199` |
| U0-08 | Hide or tag test/load hosts (`source` tag; `load-test`/`simulated` excluded by default) | `storage/clickhouse/migrations/00001_init_telemetry.sql:11` has `labels Map(LowCardinality(String), String)` on `metrics_series`, but `_QUERY_HOSTS_SQL` (`api/app/storage.py:85-95`) does not select or filter `source` |
| U0-09 | Remove unmeasured claims (`10,000+`, `500k`, `100% Air-gapped ready`, `All systems operational`, `Air-Gapped · 100% Local AI`) | `LoginPage.tsx:670,680,690,749-756` and `AppShell.tsx:506-509` |
| U0-10 | Remove misleading identity chips (`TOKEN`, `Sign in / Switch workspace`, hardcoded `Admin`) | `AppShell.tsx:519-521,621-624,635`; `authSlice.ts:8-13` lacks `role` and `email` fields |
| U0-11 | Global `ErrorPanel` component (plain message, cause class, retry, request ID, copy-diagnostics) | `design-system/src/index.ts` has no `ErrorPanel`; 8 views render raw `<div role="alert">{error}</div>`; `apiFetch` (`client.ts:1-54`) drops `X-Request-ID` header (`api/app/main.py:66`) |
| U0-12 | Stale-data guard (`Updated Ns ago`, amber threshold, `Live` chip only when connected) | `OverviewView.tsx:145-147`, `HostInventoryView.tsx:253-257`, `AlertRuleBuilderView.tsx:256-260`, `AdminView.tsx:376-380` render static green `Live` badges regardless of fetch/stream health; only `MetricsView.tsx:548-552` tracks `streamStatus` |
| U0-13 | Playwright "truth test" seeding known counts and asserting parity across pages/badges | `ui/playwright.config.ts` and 8 specs in `e2e/*.spec.ts` exist; Vitest runs 14 files / 75 tests (`npm test` passing); no truth-parity Playwright test exists yet |
</phase_requirements>

## Project Constraints (from AGENTS.md)

- **Multi-tenancy everywhere:** Every backend summary/host query must enforce `tenant_id` (PostgreSQL `FORCE ROW LEVEL SECURITY` / ClickHouse `tenant_id` binding) and `require_role(...)` / `require_permission(...)` RBAC.
- **Offline / Air-gapped:** Zero external CDNs, fonts, scripts, images, or analytics.
- **Bounded resources:** All buffers, queues, retries, JSON bodies (`<= 16 MiB` gateway), and label budgets (`<= 16` labels, `<= 128` bytes/value) are hard-capped.
- **Six UI states:** Every data view touched must handle loading, empty, partial, error, stale, and populated states.
- **Honest reporting:** Never claim scale, accuracy, HA, or test results that were not run end to end; always report failures and skipped checks.
- **Baseline commit:** `3a912c5` (`test(api): sync RBAC/SSRF/route-reference checks and E2E scripts`).

---

## Summary

Phase 21 (U0) eliminates every false, contradictory, or broken element in the React console (`ui/`) and its backing summary/host endpoints (`api/`). Our codebase audit found the exact root causes behind every P0 finding in `03-improvement-ui.md`:

1. **Why Command Center showed `404` + fake numbers (`U0-01`, `U0-07`):** Both `/api/v1/overview` (`api/app/routers/overview.py:338`) and `/api/v1/connections/*` (`api/app/routers/connections.py:1170-1586`) **are** mounted in `api/app/main.py:57-59` and pass `api/tests/test_connections.py:380-394`. Any `404` observed in a live session comes from a stale API container/process or missing proxy target. Crucially, `OverviewView.tsx:129` has `const data = overview ?? DEMO_OVERVIEW;`, so whenever `/api/v1/overview` fails, it renders BOTH the raw `HTTP 404: Not Found` banner (`OverviewView.tsx:159-163`) AND `DEMO_OVERVIEW` (`1,248` hosts, `48,620` metrics/s, `3` open incidents, `142` alerts, `94%`). Meanwhile `ConnectionsHubView.tsx:122-131` uses `Promise.allSettled` and only sets `error` if **all 9** requests fail, silently swallowing partial failures.
2. **Why Monitored Estate showed `100.0% online` with `0.0k` ingest (`U0-06`, `U0-08`):** `HostSummary` in `api/app/storage.py:115-119` only returns `host_id`, `last_seen`, and `series_count`. `HostInventoryView.tsx:119-125` checks `if (h.status === 'offline' || h.status === 'stale') ... else online += 1` and sums `h.metric_count ?? 0`. Because `status` and `metric_count` are `undefined` from the API, **every host is counted as `online`** and ingestion rate is `0.0k`. `source` tagging is also absent from `_QUERY_HOSTS_SQL` (`api/app/storage.py:85-95`).
3. **Hardcoded values, fake sparklines, and unmeasured claims (`U0-03`, `U0-04`, `U0-05`, `U0-09`, `U0-10`):** `AppShell.tsx:74,83` hardcodes `badge: '3'` and `badge: '12'`. Six MFE views pass fabricated `sparkline={[...]}` arrays to `KpiSparkCard`. `AdminView.tsx:338-370` hardcodes all 4 SLA KPIs (`99.98%`, `68%`, `340k / 500k mps`, `30d / 7d`, `94.2%`). `IncidentListView.tsx:175` hardcodes `delta="MTTR 11m"`. `LoginPage.tsx:670-756` and `AppShell.tsx:506-509` contain unmeasured claims (`10,000+`, `500k`, `100% Air-gapped ready`, `All systems operational`, `Air-Gapped · 100% Local AI`). `AppShell.tsx:621-636` renders `"TOKEN"` and hardcoded `"Admin"` role.

**Primary recommendation:** Update `api/app/storage.py` (`HostSummary` with real heartbeat-derived `status`, `metrics_per_sec`, and `source` filtering) and `api/app/routers/overview.py` (add `firing_rules` count + `host_counts` by status), add a shared `summarySlice` + `useFleetSummary`/`useProblemSummary`/`useAlertSummary` selectors in `@hummingbird/shell`, add `ErrorPanel` (consuming `X-Request-ID`) and `FreshnessBadge` (`Updated Ns ago`) in `@hummingbird/design-system`, and strip all hardcoded literals, fake sparklines, and fallback-to-demo-on-error paths across all MFEs.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Host `status` (`online`/`stale`/`offline`), `metrics_per_sec`, `source` filtering | **API / Backend** (`api/app/storage.py`, `hosts.py`) | **Database** (ClickHouse `metrics_series` / `metrics_samples`) | Heartbeat thresholds and `source` exclusion must be computed server-side in ClickHouse queries, not guessed in browser |
| Fleet, open problems, and firing alert rules summary counts | **API / Backend** (`api/app/routers/overview.py`) | **Frontend Store** (`shell/src/store/summarySlice.ts`) | Backend aggregates tenant-scoped ClickHouse + Postgres counts; Redux slice caches and distributes one truth to Home, Hosts, and Sidebar |
| Demo vs Live isolation & banner | **Frontend Store / Shell** (`uiShellSlice.ts`, `AppShell.tsx`) | **MFE Views** | `dataMode === 'demo'` is explicit; Live mode must never fall back to `DEMO_*` fixtures on error |
| Human error normalization & `X-Request-ID` extraction | **Frontend Shell + Design System** (`client.ts`, `ErrorPanel.tsx`) | **API Middleware** (`api/app/main.py:61-67`) | API already emits `X-Request-ID`; `apiFetch` and `ErrorPanel` classify status codes into user-friendly cause classes |
| Stale-data guard (`Updated Ns ago`, `Live` chip gating) | **Frontend Design System + Shell** (`FreshnessBadge`) | **MFE Views** | Tracks `lastFetchedAt` / SSE `streamStatus` per view; turns amber after threshold |

---

## Detailed Findings by Investigation Area

### 1. 404s on Command Center and Integrations Hub (`U0-01`, `U0-02`)

- **Backend routes ARE mounted:**
  - `api/app/main.py:57-59` includes `telemetry_profiles_router.router`, `connections_router.router`, and `overview_router.router`.
  - `api/app/routers/overview.py:19,338` mounts `GET /api/v1/overview` with `require_role("viewer", "operator", "admin", "auditor")`.
  - `api/app/routers/connections.py:33,1170-1586` mounts `/api/v1/connections/sources`, `/connectors`, `/agents/enrollment-tokens`, `/agents`, `/ai-engine`.
  - `api/app/routers/telemetry_profiles.py:355-494` mounts `/api/v1/telemetry/profiles`, `/targets`, `/json-endpoints`.
  - `api/tests/test_connections.py:380-394` verifies `GET /api/v1/overview` and `GET /api/v1/connections/*` return `401` unauthenticated and `200` for `viewer`.
- **Vite dev proxy (`ui/vite.config.ts:63-70`):** Proxies `/api` to `http://127.0.0.1:8000`. If the API container/server is stale (built before Phase 10/14) or not running on `:8000`, Vite returns `404`/`502`.
- **Client-side error bugs:**
  - `ui/packages/mfe-overview/src/OverviewView.tsx:129`: `const data = overview ?? DEMO_OVERVIEW;` — when `/api/v1/overview` fails, `overview` remains `null`, so the view renders **both** the raw error banner (`OverviewView.tsx:159-163`) **and** `DEMO_OVERVIEW`!
  - `ui/packages/mfe-connections/src/ConnectionsHubView.tsx:94-131`: Uses `Promise.allSettled([...9 calls...])` and only sets `error` if `results.every((r) => r.status === 'rejected')` (line 122). Partial failures (e.g., `/overview` or `/sources` returning 404) are silently ignored, leaving empty tables.

### 2. Hardcoded Values, Fake Sparklines, and Unmeasured Claims (`U0-03`, `U0-09`)

| File & Line | Hardcoded / Fake Item | Current Value | Action Required |
|---|---|---|---|
| `ui/packages/shell/src/layout/AppShell.tsx:74` | Sidebar badge on `incidents` ("Problems & RCA") | `badge: '3'` | Drive from `useProblemSummary().openCount`; hide when `0` |
| `ui/packages/shell/src/layout/AppShell.tsx:83` | Sidebar badge on `alerts` ("Alert Policies") | `badge: '12'` | Drive from `useAlertSummary().firingCount`; hide when `0` |
| `ui/packages/mfe-overview/src/OverviewView.tsx:172-216` | 4 fabricated `sparkline` arrays + jargon deltas | `[active-18, ...]` / `"Gorilla+ZSTD"` / `"Deterministic RCA"` | Omit `sparkline` prop (`KpiSparkCard.tsx:13` is optional) until real history exists; remove jargon deltas |
| `ui/packages/mfe-hosts/src/HostInventoryView.tsx:221,228,236,245` | 4 fabricated `sparkline` arrays + jargon delta | `[9850, 9910, ...]` / `[8700, ..., online]` / `[410, ..., 510]` / `delta="mTLS :9443"` | Remove fake sparklines and `"mTLS :9443"` delta |
| `ui/packages/mfe-incidents/src/IncidentListView.tsx:154,162,169,177` | 4 fabricated `sparkline` arrays | `[3, 2, 2, 1, kpis.open]`, `[4, 6, 8, 9, kpis.resolved]`, etc. | Remove fake sparklines |
| `ui/packages/mfe-incidents/src/IncidentListView.tsx:175` | Hardcoded MTTR delta | `delta="MTTR 11m"` | Remove (or compute from resolved incidents if timestamps exist; otherwise omit) |
| `ui/packages/mfe-alerts/src/AlertRuleBuilderView.tsx:227,235,242,249` | 4 fabricated `sparkline` arrays | `[2, 3, 3, 4, kpis.active]`, etc. | Remove fake sparklines |
| `ui/packages/mfe-logs/src/LogExplorerView.tsx:213,220,227,235` | 4 fabricated `sparkline` arrays | `[180, 195, 210, 225, kpis.total]`, etc. | Remove fake sparklines |
| `ui/packages/mfe-admin/src/AdminView.tsx:338-370` | 4 completely hardcoded SLA KPI cards + sparklines | `"99.98%"`, `"68%"` (`"340k / 500k mps"`), `"30d / 7d"`, `"94.2%"` | Replace with `"n/a"` + reason or remove unbacked cards until SLA/capacity endpoints exist |
| `ui/packages/shell/src/layout/LoginPage.tsx:670,680,690` | Unmeasured marketing stats | `"10,000+"` Hosts, `"500k"` Metrics/sec, `"100%"` Air-gapped ready | Remove unmeasured numbers (`U0-09`) |
| `ui/packages/shell/src/layout/LoginPage.tsx:749-756` | Static unauthenticated status pill & debug strip | `<StatusPill tone="ok" label="All systems operational" pulse />`, `LOCAL TELEMETRY \| PII MASKING ENABLED \| PRIVATE AI ENGINE` | Remove static status pill and monospace debug strip (`U0-09`) |
| `ui/packages/shell/src/layout/AppShell.tsx:506-509` | Static sidebar trust pill | `Air-Gapped · 100% Local AI` | Remove or replace with truthful neutral label (`U0-09`) |

### 3. Single Source of Truth, Counts & Heartbeat Status (`U0-04`, `U0-05`, `U0-06`)

- **No shared summary store (`U0-04`):** `ui/packages/shell/src/store/store.ts:9` only combines `authSlice` and `uiShellSlice`. Each MFE fetches independently (`OverviewView` calls `/api/v1/overview`; `HostInventoryView` calls `/api/v1/hosts`; `IncidentListView` calls `/api/v1/incidents`; `AlertRuleBuilderView` calls `/api/v1/alerts/rules`), and `AppShell.tsx` never fetches counts at all.
- **Host status & ingestion rate bug (`U0-06`):**
  - `api/app/storage.py:115-119`: `HostSummary` only has `host_id: str`, `last_seen: datetime`, `series_count: int`.
  - `api/app/storage.py:85-95`: `_QUERY_HOSTS_SQL` queries `metrics_series FINAL` (`max(updated_at) AS last_seen`, `countDistinct(series_id) AS series_count`).
  - `ui/packages/mfe-hosts/src/HostInventoryView.tsx:119-127`: Checks `h.status === 'offline' || h.status === 'stale'` (always `false` when `status` is `undefined`, marking 100% of hosts `online`) and sums `h.metric_count ?? 0` (always `0`, showing `0.0k samples/10s`).
  - **Fix:** Compute `status` on the backend from `last_seen` vs `now()` (e.g. `online` <= 2m, `stale` <= 15m, `offline` > 15m) and compute `metrics_per_sec` from `metrics_samples` (60s window, matching `overview.py:23-28`), or return `status` + `metrics_per_sec` in `HostSummary` and `OverviewResponse`!
- **Alert firing count (`U0-05`):** `api/app/routers/overview.py:76-78` returns `open_incidents` and `alerts_total`, but `AlertRule` firing state needs to be distinguished from total rule count. Check `api/app/routers/alerts.py` for firing/active alerts vs rules.

### 4. Demo/Fixture Separation & Test/Load Hosts (`U0-07`, `U0-08`)

- **Demo fixtures inventory:**
  - `ui/packages/mfe-overview/src/overviewFixtures.ts:17,100` (`DEMO_OVERVIEW`, `DEMO_FLEET_CLUSTERS`) — **leaks into Live mode** via `OverviewView.tsx:129` (`overview ?? DEMO_OVERVIEW`).
  - `ui/packages/mfe-hosts/src/HostInventoryView.tsx:27` (`generateDemoHosts(10_000)`).
  - `ui/packages/mfe-incidents/src/IncidentListView.tsx:30` (`DEMO_INCIDENTS`).
  - `ui/packages/mfe-alerts/src/AlertRuleBuilderView.tsx:34` (`DEMO_RULES`).
  - `ui/packages/mfe-topology/src/TopologyView.tsx:38,96` (`DEMO_TOPOLOGY`, `DEMO_CMDB_DIFF`).
  - `ui/packages/mfe-admin/src/AdminView.tsx:53,67,81,100` (`DEMO_CANDIDATES`, `DEMO_MERGE_LINKS`, `DEMO_AUDIT_LOGS`, `DEMO_SSO_PROVIDERS`).
  - `ui/packages/mfe-metrics/src/metricsSlice.ts:16,18` (`DEMO_LABELS`, `DEMO_SERIES`).
  - `ui/packages/mfe-connections/src/demoFixtures.ts:93` (`createDemoConnectionsDataset`).
- **Demo banner (`U0-07`):** Currently only `ConnectionsHubView.tsx:184-188` renders a demo banner (`Pitch Demo Mode — simulated local state`). `AppShell.tsx` has **no** global persistent `DEMO DATA` banner when `dataMode === 'demo'`.
- **Test/load hosts (`U0-08`):** `storage/clickhouse/migrations/00001_init_telemetry.sql:11` stores `labels Map(LowCardinality(String), String)` on `metrics_series`. `_QUERY_HOSTS_SQL` (`api/app/storage.py:85-95`) does not read `labels['source']` or support `include_simulated: bool = False`. Adding `source` extraction (e.g. `any(labels['source'])` or `if(host_id LIKE 'load-host-%', 'load-test', coalesce(nullIf(labels['source'], ''), 'agent'))`) and filtering out `load-test`/`simulated` by default (with `?include_simulated=true` query param and UI toggle) satisfies `U0-08`.

### 5. Identity Chips, `ErrorPanel`, and Stale-Data Guard (`U0-10`, `U0-11`, `U0-12`)

- **Identity chips (`U0-10`):**
  - `ui/packages/shell/src/store/authSlice.ts:8-13`: `AuthState` has `token`, `authMethod`, `userLabel`, `signInModalOpen` — no `role` or `email`.
  - `ui/packages/shell/src/layout/AppShell.tsx:621-624`: Renders `<StatusPill tone={token ? 'ok' : 'warn'} label={token ? authMethod.toUpperCase() : 'Signed out'} />` (the `"TOKEN"` chip).
  - `ui/packages/shell/src/layout/AppShell.tsx:635`: Hardcodes `${authMethod.toUpperCase()} · Admin` regardless of actual role.
  - `ui/packages/shell/src/layout/AppShell.tsx:519-521`: Sidebar footer button shows `'Sign in / Switch workspace'` even when signed in.
- **`ErrorPanel` (`U0-11`):**
  - `api/app/main.py:61-67`: Already attaches `X-Request-ID` to every HTTP response, and `unhandled_exception_handler` (lines 88-89) returns `{"detail": "Internal server error", "request_id": req_id}`.
  - `ui/packages/shell/src/api/client.ts:1-54`: `ApiError` only stores `status` and `message`; it drops `X-Request-ID` and `body.request_id`.
  - `ui/packages/design-system/src/index.ts`: Has no `ErrorPanel` component; 8 MFE files render raw `<div role="alert">{error}</div>`.
- **Stale-data guard (`U0-12`):**
  - `OverviewView.tsx:145-147` (`Live API`), `HostInventoryView.tsx:253-257` (`Live mTLS`), `AlertRuleBuilderView.tsx:256-260` (`Live Evaluator`), and `AdminView.tsx:376-380` (`Live Governance`) all render static green `Live` badges in `dataMode === 'live'`, even when `error !== null` or data is stale.
  - Only `MetricsView.tsx:548-552` gates `pulse` on `streamStatus === 'live' && dataMode === 'live'`.
  - No view currently displays `"Updated Ns ago"` with an amber stale threshold.

### 6. Test Infrastructure (`U0-13`)

- **Vitest (`ui/vite.config.ts:71-76`):** `jsdom` environment, `packages/**/*.test.{ts,tsx}`. **Ran during research:** `npm test` in `ui/` — **14 test files, 75 tests passed in 12.41s**.
- **Playwright (`ui/playwright.config.ts:1-29`):** `testDir: '../e2e'`, `baseURL: 'http://localhost:5173'`, `webServer: 'npm run dev'`. Existing specs in `e2e/`: `a11y.spec.ts`, `auth.spec.ts`, `console.spec.ts`, `dropdowns.spec.ts`, `navigation.spec.ts`, `responsive.spec.ts`, `tables.spec.ts`, `theme.spec.ts`, `visual.spec.ts`.
- **API pytest (`api/tests/`):** 8 test files including `test_connections.py` (covers `/api/v1/overview` and `/api/v1/connections/*`) and `test_alerts.py` (covers `/api/v1/hosts`). Note: `pytest` was not run in this session.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---|---|---|---|
| Shared count caching & refetching | Per-MFE ad-hoc `useEffect` + duplicate fetches | One `summarySlice` (or React Query key) in `@hummingbird/shell` | Guarantees Home, Hosts, and Sidebar badges always read the exact same numbers |
| Error formatting across 8 MFEs | Custom `<div role="alert">` per package | Shared `<ErrorPanel />` in `@hummingbird/design-system` | Consistent plain-language cause classification, retry, `X-Request-ID`, and copy-diagnostics |
| Relative time formatting | Per-component `Date` math | Shared `formatRelativeTime()` + `<FreshnessBadge />` in `@hummingbird/design-system` | Consistent `"Updated Ns ago"` and amber threshold behavior |

---

## Common Pitfalls

1. **Silent fallback to `DEMO_OVERVIEW` on error (`OverviewView.tsx:129`):** Must be `if (!overview) return <ErrorPanel ... />` or `<EmptyState ... />` in Live mode — NEVER `overview ?? DEMO_OVERVIEW`.
2. **Existing Vitest assertions on hardcoded values:** `OverviewView.test.tsx:129-130` tests `DEMO_OVERVIEW` (`1,248`, `48,620`) in demo mode; `AppShell.test.tsx` and `Phase6ShellAndLogin.test.tsx` test `AppShell` and `LoginPage`. Updating `AppShell.tsx` (removing `'3'`/`'12'` badges, `'TOKEN'` chip) and `LoginPage.tsx` (removing `10,000+`, `500k`, `All systems operational`) will require updating those unit tests in lockstep.
3. **Partial `Promise.allSettled` failures in `ConnectionsHubView.tsx:122`:** Checking `results.every(r => r.status === 'rejected')` hides individual endpoint 404/500 errors. Surface per-tab or banner errors via `ErrorPanel`.
4. **PostgreSQL RLS & ClickHouse `tenant_id`:** Any new/updated summary or host query in `api/app/` must bind `tenant_id` (`set_config('app.tenant_id', ...)` for Postgres, `WHERE tenant_id = %(tenant_id)s` for ClickHouse).

---

## Validation Architecture

### Test Framework
| Property | Value |
|---|---|
| Frontend Unit/Component | Vitest `5.1.2` (`ui/vite.config.ts:71-76`) |
| Frontend E2E | Playwright `1.65.2` (`ui/playwright.config.ts`) |
| Backend Unit/Contract | pytest (`api/tests/`) |
| Quick run command | `Push-Location ui; npm test; Pop-Location` |
| Full suite command | `powershell -ExecutionPolicy Bypass -File scripts\test-all.ps1` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|---|---|---|---|---|
| U0-01, U0-02 | `/api/v1/overview` & `/api/v1/connections/*` return 200; UI shows no 404 | API + component | `pytest api/tests/test_connections.py` & `vitest run` | ✅ (`test_connections.py`, `OverviewView.test.tsx`, `ConnectionsHub.test.tsx`) |
| U0-03, U0-09 | Zero hardcoded KPIs/sparklines/claims in Live views | Component + grep | `vitest run` | ✅ (needs assertion updates) |
| U0-04, U0-05 | Shared summary selectors feed Home, Hosts, and Sidebar badges | Component | `vitest run packages/shell` | ❌ Wave 0 / plan task |
| U0-06, U0-08 | Host `status` from heartbeat, `metrics_per_sec`, `source` filtering | API + component | `pytest api/tests/test_alerts.py` & `vitest run packages/mfe-hosts` | ✅ (extend) |
| U0-07, U0-10, U0-11, U0-12 | Demo banner, identity menu, `ErrorPanel`, `FreshnessBadge` | Component | `vitest run packages/design-system packages/shell` | ❌ Wave 0 / plan task |
| U0-13 | Playwright truth test (seeded counts match across all views) | E2E | `npx playwright test e2e/truth.spec.ts` | ❌ New spec in U0-13 |

### Sampling Rate
- **Per task commit:** `Push-Location ui; npm test; Pop-Location` (12.4s)
- **Per wave merge:** `npm run lint` + `npm test` in `ui/` + `pytest api/tests/test_connections.py api/tests/test_alerts.py`
- **Phase gate:** Full Playwright truth test (`U0-13`) + `scripts\test-all.ps1` green before `/gsd:verify-work`

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---|---|---|
| V2 Authentication | yes | Bearer token in memory only (`authSlice.ts`); no admin config on login |
| V4 Access Control | yes | Every API endpoint uses `require_role(...)` / `require_permission(...)` + `tenant_id` RLS/ClickHouse binding |
| V5 Input Validation | yes | Query params (`include_simulated: bool`, `window: Literal[...]`) validated by Pydantic/FastAPI |
| V7 Error Handling | yes | `ErrorPanel` shows plain-language cause + `X-Request-ID`, never raw stack traces or internal DB details |

---

## Open Questions (RESOLVED)

1. **Firing Alert Rules Count (`U0-05`):** Resolved — `api/app/routers/alerts.py` and `storage/postgres/migrations/00003_alerting_extensions.sql` track rule definitions (`alert_rules`) and fired alert-to-incident links (`incident_alerts` / open `incidents`). `21-01` Task 2 computes `firing_rules` directly from active/open firing alerts/incidents in PostgreSQL (and returns `0` when none are firing), feeding `OverviewResponse.firing_rules` -> `summarySlice` -> sidebar `Alert Rules` badge.
2. **Stale Container Check (`U0-01`, `U0-02`):** Resolved — `/api/v1/overview` and `/api/v1/connections/*` are verified mounted in `api/app/main.py:57-59`; `21-01` Task 3 adds API contract tests for both routers and `/api/v1/telemetry/*`, and `21-06` Task 3 verifies live HTTP 200 responses against the running stack in `e2e/truth.spec.ts` (if `:8000` returns 404 on startup, rebuild/restart the API service).

---

## Metadata

**Confidence breakdown:**
- 404 root cause & fallback bug: HIGH — directly verified in `api/app/main.py`, `overview.py`, `connections.py`, `OverviewView.tsx:129`, `ConnectionsHubView.tsx:122`
- Hardcoded values, fake sparklines, unmeasured claims: HIGH — grepped and read every MFE and `LoginPage.tsx` / `AppShell.tsx`
- Host status & `source` gap: HIGH — read `api/app/storage.py` and `HostInventoryView.tsx`
- Test infrastructure: HIGH — ran `npm test` in `ui/` (14 files, 75 tests passed)

**Research date:** 2026-12-06
**Valid until:** 2027-01-05
