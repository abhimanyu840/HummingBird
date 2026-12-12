# Phase 35 (`U14: Service Health, SLOs and Capacity`) — Research

**Researched:** 2026-12-12
**Domain:** Multi-tenant Service Health, SLO / Error-Budget Burn Math, Deterministic Capacity Forecasting, Change-Event Correlation, Executive Summary & Offline Export
**Confidence:** HIGH (all in-repo claims verified by direct file reads and PowerShell searches in this session; baseline commit `efea215`)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Phase Goal & Requirements
Deliver a truthful, deterministic, data-backed **Service Health, SLOs and Capacity** experience backed by real Postgres/ClickHouse/FastAPI computation:

- **U14-01 (Services list):** Business services with health, SLO status, open problems, owner.
- **U14-02 (SLO definition UI):** Choose a service and indicator (`availability` / `latency` / `errors`), target and window; error-budget burn shown (`DIFF-03`).
- **U14-03 (Real SLA numbers — F-08):** Replace the hardcoded `"99.98%"` and `"68% headroom"` everywhere they appear: compute from data, or hide until available. Never fabricate.
- **U14-04 (Capacity forecast view — DIFF-04):** `"Disk X full in ~12 days"` with confidence range (deterministic statistical forecast, e.g. linear regression with prediction interval; insufficient data → honest "not enough data").
- **U14-05 (Change correlation view — DIFF-01):** Problems annotated with `"started 4 min after deploy Y"` (uses real change/deploy events if they exist; otherwise define a minimal audited change-event ingest and say so).
- **U14-06 (Executive view):** One-page summary — availability vs target, problems by severity, top risks, trend; exportable (reuse U13 offline PDF/CSV writer + export utils).

### Hard Constraints & Architecture Conventions
- **Honesty (`AGENTS.md`, `F-08`, `F-34`):** Deterministic-first; never show a number that was not computed from real data. Hide/"not enough data" states instead of placeholders. No LLM involvement in SLO/forecast math.
- **Security `[HUMAN REVIEW]`:** Postgres `FORCE ROW LEVEL SECURITY` (`app.tenant_id`) on any new tables (services, SLOs, change events, etc.); ClickHouse queries bound by `tenant_id`; RBAC (`require_permission` + new permissions in `api/app/rbac.py`); every new route must satisfy `tests/api/pytest/test_rbac_matrix_api.py::test_no_endpoint_missing_auth_dependency` (`__authz__` dependency); `PostgresAuditLogger` on SLO/service/change-event mutations.
- **Bounded resources:** Hard caps on query windows, forecast horizons, series counts, and result sizes.
- **Air-gapped / Offline UI:** Zero external CDNs; zero new npm/pip packages unless explicitly justified (prefer pure-Python stats and existing `echarts`).
- **Shared Primitives:** Reuse `@hummingbird/design-system`, `@hummingbird/shell` (`en.json`, `useI18n()`), U13 `pdf_writer.py` / `exportUtils.ts`.
- **Testing & Tooling:**
  - Windows 11 PowerShell only (`;` chaining, no `&&`/`||`); `$env:PYTHONPATH='api;.';` when importing `app`.
  - Python venv: `api\.venv\Scripts\python.exe`, `api\.venv\Scripts\ruff.exe`.
  - UI: `npm --prefix ui run lint`, `npm --prefix ui test -- --run ...`, `npm --prefix ui run build`.
  - Playwright: `Set-Location ui; $env:NODE_PATH=(Resolve-Path node_modules).Path; npx playwright test ...; Set-Location ..`.
  - React Router from `'react-router'`; FastAPI route inspection via `app.openapi()['paths']`.
  - Preserve `NavigationAndI18n.test.tsx` (`Primary sections` `<= 9` viewer links), `e2e/truth.spec.ts`, `e2e/navigation.spec.ts`, `e2e/a11y.spec.ts`.
  - Zero `U15+` scope creep (no Help Center, command palette, design-system overhaul).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| **U14-01** | Business services list with health, SLO status, open problems, owner | New `business_services` + `service_entity_links` (or reuse `entities` with `entity_type='service'`) in migration `00016`; links to `entities` and `incidents`; aggregated health & open problem counts |
