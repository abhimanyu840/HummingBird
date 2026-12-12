# Phase 34 (U13): Dashboards and Reports — Research

**Researched:** 2026-12-12
**Baseline Commit:** `3e62d2f` (`fix(ci): resolve clippy, go sse race, govulncheck, saml test, and api-e2e allowlist`)
**Domain:** Multi-tenant custom dashboards, templates, sharing/versioning, unified cross-MFE saved views & pinning, offline PDF/CSV scheduled reports, widget export, and scoped NOC kiosk embedding
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **U13-01 (Custom dashboards):** Create from scratch or template; widgets: `chart`, `table`, `number`, `health list`, `problem list`, `text`; drag/resize layout; per-dashboard time range and filter variables (e.g., `host`, `group`).
- **U13-02 (Templates):** Built-in templates: `"Server overview"`, `"Network overview"`, `"Executive health"`, `"NOC wall"`.
- **U13-03 (Sharing and permissions):** Visibility (`private` / `team` / `workspace`), shareable link respecting permissions, duplicate dashboard, version history (with restore/preview).
- **U13-04 (Saved views everywhere):** Saved filters on Servers, Logs, Problems, and Metrics; ability to pin saved views to sidebar navigation or Home.
- **U13-05 (Reports):** Scheduled PDF/CSV reports (`weekly health`, `SLA/SLO`, `top problems`, `capacity`); recipients; generated completely offline (zero external services/CDNs); run history and download.
- **U13-06 (Export):** PNG / CSV / JSON export from any chart or table widget with explicit row-limit warnings and CSV formula injection protection.
- **U13-07 (Embedding for NOC):** Fullscreen/kiosk dashboard URL (`?kiosk=1` / `#/dashboards/:id?kiosk=1&token=...` or dedicated kiosk route) with scoped, revocable kiosk token for wall displays (`[HUMAN REVIEW]`).
- **Security `[HUMAN REVIEW]`:**
  - Postgres `FORCE ROW LEVEL SECURITY` (`app.tenant_id`) on any new `dashboards`, `dashboard_versions`, `saved_views`, `scheduled_reports`, `report_runs`, and `dashboard_kiosk_tokens` tables.
  - RBAC enforcement (`require_permission` / `require_role`) on dashboard CRUD, visibility sharing (`private` owner checks), report schedules, and kiosk token minting/revocation.
  - Kiosk/embedding tokens MUST be scoped strictly read-only to a single dashboard + tenant, copy-once (hashed in DB via SHA-256), have expiry + revocation, and reject cross-dashboard/cross-tenant access (`403`/`404`).
  - `PostgresAuditLogger` (`audit_logs`) on dashboard sharing/visibility changes, kiosk token creation/revocation, and report schedule mutations.
  - CSV formula-injection escaping (`=`, `+`, `-`, `@`) on all CSV exports; safe Markdown/plain-text rendering (zero `dangerouslySetInnerHTML`) on `text` widgets.
- **Air-gapped / Offline UI:** Zero external CDNs, fonts, scripts, or images; PDF report generation must run completely offline (e.g., pure Python PDF generator or server-side HTML/print-safe offline PDF bytes, zero cloud APIs).
- **Shared Primitives:** Reuse `@hummingbird/design-system` (`PageHeader`, `TechnicalDetails`, `EmptyState`, `ErrorPanel`, `FreshnessBadge`, `DataTable`, `Drawer`, `Modal`, `StatusPill`, `Card`) and `@hummingbird/shell` (`en.json`, `useI18n()`, `echarts` already in `ui/package.json`).
- **Testing & Tooling:**
  - Windows 11 PowerShell only (`;` chaining, no `&&`/`||`).
  - Python venv: `api\.venv\Scripts\python.exe`, `api\.venv\Scripts\ruff.exe`.
  - UI lint/test/build from `ui/`: `npm --prefix ui run lint`, `npm --prefix ui test -- ...`, `npm --prefix ui run build`.
  - Playwright E2E in repo-root `e2e/` (`Set-Location ui; $env:NODE_PATH=(Resolve-Path node_modules).Path; npx playwright test ...; Set-Location ..`).
  - Import React Router from `'react-router'` (not `'react-router-dom'`).

### the agent's Discretion
- New MFE workspace (`@hummingbird/mfe-dashboards`) vs extending `shell` layout components (resolved below: dedicated `mfe-dashboards` workspace matching all 9 sibling MFEs).
- Pure-Python PDF-1.4 writer design and report artifact storage (`BYTEA` in `report_runs` under RLS).
- Grid layout interaction mechanics (CSS 12-column Grid with pointer drag/resize + keyboard controls, zero new npm deps).

### Deferred Ideas (OUT OF SCOPE)
- Zero `U14+` scope creep: do not implement Service Health/SLOs engine (`U14-01..U14-06`), Capacity forecasting model (`DIFF-04`), Help Center expansion (`U15`), or Design System overhaul.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|---|---|---|
| U13-01 | Custom dashboards: create from scratch/template; 6 widget types (`chart`, `table`, `number`, `health list`, `problem list`, `text`); drag/resize; per-dashboard time range & filter variables (`host`, `group`) | New `mfe-dashboards` workspace + `api/app/routers/dashboards.py` + `00015_u13_dashboards_reports.sql`; CSS 12-col Grid + pointer/keyboard drag/resize; ECharts `^6.1.0` + `@hummingbird/design-system` `DataTable` / `StatusPill` |
| U13-02 | Built-in templates: `"Server overview"`, `"Network overview"`, `"Executive health"`, `"NOC wall"` | Canonical server-side + demo-mode template catalog (`GET /api/v1/dashboards/templates`), 1-click creation via `POST /api/v1/dashboards` with `template_key` |
| U13-03 | Sharing & permissions (`private` / `team` / `workspace`), shareable link respecting permissions, duplicate dashboard, version history with preview/restore | `dashboards` + `dashboard_versions` tables with RLS; owner/team/admin enforcement in API; `POST /api/v1/dashboards/{id}/duplicate`; `GET /versions` + `POST /versions/{v}/restore`; `PostgresAuditLogger` on visibility changes |
| U13-04 | Saved views everywhere: Servers, Logs, Problems, Metrics + pin to sidebar nav or Home | `saved_views` table + `/api/v1/saved-views` CRUD; shell `savedViews` store + dedicated `<nav aria-label="Pinned views">` (preserves `<= 9` viewer primary nav links); `PinnedViewsCard` on Home; URL query hydration added to `mfe-hosts` & `mfe-incidents`, saved-view bar added to `mfe-metrics` |
| U13-05 | Scheduled PDF/CSV reports (`weekly_health`, `sla_slo`, `top_problems`, `capacity`), recipients, 100% offline generation, run history & download | `scheduled_reports` + `report_runs` (`BYTEA` artifact) tables; zero-dependency pure-Python PDF-1.4 writer (`api/app/pdf_writer.py`) + formula-safe CSV writer; `POST /api/v1/reports/{id}/run` + `GET /api/v1/reports/runs/{run_id}/download` |
| U13-06 | PNG / CSV / JSON export from any chart or table widget with explicit row-limit warnings & CSV formula escaping | Shared `exportUtils.ts` (`EXPORT_ROW_LIMIT = 1000`, `sanitizeCsvCell` neutralizing `^[=+\-@\t\r]`, ECharts `getDataURL({ type: 'png', pixelRatio: 2 })`, JSON download with truncation metadata) |
| U13-07 | Fullscreen/kiosk dashboard URL (`?kiosk=1` / `#/dashboards/:id?kiosk=1&token=...` or `#/kiosk/dashboards/:id?token=...`) with scoped, revocable, copy-once kiosk token `[HUMAN REVIEW]` | `dashboard_kiosk_tokens` table + `SECURITY DEFINER resolve_kiosk_token(TEXT)` function; SHA-256 copy-once `hbk_` token; `X-Kiosk-Token` header added to CORS allowlist; chrome-free kiosk shell mode in `AppShell.tsx` |
</phase_requirements>

---

## Summary

Phase 34 (`U13: Dashboards and Reports`) replaces the placeholder `<EmptyState>` views currently living in `ui/packages/shell/src/layout/ReportViews.tsx:48-84` with a full, multi-tenant, RBAC-gated Dashboards & Reports subsystem backed by PostgreSQL (`FORCE ROW LEVEL SECURITY`), ClickHouse telemetry queries, and FastAPI endpoints — requiring **zero new npm or Python packages**.

The codebase already provides almost every building block needed: ECharts `^6.1.0` (`ui/package.json:26`), `@tanstack/react-table` `^8.21.3` (`ui/package.json:23`), `@hummingbird/design-system` primitives (`DataTable`, `Modal`, `Drawer`, `PageHeader`, `StatusPill`, `ErrorPanel`, `FreshnessBadge`, `TechnicalDetails`), `teams` + `users.teams` from migration `00014_u12_admin_governance.sql:14,19-26`, `SECURITY DEFINER` SHA-256 token lookup (`00008_api_token_lifecycle.sql:8-22`), and `PostgresAuditLogger` (`api/app/audit.py:120-143`). Meanwhile, `api/.venv` has **zero PDF libraries installed** (`pip list` verified), confirming that a zero-dependency pure-Python PDF-1.4 writer (`api/app/pdf_writer.py`) is the cleanest, fastest, 100%-offline implementation.

