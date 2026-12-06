# Phase 26 (U5): Servers & Devices - Research

**Researched:** 2026-12-06
**Domain:** Host Inventory, Host Detail, Maintenance Windows, Agent Management & Virtualized DataTable (`api/`, `storage/postgres/`, `ui/packages/mfe-hosts/`, `ui/packages/design-system/`, `ui/packages/shell/`)
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **U5-01: Real KPI strip**
  - Total, Healthy, Warning, Not reporting, plus `"Add server"` button (`#/integrations?wizard=add-server`).
  - Numbers match Home (`summarySlice` / `useFleetSummary()` when unfiltered in live mode).
- **U5-02: Useful table columns (`F-19`, `F-38`)**
  - Columns: Name, Status (icon + text, never color-only), Type (`Server` / `Network device` / `Database` / `Container host`), OS + version, CPU %, Memory %, Disk % (mini bars or `n/a` when not yet reported), Last seen (relative `"12 s ago"` with exact ISO on hover), Agent version, Tags/Group, Owner.
  - Column chooser, saved views, and density toggle (`Comfortable` / `Compact`).
- **U5-03: Filters and grouping**
  - Filter by status, type, OS, tag, group, source (`agent` / `remote` / `simulated`), `"has open problem"`.
  - Group by tag / site / environment; search by name / IP.
- **U5-04: Host detail page**
  - Overview (health, key metrics mini-charts, open problems, recent logs, recent changes, topology neighbors), tabs: `Metrics`, `Logs`, `Processes/Services`, `Connections`, `Properties/Tags`, `History`.
  - Accessible via clicking a host or `#/servers/:hostId` (and drawer/detail view).
- **U5-05: Row actions**
  - `View`, `Open metrics`, `Open logs`, `Add tag`, `Mute / Maintenance window`, `Remove`, `Copy ID`; bulk actions for selected rows.
- **U5-06: Not-reporting explanation**
  - If a host is stale/offline: `"No data for X min. Possible causes: agent stopped, network blocked, host down"` with a troubleshooting link (`InContextHelpDrawer` or `#/help/guides`).
- **U5-07: Maintenance windows**
  - Schedule a mute/maintenance window for hosts/groups with reason; shown on rows, suppresses alerts, and audited.
- **U5-08: Inventory import/export**
  - CSV export, tag import, and CMDB sync status shown if connected.
- **U5-09: Agent management panel**
  - Version, update status, config state; `"Update agent"` action (admin-gated); fleet filter `"outdated agents"`.
- **U5-10: Empty state**
  - Illustration and `"Add your first server"` wizard launch (`#/integrations?wizard=add-server`).

### the agent's Discretion
- Exact layout of the Host Detail Overview cards and mini-chart time window defaults (e.g., 1h).
- Persistence mechanism for saved views & density preference (`localStorage` keyed by tenant/user, matching `uiShellSlice` patterns).
- Exact Postgres migration numbering (`00010_host_maintenance_and_metadata.sql` following `00009_user_invites.sql`).