| **U14-02** | SLO definition UI (`availability` / `latency` / `errors`), target & window, error-budget burn (`DIFF-03`) | New `service_slos` table (`FORCE ROW LEVEL SECURITY`); deterministic SLI evaluation from ClickHouse `metrics_1m`/`metrics_5m`/`metrics_1h` & `metrics_samples` + Postgres `entities` heartbeat; pure-Python error budget & burn-rate math |
| **U14-03** | Replace hardcoded `"99.98%"` and `"68% headroom"` everywhere (`F-08`) | Verified **0** hits in `ui/packages/`, `api/app/`, and `e2e/*.ts`! Only stale assertions remain in `ui/e2e/verify_critical_flows.py:855-856`; U13 `dashboards.py:809-856` already outputs honest host availability + placeholder note for U14 |
| **U14-04** | Capacity forecast view (`DIFF-04`) — `"Disk X full in ~12 days"` with confidence range or honest `"not enough data"` | Pure-Python OLS linear regression + 95% prediction interval (no `numpy`/`scipy` installed); queries `system.filesystem.utilization` (and optionally CPU/memory) from ClickHouse rollups (`metrics_1h`/`metrics_5m`/`metrics_samples`) |
| **U14-05** | Change correlation view (`DIFF-01`) — problems annotated with `"started 4 min after deploy Y"` | No `change_events` table or ingest currently exists anywhere; add minimal audited `change_events` table (`FORCE ROW LEVEL SECURITY`) + `POST/GET/DELETE /api/v1/changes` + deterministic time-window correlation (`-2h .. +15m`, optional service/host scope match) |
| **U14-06** | Executive one-page summary (availability vs target, problems by severity, top risks, trend), exportable | Dedicated `/slos` Executive tab + `GET /api/v1/services/executive-summary` + export reusing `api/app/pdf_writer.py` (`build_offline_pdf`, `build_csv_bytes`) and `ui/packages/mfe-dashboards/src/exportUtils.ts` (`sanitizeCsvCell`, formula-safe CSV/JSON/PNG) |
</phase_requirements>

---

## Summary

Phase 35 (`U14: Service Health, SLOs and Capacity`) closes the final placeholder left in the shell router: `ServiceHealthSlosView` (`ui/packages/shell/src/layout/ReportViews.tsx:86-102`), mounted at `/slos` (`ui/packages/shell/src/router/AppRouter.tsx:206-212`). All earlier fabricated literals (`"99.98%"`, `"68% headroom"`, `"Ingestion Headroom"`) have already been removed from production UI/API code — a PowerShell grep across `ui/`, `api/`, and `e2e/` confirmed **0** occurrences in `ui/packages/`, `api/app/`, or `e2e/*.ts`, with only two stale lines left in the legacy Python E2E script `ui/e2e/verify_critical_flows.py:855-856`.

On the backend, **no** `business_services`, `service_slos`, `change_events`, or capacity-forecasting modules exist yet. However, the existing infrastructure provides strong building blocks:
- Postgres has `00001..00015` Goose migrations with `FORCE ROW LEVEL SECURITY` (`app.tenant_id`), `entities` (`entity_type`), `entity_relationships`, `incidents`, `incident_alerts`, and `audit_logs`.
- ClickHouse has `metrics_series`, `metrics_samples` (30d TTL), `metrics_1m` (90d TTL), `metrics_5m` (180d TTL), and `metrics_1h` (365d TTL), plus `logs` and `events` tables (`00002_logs_events.sql`). Real host metrics include `system.cpu.utilization`, `system.memory.utilization`, and `system.filesystem.utilization` (`api/app/storage.py:123-135`).
- U13 already built zero-dependency offline PDF/CSV export (`api/app/pdf_writer.py`) and formula-safe UI export utils (`ui/packages/mfe-dashboards/src/exportUtils.ts`), and `api/app/routers/dashboards.py:809-856` explicitly points to Phase U14 for real SLO error budgets.

**Primary recommendation:** Add migration `storage/postgres/migrations/00016_u14_service_health_slos.sql` (`service_definitions`, `service_slos`, `change_events` with `FORCE ROW LEVEL SECURITY`), a pure-Python deterministic analytics module `api/app/service_health_math.py`, a new FastAPI router `api/app/routers/service_health.py` (with `services:read`, `services:write`, `slos:read`, `slos:write`, `changes:read`, `changes:write` RBAC permissions), and a new workspace MFE `@hummingbird/mfe-service-health` mounted at `/slos` (preserving the exact 9 viewer nav links). Upgrade `api/app/routers/dashboards.py` `sla_slo` and `capacity` reports to consume real U14 data when present and remain honestly `"n/a"` when absent.

---

## Current State Inventory