Two critical existing invariants were discovered during research that plans MUST respect:
1. `ui/packages/shell/src/__tests__/NavigationAndI18n.test.tsx:112-117` asserts that `<nav aria-label="Primary sections">` contains `<= 9` links for `viewer` (it currently has exactly 9). Pinned sidebar views (`U13-04`) MUST therefore render inside a separate `<nav aria-label="Pinned views">` landmark in the rail, not inside `Primary sections`.
2. `ui/packages/mfe-metrics/src/MetricsU6.test.tsx:332-334` asserts that clicking "Add to dashboard" in Metrics still writes `hummingbird.pinnedCharts` to `localStorage`. Upgrading `handleAddToDashboard` to persist widgets to a real dashboard must preserve that `localStorage` write (or mirror it) so existing U6 tests stay green.

**Primary recommendation:** Build a dedicated `@hummingbird/mfe-dashboards` workspace package (`ui/packages/mfe-dashboards/`), a new FastAPI router (`api/app/routers/dashboards.py`) + pure-Python PDF writer (`api/app/pdf_writer.py`), and Goose migration `00015_u13_dashboards_reports.sql` (6 RLS tables + `resolve_kiosk_token`), while bridging all 4 existing MFEs (`mfe-hosts`, `mfe-logs`, `mfe-incidents`, `mfe-metrics`) to the unified `/api/v1/saved-views` store.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|---|---|---|---|
| Custom dashboard CRUD, templates, visibility/sharing, versioning (`U13-01..U13-03`) | API / Backend (`api/app/routers/dashboards.py`) | Database (`00015` Postgres RLS) | Tenant isolation, RBAC, owner/team visibility checks, and immutable version snapshots must be enforced server-side. |
| Dashboard grid rendering, drag/resize, variable controls, ECharts & Table rendering (`U13-01`) | Browser / Client (`@hummingbird/mfe-dashboards`) | API / Backend (`/api/v1/query_range`, `/api/v1/hosts`, `/api/v1/incidents`, `/api/v1/overview`) | Interactive layout editing and canvas rendering happen in the browser using existing read APIs. |
| Unified Saved Views persistence & cross-MFE pinning (`U13-04`) | API / Backend (`/api/v1/saved-views`) + Database (`saved_views` RLS) | Browser / Client (`@hummingbird/shell` + 4 MFEs + `mfe-overview`) | Persists across devices/tenants with RLS while shell & Home render pinned shortcuts reactively. |
| Offline PDF/CSV scheduled report generation & run history (`U13-05`) | API / Backend (`api/app/pdf_writer.py` + `dashboards.py`) | Database (`scheduled_reports`, `report_runs` `BYTEA` RLS) | Offline binary PDF-1.4 & CSV generation queries Postgres/ClickHouse directly and stores tenant-isolated artifacts without external services. |
| Client-side PNG / CSV / JSON widget exports (`U13-06`) | Browser / Client (`mfe-dashboards/src/exportUtils.ts`) | — | ECharts canvas `getDataURL('png')` and tabular CSV/JSON downloads run locally with row-limit checks and formula escaping. |
| Scoped copy-once NOC kiosk token auth & read-only snapshot (`U13-07`) | API / Backend (`resolve_kiosk_token` + `/api/v1/kiosk/dashboards/{id}`) | Browser / Client (`AppShell.tsx` chrome-free kiosk mode) | Raw tokens are hashed via SHA-256 and verified exclusively server-side against a single `(tenant_id, dashboard_id)` scope. |

---

## Project Constraints (from AGENTS.md)

Extracted from `AGENTS.md` (verified on disk):
- **Multi-tenancy everywhere:** Every new Postgres table, query, and API endpoint must enforce `tenant_id` with `FORCE ROW LEVEL SECURITY` (`app.tenant_id`).
- **Bounded resources:** Hard-cap dashboard widget count, version history size, report artifact byte size, export rows, and payload sizes.
- **Security human-review gate (`[HUMAN REVIEW]`):** Auth/token handling (`dashboard_kiosk_tokens`, `resolve_kiosk_token`), RBAC/RLS tenancy policies, and audit logging require explicit `[HUMAN REVIEW]` markers.
- **Honest reporting & Global UI Rules (`03-improvement-ui.md:177-191`):** Never fabricate SLA numbers (e.g., `"99.98%"`), badges, or sparklines; show `"n/a"` with reason when unavailable; implement all 6 view states (loading, empty, partial, error, stale, populated); zero color-only status indicators; zero external CDNs/fonts/images.

---

## Current State Inventory

### 1. Frontend Packages & Installed Dependencies

- **Workspace packages (`ui/packages/`):** 10 existing workspaces `[VERIFIED: Get-ChildItem ui\packages]`:
  `design-system`, `mfe-admin`, `mfe-alerts`, `mfe-connections`, `mfe-hosts`, `mfe-incidents`, `mfe-logs`, `mfe-metrics`, `mfe-overview`, `mfe-topology`, `shell` (11 directories total including `design-system` and `shell`).
- **Installed npm dependencies (`ui/package.json:15-46`)** `[VERIFIED: ui/package.json:15-46]`:
  - Charts: `"echarts": "^6.1.0"` (`ui/package.json:26`), already chunked into `vendor-echarts` (`ui/vite.config.ts:52`).
  - Tables: `"@tanstack/react-table": "^8.21.3"` (`ui/package.json:23`), `"@tanstack/react-virtual": "^3.14.32"` (`ui/package.json:24`).
  - State & routing: `"@reduxjs/toolkit": "^2.16.0"`, `"react-redux": "^9.3.1"`, `"react-router": "^8.5.3"`, `"@tanstack/react-query": "^5.108.5"`.
  - Styling: `"@stylexjs/stylex": "^0.19.2"`.
  - Fonts (bundled offline): `"@fontsource/plus-jakarta-sans": "^5.3.0"`, `"@fontsource/jetbrains-mono": "^5.3.0"` imported in `ui/packages/shell/src/main.tsx:1-6`.
  - Testing: `"vitest": "^5.1.2"`, `"@testing-library/react": "^16.3.0"`, `"@playwright/test": "^1.65.2"`, `"@axe-core/playwright": "^4.14.1"`.
  - **Not installed:** No grid-layout library (`react-grid-layout`, `gridstack`), no markdown parser (`marked`, `react-markdown`), no client PDF library (`jspdf`). **Zero new packages should be installed.**
- **Workspace alias wiring:** Every MFE is mapped in TWO places:
  1. `ui/vite.config.ts:14-28` (`aliases` object)
  2. `ui/tsconfig.base.json:20-34` (`compilerOptions.paths`)
- **Design System primitives (`ui/packages/design-system/src/index.ts:1-73`)** `[VERIFIED: ui/packages/design-system/src/index.ts:1-73]`:
  Exports `Card`, `Button`, `Input`, `Select`, `Badge`, `EmptyState`, `Dropdown`, `Icon` (`IconName` includes `'dashboard'`, `'report'`, `'metrics'`, `'hosts'`, `'logs'`, `'incidents'`, `'alerts'`, `'shield'`, `'key'`, `'close'`, `'check'`, `'info'` at `ui/packages/design-system/src/primitives/Icon.tsx:3-29`), `PageHeader`, `TechnicalDetails`, `KpiSparkCard`, `StatusPill`, `ErrorPanel`, `FreshnessBadge`, `Modal`, `Drawer`, `PopoverMenu`, `ToastRegion`, `DataTable`, `VirtualTable`, `SkeletonBlock` / `ChartSkeleton` / `TableSkeleton` / `CardListSkeleton` / `ViewSkeleton`.

### 2. Shell Routing, Navigation, Kiosk/Wallboard Mode, and Home View

- **Router entry (`ui/packages/shell/src/main.tsx:27`)** `[VERIFIED: ui/packages/shell/src/main.tsx:24-31]`: Uses `<HashRouter>` from `'react-router'`.
- **Current Dashboard/Report routes (`ui/packages/shell/src/router/AppRouter.tsx:21-29, 170-193`)** `[VERIFIED: ui/packages/shell/src/router/AppRouter.tsx:21-29, 170-193]`:
  - `/dashboards` → lazy `DashboardsView` from `../layout/ReportViews` (placeholder `<EmptyState>` at `ReportViews.tsx:48-65`).
  - `/reports` → lazy `ReportsView` from `../layout/ReportViews` (placeholder `<EmptyState>` at `ReportViews.tsx:67-84`).
  - `/slos` → lazy `ServiceHealthSlosView` from `../layout/ReportViews` (`ReportViews.tsx:86-102`) — **leave untouched (U14)**.
  - No `/dashboards/:dashboardId` or `/kiosk/dashboards/:dashboardId` route exists yet.
- **Navigation rail (`ui/packages/shell/src/layout/AppShell.tsx:57-207, 622-676`)** `[VERIFIED: ui/packages/shell/src/layout/AppShell.tsx:71-198]`:
  - `NAV_ITEMS` has 14 entries across 6 groups (`top`, `monitor`, `respond`, `report`, `connect`, `admin`).
  - `ALL_ROLES = ['viewer', 'operator', 'auditor', 'admin']` (`AppShell.tsx:69`).
  - `report` group has `dashboards` (`/dashboards`, label `nav.dashboardsAndReports`) and `slos` (`/slos`, label `nav.slos`) (`AppShell.tsx:136-152`).
  - **CRITICAL CONSTRAINT:** For `viewer`, `visibleNavItems` has **exactly 9 items**, and `ui/packages/shell/src/__tests__/NavigationAndI18n.test.tsx:112-117` asserts `expect(links.length).toBeLessThanOrEqual(9)` inside `<nav aria-label="Primary sections">`.