### Deferred Ideas (OUT OF SCOPE)
- Live remote SSH/WinRM terminal or automated remote binary push over SSH (the `"Update agent"` action queues/records a signed update intent in the control plane and audits it; actual agent binary pull/Ed25519 verification is handled by the agent's existing update loop).
- External CMDB write-back from the Servers table (belongs to Service Map U10-07).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| U5-01 | Real KPI strip matching Home + "Add server" CTA | `summarySlice.ts` (`useFleetSummary()`) and `api/app/routers/overview.py` (`_CH_ACTIVE_HOSTS_SQL`) share the 1h window and `<=2m` / `2m..15m` / `>15m` thresholds with `api/app/storage.py:132-142` |
| U5-02 | Useful table columns, column chooser, saved views, density toggle | `DataTable.tsx` already has `enableColumnVisibility`; extend with `density`, `enableRowSelection`, `toolbarExtras`, controlled visibility; enrich `HostSummary` in `storage.py` + `hosts.py` |
| U5-03 | Filters (status, type, OS, tag, group, source, open problem) & grouping | Filter bar in `mfe-hosts` + client-side grouping headers over filtered `HostSummary[]` + search by `host_id` / `hostname` / `ip_address` |
| U5-04 | Host detail page (`#/servers/:hostId`) with Overview + 6 tabs | Add `/servers/:hostId` route in `AppRouter.tsx` + `GET /api/v1/hosts/{host_id}` endpoint aggregating ClickHouse metrics/logs, Postgres `entities`, `incidents`, `entity_relationships`, `audit_logs` |
| U5-05 | Row actions & bulk actions for selected rows | Add row selection checkboxes in `DataTable.tsx`, row action menu (`View`, `Open metrics`, `Open logs`, `Add tag`, `Mute`, `Remove`, `Copy ID`), and bulk action bar |
| U5-06 | Not-reporting explanation with troubleshooting link | Compute minutes since `last_seen` for `stale`/`offline` hosts; render plain-language cause + `openHelpDrawer('hosts')` / `#/help/guides` link |
| U5-07 | Maintenance windows (schedule mute with reason, row badge, audited) | New Postgres migration `00010_host_maintenance_and_metadata.sql` (`maintenance_windows` table with `FORCE ROW LEVEL SECURITY`) + `/api/v1/hosts/maintenance` endpoints |
| U5-08 | Inventory CSV export, tag import, CMDB sync status | Client-side RFC-4180 CSV export + CSV/JSON tag import calling `PATCH /api/v1/hosts/{host_id}/metadata` (or bulk tags endpoint) + read CMDB connector status from `/api/v1/connections/connectors` |
| U5-09 | Agent management panel + admin-gated "Update agent" + "outdated agents" filter | Extend `GET /api/v1/connections/agents` + add `POST /api/v1/connections/agents/{host_id}/update` (`require_role("admin")`, audited) |
| U5-10 | Empty state with illustration and "Add your first server" wizard launch | `HostInventoryView.tsx:343-371` already renders `EmptyState` with `#/integrations?wizard=add-server`; enhance with inline offline SVG illustration |
</phase_requirements>

## Project Constraints (from AGENTS.md)

- **Multi-tenancy everywhere:** Every Postgres table, ClickHouse query, and API endpoint MUST enforce `tenant_id` (`FORCE ROW LEVEL SECURITY` in Postgres; `tenant_id = %(tenant_id)s` in ClickHouse).
- **RBAC & Authz marker:** All new FastAPI route dependencies using `require_role` or `require_permission` in `api/app/rbac.py` carry `__authz__ = True` and must enforce appropriate roles (`viewer`+ for reads, `operator`/`admin` for tags/maintenance/remove, `admin` for agent updates) with `AuditLogger.log(...)`.
- **Truthful data only:** Never invent CPU/Mem/Disk percentages, IP addresses, or agent versions on live hosts; return `None` from backend when unavailable and render `n/a` in the UI.
- **Offline / Air-gapped:** Zero external CDNs, fonts, scripts, or images. All illustrations/icons must be local inline SVGs or `Icon` primitives.
- **Bounded resources:** Keep `DataTable` virtualized beyond 200 rows (`virtualize ?? tableRows.length > 200` in `DataTable.tsx:341`), and bound all ClickHouse/Postgres queries.
- **Security human-review gate:** Agent update control-plane endpoints and RBAC/RLS migrations touch `[HUMAN REVIEW]` areas and should be clearly marked.

## Summary

Phase 26 upgrades `Servers & Devices` (`ui/packages/mfe-hosts/`) from a thin 7-column ClickHouse host list + basic drawer into a full host-operations workspace. Currently, `api/app/routers/hosts.py:30-46` only returns 6 fields per host (`host_id`, `last_seen`, `series_count`, `status`, `metrics_per_sec`, `source`) from ClickHouse `metrics_series FINAL` (`api/app/storage.py:85-96`), with no Postgres `entities` join, no CPU/Memory/Disk percentages, no tags/owner/group, no host detail endpoint, no maintenance windows table, and no agent update endpoint.

On the frontend, `DataTable.tsx` already provides `@tanstack/react-table` sorting, `@tanstack/react-virtual` row virtualization, and `enableColumnVisibility`, but lacks row selection checkboxes, density modes (`Comfortable`/`Compact`), controlled column visibility for saved views, and a toolbar slot. `AppRouter.tsx` routes `/servers` to `HostInventoryView` and redirects `/hosts` -> `/servers`, but has no `/servers/:hostId` detail route. Existing unit tests (`HostInventoryView.test.tsx`) and Playwright specs (`truth.spec.ts`, `tables.spec.ts`, `navigation.spec.ts`) have specific assertions on the drawer, KPI labels, and empty-state text that must be preserved or updated in lockstep.

**Primary recommendation:** Extend `api/app/storage.py` + `api/app/routers/hosts.py` to enrich `HostSummary` from ClickHouse latest CPU/Mem/Disk gauges and Postgres `entities` + `maintenance_windows` + `incidents` + `agent_enrollment_tokens`, add `00010_host_maintenance_and_metadata.sql` with `FORCE ROW LEVEL SECURITY`, add `density`/`rowSelection`/`toolbarExtras` to `DataTable.tsx`, and build `HostDetailView` at `#/servers/:hostId` while keeping the quick-inspect `Drawer` working.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Host inventory enrichment (CPU/Mem/Disk, type, OS, tags, owner, group, open problems, maintenance) | API / Backend (`api/app/routers/hosts.py`, `storage.py`) | Database (`ClickHouse` + `Postgres`) | Joins ClickHouse telemetry with Postgres `entities`, `incidents`, `maintenance_windows`, and `agent_enrollment_tokens` under `tenant_id` isolation |
| Maintenance windows & host metadata/tags CRUD | API / Backend (`hosts.py`) | Database (`Postgres` RLS) | Persistent, audited state with `FORCE ROW LEVEL SECURITY` |
| Agent update intent & enrollment status | API / Backend (`connections.py`) | Database (`Postgres` `entities` + `audit_logs`) | Admin-gated (`require_role("admin")`) and audited |
| Table virtualization, density, column chooser, row selection | Browser / Client (`design-system/DataTable.tsx`) | — | Pure client-side UI primitive |
| Saved views, filters, grouping, CSV export, Host Detail tabs | Browser / Client (`mfe-hosts`) | API / Backend | Client-side state + `localStorage` preferences backed by live API data |

## Standard Stack

All required libraries are already installed in `ui/package.json` and `api/` — **no new external packages are required**.

### Core (Verified in Repo)
| Library | Version | Purpose | Source |
|---------|---------|---------|--------|
| React / TypeScript | `19.3.1` / `^5.8.0` | UI components | [VERIFIED: `ui/package.json:27,43`] |
| `@tanstack/react-table` | `^8.21.3` | Sorting, column visibility, row selection | [VERIFIED: `ui/package.json:23`] |
| `@tanstack/react-virtual` | `^3.14.32` | 10k+ row table virtualization | [VERIFIED: `ui/package.json:24`] |
| `@stylexjs/stylex` | `^0.19.2` | Zero-runtime CSS-in-JS | [VERIFIED: `ui/package.json:20`] |
| `react-router` | `^8.5.3` | Hash routing (`/servers`, `/servers/:hostId`) | [VERIFIED: `ui/package.json:30`] |
| `echarts` | `^6.1.0` | Host Detail overview mini-charts | [VERIFIED: `ui/package.json:26`] |
| FastAPI + Pydantic v2 + psycopg | Python `3.11.9` | Control-plane API & Postgres RLS | [VERIFIED: `AGENTS.md`] |

## Package Legitimacy Audit

No new external packages are installed in Phase 26; all dependencies are already present in `ui/package.json` and `api/`.

## Architecture Patterns

### 1. Backend Host Inventory, Tags, Maintenance & Agents (`U5-02`..`U5-09`)

#### What Exists Today
1. **`GET /api/v1/hosts`** (`api/app/routers/hosts.py:30-46`):
   - Protected by `require_permission("hosts:read")` (`api/app/routers/hosts.py:34`).
   - Calls `storage.query_hosts(tenant_id, window_minutes, include_simulated)` (`api/app/storage.py:375-414`).
   - `HostSummary` (`api/app/storage.py:145-152`) only contains:
     ```python
     class HostSummary(BaseModel):
         host_id: str
         last_seen: datetime
         series_count: int
         status: HostStatus = "offline"
         metrics_per_sec: float = 0.0
         source: str = "agent"
     ```
   - `_QUERY_HOSTS_SQL` (`api/app/storage.py:85-96`) queries ClickHouse `metrics_series FINAL` for `updated_at >= %(since)s`.
   - `_compute_host_status` (`api/app/storage.py:132-142`) uses `<= 2m` (`online`), `<= 15m` (`stale`), `> 15m` (`offline`) — matching `_CH_ACTIVE_HOSTS_SQL` in `api/app/routers/overview.py:30-50`.
2. **Postgres `entities` & `audit_logs` & `incidents`** (`storage/postgres/migrations/00001_init_core.sql:60-117`):
   - `entities` has `(id, tenant_id, entity_type, external_id, name, attributes JSONB, last_seen_at, created_at)` with `UNIQUE (tenant_id, entity_type, external_id)`.
   - `entity_relationships` (`00001_init_core.sql:83-93`) stores topology edges between entities.
   - `incidents` (`00001_init_core.sql:107-117`) stores `status`, `severity`, `root_cause_entity_id`.
   - `audit_logs` (`00001_init_core.sql:60-69`) stores `(id, tenant_id, actor_id, action, resource_type, resource_id, metadata, created_at)`.
   - **Gap:** No `maintenance_windows` or `alert_silences` table exists in migrations `00001`..`00009`.
3. **Agents & Enrollment** (`api/app/routers/connections.py:792-820, 1723-1729`):
   - `GET /api/v1/connections/agents` returns `host_id`, `hostname`, `os_target`, `agent_version`, `token_id`, `enrolled_at`, `last_seen_at` by joining `agent_enrollment_tokens` with `entities` (`entity_type = 'host'`).
   - **Gap:** No endpoint exists to trigger/queue an agent update (`POST /api/v1/connections/agents/{host_id}/update`) or report `update_status` / `config_state` / `latest_agent_version`.
4. **Alerts & Silences** (`api/app/routers/alerts.py:431-555`):
   - Exposes `/alerts/rules`, `/alerts/webhooks`, `/incidents`.
   - **Gap:** No silences or maintenance window endpoints exist.
5. **RBAC** (`api/app/rbac.py:14-63`):
   - `hosts:read` is in `_VIEWER_PERMISSIONS` (`api/app/rbac.py:18`).
   - **Gap:** `hosts:write` is not yet defined; mutating host metadata/tags, maintenance windows, or removing hosts should require `operator` or `admin` (`require_role("operator", "admin")` or add `"hosts:write"` to `_OPERATOR_PERMISSIONS`), while agent update must require `admin` (`require_role("admin")`).

#### What Needs Adding / Extending
1. **Postgres Migration `00010_host_maintenance_and_metadata.sql`:**
   - Create `maintenance_windows` table: `(id UUID PK, tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE, target_type TEXT CHECK (target_type IN ('host', 'group', 'tag')), target_value TEXT NOT NULL, reason TEXT NOT NULL, starts_at TIMESTAMPTZ NOT NULL DEFAULT now(), ends_at TIMESTAMPTZ NOT NULL, created_by UUID, cancelled_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`.
   - Enable `ALTER TABLE maintenance_windows ENABLE ROW LEVEL SECURITY; ALTER TABLE maintenance_windows FORCE ROW LEVEL SECURITY;` with `tenant_isolation` policy using `current_setting('app.tenant_id', true)::uuid`.
2. **Enriched `HostSummary` in `api/app/storage.py` & `api/app/routers/hosts.py`:**
   - Extend `HostSummary` with optional/nullable fields (truthful: `None` when not reported, never fabricated):
     - `hostname: str | None = None`
     - `ip_address: str | None = None`
     - `host_type: Literal["server", "network_device", "database", "container_host"] = "server"`
     - `os: str | None = None`
     - `cpu_pct: float | None = None`
     - `memory_pct: float | None = None`
     - `disk_pct: float | None = None`
     - `agent_version: str | None = None`
     - `tags: dict[str, str] = Field(default_factory=dict)`
     - `group: str | None = None`
     - `owner: str | None = None`
     - `open_problems: int = 0`
     - `maintenance_until: datetime | None = None`
     - `maintenance_reason: str | None = None`
   - Query latest `system.cpu.utilization` / `system.memory.utilization` / `system.filesystem.utilization` (last 15m `argMax(value, timestamp)`) from ClickHouse `metrics_samples` + `metrics_series` per `host_id` (gracefully returning `None` if no samples).
   - Enrich from Postgres `entities` (`attributes` JSONB: `os`, `host_type`, `ip_address`, `tags`, `group`, `owner`, `agent_version`), active `incidents` count, active `maintenance_windows`, and `agent_enrollment_tokens` (fallback for `agent_version` / `os_target`).
3. **New Host Endpoints in `api/app/routers/hosts.py`:**
   - `GET /api/v1/hosts/{host_id}` (`require_permission("hosts:read")`): returns full `HostDetailResponse` (host summary, open problems, recent logs, recent audit/change events, topology neighbors from `entity_relationships`, active maintenance window, agent info).
   - `PATCH /api/v1/hosts/{host_id}/metadata` (`require_role("operator", "admin")`): updates `tags`, `group`, `owner`, `host_type` in Postgres `entities.attributes` (upserting entity if needed) + `AuditLogger.log`.
   - `POST /api/v1/hosts/bulk-tags` (`require_role("operator", "admin")`): bulk tag/import update for CSV/tag import (`U5-08`) and bulk row action (`U5-05`) + `AuditLogger.log`.
   - `DELETE /api/v1/hosts/{host_id}` (`require_role("operator", "admin")`): removes/decommissions host from `entities` (and marks decommissioned) + `AuditLogger.log`.
   - `GET /api/v1/hosts/maintenance` (`require_permission("hosts:read")`) & `POST /api/v1/hosts/maintenance` (`require_role("operator", "admin")`) & `DELETE /api/v1/hosts/maintenance/{window_id}` (`require_role("operator", "admin")`): schedule/list/cancel maintenance windows + `AuditLogger.log`. (Alert evaluation / notification dispatch can check active `maintenance_windows` to suppress alerts during active windows.)
4. **Agent Update Endpoint in `api/app/routers/connections.py`:**
   - Extend `list_enrolled_agents` (`connections.py:792-820`) to include `desired_agent_version`, `update_status`, `config_state` from `entities.attributes`.
   - Add `POST /api/v1/connections/agents/{host_id}/update` (`require_role("admin")`): records `desired_agent_version` and `update_status = "pending"` in `entities.attributes` + `AuditLogger.log(..., "agent.update.request", ...)`.

### 2. `DataTable` & Design System Capabilities (`U5-02`, `U5-05`)

- **Existing in `ui/packages/design-system/src/primitives/DataTable.tsx`:**
  - `enableColumnVisibility` (`DataTable.tsx:80, 414-440`): renders a `"Columns"` button + checkbox popover (`role="group" aria-label="Toggle columns"`).
  - Virtualization (`DataTable.tsx:341-348`): automatically virtualizes when `tableRows.length > 200` using `@tanstack/react-virtual` (`estimateSize: () => rowHeight`, `overscan: 8`).
  - Sorting (`DataTable.tsx:326-338, 460-491`): `@tanstack/react-table` `getSortedRowModel()`.
- **Extensions needed in `DataTable.tsx`:**
  1. `density?: 'comfortable' | 'compact'` (default `'comfortable'`; `'compact'` reduces cell `paddingBlock` from `9px` to `4px` and uses `rowHeight` `34` vs `44`).
  2. `enableRowSelection?: boolean`, `rowSelection?: Record<string, boolean>`, `onRowSelectionChange?: (next: Record<string, boolean>) => void` — injects a leading checkbox column (`aria-label="Select all rows"` / `"Select row <id>"`) with `onClick={(e) => e.stopPropagation()}` so clicking a checkbox does not trigger `onRowActivate`.
  3. Controlled `columnVisibility?: VisibilityState` + `onColumnVisibilityChange?: (next: VisibilityState) => void` so `HostInventoryView` can persist/restore saved views.
  4. `toolbarExtras?: ReactNode` rendered inside `styles.toolbar` next to the `"Columns"` button (so density toggle, saved views, and CSV export sit cleanly in one toolbar).
- **Existing in `StatusPill.tsx` (`ui/packages/design-system/src/primitives/StatusPill.tsx:4-34`):**
  - Currently renders a colored dot + label text. Add optional `icon?: IconName` prop so `StatusPill` renders `<Icon name={icon} size={12} />` + text (`U5-02`: icon + text, never color-only).

### 3. `mfe-hosts` & Routing (`U5-01`..`U5-10`)

- **Current `HostInventoryView.tsx`:**
  - `generateDemoHosts(10_000)` (`HostInventoryView.tsx:41-61`) — extend with deterministic `hostname`, `ip_address`, `host_type`, `os`, `cpu_pct`, `memory_pct`, `disk_pct`, `agent_version`, `tags`, `group`, `owner`, `open_problems` so demo mode exercises all columns, filters, and grouping.
  - `kpis` (`HostInventoryView.tsx:151-178`) — in live unfiltered mode, reads `useFleetSummary()` (`summarySlice.ts`). Rename KPI labels to `Total`, `Healthy`, `Warning`, `Not reporting` (`U5-01`) and add `"Add server"` primary CTA in `PageHeader` (`#/integrations?wizard=add-server`).
  - Row click (`HostInventoryView.tsx:387`): `onRowActivate={(host) => setSelectedHost(host)}` opens the native `<Drawer>` (`<dialog>`). **Keep this Drawer behavior** and add a `"View full page"` button inside the Drawer (plus `"View"` in row actions) that navigates to `#/servers/${host.host_id}`, so `HostInventoryView.test.tsx:47-73` continues to pass without breaking!
- **Routing (`AppRouter.tsx` & `uiShellSlice.ts`):**
  - `AppRouter.tsx:94-101` has `/servers`. Add `<Route path="/servers/:hostId" element={<Suspense fallback={<ViewSkeleton />}><HostDetailView /></Suspense>} />`.
  - `uiShellSlice.ts:461-464` (`navigateToHost`) sets `selectedHostId` and `route`. Keep it working for `Metrics` and `Logs` drill-downs.
  - `HostDetailView.tsx` (in `ui/packages/mfe-hosts/src/HostDetailView.tsx`):
    - Reads `hostId` from `useParams()`.
    - Renders `PageHeader` with host name, `StatusPill`, not-reporting diagnostic banner (`U5-06`: `"No data for X min. Possible causes: agent stopped, network blocked, host down"` + troubleshooting link), quick actions (`Open Metrics`, `Open Logs`, `Mute / Maintenance`, `Update Agent`), and 7 tabs:
      - `Overview` (health summary, CPU/Mem/Disk mini-charts via ECharts or `n/a`, open problems, recent logs, recent changes, topology neighbors)
      - `Metrics` (host-scoped metrics preview + deep link to `#/metrics`)
      - `Logs` (host-scoped recent logs + deep link to `#/logs`)
      - `Processes/Services` (agent-reported services/processes if present in telemetry/attributes, or truthful empty state explaining how to enable)
      - `Connections` (topology neighbors + agent enrollment/connection state + Agent Management panel `U5-09`)
      - `Properties/Tags` (editable tags, group, owner, host type)
      - `History` (audit & change events for this host)

### 4. Impacted Tests

| Test File | What It Checks | Impact / Action Required |
|---|---|---|
| `ui/packages/mfe-hosts/src/HostInventoryView.test.tsx` | 10k demo virtualization (`aria-rowcount="10000"`), `Filter hosts` input, row click opens `<dialog>` Drawer with `Open Metrics` & `Open Logs`, demo->live fetch `/api/v1/hosts` | Preserve `<dialog>` Drawer on row click and `aria-label="Filter hosts"` so all 3 existing tests pass; add new unit tests for KPIs, columns, filters, grouping, bulk actions, maintenance modal, and `HostDetailView` |
| `e2e/truth.spec.ts:220-226` | Navigates to `Servers & Devices`, asserts `getByLabel('Total Hosts')` = `5`, `Online` = `3`, `Degraded / Offline` = `2`, `Ingestion Rate` = `125.0/s` | **Coupled:** Changing KPI labels to `Total`, `Healthy`, `Warning`, `Not reporting` (`U5-01`) requires updating `e2e/truth.spec.ts:223-226` to match the new KPI labels (and asserting `3` Healthy, `1` Warning, `1` Not reporting) |
| `e2e/tables.spec.ts:24-65` | Visits `/#/hosts` -> checks `datatable-skeleton-row`, `e2e-host-001`, `datatable-end`, `Retry` on 500, and `'No hosts matched the current filter.'` when `hosts: []` | Note: `HostInventoryView.tsx:343` renders `EmptyState` (`No servers or devices reporting yet`) when `hosts.length === 0`; keep `tables.spec.ts` passing (update `tables.spec.ts:64` if needed or ensure filter-empty vs fleet-empty works cleanly) |
| `e2e/navigation.spec.ts:5,22` | Checks `Servers & Devices` -> `/#/servers` and `/#/hosts` redirect | No breaking change; add `/#/servers/:hostId` coverage |

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Table sorting, column visibility, row selection | Custom array sort/selection state | `@tanstack/react-table` inside `DataTable.tsx` | Already integrated; handles `SortingState`, `VisibilityState`, `RowSelectionState` cleanly |
| 10,000-row DOM virtualization | Custom windowing math | `@tanstack/react-virtual` inside `DataTable.tsx` | Already tested in `HostInventoryView.test.tsx` |
| Relative time formatting | Ad-hoc date math | `Intl.RelativeTimeFormat` / shared helper with ISO `title` tooltip | Locale-safe and consistent with `FreshnessBadge` |
| Modal / Drawer | Custom `div` overlays | `Dialog` / `Drawer` in `@hummingbird/design-system` | Native `<dialog>` with focus trapping and Escape handling |
| RLS / Tenancy in Postgres | Manual `WHERE tenant_id =` only | `SELECT set_config('app.tenant_id', %s, true)` + `FORCE ROW LEVEL SECURITY` | Matches `PostgresConnectionsStore._run_tx` (`connections.py:365-373`) |

## Common Pitfalls

### Pitfall 1: Breaking `e2e/truth.spec.ts` on KPI Label Rename
**What goes wrong:** Changing KPI card labels from `Total Hosts` / `Online` / `Degraded / Offline` to `Total` / `Healthy` / `Warning` / `Not reporting` causes `e2e/truth.spec.ts:223-226` to fail.
**How to avoid:** Update `e2e/truth.spec.ts:223-226` in the same plan as `U5-01` and run the Playwright suite to verify.

### Pitfall 2: Breaking `HostInventoryView.test.tsx` by Replacing Drawer with Navigation
**What goes wrong:** Changing `onRowActivate` from opening the `<Drawer>` to immediately navigating to `#/servers/:hostId` breaks `HostInventoryView.test.tsx:47-73`.
**How to avoid:** Keep `onRowActivate` opening the quick-inspect `<Drawer>` (with `"View full details"` button to `#/servers/:hostId`), and also allow clicking the host name link or `"View"` row action to navigate directly to `#/servers/:hostId`.

### Pitfall 3: ClickHouse Query Failures Breaking `/api/v1/hosts` When Postgres or Metrics Are Empty
**What goes wrong:** Joining ClickHouse `metrics_samples` for CPU/Mem/Disk or querying Postgres `entities`/`maintenance_windows` could fail if a table has no rows or if ClickHouse/Postgres is queried without graceful fallback.
**How to avoid:** Keep enrichment queries isolated with safe defaults (`None` for missing metrics, `0` for open problems, `[]` for tags) so hosts still list even if metric gauges haven't arrived yet.

### Pitfall 4: Authz Test Enforcement (`__authz__ = True`)
**What goes wrong:** Adding a new FastAPI route without `require_role(...)` or `require_permission(...)` fails the repo's authz contract.
**How to avoid:** Every new route in `hosts.py` and `connections.py` MUST use `Depends(require_permission(...))` or `Depends(require_role(...))` from `app/rbac.py`.

## Open Questions (RESOLVED)

1. **Row click behavior (`Drawer` vs `#/servers/:hostId`):**
   - **Resolution:** Row click continues to open the quick-inspect `<Drawer>` (preserving `HostInventoryView.test.tsx:47-73`), while clicking the host name link, `"View"` row action, or `"View full details"` in the Drawer navigates to `#/servers/:hostId`.
2. **KPI strip parity with Home (`U5-01`):**
   - **Resolution:** Use `Total`, `Healthy` (`online`), `Warning` (`stale`), `Not reporting` (`offline`) plus `"Add server"` button (`#/integrations?wizard=add-server`). In live unfiltered mode, bind directly to `useFleetSummary()` (`summarySlice.ts`). Update `e2e/truth.spec.ts:223-226` to assert the new labels.
3. **Maintenance windows alert suppression (`U5-07`):**
   - **Resolution:** Store maintenance windows in Postgres (`maintenance_windows` table with `FORCE ROW LEVEL SECURITY`), expose CRUD in `/api/v1/hosts/maintenance`, display active mute badges on host rows and Host Detail, and audit all create/cancel actions.
4. **Truthful live metrics when CPU/Mem/Disk are not reported:**
   - **Resolution:** Query ClickHouse for latest `system.cpu.utilization`, `system.memory.utilization`, `system.filesystem.utilization` per `host_id` (15m window). Return `null` when absent; UI renders `n/a` with tooltip `"Not yet reported"`.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|---|---|---|---|---|
| Node.js / npm | `ui/` build, `vitest`, `playwright` | ✓ | Repo `ui/package.json` | — |
| Python `.venv` | `api/` `pytest`, `ruff` | ✓ | Python 3.11.9 | — |
| Podman Compose stack | Full-stack live E2E | Optional | `deploy/compose/compose.yml` | Unit tests (`vitest`, `pytest`) + mocked Playwright E2E |

## Validation Architecture

### Test Framework
| Property | Value |
|---|---|
| Frontend Unit | `vitest` (`^5.1.2`) in `ui/` |
| Frontend E2E | `@playwright/test` (`^1.65.2`) in `e2e/` |
| Backend Unit | `pytest` in `api/` |
| Quick run (UI) | `npm --prefix ui test -- --run packages/mfe-hosts/src/HostInventoryView.test.tsx` |
| Quick run (API) | `api\.venv\Scripts\python.exe -m pytest api/tests/test_hosts.py api/tests/test_connections.py -x` |
| Full suite (Windows) | `powershell -ExecutionPolicy Bypass -File scripts\test-all.ps1` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|---|---|---|---|---|
| U5-01..03, U5-05..10 | Inventory KPIs, columns, filters, grouping, row/bulk actions, maintenance, CSV, agent mgmt, empty state | unit (Vitest) | `npm --prefix ui test -- --run packages/mfe-hosts` | ✅ `HostInventoryView.test.tsx` (extend) |
| U5-04 | Host Detail view & tabs (`#/servers/:hostId`) | unit (Vitest) | `npm --prefix ui test -- --run packages/mfe-hosts` | ❌ Wave 0 (`HostDetailView.test.tsx`) |
| U5-02, U5-05 | `DataTable` density, row selection, controlled visibility | unit (Vitest) | `npm --prefix ui test -- --run packages/design-system` | ✅ extend `design-system` tests |
| U5-02..09 | Backend `/api/v1/hosts*` & `/api/v1/connections/agents/{id}/update` + RLS/RBAC | unit (pytest) | `api\.venv\Scripts\python.exe -m pytest api/tests/test_hosts.py -x` | ❌ Wave 0 (`api/tests/test_hosts.py`) |
| U5-01..10 | E2E truth parity, tables, navigation, dark/light screenshots | e2e (Playwright) | `npx --prefix ui playwright test e2e/truth.spec.ts e2e/tables.spec.ts e2e/navigation.spec.ts` | ✅ (update & extend) |

### Wave 0 Gaps
- [ ] `api/tests/test_hosts.py` — covers enriched host list, host detail, metadata/tags, bulk tags, maintenance windows, delete, RBAC & tenant isolation
- [ ] `ui/packages/mfe-hosts/src/HostDetailView.test.tsx` — covers `#/servers/:hostId` tabs, not-reporting diagnostics, agent management panel

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---|---|---|
| V4 Access Control | yes | `require_permission("hosts:read")`, `require_role("operator", "admin")` for tags/maintenance/delete, `require_role("admin")` for agent updates; Postgres `FORCE ROW LEVEL SECURITY` on `maintenance_windows` |
| V5 Input Validation | yes | Pydantic v2 models (`Field(min_length=..., max_length=...)`) on tags, maintenance windows, and agent update requests; parameterized SQL in ClickHouse & Postgres |
| V10 / Audit | yes | `AuditLogger.log` on all metadata, bulk-tag, maintenance window, host delete, and agent update mutations |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---|---|---|
| Cross-tenant host/maintenance access | Information Disclosure / Elevation | `tenant_id` in ClickHouse `WHERE` + `set_config('app.tenant_id', ...)` + `FORCE ROW LEVEL SECURITY` in Postgres |
| Unauthorized agent update trigger | Elevation of Privilege | `require_role("admin")` + `AuditLogger.log` + `[HUMAN REVIEW]` gate |
| CSV formula injection on export | Tampering | Prefix cells starting with `=`, `+`, `-`, `@` with `'` in CSV export |

## Sources

### Primary (HIGH confidence)
- `api/app/routers/hosts.py:1-46` — current host list endpoint
- `api/app/storage.py:85-152, 375-414` — ClickHouse `HostSummary` and `_compute_host_status`
- `api/app/routers/connections.py:792-820, 1610-1729` — agent enrollment & `list_enrolled_agents`
- `api/app/routers/overview.py:30-50` — fleet summary SQL parity
- `api/app/routers/alerts.py:431-555` — alert rules & incidents (no silences)
- `api/app/routers/topology.py:27-80` — topology & CMDB diff models
- `api/app/rbac.py:14-63` — RBAC roles and permissions
- `storage/postgres/migrations/00001_init_core.sql:60-117` & `00007_saas_connections.sql:43-62` — Postgres schema
- `ui/packages/design-system/src/primitives/DataTable.tsx:53-81, 278-496` — table capabilities
- `ui/packages/design-system/src/primitives/StatusPill.tsx:4-34` — status pill
- `ui/packages/mfe-hosts/src/HostInventoryView.tsx:41-459` — current Servers & Devices view
- `ui/packages/mfe-hosts/src/HostInventoryView.test.tsx:1-123` — unit tests
- `ui/packages/shell/src/router/AppRouter.tsx:94-101, 273` — routing
- `e2e/truth.spec.ts:220-226`, `e2e/tables.spec.ts:1-66`, `e2e/navigation.spec.ts:1-70` — E2E specs

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — verified in `ui/package.json` and `AGENTS.md`
- Architecture: HIGH — all backend/frontend files read directly with `path:line` citations
- Pitfalls: HIGH — verified against existing unit and E2E tests

**Research date:** 2026-12-06
**Valid until:** 2027-01-05 (30 days)