### 1. Hardcoded `"99.98%"` and `"68% headroom"` Audit (`U14-03` / `F-08`)
- PowerShell `Select-String` across `ui/`, `api/`, and `e2e/` (excluding `node_modules`, `.venv`, `dist`, `__pycache__`):
  - **Production code (`ui/packages/`, `api/app/`):** **0** fabricated `"99.98%"` or `"68% headroom"` literals found.
  - **Legacy comment only:** `ui/packages/mfe-dashboards/src/dashboardsApi.ts:1055` (`// Never fabricates synthetic SLA percentages (e.g. 99.98%).`).
  - **Glossary example text only:** `ui/packages/shell/src/i18n/en.json:245` (`"definition": "A measurable reliability goal (such as 99.9% uptime)..."`) — benign educational definition, not a metric.
  - **Legacy Python E2E script (stale assertion):**
    - `ui/e2e/verify_critical_flows.py:855` — `sla_section.get_by_text("99.98%").wait_for(state="visible")`
    - `ui/e2e/verify_critical_flows.py:856` — `sla_section.get_by_text("Ingestion Headroom").wait_for(state="visible")`
  - **Existing regression guards (must keep passing):**
    - `ui/packages/mfe-dashboards/src/__tests__/DashboardsAndReports.test.tsx:677,693` (asserts `not.toContain('99.98%')`)
    - `api/tests/test_dashboards_u13.py:1135,1155` (asserts `b"99.98" not in dl.content`)
    - `e2e/dashboards-u13.spec.ts:560,574` (asserts `not.toContainText('99.98%')`)

### 2. Shell, Routing, Navigation, and MFE Packages
- **Placeholder view:** `ui/packages/shell/src/layout/ReportViews.tsx:86-102` exports `ServiceHealthSlosView` rendering a static `EmptyState`.
- **Router mount:** `ui/packages/shell/src/router/AppRouter.tsx:30-32` lazy-loads `ServiceHealthSlosView` from `../layout/ReportViews`; lines `205-212` mount it at `/slos`.
- **Nav entry:** `ui/packages/shell/src/layout/AppShell.tsx:146-154`:
  - `id: 'slos'`, `path: '/slos'`, `labelKey: 'nav.slos'`, `icon: 'report'`, `section: 'report'`, `roles: ALL_ROLES`, `keywords: ['slo', 'service health', 'uptime', 'error budget']`.
- **Page title resolver:** `ui/packages/shell/src/layout/AppShell.tsx:278-279` maps `/slos` → `t('pages.slos.title')`.
- **Viewer nav cap:** `ui/packages/shell/src/__tests__/NavigationAndI18n.test.tsx:112-127` asserts `links.length <= 9` and explicitly expects link name `'Service Health (SLOs)'` (line `126`). **Do NOT add a new top-level nav item**; use in-page tabs inside `/slos`.
- **E2E nav guard:** `e2e/navigation.spec.ts:12` asserts `{ label: 'Service Health (SLOs)', hash: /#\/slos/ }`.
- **Existing UI workspace packages (12):** `design-system`, `mfe-admin`, `mfe-alerts`, `mfe-connections`, `mfe-dashboards`, `mfe-hosts`, `mfe-incidents`, `mfe-logs`, `mfe-metrics`, `mfe-overview`, `mfe-topology`, `shell`.
- **Workspace MFE pattern:** `ui/packages/mfe-dashboards/package.json:1-18` shows the lightweight internal package convention (`@hummingbird/design-system`, `@hummingbird/shell`, `@reduxjs/toolkit`, `@stylexjs/stylex`, `echarts`, `react`, `react-redux`, `react-router`). Creating `@hummingbird/mfe-service-health` matches the established U13 (`mfe-dashboards`) pattern cleanly.

### 3. Existing Business Service & Topology Concepts
- **Postgres core schema (`storage/postgres/migrations/00001_init_core.sql:71-117`):**
  - `entities`: `(id, tenant_id, entity_type, external_id, name, attributes JSONB, last_seen_at, created_at)` with `UNIQUE (tenant_id, entity_type, external_id)`.
  - `entity_relationships`: `(id, tenant_id, source_entity_id, target_entity_id, relationship_type, confidence, source, created_at)`.
  - `incidents`: `(id, tenant_id, title, status, severity, root_cause_entity_id, summary, created_at, resolved_at)`.
- **Topology API (`api/app/routers/topology.py:30-89`):** Exposes `TopologyNode` (with `entity_type`, `service`, `owner`, `environment`, `site`, `tags`), `BlastRadiusServiceSummary`, `TopologyEdge`, `CorrelatedIncidentSummary`.
- **Topology UI (`ui/packages/mfe-topology/src/TopologyDrawer.tsx:573,590`):** Already displays `"Affected business services"` from blast radius.
- **Connectors / ServiceNow CMDB:** `ui/packages/mfe-connections/src/catalog/integrationCatalog.ts:193` mentions syncing business services and change windows, but a grep of `api/app/` and `connectors/` for `cmdb_ci_service|change_request|change_window` returned **0 hits** — no CMDB business service or change-request sync is implemented yet.
- **Postgres migrations:** `00001_init_core.sql` through `00015_u13_dashboards_reports.sql` (next migration number: **`00016`**).