- **Existing Wallboard / Standalone Shell Modes (`ui/packages/shell/src/layout/AppShell.tsx:346-347, 466-484, 690-777`)**:
  - `isAuthStandaloneRoute = location.pathname === '/login' || location.pathname === '/invite'` renders chrome-free `<main {...stylex.props(shellStyles.loginMain)}><AppRouter /></main>` and disables idle-timeout checks (`AppShell.tsx:427, 446, 690-693`).
  - `wallboardActive` renders `<main {...stylex.props(shellStyles.wallboardMain)}><AppRouter />...HUD...</main>` (`AppShell.tsx:694-776`), rotating among `WALLBOARD_ROUTE_OPTIONS = ['/home', '/service-map', '/problems', '/metrics']` (`uiShellSlice.ts:35`).
  - **Gap:** There is currently no URL-driven `?kiosk=1` / `#/kiosk/dashboards/:id` fullscreen mode that bypasses login chrome, hides the rotating-route HUD, and authenticates exclusively via a scoped kiosk token.
- **Route matching in `uiShellSlice.ts:523-559`** `[VERIFIED: ui/packages/shell/src/store/uiShellSlice.ts:523-559]`:
  - `routeFromHash()` uses exact `switch (cleaned)` matching — sub-routes like `dashboards/<id>` or `kiosk/dashboards/<id>` currently fall through to `'home'`! Must add `if (cleaned.startsWith('dashboards/') || cleaned.startsWith('kiosk/dashboards/')) return 'dashboards';` and update `resolvePageTitle()` in `AppShell.tsx:232-281` for `/dashboards/*` and `/kiosk/dashboards/*`.
- **Home View (`ui/packages/mfe-overview/src/OverviewView.tsx:28-33, 332-340, 570-615`)** `[VERIFIED: ui/packages/shell/src/store/uiShellSlice.ts:28-43; ui/packages/mfe-overview/src/OverviewView.tsx:332-408]`:
  - `HomeSectionId = 'needsAttention' | 'recentChanges' | 'fleetSummary' | 'dataFreshness' | 'setupChecklist'`.
  - No `pinnedViews` section exists yet on Home.
- **i18n (`ui/packages/shell/src/i18n/en.json:80-87`)** `[VERIFIED: ui/packages/shell/src/i18n/en.json:80-87]`:
  - Already has `nav.dashboardsAndReports`, `nav.dashboards`, `nav.reports`, `pages.dashboards.*`, `pages.reports.*`, `servers.views.*`, `logs.savedSearches`, `metrics.addToDashboard`. Needs new `dashboards.*`, `reports.*`, and `savedViews.*` keys.

### 3. Existing Saved Views & Exports Across the 4 Target MFEs (`U13-04`, `U13-06`)

| MFE | Route | Current Saved Views Implementation | Tenant-Scoped? | URL Query Param Hydration? | Existing Export? |
|---|---|---|---|---|---|
| **Servers** (`mfe-hosts`) | `#/servers` | `uiShellSlice.ts:48-54, 97, 832-867` (`hb.hostsSavedViews.<tenantId>` in `localStorage`); UI in `HostInventoryView.tsx:829-924` (Select dropdown + Save/Delete) | Yes (`localStorage` key includes `tenantId`) | **No** — does not read `#/servers?...` query params on mount | CSV export (`HostInventoryModals.tsx:28-84`, already has `FORMULA_PREFIX_RE = /^[=+\-@\t\r]/`) |
| **Logs** (`mfe-logs`) | `#/logs` | `logsSlice.ts:16-28, 59-98, 271-296` (`hb.logs.savedSearches.<tenantId>` in `localStorage`); UI in `LogExplorerView.tsx:859-896` | Yes (`localStorage` key includes `tenantId`) | **Yes** — `parseLogsHashParams()` (`logsUtils.ts:60-119`) hydrated on mount & `hashchange` (`LogExplorerView.tsx:293-306`) | CSV + JSONL (`logsUtils.ts:157-188`, `sanitizeCsvCell` escapes `^[=+\-@\t\r]`) |
| **Problems** (`mfe-incidents`) | `#/problems` | `incidentsSlice.ts:11-46, 127-161` (`hb.problems.savedViews.v1` in `localStorage`); UI in `IncidentListView.tsx:629-665` | **No** (single global key — leaks across workspaces!) | **No** — does not read `#/problems?...` query params on mount | None |
| **Metrics** (`mfe-metrics`) | `#/metrics` | **None** (only `STARTER_VIEWS` static presets + `handleAddToDashboard` writing `hummingbird.pinnedCharts` at `MetricsView.tsx:830-851`) | N/A (`hummingbird.pinnedCharts` is global) | **Yes** — `MetricsView.tsx:271-310` hydrates `metric`, `window`, `agg`, `groupBy`, `hosts`, `start`, `end` | CSV + PNG (`MetricsView.tsx:876-928`, `MetricChart.tsx:164-180`; note `MetricsView.tsx:156` checks `/^[=+\-@]/` without `\t\r`) |

### 4. Backend APIs, RBAC, Audit & Postgres Schema

- **FastAPI entrypoint (`api/app/main.py:20-64`)** `[VERIFIED: api/app/main.py:20-64]`:
  - Mounts 14 routers (`metrics`, `promql`, `logs`, `hosts`, `alerts`, `incidents`, `topology`, `rca`, `resolution`, `enterprise`, `telemetry_profiles`, `connections`, `overview`, `admin`).
  - **CORS headers (`api/app/main.py:47`):** `allow_headers=["Authorization", "Content-Type", "X-SAML-Assertion"]` — **must add `"X-Kiosk-Token"`** for kiosk mode fetches.
- **RBAC (`api/app/rbac.py:12-107`)** `[VERIFIED: api/app/rbac.py:12-65]`:
  - `VALID_ROLES = frozenset({"viewer", "operator", "admin", "auditor"})`.
  - `_VIEWER_PERMISSIONS`: `metrics:read`, `logs:read`, `hosts:read`, `alerts:read`, `topology:read`, `incidents:read`, `rca:read`, `resolution:read`, `telemetry:read`.
  - `_OPERATOR_PERMISSIONS`: viewer + `alerts:write`, `incidents:write`, `rca:run`, `resolution:write`, `connectors:sync`, `telemetry:test`, `telemetry:write`.
  - `_AUDITOR_PERMISSIONS`: viewer + `audit:read`, `tokens:read`, `logs:reveal_pii`.
  - `_ADMIN_PERMISSIONS`: operator + auditor + `sso:read`, `sso:write`, `roles:write`, `tokens:read`, `tokens:write`, `webhooks:write`.
  - **Gap:** No `dashboards:*`, `reports:*`, or `saved_views:*` permissions yet.
- **Auth & Token Lookup (`api/app/auth.py:42-49, 100-176`)** `[VERIFIED: api/app/auth.py:42-49; storage/postgres/migrations/00008_api_token_lifecycle.sql:8-25]`:
  - `AuthContext(tenant_id: UUID, role_id: UUID | None, role: str, actor_id: UUID | None, auth_method: str)`.
  - Copy-once SHA-256 token pattern (`api/app/routers/enterprise.py:801-865`): `secrets.token_urlsafe(32)`, prefix `f"hb_{secrets.token_hex(4)}"`, `hashlib.sha256(raw_token.encode("utf-8")).hexdigest()`.
  - Unauthenticated token resolution uses Postgres `SECURITY DEFINER` function `resolve_api_token(p_token_hash TEXT)` with `GRANT EXECUTE ... TO hummingbird_app` (`00008_api_token_lifecycle.sql:8-25`).
- **Audit logger (`api/app/audit.py:17-147`)** `[VERIFIED: api/app/audit.py:120-147]`:
  - `PostgresAuditLogger.log(tenant_id, actor_id, action, resource_type, resource_id, metadata)` runs under `app.tenant_id` RLS and uses `asyncio.to_thread` on Windows `ProactorEventLoop` (`audit.py:77-89`).
- **Existing data endpoints reusable by dashboard widgets & offline reports:**
  - `GET /api/v1/overview` (`api/app/routers/overview.py:391`) — fleet counts, ingest rate, open incidents, firing rules, data sources, connectors.
  - `GET /api/v1/hosts` (`api/app/routers/hosts.py:659`) — enriched host summaries (`cpu_pct`, `memory_pct`, `disk_pct`, `status`, `host_type`, `group`, `tags`, `os`).
  - `GET /api/v1/metrics/query` (`api/app/routers/metrics.py:36`) & `GET/POST /api/v1/query`, `GET/POST /api/v1/query_range` (`api/app/routers/promql.py:167-201`) — ClickHouse metric time series.
  - `GET /api/v1/incidents` (`api/app/routers/alerts.py:1654`) & `GET /api/v1/alerts/firing` (`api/app/routers/alerts.py:1342`) — active problems and firing alerts.
- **Postgres migrations (`storage/postgres/migrations/`)** `[VERIFIED: Get-ChildItem storage\postgres\migrations]`:
  - Latest migration is `00014_u12_admin_governance.sql` (adds `teams`, `users.teams`, `tenant_settings`, `licenses` with `FORCE ROW LEVEL SECURITY` and `GRANT SELECT, INSERT, UPDATE, DELETE ... TO hummingbird_app`).
  - Next migration number is **`00015_u13_dashboards_reports.sql`**.
- **Python packages installed in `api/.venv`** `[VERIFIED: api\.venv\Scripts\python.exe -m pip list]`:
  - Python `3.11.9`, `fastapi 0.165.1`, `pydantic 2.14.4`, `psycopg 3.3.9`, `clickhouse-connect 1.14.0`, `cryptography 51.0.1`, `PyJWT 2.15.1`, `httpx 0.29.0`, `pytest 9.2.0`, `ruff 0.17.6`.
  - **Zero PDF libraries installed** (no `reportlab`, `weasyprint`, `fpdf2`, `pypdf`). Pure-Python PDF-1.4 generator is mandatory to avoid adding dependencies.

### 5. Existing E2E Tests Compatibility