### 4. Metrics & ClickHouse Telemetry Available for SLIs & Forecasting
- **ClickHouse schema (`storage/clickhouse/migrations/00001_init_telemetry.sql:3-112`):**
  - `metrics_series` (`ReplacingMergeTree`, `ORDER BY (tenant_id, metric_name, series_id)`, `labels Map`).
  - `metrics_samples` (raw, **30-day TTL**, `Gorilla+ZSTD` value, `Delta+ZSTD` timestamp & counter).
  - `metrics_1m` (**90-day TTL**), `metrics_5m` (**180-day TTL**), `metrics_1h` (**365-day TTL**) — `AggregatingMergeTree` with `minState`/`maxState`/`avgState`/`countState`.
- **Real host metrics (`api/app/storage.py:123-135`):**
  - `system.cpu.utilization` → `cpu_pct`
  - `system.memory.utilization` → `memory_pct`
  - `system.filesystem.utilization` → `disk_pct`
- **Host availability query pattern (`api/app/routers/overview.py:30-50`):** Uses `metrics_series FINAL` grouped by `host_id` with `last_seen >= now64(3) - INTERVAL 2 MINUTE` (online), `2..15 min` (stale), `> 15 min` (offline).
- **Metric query router (`api/app/routers/metrics.py:22-55`):** Exposes `/api/v1/metrics/query` with windows `15m`, `1h`, `6h`.
- **PromQL router (`api/app/routers/promql.py:1-60`):** Provides Grafana-compatible Prometheus HTTP API v1 endpoints backed by ClickHouse.
- **Latency / Error metrics:** No default host agent latency or HTTP error metric is guaranteed to exist unless a custom/OTLP/universal JSON source emits it (e.g., `http.server.latency_p95_ms` appears only as a simulated incident example at `api/app/routers/incidents.py:392`, and `storage.ontap.latency.total_us` in `api/app/telemetry_presets.py:148`). Therefore, **latency and error SLIs must accept a configurable `metric_name` (and optional `threshold` / `host_ids` filter) and honestly report `"no_data"` / `"Not enough data"` when zero matching samples exist.**

### 5. Change / Deploy Events (`DIFF-01` / `U14-05`)
- **ClickHouse `events` table (`storage/clickhouse/migrations/00002_logs_events.sql:18-33`):** Exists in schema `(tenant_id, event_id, host_id, timestamp, source, event_type, severity, summary, attributes)` with 30-day TTL, **no API writer or change-correlation endpoint currently uses it**.
- **Postgres:** Zero `change_events` or `deploy_events` tables exist in `00001..00015`.
- **Overview `RecentChangesCard` (`ui/packages/mfe-overview/src/components/RecentChangesCard.tsx:11-23`):** Renders `audit_logs` rows (admin/config mutations), not deployment/change events.
- **Incidents `event_type` (`api/app/routers/incidents.py:150,595`):** Refers to incident lifecycle history (`created`, `acknowledged`, `muted`, `assigned`, `resolved`), not deploys.
- **Conclusion:** Per `U14-05`, we **must** define a minimal, audited Postgres `change_events` table + CRUD API (`POST /api/v1/changes`, `GET /api/v1/changes`, `DELETE /api/v1/changes/{change_id}`) and state clearly in UI/docs that correlation uses recorded change events (manual API/UI ingest or future CI/CD webhook/ServiceNow sync).

### 6. Problems / Incidents & U13 Reuse
- **Incidents (`storage/postgres/migrations/00001_init_core.sql:107-117`, `api/app/routers/incidents.py:1-100`):** Standard `incidents` table with `status`, `severity`, `root_cause_entity_id`, `created_at`, `resolved_at`.
- **U13 offline PDF/CSV writer (`api/app/pdf_writer.py:1-120`):** Zero-dependency pure-Python PDF-1.4 + RFC-4180 formula-safe CSV writer (`PdfTableSection`, `build_csv_bytes`, `build_offline_pdf`, `MAX_REPORT_BYTES = 2 MiB`, `MAX_REPORT_ROWS = 5000`). Ready to reuse verbatim!
- **U13 scheduled reports (`api/app/routers/dashboards.py:809-856, 907-951`):**
  - `sla_slo` currently computes fleet online-host ratio (`online_hosts / total_hosts * 100`) and includes the note: `"Custom Service SLO error budgets are configured in Service Health (Phase U14)."`
  - `capacity` currently lists per-host `CPU %`, `Memory %`, `Disk %` with threshold flags (`>=80% warning`, `>=90% critical`), no trend/forecast yet.
- **U13 UI export utils (`ui/packages/mfe-dashboards/src/exportUtils.ts:1-120`):** Formula-safe CSV/JSON/filename sanitization helpers (`sanitizeCsvCell`, `buildCsvContent`, `sanitizeFilename`, `FORMULA_PREFIX_RE`). Reuse or share cleanly.

### 7. Auth, RBAC, Audit & Python/UI Dependencies
- **RBAC (`api/app/rbac.py:12-115`):** Roles `viewer`, `operator`, `auditor`, `admin`. `require_permission(...)` and `require_role(...)` attach `__authz__ = True` (lines `94, 114`).
- **Authz gate (`tests/api/pytest/test_rbac_matrix_api.py:29-59`):** Asserts every FastAPI route carries a dependency with `__authz__ == True` (no exemptions).
- **Audit logger (`api/app/audit.py:17-99`):** `PostgresAuditLogger` / `append_audit_log` writes to `audit_logs` under RLS (`app.tenant_id`).
- **Installed Python packages (`api\.venv\Scripts\python.exe -m pip list`):** FastAPI `0.165.1`, Pydantic `2.14.4`, `psycopg 3.3.9`, `clickhouse-connect 1.14.0`, `prometheus_client 0.26.0`, `pytest 9.2.0`, `ruff 0.17.6`. **NO `numpy` and NO `scipy`.** All statistics must be pure Python (`math`, `statistics`).
- **Installed UI packages (`ui/package.json:15-46`):** React `19.3.1`, TypeScript `5.8.0`, Vite `8.4.1`, Vitest `5.1.2`, StyleX `0.19.2`, Redux Toolkit `2.16.0`, React Router `8.5.3`, ECharts `6.1.0`, `@playwright/test 1.65.2`, `@axe-core/playwright 4.14.1`. **Zero new packages needed.**

---

## Gap Analysis (1-to-1 with `U14-01..U14-06`)

| Req ID | Current State | Gap to Close in Phase 35 |
|---|---|---|
| **U14-01** | `entities` supports `entity_type='service'` loosely via topology; no dedicated business-service CRUD, owner, tier, or SLO roll-up endpoint | Add `service_definitions` table (`00016`) + CRUD API + Services tab with real health, SLO status badge, open problem count (linked by entity IDs/hosts), owner, and tier |
| **U14-02** | `ServiceHealthSlosView` is a static `EmptyState` (`ReportViews.tsx:86-102`); no SLO tables or endpoints | Add `service_slos` table (`00016`) + CRUD + live evaluation endpoint supporting `availability`, `latency`, `errors`, configurable target (e.g. `99.9%`), window (`1d`, `7d`, `30d`), error-budget remaining & burn rate (`DIFF-03`) |
| **U14-03** | Production `ui/packages/` & `api/app/` already clean; `ui/e2e/verify_critical_flows.py:855-856` still asserts `"99.98%"` and `"Ingestion Headroom"`; U13 `sla_slo` report defers custom SLO budgets to U14 | Remove stale assertions from `ui/e2e/verify_critical_flows.py:855-856`; upgrade `dashboards.py` `sla_slo` and `capacity` reports to embed real U14 SLO compliance and disk forecasts (or `"n/a"` when absent) |
| **U14-04** | Only point-in-time `cpu_pct`/`memory_pct`/`disk_pct` exist in `storage.py:123-135` and `dashboards.py:907-951` | Add pure-Python OLS linear regression + 95% prediction interval in `api/app/service_health_math.py`; expose `GET /api/v1/capacity/forecasts`; render ECharts trend + forecast band + `"Disk X full in ~N days (range A–B days)"` or honest `"Not enough data"` |
| **U14-05** | Zero `change_events` table or ingest API exists | Add audited `change_events` table (`00016`) + `GET/POST/DELETE /api/v1/changes`; expose `GET /api/v1/changes/correlations`; annotate open/recent problems with `"started X min after deploy Y"` when within correlation window (`-120m..+15m`) |
| **U14-06** | No executive summary endpoint or printable one-page view | Add `GET /api/v1/services/executive-summary` + `GET /api/v1/services/executive-summary/export?format=pdf\|csv` reusing `api/app/pdf_writer.py`; render Executive tab with availability vs target, problems by severity, top risks, and trend chart |

---

## Architecture & Contract Decisions

### 1. Postgres Schema (`storage/postgres/migrations/00016_u14_service_health_slos.sql`)
All 3 tables MUST have:
- `tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`
- `GRANT SELECT, INSERT, UPDATE, DELETE TO hummingbird_app;`
- `ALTER TABLE ... ENABLE ROW LEVEL SECURITY; ALTER TABLE ... FORCE ROW LEVEL SECURITY;`
- `CREATE POLICY tenant_isolation ... USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);`
- Clean `-- +goose Down` rollback.