- **`e2e/navigation.spec.ts:3-55`** `[VERIFIED: e2e/navigation.spec.ts:3-55]`: Clicks all 14 `NAV_LINKS` inside `navigation[name="Primary sections"]`, including `'Dashboards & Reports'` (`/#/dashboards`) and checks `aria-current="page"`. Keeping `Dashboards & Reports` pointing to `/dashboards` and placing pinned views in a separate `<nav aria-label="Pinned views">` ensures zero breakage.
- **`e2e/a11y.spec.ts:4-49`** `[VERIFIED: e2e/a11y.spec.ts:4-49]`: Runs Axe WCAG 2.2 AA in both `dark` and `light` themes with mocked `**/api/v1/**` returning `{}`. All new views MUST handle empty `{}` API payloads gracefully (never throwing uncaught errors) and pass Axe in both themes; Phase 34 should also add `/#/dashboards` and `/#/reports` coverage in a dedicated `e2e/dashboards-u13.spec.ts`.
- **`e2e/truth.spec.ts:116-267`** `[VERIFIED: e2e/truth.spec.ts:116-267]`: Asserts Home renders exact seeded counts (`3 / 5`, `2`, `3`, `Yes`) without `DEMO DATA` banner or fixture numbers (`1,248`, `48,620`). Pinned Views on Home must NOT render fake/demo pinned views in `live` mode — if `pinnedHomeViews.length === 0`, omit or show nothing extra so Home stays clean and truthful.

---

## Gap Analysis (U13-01 .. U13-07)

| Req ID | Current State | Gap to Close |
|---|---|---|
| **U13-01** Custom dashboards | `ReportViews.tsx:48-65` is a static `<EmptyState>` card; no backend table or router | Add `dashboards` table (`00015`), `/api/v1/dashboards` CRUD, `@hummingbird/mfe-dashboards`, 12-col CSS Grid canvas with pointer + keyboard drag/resize, per-dashboard time range (`15m`, `1h`, `6h`, `24h`, `7d`) & filter variables (`host`, `group`), and all 6 widget renderers (`chart`, `table`, `number`, `health_list`, `problem_list`, `text`) with safe zero-`dangerouslySetInnerHTML` text/Markdown renderer |
| **U13-02** Templates | None | Add 4 canonical templates (`"Server overview"`, `"Network overview"`, `"Executive health"`, `"NOC wall"`) exposed via `GET /api/v1/dashboards/templates` and instantiable via `POST /api/v1/dashboards` (`template_key`) + UI Template Gallery |
| **U13-03** Sharing & permissions | None | Add `visibility` (`private`/`team`/`workspace`), `team_id`, `owner_id` enforcement on backend; `dashboard_versions` table + `GET /versions` + `POST /versions/{v}/restore` + preview UI; `POST /duplicate`; copy shareable link (`#/dashboards/:id`) respecting permissions; `PostgresAuditLogger` on visibility/share mutations |
| **U13-04** Saved views everywhere | Fragmented `localStorage`-only views in 3 MFEs (`incidentsSlice.ts:11` not even tenant-scoped), none in `mfe-metrics`, no pinning to nav or Home, no URL query hydration in `mfe-hosts` or `mfe-incidents` | Add `saved_views` RLS table + `/api/v1/saved-views` CRUD (`scope`: `servers`/`logs`/`problems`/`metrics`, `pinned_nav`, `pinned_home`); shared shell store; upgrade all 4 MFEs with Save + Pin to Nav + Pin to Home + URL param hydration; render `<nav aria-label="Pinned views">` in `AppShell.tsx` and `PinnedViewsCard` on Home (`OverviewView.tsx`) |
| **U13-05** Reports | `ReportViews.tsx:67-84` is a static `<EmptyState>` card; no PDF library in `api/.venv` | Add `scheduled_reports` + `report_runs` (`BYTEA` artifact) RLS tables; pure-Python zero-dependency PDF-1.4 writer (`api/app/pdf_writer.py`) + formula-safe CSV writer; 4 report generators (`weekly_health`, `sla_slo`, `top_problems`, `capacity`); `/api/v1/reports` CRUD + `/run` + `/runs` + `/runs/{run_id}/download`; `ReportsView` UI with schedule editor, recipients, Run Now, run history & download |
| **U13-06** Export | Partial CSV in hosts/logs/metrics; PNG only in `mfe-metrics`; no JSON export; no row-limit warning; `MetricsView.tsx:156` misses `\t\r` in CSV escape | Build shared `exportUtils.ts` with PNG (ECharts `getDataURL`), CSV (formula neutralization `^[=+\-@\t\r]` + RFC-4180), and JSON exports on every `chart` and `table` widget, with explicit `EXPORT_ROW_LIMIT = 1000` warning banner when truncated |
| **U13-07** Embedding for NOC `[HUMAN REVIEW]` | Shell has local `wallboardActive` route rotation only; no kiosk tokens, no scoped read-only dashboard API, no URL kiosk mode | Add `dashboard_kiosk_tokens` RLS table + `SECURITY DEFINER resolve_kiosk_token(TEXT)`; copy-once `hbk_` SHA-256 token minting/list/revocation endpoints + audit logging; `/api/v1/kiosk/dashboards/{id}` & `/api/v1/kiosk/dashboards/{id}/data` (strictly read-only, single dashboard + tenant, `X-Kiosk-Token` header); CORS allow `X-Kiosk-Token`; chrome-free kiosk shell mode for `#/dashboards/:id?kiosk=1&token=...` and `#/kiosk/dashboards/:id?token=...` |

---

## Architecture & Contract Decisions

### 1. Frontend Package & Routing Architecture

- **New workspace package:** `ui/packages/mfe-dashboards/` (`@hummingbird/mfe-dashboards`)
  - Wire alias in `ui/vite.config.ts:14-28` and `ui/tsconfig.base.json:20-34`.
  - Exports: `DashboardsView`, `ReportsView`, `KioskDashboardView`, `dashboardsSlice`.
  - Keep `ServiceHealthSlosView` in `ui/packages/shell/src/layout/ReportViews.tsx` (U14 scope); remove placeholder `DashboardsView`/`ReportsView` or re-export cleanly.
- **Routes in `ui/packages/shell/src/router/AppRouter.tsx`:**
  - `/dashboards` → `<DashboardsView />` (list + template gallery + open dashboard)
  - `/dashboards/:dashboardId` → `<DashboardsView />` (renders `KioskDashboardView` automatically when `searchParams.get('kiosk') === '1'`, else renders the interactive Dashboard Editor/Viewer)
  - `/kiosk/dashboards/:dashboardId` → `<KioskDashboardView />` (dedicated NOC wall route)
  - `/reports` → `<ReportsView />` (scheduled reports manager + run history)
- **Kiosk shell mode (`ui/packages/shell/src/layout/AppShell.tsx`):**
  - Detect `const isKioskMode = location.pathname.startsWith('/kiosk/dashboards/') || new URLSearchParams(location.search).get('kiosk') === '1';`
  - When `isKioskMode` is true:
    - Render chrome-free `<main data-testid="kiosk-main" {...stylex.props(shellStyles.wallboardMain)}><AppRouter /></main>` (no sidebar rail, no top header, no `SignInModal` / `IdleTimeoutModal`, no `fetchSummary()` unless user also has a session token).
    - Do NOT render the rotating-route wallboard HUD (`wallboardActive` remains independent).
    - Update `routeFromHash()` (`uiShellSlice.ts:523-559`) and `resolvePageTitle()` (`AppShell.tsx:232-281`) to recognize `/dashboards/*` and `/kiosk/dashboards/*`.

### 2. PostgreSQL Schema (`storage/postgres/migrations/00015_u13_dashboards_reports.sql`)

All 6 tables include `tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`, `GRANT SELECT, INSERT, UPDATE, DELETE ... TO hummingbird_app;`, `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`, `ALTER TABLE ... FORCE ROW LEVEL SECURITY;`, and `CREATE POLICY tenant_isolation ... USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);`:

1. **`dashboards`**:
   - `id UUID PK`, `tenant_id UUID NOT NULL`, `name TEXT NOT NULL`, `description TEXT NOT NULL DEFAULT ''`, `template_key TEXT`, `visibility TEXT NOT NULL DEFAULT 'workspace' CHECK (visibility IN ('private', 'team', 'workspace'))`, `team_id UUID REFERENCES teams(id) ON DELETE SET NULL`, `owner_id UUID`, `owner_label TEXT NOT NULL DEFAULT ''`, `time_range TEXT NOT NULL DEFAULT '1h' CHECK (time_range IN ('15m', '1h', '6h', '24h', '7d'))`, `variables JSONB NOT NULL DEFAULT '{"host": "", "group": ""}'::jsonb`, `widgets JSONB NOT NULL DEFAULT '[]'::jsonb`, `current_version INTEGER NOT NULL DEFAULT 1`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
   - Index: `idx_dashboards_tenant_updated ON dashboards (tenant_id, updated_at DESC)`.
2. **`dashboard_versions`**:
   - `id UUID PK`, `tenant_id UUID NOT NULL`, `dashboard_id UUID NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE`, `version_number INTEGER NOT NULL`, `name TEXT NOT NULL`, `description TEXT NOT NULL DEFAULT ''`, `time_range TEXT NOT NULL DEFAULT '1h'`, `variables JSONB NOT NULL DEFAULT '{}'::jsonb`, `widgets JSONB NOT NULL DEFAULT '[]'::jsonb`, `change_summary TEXT NOT NULL DEFAULT ''`, `created_by UUID`, `created_by_label TEXT NOT NULL DEFAULT ''`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `UNIQUE (dashboard_id, version_number)`.
3. **`dashboard_kiosk_tokens`** `[HUMAN REVIEW]`:
   - `id UUID PK`, `tenant_id UUID NOT NULL`, `dashboard_id UUID NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE`, `name TEXT NOT NULL`, `token_hash TEXT NOT NULL UNIQUE`, `token_prefix TEXT NOT NULL`, `expires_at TIMESTAMPTZ NOT NULL`, `revoked_at TIMESTAMPTZ`, `last_used_at TIMESTAMPTZ`, `created_by UUID`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
   - Index: `idx_kiosk_tokens_dashboard ON dashboard_kiosk_tokens (tenant_id, dashboard_id, created_at DESC)`.
   - `SECURITY DEFINER` function `resolve_kiosk_token(p_token_hash TEXT) RETURNS TABLE (token_id UUID, tenant_id UUID, dashboard_id UUID, expires_at TIMESTAMPTZ)` (`SET search_path = public`, filters `revoked_at IS NULL AND expires_at > now()`, `GRANT EXECUTE ... TO hummingbird_app`).
4. **`saved_views`**:
   - `id UUID PK`, `tenant_id UUID NOT NULL`, `owner_id UUID`, `scope TEXT NOT NULL CHECK (scope IN ('servers', 'logs', 'problems', 'metrics'))`, `name TEXT NOT NULL`, `filters JSONB NOT NULL DEFAULT '{}'::jsonb`, `pinned_nav BOOLEAN NOT NULL DEFAULT false`, `pinned_home BOOLEAN NOT NULL DEFAULT false`, `visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'workspace'))`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
   - Index: `idx_saved_views_tenant_scope ON saved_views (tenant_id, scope, updated_at DESC)`.
5. **`scheduled_reports`**:
   - `id UUID PK`, `tenant_id UUID NOT NULL`, `name TEXT NOT NULL`, `report_type TEXT NOT NULL CHECK (report_type IN ('weekly_health', 'sla_slo', 'top_problems', 'capacity'))`, `format TEXT NOT NULL DEFAULT 'pdf' CHECK (format IN ('pdf', 'csv'))`, `cadence TEXT NOT NULL DEFAULT 'weekly' CHECK (cadence IN ('daily', 'weekly', 'monthly'))`, `schedule_cron TEXT NOT NULL DEFAULT '0 8 * * 1'`, `recipients JSONB NOT NULL DEFAULT '[]'::jsonb`, `filters JSONB NOT NULL DEFAULT '{}'::jsonb`, `enabled BOOLEAN NOT NULL DEFAULT true`, `last_run_at TIMESTAMPTZ`, `next_run_at TIMESTAMPTZ`, `created_by UUID`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
6. **`report_runs`**:
   - `id UUID PK`, `tenant_id UUID NOT NULL`, `report_id UUID NOT NULL REFERENCES scheduled_reports(id) ON DELETE CASCADE`, `report_type TEXT NOT NULL`, `format TEXT NOT NULL CHECK (format IN ('pdf', 'csv'))`, `status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'failed'))`, `row_count INTEGER NOT NULL DEFAULT 0`, `byte_size INTEGER NOT NULL DEFAULT 0`, `summary JSONB NOT NULL DEFAULT '{}'::jsonb`, `artifact_bytes BYTEA NOT NULL`, `error_message TEXT`, `triggered_by UUID`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
   - Index: `idx_report_runs_tenant_report ON report_runs (tenant_id, report_id, created_at DESC)`.

### 3. FastAPI Endpoints & RBAC Matrix (`api/app/routers/dashboards.py`, `api/app/rbac.py`)

Add permissions to `api/app/rbac.py`:
- `_VIEWER_PERMISSIONS`: `+ {"dashboards:read", "reports:read", "saved_views:read", "saved_views:write"}`
- `_OPERATOR_PERMISSIONS`: `+ {"dashboards:write", "reports:write"}`
- `_AUDITOR_PERMISSIONS`: inherits viewer (read-only dashboards/reports)
- `_ADMIN_PERMISSIONS`: inherits operator + auditor

| Method & Path | Permission / Auth | Audit Event | Notes |
|---|---|---|---|
| `GET /api/v1/dashboards/templates` | `dashboards:read` | — | Returns 4 canonical templates (`server_overview`, `network_overview`, `executive_health`, `noc_wall`) |
| `GET /api/v1/dashboards` | `dashboards:read` | — | Filtered by visibility (`workspace`, matching `team_id`, or `private` owned by caller; `admin` sees all) |
| `POST /api/v1/dashboards` | `dashboards:write` | `dashboard.create` | Creates from scratch or `template_key`; records version `1` in `dashboard_versions`; caps `widgets <= 40` |
| `GET /api/v1/dashboards/{id}` | `dashboards:read` | — | Enforces visibility (`403` on unauthorized `private`/`team` access) |
| `PUT /api/v1/dashboards/{id}` | `dashboards:write` | `dashboard.update` (+ `dashboard.visibility.change` if visibility/team changed) | Increments `current_version`, inserts immutable snapshot into `dashboard_versions` |
| `DELETE /api/v1/dashboards/{id}` | `dashboards:write` | `dashboard.delete` | Owner or `admin` for `private`; `operator`/`admin` for `team`/`workspace` |
| `POST /api/v1/dashboards/{id}/duplicate` | `dashboards:write` | `dashboard.duplicate` | Copies widgets/variables into a new dashboard with `version = 1` |
| `GET /api/v1/dashboards/{id}/versions` | `dashboards:read` | — | Lists version history (newest first, bounded to last 50) |
| `POST /api/v1/dashboards/{id}/versions/{ver}/restore` | `dashboards:write` | `dashboard.version.restore` | Restores snapshot as a **new** version number (non-destructive history) |
| `GET /api/v1/dashboards/{id}/kiosk-tokens` | `dashboards:write` | — | Lists token metadata (`id`, `name`, `prefix`, `expires_at`, `revoked_at`, `last_used_at`) — NEVER returns hash or raw secret |
| `POST /api/v1/dashboards/{id}/kiosk-tokens` `[HUMAN REVIEW]` | `dashboards:write` | `dashboard.kiosk_token.create` | Copy-once `hbk_<hex8>_<urlsafe32>` hashed via SHA-256; TTL `1..365` days (default 30); returns `token` once + `kiosk_url` |
| `DELETE /api/v1/dashboards/{id}/kiosk-tokens/{token_id}` `[HUMAN REVIEW]` | `dashboards:write` | `dashboard.kiosk_token.revoke` | Sets `revoked_at = now()` immediately |
| `GET /api/v1/kiosk/dashboards/{id}` `[HUMAN REVIEW]` | `X-Kiosk-Token` header | — | Resolves SHA-256 via `resolve_kiosk_token()`; rejects missing/expired/revoked (`401`) or mismatched `dashboard_id` (`403`); returns read-only dashboard + live widget snapshot data (hosts/overview/incidents/metrics) scoped strictly to that single tenant & dashboard |
| `GET /api/v1/saved-views` | `saved_views:read` | — | Optional `?scope=servers|logs|problems|metrics`, `?pinned_nav=true`, `?pinned_home=true` |
| `POST /api/v1/saved-views` | `saved_views:write` | — | `visibility='workspace'` requires `operator`/`admin`; viewers may create `private` views |
| `PATCH /api/v1/saved-views/{id}` | `saved_views:write` | — | Toggle `pinned_nav`, `pinned_home`, rename, or update filters |
| `DELETE /api/v1/saved-views/{id}` | `saved_views:write` | — | Owner or `admin` |
| `GET /api/v1/reports` | `reports:read` | — | Lists scheduled reports + latest run status |
| `POST /api/v1/reports` | `reports:write` | `report.schedule.create` | Validates `report_type`, `format`, `cadence`, email recipient list (`<= 50` recipients, `_EMAIL_RE`) |
| `PUT /api/v1/reports/{id}` | `reports:write` | `report.schedule.update` | Updates schedule, recipients, filters, `enabled` |
| `DELETE /api/v1/reports/{id}` | `reports:write` | `report.schedule.delete` | Deletes schedule and cascades runs |
| `POST /api/v1/reports/{id}/run` | `reports:write` | `report.run.trigger` | Generates PDF-1.4 or CSV completely offline from tenant Postgres + ClickHouse data; stores `artifact_bytes` (`<= 2 MiB`) in `report_runs` |
| `GET /api/v1/reports/{id}/runs` | `reports:read` | — | Lists run history metadata (excludes raw bytes) |
| `GET /api/v1/reports/runs/{run_id}/download` | `reports:read` | — | Streams `application/pdf` or `text/csv; charset=utf-8` with `Content-Disposition: attachment; filename="..."` and `X-Content-Type-Options: nosniff` |

### 4. Six Widget Types, Grid Drag/Resize, and Safe Text Rendering (`U13-01`)

- **Widget schema:**
  ```ts
  export type WidgetType = 'chart' | 'table' | 'number' | 'health_list' | 'problem_list' | 'text';
  export interface DashboardWidget {
    id: string;
    type: WidgetType;
    title: string;
    x: number; // 0..11 (12-column CSS Grid)
    y: number; // 0..N
    w: number; // 3..12
    h: number; // 2..6 (row unit = 110px)
    config: {
      metricName?: string;        // chart, table, number
      aggregation?: 'avg' | 'max' | 'min' | 'latest' | 'count';
      chartStyle?: 'line' | 'area' | 'bar';
      dataSource?: 'metrics' | 'hosts' | 'problems' | 'overview';
      kpiKey?: 'active_hosts' | 'online_hosts' | 'open_incidents' | 'firing_rules' | 'metrics_per_sec';
      hostTypeFilter?: string;    // e.g., 'network_device' for Network overview
      severityFilter?: string;    // problem_list
      markdown?: string;          // text widget
      unit?: string;
    };
  }
  ```