Tables:
1. **`service_definitions`**
   - `id UUID PK`, `tenant_id UUID`, `name TEXT NOT NULL`, `slug TEXT NOT NULL`, `description TEXT NOT NULL DEFAULT ''`, `owner TEXT NOT NULL DEFAULT ''`, `tier TEXT NOT NULL DEFAULT 'standard' CHECK (tier IN ('critical', 'standard', 'internal'))`, `entity_ids JSONB NOT NULL DEFAULT '[]'::jsonb`, `host_ids JSONB NOT NULL DEFAULT '[]'::jsonb`, `created_by UUID`, `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ`, `UNIQUE (tenant_id, slug)`.
2. **`service_slos`**
   - `id UUID PK`, `tenant_id UUID`, `service_id UUID NOT NULL REFERENCES service_definitions(id) ON DELETE CASCADE`, `name TEXT NOT NULL`, `indicator TEXT NOT NULL CHECK (indicator IN ('availability', 'latency', 'errors'))`, `target_pct DOUBLE PRECISION NOT NULL CHECK (target_pct > 0 AND target_pct <= 100)`, `window_days INTEGER NOT NULL CHECK (window_days IN (1, 7, 30))`, `metric_name TEXT NOT NULL DEFAULT ''`, `threshold_value DOUBLE PRECISION`, `comparator TEXT NOT NULL DEFAULT '<=' CHECK (comparator IN ('<=', '<', '>=', '>'))`, `enabled BOOLEAN NOT NULL DEFAULT true`, `created_by UUID`, `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ`.