- **Drag & resize without external npm dependencies:**
  - Container uses CSS Grid (`gridTemplateColumns: 'repeat(12, minmax(0, 1fr))'`, `gridAutoRows: '110px'`, `gap: '12px'`). Each widget applies inline `gridColumn: `${x + 1} / span ${w}`` and `gridRow: `${y + 1} / span ${h}``.
  - **Drag:** Widget header drag handle (`data-testid="widget-drag-<id>"`) tracks `onPointerDown` → `window` `pointermove`/`pointerup`, converts `dx / (gridWidth / 12)` and `dy / 122` into snapped `(x, y)` clamped to `[0, 12 - w]` and `[0, ∞)`.
  - **Resize:** Bottom-right handle (`data-testid="widget-resize-<id>"`) converts pointer delta into snapped `(w, h)` clamped to `w ∈ [3, 12 - x]`, `h ∈ [2, 6]`, triggering `chart.resize()` via `ResizeObserver`.
  - **Keyboard accessibility:** In edit mode, each widget toolbar also offers `Move Left / Right / Up / Down` and `Wider / Narrower / Taller / Shorter` buttons (`aria-label`ed) so layout editing is 100% keyboard-accessible and deterministic in Vitest/Playwright.
- **Safe `text` widget rendering:** Parse lines into pure React nodes (`#`/`##`/`###` headings, `- ` bullet lists, `**bold**`, `` `code` ``, and plain text paragraphs; zero HTML parsing, **zero `dangerouslySetInnerHTML`**).
- **Dashboard variables (`host`, `group`) and time range (`15m`, `1h`, `6h`, `24h`, `7d`):**
  - Top toolbar exposes Time Range selector, Host filter dropdown (populated from `/api/v1/hosts`), and Group filter dropdown (populated from distinct host `group` values).
  - Variables propagate down to every widget query (`host_id` / client-side `group` filter for `health_list`, `problem_list`, `table`, `chart`, `number`).

### 5. Four Built-in Templates (`U13-02`)

1. **`"Server overview"` (`server_overview`):**
   - `number` (Active servers), `number` (Open problems), `chart` (`system.cpu.utilization`), `chart` (`system.memory.utilization`), `health_list` (All servers), `problem_list` (Active server problems).
2. **`"Network overview"` (`network_overview`):**
   - `number` (Monitored network devices), `chart` (`system.network.io`), `table` (Network device utilization), `health_list` (`hostTypeFilter: 'network_device'`), `text` (Network operations runbook notes).
3. **`"Executive health"` (`executive_health`):**
   - `number` (`online_hosts` / Fleet online), `number` (`open_incidents`), `number` (`firing_rules`), `number` (`metrics_per_sec`), `health_list` (Fleet health summary), `problem_list` (Top active problems), `text` (Executive reporting notes — explicit honesty note that custom SLO targets live in Service Health / Phase U14).
4. **`"NOC wall"` (`noc_wall`):**
   - High-contrast wallboard layout: `number` (Servers online), `number` (Open problems), `number` (Alerts firing), `chart` (`system.cpu.utilization`), `problem_list` (Active problems), `health_list` (Servers needing attention).

### 6. Unified Saved Views & Pinning Across 4 MFEs (`U13-04`)

- **Shell store (`ui/packages/shell/src/store/savedViewsSlice.ts` + `savedViewsApi.ts`):**
  - Stores `items: SavedViewItem[]`, `loading`, `error`, with thunks `fetchSavedViews`, `createSavedView`, `togglePinSavedView`, `removeSavedView`.
  - In `live` mode with token: calls `/api/v1/saved-views`. In `demo` mode (or offline unit test without backend): falls back cleanly to tenant-scoped `localStorage` (`hb.savedViews.<tenantId>`).
  - Computes canonical target URL per scope:
    - `servers`: `/servers?status=...&type=...&os=...&tag=...&group=...&source=...&search=...`
    - `logs`: `/logs?host=...&severity=...&service=...&source=...&search=...&window=...` (matches `buildLogsHashQuery` at `logsUtils.ts:121-151`)
    - `problems`: `/problems?status=...&severity=...&owner=...&q=...`
    - `metrics`: `/metrics?metric=...&window=...&agg=...&groupBy=...&hosts=...` (matches `MetricsView.tsx:271-310`)
- **Sidebar pinning (`AppShell.tsx`):**
  - Render `<nav aria-label="Pinned views">` BELOW `<nav aria-label="Primary sections">` inside the rail ONLY when `pinnedNavViews.length > 0` (and `!railCollapsed`). This guarantees `Primary sections` stays `<= 9` links for viewers (`NavigationAndI18n.test.tsx:117`).
- **Home pinning (`mfe-overview/src/OverviewView.tsx`):**
  - Render `<PinnedViewsCard />` when `pinnedHomeViews.length > 0` (showing view name, scope badge, click-through `<a href="#...">`, and unpin button). Hidden when empty so `e2e/truth.spec.ts` is unaffected.
- **4 MFE upgrades:**
  - `mfe-hosts/src/HostInventoryView.tsx`: add URL query param hydration on mount + Pin to Nav / Pin to Home buttons for saved views; mirror saves to `/api/v1/saved-views` (`scope='servers'`).
  - `mfe-logs/src/LogExplorerView.tsx`: already hydrates URL hash params (`LogExplorerView.tsx:293-306`); wire saved searches to `/api/v1/saved-views` (`scope='logs'`) + Pin to Nav / Pin to Home buttons.
  - `mfe-incidents/src/IncidentListView.tsx`: add URL query param hydration (`status`, `severity`, `owner`, `q`) + wire saved views to `/api/v1/saved-views` (`scope='problems'`, fixing the cross-tenant `hb.problems.savedViews.v1` leak in `incidentsSlice.ts:11`) + Pin to Nav / Pin to Home buttons.
  - `mfe-metrics/src/MetricsView.tsx`: add Saved Views bar (`scope='metrics'`) with Save / Apply / Pin to Nav / Pin to Home / Delete; enhance `handleAddToDashboard` to allow saving the active metric chart to a custom dashboard via `PUT /api/v1/dashboards/{id}` while retaining `hummingbird.pinnedCharts` write for backward compatibility with `MetricsU6.test.tsx:332-334`.

### 7. Pure-Python Offline PDF-1.4 & CSV Report Engine (`U13-05`)