3. **`change_events`** (minimal audited ingest for `DIFF-01` / `U14-05`)
   - `id UUID PK`, `tenant_id UUID`, `service_id UUID REFERENCES service_definitions(id) ON DELETE SET NULL`, `host_id TEXT NOT NULL DEFAULT ''`, `event_type TEXT NOT NULL DEFAULT 'deploy' CHECK (event_type IN ('deploy', 'config', 'schema', 'rollback', 'maintenance', 'other'))`, `title TEXT NOT NULL`, `version TEXT NOT NULL DEFAULT ''`, `source TEXT NOT NULL DEFAULT 'manual'`, `actor TEXT NOT NULL DEFAULT ''`, `environment TEXT NOT NULL DEFAULT ''`, `occurred_at TIMESTAMPTZ NOT NULL`, `metadata JSONB NOT NULL DEFAULT '{}'::jsonb`, `created_by UUID`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`.

### 2. RBAC Permissions & Audit Logging (`[HUMAN REVIEW]`)
Add to `api/app/rbac.py`:
- `_VIEWER_PERMISSIONS`: `"services:read"`, `"slos:read"`, `"changes:read"`
- `_OPERATOR_PERMISSIONS`: `"services:write"`, `"slos:write"`, `"changes:write"` (inherits viewer)
- `_AUDITOR_PERMISSIONS`: inherits viewer read permissions
- `_ADMIN_PERMISSIONS`: inherits all
- Every mutation (`POST`/`PUT`/`PATCH`/`DELETE` on services, SLOs, change events) logs via `PostgresAuditLogger.log(...)` with resource types `service_definition`, `service_slo`, `change_event`.
- Every route depends on `require_permission(...)` so `test_no_endpoint_missing_auth_dependency` passes cleanly.

### 3. Deterministic Pure-Python Math (`api/app/service_health_math.py`)
No `numpy`/`scipy` — zero new pip dependencies:
- **SLI Evaluation (`compute_sli`):**
  - `availability`: ratio of healthy/online intervals to total expected intervals in `[now - window, now]` (using ClickHouse `metrics_1m`/`metrics_5m` bucket presence or explicit metric threshold). If `total_buckets == 0` → `status = "no_data"`, `observed_pct = None`.
  - `latency`: ratio of buckets meeting `value <comparator> threshold_value` (default metric `http.server.latency_p95_ms` or user-supplied). If `total_buckets == 0` → `status = "no_data"`.
  - `errors`: `100 - error_rate_pct` if rate metric in `0..100` (or `1 - ratio` if `0..1`), or ratio of buckets below error threshold. If `total_buckets == 0` → `status = "no_data"`.
- **Error Budget & Burn Rate (`compute_error_budget`):**
  - `budget_total_pct = max(1e-9, 100.0 - target_pct)` (e.g., `99.9%` → `0.1%`).
  - `budget_consumed_pct = max(0.0, target_pct - observed_pct)` (capped cleanly at `budget_total_pct` for % remaining, uncapped for burn ratio display).
  - `error_budget_remaining_pct = round(max(0.0, min(100.0, (1.0 - (100.0 - observed_pct) / budget_total_pct) * 100.0)), 2)`.
  - `burn_rate = round((100.0 - observed_pct) / budget_total_pct, 2)` (`1.0` = burning at exact sustainable pace over window; `> 2.0` = warning; `>= 6.0` = critical / fast burn).
  - `status`: `"no_data"` (when `observed_pct is None`), `"healthy"` (`observed_pct >= target_pct` and `burn_rate <= 1.0`), `"warning"` (`error_budget_remaining_pct <= 50` or `burn_rate > 1.0`), `"breached"` (`observed_pct < target_pct` and `error_budget_remaining_pct == 0`).
- **Deterministic Capacity Forecast (`compute_capacity_forecast`):**
  - Uses ordinary least squares (OLS) linear regression on `(t_days, pct_value)` buckets from ClickHouse (`metrics_1h` preferred for 7d–30d window, falling back to `metrics_5m`).
  - **Insufficient-data rule (honest by default):** Require `n >= 6` distinct time buckets spanning `>= 0.25` days (6 hours). Otherwise return `status = "insufficient_data"`, `days_to_full = None`, `days_to_full_low = None`, `days_to_full_high = None`, `message = "Not enough historical data (need at least 6 points over 6+ hours)"`.
  - If slope `m <= 0.001` pct/day: return `status = "stable"`, `days_to_full = None`, `message = "Usage is flat or decreasing"`.
  - Otherwise:
    - Residual standard error `s = sqrt(sum((y_i - (a + m*x_i))^2) / max(1, n - 2))`.
    - Project daily points up to `horizon_days = 90` (capped) with 95% prediction interval multiplier `z = 1.96` (`t_crit` lookup for small `n` `6..30` from a tiny constant table so small samples stay conservative without `scipy`!).
    - `days_to_full = (100.0 - current_pct) / m` (if already `>= 100.0`, return `0.0`, `status = "critical"`).
    - Confidence range `[low, high]` derived from where upper/lower regression bounds cross `100%` (clamped to `[0, 365]`).
- **Change Correlation (`correlate_incidents_with_changes`):**
  - Default window: change occurred between **120 minutes before** and **15 minutes after** `incident.created_at`.
  - Match precedence: exact `service_id` match OR exact `host_id` match (if both present) OR tenant-wide deploy if no host/service filter.
  - Annotation format: `"started 4 min after deploy Y"` (or `"started 2 min before deploy Y"` if negative delta; deterministic integer minutes via `round(delta_seconds / 60)`).

### 4. Bounded Query Limits
- Max services returned per list: `200`.
- Max SLOs per service: `25`; per tenant list: `500`.
- Max change events per query: `200`.
- Max capacity series evaluated per request: `100` (sorted by highest current utilization).
- Max forecast horizon: `90` days; lookback window capped at `7 | 14 | 30` days.
- PDF/CSV export enforces `api/app/pdf_writer.py` caps (`MAX_REPORT_BYTES = 2 MiB`, `MAX_REPORT_ROWS = 5000`).

### 5. Frontend Package & UI Structure
- Create new workspace package `ui/packages/mfe-service-health/` (`@hummingbird/mfe-service-health`) mirroring `mfe-dashboards`.
- Mount `ServiceHealthSlosView` at `/slos` in `ui/packages/shell/src/router/AppRouter.tsx` (replace the placeholder import from `../layout/ReportViews`).
- In-page tabs (zero new sidebar nav links, preserving `NavigationAndI18n.test.tsx`):
  1. **Services** (`U14-01`) — table/cards of business services, health pill, SLO compliance, open problems, owner, tier, CRUD drawer for operators/admins.
  2. **SLOs & Budgets** (`U14-02`, `DIFF-03`) — SLO definitions, indicator (`availability` / `latency` / `errors`), target & window, error-budget remaining bar, burn-rate badge, ECharts budget sparkline.
  3. **Capacity Forecasts** (`U14-04`, `DIFF-04`) — host disk/CPU/mem forecast cards (`"Disk X full in ~12 days (range 9–17 days)"`), ECharts historical + projection + 95% confidence band, honest `"Not enough data"` empty states.
  4. **Change Correlation** (`U14-05`, `DIFF-01`) — correlated problems timeline with `"started 4 min after deploy Y"` badges + Record Change Event form (`POST /api/v1/changes`) for operators/admins.
  5. **Executive Summary** (`U14-06`) — one-page view (availability vs target, problems by severity, top risks, trend chart) + offline **Export PDF** / **Export CSV** buttons using the backend `pdf_writer.py` endpoint.

---

## Open Questions (RESOLVED)

1. **Where should `ServiceHealthSlosView` live?**
   - **RESOLVED:** New workspace package `ui/packages/mfe-service-health` (`@hummingbird/mfe-service-health`), lazy-loaded in `ui/packages/shell/src/router/AppRouter.tsx` at `/slos`. Matches Phase 34's `mfe-dashboards` pattern and keeps `shell` clean.
2. **Are `"99.98%"` and `"68% headroom"` still in production UI/API?**
   - **RESOLVED:** No — already removed from `ui/packages/`, `api/app/`, and `e2e/*.ts`. Only stale test assertions remain in `ui/e2e/verify_critical_flows.py:855-856`, which should be updated/removed in this phase.
3. **Should we install `numpy` or `scipy` for capacity forecasting?**
   - **RESOLVED:** No. Neither is installed in `api\.venv`. Pure-Python OLS + small hardcoded Student-t 95% critical table (`df = 1..30`, else `1.96`) keeps the air-gapped footprint zero-dependency and fast.
4. **Do real deploy/change events already exist in the DB?**
   - **RESOLVED:** No. Add a minimal, audited Postgres `change_events` table with `FORCE ROW LEVEL SECURITY` and `GET/POST/DELETE /api/v1/changes` (labeled honestly as recorded change events).
5. **Should U13's `sla_slo` and `capacity` reports be updated?**
   - **RESOLVED:** Yes — wire `api/app/routers/dashboards.py:809-856` and `907-951` to include real U14 SLO rows and capacity forecasts when available, falling back cleanly to `"n/a"` when none are configured/sufficient.

---

## Validation Architecture

| Layer | Command | What It Checks |
|---|---|---|
| Pure-Python math + API pytest | `$env:PYTHONPATH='api;.'; api\.venv\Scripts\python.exe -m pytest api/tests/test_service_health_u14.py -q` | SLI, error-budget/burn-rate, OLS + prediction interval, insufficient-data honesty, change correlation, RBAC/audit/tenant isolation, PDF/CSV export, U13 report upgrade |
| Global authz gate | `$env:PYTHONPATH='api;.'; api\.venv\Scripts\python.exe -m pytest tests/api/pytest/test_rbac_matrix_api.py -q` | Every new route carries `__authz__ = True` |
| Python lint | `api\.venv\Scripts\ruff.exe check api/app/service_health_math.py api/app/routers/service_health.py api/tests/test_service_health_u14.py` | Zero lint errors |
| UI typecheck | `npm --prefix ui run lint` | Clean `tsc --noEmit` across all workspaces |
| UI unit tests | `npm --prefix ui test -- --run packages/mfe-service-health packages/shell/src/__tests__/NavigationAndI18n.test.tsx` | All 5 tabs, empty/not-enough-data states, no `99.98%`, viewer nav `<= 9` |
| UI production build | `npm --prefix ui run build` | Clean Vite + StyleX bundle |
| Playwright E2E | `Set-Location ui; $env:NODE_PATH=(Resolve-Path node_modules).Path; npx playwright test ../e2e/service-health-u14.spec.ts ../e2e/navigation.spec.ts ../e2e/truth.spec.ts ../e2e/a11y.spec.ts; Set-Location ..` | End-to-end flows, truth parity, navigation, WCAG/axe |

## Security Domain (`[HUMAN REVIEW]`)

- **V4 Access Control / Multi-Tenancy:** Every new table (`service_definitions`, `service_slos`, `change_events`) has `FORCE ROW LEVEL SECURITY` scoped by `app.tenant_id`. Every ClickHouse query filters `WHERE tenant_id = %(tenant_id)s`. Every FastAPI endpoint enforces `require_permission(...)` (`__authz__ = True`).
- **V5 Input Validation:** Strict Pydantic v2 `Literal` enums, `Field(ge=..., le=...)` bounds, regex-safe slugs, capped array sizes, bounded lookback windows & horizons.
- **V7 Auditability:** Every mutation on services, SLOs, and change events writes an immutable row to `audit_logs` via `PostgresAuditLogger`.
- **V12 Export Safety:** Offline PDF/CSV exports reuse `api/app/pdf_writer.py` (control-byte stripping, PDF escaping, CSV formula neutralization, `2 MiB` / `5000` row caps).

## Metadata

**Confidence breakdown:**
- Current State Inventory: HIGH (direct file reads + PowerShell grep)
- Architecture & Math: HIGH (zero external deps, pure-Python OLS/t-crit, exact schema matching `00015`)
- U13 / Authz Integration: HIGH (`pdf_writer.py`, `dashboards.py`, `rbac.py`, `test_rbac_matrix_api.py` all read directly)

**Research date:** 2026-12-12
**Valid until:** 30 days (stable architecture)