- **File:** `api/app/pdf_writer.py` (stdlib only: `io`, `datetime`, `re`, `csv` — zero external deps, zero network calls).
- **PDF-1.4 structure:**
  - Standard built-in Type1 fonts (`/F1` = `/Helvetica`, `/F2` = `/Helvetica-Bold`, `/F3` = `/Courier`) — no external font embedding required; renders identically in Chrome, Edge, Adobe Reader, Preview, and Evince completely offline.
  - Proper PDF string escaping (`\`, `(`, `)`, non-ASCII sanitized to ASCII/Latin-1 safe replacements) so untrusted hostnames/incident titles can NEVER break PDF syntax or inject PDF operators.
  - Multi-page pagination (Letter `612 x 792 pt`, margins `48 pt`, ~42 rows/page) with header banner (Report title, Workspace/Tenant, UTC generation timestamp, `"Generated offline by Hummingbird"`) and page footer (`Page X of Y`).
  - Exact byte-offset `xref` table, `/Root`, `/Pages`, `/Count`, `startxref`, and `%%EOF`.
- **CSV structure:**
  - UTF-8 CSV using `sanitize_csv_cell()` (prefixes `^[=+\-@\t\r]` with `'`, RFC-4180 quoting).
- **4 Report Data Gatherers (reusing existing Postgres + ClickHouse queries with graceful degradation when ClickHouse is empty/unreachable):**
  1. `weekly_health`: fleet host counts, ingest rate, open problems, firing alert rules, data source & connector statuses.
  2. `sla_slo`: computed fleet reporting availability (`online_hosts / active_hosts * 100` when `active_hosts > 0`, else `"n/a — no hosts reporting"`), open/resolved incident counts, plus explicit note `"Custom Service SLO error budgets are configured in Service Health (SLOs)"` — **zero hardcoded 99.98% values**.
  3. `top_problems`: recent/open incidents ordered by severity (`critical > warning > info`) and recency.
  4. `capacity`: per-host CPU %, Memory %, Disk % from hosts summary, flagging hosts `>= 80%` (Warning) / `>= 90%` (Critical), showing `n/a` where metrics are absent.

### 8. Widget Exports with Row-Limit Warnings & CSV Neutralization (`U13-06`)

- **File:** `ui/packages/mfe-dashboards/src/exportUtils.ts`
- **Constants:** `DEFAULT_EXPORT_ROW_LIMIT = 1000`.
- **CSV escaping:** `const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;` — prepends `'` and applies RFC-4180 quoting (`"` → `""`).
- **Row-limit behavior:** When `rows.length > rowLimit`, return `{ exportedCount: rowLimit, totalCount: rows.length, truncated: true, warning: "Export capped at 1,000 of N rows." }` and render an explicit `role="status"` warning banner on the widget/dashboard so users never silently receive incomplete exports.
- **PNG export:** Calls `chartInstance.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: resolvedTheme === 'dark' ? '#0B0F17' : '#FFFFFF' })` — 100% client-side canvas export.
- **JSON export:** Downloads structured JSON `{ exported_at, widget_title, demo_data: boolean, truncated, exported_rows, total_rows, rows }` via `Blob` + `URL.createObjectURL`.

### 9. Kiosk Token Security Design (`U13-07`, `[HUMAN REVIEW]`)

- **Minting:** `raw_secret = secrets.token_urlsafe(32)`, `prefix = f"hbk_{secrets.token_hex(4)}"`, `raw_token = f"{prefix}_{raw_secret}"`, `token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()`. Stored as `token_hash` only in `dashboard_kiosk_tokens`. Returned **once** in `POST /api/v1/dashboards/{id}/kiosk-tokens` response along with `kiosk_url: "#/dashboards/{id}?kiosk=1&token={raw_token}"`.
- **Verification:**
  - Client passes raw token via `X-Kiosk-Token` HTTP header to `GET /api/v1/kiosk/dashboards/{dashboard_id}` (never in backend query string, preventing proxy/server log leakage).
  - Backend hashes `X-Kiosk-Token` with SHA-256 and calls `SELECT token_id, tenant_id, dashboard_id, expires_at FROM resolve_kiosk_token(%s)`.
  - If no row → `401 Unauthorized` (`"Invalid, expired, or revoked kiosk token"`).
  - If `str(row.dashboard_id) != str(dashboard_id)` → `403 Forbidden` (`"Kiosk token is not scoped to this dashboard"`).
  - Sets `SELECT set_config('app.tenant_id', %s, true)` using the token's resolved `tenant_id`, updates `last_used_at = now()`, reads ONLY that single dashboard and its widget snapshot data (`overview`, `hosts`, `incidents`, `metrics`), and returns read-only JSON.
  - Never grants access to any other API route (`get_current_tenant` rejects `hbk_` tokens because they are NOT in `api_tokens`).

---

## Common Pitfalls

### Pitfall 1: Breaking `NavigationAndI18n.test.tsx` (`<= 9` Viewer Links)
- **What goes wrong:** Adding pinned saved views inside `<nav aria-label="Primary sections">` causes `within(nav).getAllByRole('link').length` to exceed 9 for `viewer` role, failing `NavigationAndI18n.test.tsx:117`.
- **How to avoid:** Render pinned saved views in a sibling `<nav aria-label="Pinned views">` landmark below `Primary sections` in `AppShell.tsx`, and omit it completely when `pinnedNavViews.length === 0`.

### Pitfall 2: Breaking `MetricsU6.test.tsx` (`hummingbird.pinnedCharts`)
- **What goes wrong:** Replacing `window.localStorage.setItem('hummingbird.pinnedCharts', ...)` in `MetricsView.tsx:830-851` breaks `MetricsU6.test.tsx:332-334`.
- **How to avoid:** Keep writing to `hummingbird.pinnedCharts` in `handleAddToDashboard` while also offering a modal/dropdown to append the chart widget directly to a selected dashboard via the Dashboards API.

### Pitfall 3: CORS Blocking `X-Kiosk-Token` Header
- **What goes wrong:** `api/app/main.py:47` restricts `allow_headers` to `["Authorization", "Content-Type", "X-SAML-Assertion"]`. Browser preflight `OPTIONS` requests with `X-Kiosk-Token` fail silently in cross-origin setups.
- **How to avoid:** Add `"X-Kiosk-Token"` to `allow_headers` in `api/app/main.py:47`.

### Pitfall 4: Windows `ProactorEventLoop` & `psycopg` Async Connections
- **What goes wrong:** `psycopg` async connections raise `InterfaceError: Psycopg cannot use the 'ProactorEventLoop'` on Windows 11.
- **How to avoid:** Follow the exact pattern in `api/app/routers/hosts.py:134-145` and `api/app/routers/admin.py`: run synchronous `psycopg.Connection.connect(dsn)` transactions wrapped in `await asyncio.to_thread(...)`, always calling `cur.execute("SELECT set_config('app.tenant_id', %s, true)", (str(tenant_id),))` first inside `with conn.transaction():`.

### Pitfall 5: Cross-Tenant Leak in Legacy `incidentsSlice.ts` Saved Views
- **What goes wrong:** `ui/packages/mfe-incidents/src/incidentsSlice.ts:11` stores saved problem views under global key `'hb.problems.savedViews.v1'` without `tenantId`.
- **How to avoid:** Scope Problem saved views by `tenantId` in both `/api/v1/saved-views` (RLS) and demo fallback (`hb.savedViews.<tenantId>`).

### Pitfall 6: `e2e/a11y.spec.ts` Empty `{}` API Mock Crashes
- **What goes wrong:** `e2e/a11y.spec.ts:25-27` intercepts `**/api/v1/**` with `{}`. Calling `.map()` on `res.dashboards` without `Array.isArray(...)` crashes the view.
- **How to avoid:** Defensively normalize all API responses (`Array.isArray(res?.dashboards) ? res.dashboards : []`).

### Pitfall 7: Kiosk Token Leakage & Unauthorized `private` Dashboard Access
- **What goes wrong:** Logging raw kiosk tokens in query strings or allowing non-owner `operator` users to read/edit/mint kiosk tokens for someone else's `private` dashboard.
- **How to avoid:** Pass kiosk tokens via `X-Kiosk-Token` header on API calls; enforce `_can_view_dashboard(auth, row, user_teams)` and `_can_edit_dashboard(auth, row, user_teams)` on every single dashboard & kiosk-token endpoint.

---

## Open Questions (RESOLVED)

1. **Where should Dashboards & Reports UI live?**
   - **RESOLVED:** Dedicated `ui/packages/mfe-dashboards/` workspace (`@hummingbird/mfe-dashboards`) wired into `ui/vite.config.ts`, `ui/tsconfig.base.json`, and `AppRouter.tsx`, matching all 9 existing MFEs.
2. **How should offline PDF reports be generated without adding Python dependencies?**
   - **RESOLVED:** Pure-Python PDF-1.4 generator (`api/app/pdf_writer.py`) using built-in Type1 fonts (`/Helvetica`, `/Helvetica-Bold`, `/Courier`), ASCII/Latin-1 operator-safe escaping, multi-page layout, and exact `xref` offsets. Artifacts stored in `report_runs.artifact_bytes BYTEA` (`<= 2 MiB`) under tenant RLS.
3. **How should drag/resize work without installing `react-grid-layout`?**
   - **RESOLVED:** 12-column CSS Grid (`grid-template-columns: repeat(12, minmax(0, 1fr))`, `grid-auto-rows: 110px`) with pointer-event drag/resize handles (`onPointerDown`/`pointermove`/`pointerup`) PLUS keyboard-accessible Move/Resize toolbar buttons in edit mode.
4. **How should kiosk URLs work with HashRouter and avoid leaking raw tokens in server logs?**
   - **RESOLVED:** Support both `#/dashboards/:id?kiosk=1&token=<tok>` and `#/kiosk/dashboards/:id?token=<tok>` (hash fragments are never sent to HTTP servers). Client extracts `token` from hash query params and sends it ONLY via `X-Kiosk-Token` header to `GET /api/v1/kiosk/dashboards/{id}`.
5. **How should `team` visibility resolve user team membership?**
   - **RESOLVED:** Reuse `teams` table and `users.teams TEXT[]` created in `00014_u12_admin_governance.sql:14,19-26`. `dashboards.team_id` references `teams(id) ON DELETE SET NULL`; visibility check matches user's `teams` array (by team ID or name), dashboard `owner_id == auth.actor_id`, or `auth.role == 'admin'`.
6. **How should sidebar pinned saved views coexist with `NavigationAndI18n.test.tsx` (`<= 9` viewer links)?**
   - **RESOLVED:** Render pinned views in a separate `<nav aria-label="Pinned views">` below `<nav aria-label="Primary sections">` in `AppShell.tsx` only when `pinnedNavViews.length > 0`.
7. **How should `sla_slo` reports handle missing Phase U14 SLO targets?**
   - **RESOLVED:** Compute real host reporting availability (`online_hosts / active_hosts`) and incident counts honestly, and explicitly note `"Custom Service SLO targets not yet configured (Phase U14)"` — never fabricate `"99.98%"`.

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---|---|---|
| V2 Authentication | yes | Existing Bearer SHA-256 / OIDC / SAML (`api/app/auth.py`) + scoped SHA-256 `resolve_kiosk_token()` for read-only wallboards (`[HUMAN REVIEW]`) |
| V3 Session Management | yes | Kiosk tokens are strictly stateless, single-dashboard read-only, time-bounded (`expires_at`), revocable (`revoked_at`), never stored in `localStorage` |
| V4 Access Control | yes | Postgres `FORCE ROW LEVEL SECURITY` (`app.tenant_id`) on all 6 tables + RBAC (`require_permission`) + dashboard `private`/`team`/`workspace` ownership enforcement |
| V5 Input Validation | yes | Pydantic v2 models (`max_length`, `Literal` enums, widget count `<= 40`, recipient email regex `<= 50`, report bytes `<= 2 MiB`); zero `dangerouslySetInnerHTML` in `text` widgets; CSV formula neutralization (`^[=+\-@\t\r]`); PDF string escaping |
| V6 Cryptography | yes | `secrets.token_urlsafe(32)` + `hashlib.sha256` copy-once kiosk token hashing (stdlib, never hand-rolled crypto) |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---|---|---|
| Cross-tenant dashboard/report/saved-view access | Information Disclosure | `FORCE ROW LEVEL SECURITY` on all 6 tables + `set_config('app.tenant_id', ...)` in every transaction |
| Kiosk token used on wrong dashboard or after revocation | Elevation of Privilege | `resolve_kiosk_token()` filters `revoked_at IS NULL AND expires_at > now()`; route checks `token.dashboard_id == path_dashboard_id` (`403` otherwise); `hbk_` tokens never accepted by `resolve_api_token()` |
| XSS via Dashboard `text` widget | Tampering / Spoofing | Custom React-node Markdown/plain-text parser with zero `dangerouslySetInnerHTML` and strict URL allowlist (`#/` or `https://` only) |
| CSV formula injection in widget/report exports | Tampering | Prefix leading `=`, `+`, `-`, `@`, `\t`, `\r` with `'` in both `exportUtils.ts` and `api/app/pdf_writer.py` |
| PDF content-stream injection via malicious host/incident names | Tampering | Escape `\`, `(`, `)` and strip control bytes `< 0x20` / non-printable chars before writing PDF text strings |
| Audit trail evasion on sharing/kiosk/report changes | Repudiation | `PostgresAuditLogger` calls on visibility changes, kiosk token create/revoke, and report schedule/run mutations |

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|---|---|---|---|---|
| Node.js | UI build, Vitest, Playwright | ✓ | `v24.22.1` | — |
| npm | UI workspace commands | ✓ | `11.19.1` | — |
| Python (`api\.venv\Scripts\python.exe`) | FastAPI tests, ruff | ✓ | `3.11.9` | — |
| pytest (`api\.venv`) | Backend unit/integration tests | ✓ | `9.2.0` | — |
| ruff (`api\.venv`) | Backend lint/format | ✓ | `0.17.6` | — |
| Vitest (`ui/`) | Frontend unit/component tests | ✓ | `5.1.2` | — |
| Playwright + Axe (`ui/`) | E2E & WCAG tests | ✓ | `1.65.2` / `4.14.1` | — |
| Python PDF library (`reportlab`/`weasyprint`) | Offline PDF reports | ✗ | — | Pure-Python PDF-1.4 writer (`api/app/pdf_writer.py`) — zero deps |
| `react-grid-layout` | Drag/resize dashboard canvas | ✗ | — | Native CSS 12-col Grid + pointer/keyboard handlers — zero deps |

**Missing dependencies with no fallback:** None.

---

## Validation Architecture

### Test Framework

| Property | Value |
|---|---|
| Backend Framework | `pytest 9.2.0` (`api\.venv\Scripts\python.exe -m pytest`) |
| Backend Lint | `ruff 0.17.6` (`api\.venv\Scripts\ruff.exe check api`) |
| Frontend Unit Framework | `vitest 5.1.2` + `@testing-library/react 16.3.0` (`npm --prefix ui test`) |
| Frontend Typecheck / Build | `npm --prefix ui run lint` (`tsc --noEmit`) & `npm --prefix ui run build` |
| E2E Framework | `@playwright/test 1.65.2` + `@axe-core/playwright 4.14.1` (`ui/playwright.config.ts`, tests in `e2e/`) |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|---|---|---|---|---|
| U13-01 | Dashboard CRUD, 6 widget renderers, drag/resize, time range & variables | unit + component | `$env:PYTHONPATH=".;api"; api\.venv\Scripts\python.exe -m pytest api/tests/test_dashboards_u13.py -q` & `npm --prefix ui test -- packages/mfe-dashboards` | ❌ Wave 0 |
| U13-02 | 4 templates (`Server overview`, `Network overview`, `Executive health`, `NOC wall`) | unit + component | Same as above | ❌ Wave 0 |
| U13-03 | `private`/`team`/`workspace` visibility, duplicate, version history preview/restore, audit logs | unit + component | Same as above | ❌ Wave 0 |
| U13-04 | Saved views CRUD across Servers/Logs/Problems/Metrics + pin to sidebar nav & Home without breaking `<= 9` viewer nav | unit + component | `npm --prefix ui test -- packages/shell packages/mfe-hosts packages/mfe-logs packages/mfe-incidents packages/mfe-metrics packages/mfe-overview` | ✅ existing + ❌ new tests |
| U13-05 | Offline PDF-1.4 (`%PDF-1.4`..`%%EOF`) & CSV scheduled reports (`weekly_health`, `sla_slo`, `top_problems`, `capacity`), run history & download | unit + component | `$env:PYTHONPATH=".;api"; api\.venv\Scripts\python.exe -m pytest api/tests/test_dashboards_u13.py -q` & `npm --prefix ui test -- packages/mfe-dashboards` | ❌ Wave 0 |
| U13-06 | PNG/CSV/JSON export, `EXPORT_ROW_LIMIT` truncation warning, CSV formula escaping (`=+-@\t\r`) | unit | `npm --prefix ui test -- packages/mfe-dashboards` | ❌ Wave 0 |
| U13-07 | Scoped copy-once SHA-256 kiosk token, cross-dashboard `403`, revoked/expired `401`, fullscreen chrome-free kiosk route | unit + E2E | `pytest api/tests/test_dashboards_u13.py` & `npx playwright test ../e2e/dashboards-u13.spec.ts` | ❌ Wave 0 |
| Global | Nav parity, Axe WCAG 2.2 AA (dark & light), Truth parity | E2E | `Set-Location ui; $env:NODE_PATH=(Resolve-Path node_modules).Path; npx playwright test ../e2e/dashboards-u13.spec.ts ../e2e/navigation.spec.ts ../e2e/truth.spec.ts; Set-Location ..` | ✅ existing + ❌ `dashboards-u13.spec.ts` |

### Sampling Rate
- **Per task commit:** Targeted `pytest` or `vitest` file + `ruff check` / `tsc --noEmit`
- **Per wave merge:** Full `pytest api/tests` + `npm --prefix ui test` + `npm --prefix ui run build`
- **Phase gate:** Full backend + frontend + Playwright E2E (`dashboards-u13.spec.ts`, `navigation.spec.ts`, `truth.spec.ts`, `a11y.spec.ts`) + dark/light screenshots in `ai-workspace/screenshots/u13/`

### Wave 0 Gaps
- [ ] `api/tests/test_dashboards_u13.py` — covers `U13-01..U13-07`, RBAC, visibility, RLS SQL verification, PDF-1.4 validity, CSV formula escaping, kiosk token scoping/revocation, audit logging
- [ ] `ui/packages/mfe-dashboards/src/__tests__/DashboardsAndReports.test.tsx` — covers all 6 states, 6 widget types, drag/resize, 4 templates, versioning, exports + row-limit warnings, reports, and kiosk view
- [ ] `e2e/dashboards-u13.spec.ts` — covers full UI flows, pinned views in nav & Home, offline report trigger/download, kiosk fullscreen URL, Axe dark/light checks, and screenshots

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|---|---|---|
| A1 | Postgres migration `00015_u13_dashboards_reports.sql` runs cleanly against PostgreSQL 19 using Goose (`-- +goose Up` / `-- +goose Down`) matching `00014_u12_admin_governance.sql` | Postgres Schema | Low — identical syntax/role (`hummingbird_app`) and RLS policy structure to verified migrations `00008` and `00014`; live DB execution can be verified when stack is running |

---

## Sources

### Primary (HIGH confidence — directly read from repository this session)
- `.planning/phases/34-ui-dashboards/34-CONTEXT.md:1-35`
- `ai-workspace/prompts/specs/03-improvement-ui.md:175-192, 428-439, 602-627`
- `ui/package.json:1-47`, `ui/vite.config.ts:1-78`, `ui/tsconfig.base.json:1-36`, `ui/playwright.config.ts:1-29`
- `ui/packages/shell/src/main.tsx:1-32`, `router/AppRouter.tsx:1-313`, `layout/AppShell.tsx:1-1070`, `layout/ReportViews.tsx:1-102`, `store/uiShellSlice.ts:1-975`, `store/store.ts:1-31`, `store/authSlice.ts:1-97`, `i18n/en.json:1-1038`
- `ui/packages/shell/src/__tests__/NavigationAndI18n.test.tsx:1-289`
- `ui/packages/mfe-overview/src/OverviewView.tsx:1-633`
- `ui/packages/mfe-hosts/src/HostInventoryView.tsx:1-100, 820-940`, `HostInventoryModals.tsx:1-90`, `hostsSlice.ts:1-90`
- `ui/packages/mfe-logs/src/LogExplorerView.tsx:290-335`, `logsSlice.ts:1-310`, `logsUtils.ts:1-238`
- `ui/packages/mfe-incidents/src/IncidentListView.tsx:185-260`, `incidentsSlice.ts:1-189`
- `ui/packages/mfe-metrics/src/MetricsView.tsx:1-170, 260-310, 825-945`, `MetricChart.tsx:1-180`, `metricsSlice.ts:1-120`
- `api/app/main.py:1-152`, `api/app/rbac.py:1-107`, `api/app/audit.py:1-147`, `api/app/auth.py:1-250`
- `api/app/routers/overview.py:1-310`, `metrics.py:1-153`, `promql.py:1-100`, `hosts.py:1-200`, `alerts.py:1-200`, `incidents.py:1-140`, `admin.py:1-140`, `enterprise.py:790-865, 895-965`
- `storage/postgres/migrations/00001_init_core.sql:1-120`, `00002_auth_token_lookup.sql:1-21`, `00008_api_token_lifecycle.sql:1-31`, `00014_u12_admin_governance.sql:1-126`
- `e2e/navigation.spec.ts:1-70`, `e2e/a11y.spec.ts:1-77`, `e2e/truth.spec.ts:1-268`

---

## Metadata

**Confidence breakdown:**
- Current State & Dependencies: HIGH — all files and `pip list` / `package.json` verified directly on disk
- Architecture & Contracts: HIGH — directly follows existing Phase 32/33 patterns (`00014`, `admin.py`, `enterprise.py`, `mfe-*` workspaces)
- Pitfalls & Regression Risks: HIGH — verified against `NavigationAndI18n.test.tsx`, `MetricsU6.test.tsx`, `e2e/navigation.spec.ts`, `e2e/truth.spec.ts`, and `api/app/main.py` CORS config

**Research date:** 2026-12-12
**Valid until:** 2027-01-11 (30 days)
