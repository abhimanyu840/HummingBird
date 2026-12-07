# Phase 31 (U10): Service Map — Research

**Researched:** 2026-12-07
**Domain:** Interactive Service Map (Cytoscape 2D, optional Babylon 3D, FastAPI Topology/CMDB/Resolution/Metrics APIs, ServiceNow CMDB write-back)
**Confidence:** HIGH

---

## Summary

Phase 31 replaces the legacy "Service Topology" implementation in `ui/packages/mfe-topology` with a readable, truth-grounded **Service Map** (`U10-01`–`U10-10`). The existing codebase already has a Cytoscape 2D graph (`TopologyGraph.tsx`), a lazy-loaded Babylon.js 3D twin with WebGL 2D fallback (`BabylonTopologyTwin.tsx`), a CMDB diff tab (`CmdbDiffTab.tsx`), and backend endpoints in `api/app/routers/topology.py` and `api/app/routers/resolution.py`.

However, direct inspection reveals **critical field-contract mismatches** between the frontend and backend (`label` vs `name`, `severity` vs `max_severity`, `incident_count` vs `active_incident_count`), **readability defects (`F-30`)** (all node and edge labels rendered simultaneously on fixed `32x32` circles with no type icons, no importance sizing, no collision/zoom-threshold hiding, and no zoom/fit/filter/search controls), **missing `U10` capabilities** (no blast-radius/dependency BFS highlight, no problem-path overlay, no `"Possible duplicate"` badge from `entity_resolution_candidates`, no node mini-chart or `#/servers/:id` link, no 1,000+ node grouping by `environment`/`site`/`service`, no CSV/JSON export or audited `"Create CMDB record"` write-back on Inventory Check), and **stale copy** (`"Force-directed (COSE)"`, `"No service map connections yet"`).

**Primary recommendation:** Fix the `TopologyNode` API/UI contract alignment first, upgrade `TopologyGraph.tsx` with Cytoscape SVG/data-URI type icons, importance sizing, health coloring, zoom-aware label collision/hover reveal, and grouped compound nodes (`environment`/`site`/`service`), add backend endpoints for blast-radius/problem-path + duplicate candidate flags + opt-in audited ServiceNow CI creation (`[HUMAN REVIEW]`), and replace the inline inspector `<aside>` with `@hummingbird/design-system` `Drawer` + `Sparkline` mini-chart.

---

## 1. Current State Inventory

### 1.1 Frontend (`ui/packages/mfe-topology/`)

| File | Current State | Key Citations |
|------|---------------|---------------|
| `package.json` | `@hummingbird/mfe-topology` depends on `cytoscape@^3.35.0`, `@hummingbird/design-system`, `@hummingbird/shell`, `@reduxjs/toolkit@^2.16.0`, `@stylexjs/stylex@^0.19.2`, `react@^19.3.1` | `ui/packages/mfe-topology/package.json:1-17` |
| `topologyApi.ts` | Defines `TopologyNode` (`id`, `label`, `entity_type`, `external_id`, `severity`, `incident_count`, `attributes`), `TopologyEdge`, `CmdbDiffData`; fetches `GET /api/v1/topology`, `GET /api/v1/topology/cmdb-diff`, `POST /api/v1/connectors/servicenow/sync` | `ui/packages/mfe-topology/src/topologyApi.ts:5-114` |
| `topologySlice.ts` | Redux slice `topology` (`activeTab: 'map' \| 'cmdb-diff'`, `layoutName: 'cose' \| 'breadthfirst'`, `selectedNodeId`, `selectedEdgeId`); no search, filter, grouping, blast-radius, or problem-path state | `ui/packages/mfe-topology/src/topologySlice.ts:5-92` |
| `TopologyGraph.tsx` | Cytoscape 2D canvas; fixed `32x32` nodes (`lines 39-40`), unconditionally renders `label: 'data(label)'` on all nodes (`lines 44-48`) and edges (`lines 88-92`), colors by `severity` (`lines 50-66`), no type icons, no zoom/fit controls, no hover label reveal | `ui/packages/mfe-topology/src/TopologyGraph.tsx:19-189` |
| `TopologyView.tsx` | `PageHeader` (`lines 241-247`), 2D/3D toggle defaulting to `'2d'` (`line 165`), `<Select>` with `"Auto layout"` / `"Hierarchy layout"` (`lines 311-318`), `EmptyState` (`lines 343-372`), inline `<aside>` inspector (`lines 405-497`) with `"View Host Metrics"` (`#/metrics`) instead of `#/servers/:id`, `TechnicalDetails` still mentions `"Force-directed (COSE)"` (`line 506`) | `ui/packages/mfe-topology/src/TopologyView.tsx:46-511` |
| `CmdbDiffTab.tsx` | Two `DataTable`s (`monitored_missing_from_cmdb`, `cmdb_unmonitored`) + summary `Badge`s; has `"View Host Metrics"` button (`lines 49-51`); no export button, no `"Create CMDB record"` write-back | `ui/packages/mfe-topology/src/CmdbDiffTab.tsx:19-144` |
| `BabylonTopologyTwin.tsx` | Lazy-loaded Babylon.js 3D twin (`TopologyView.tsx:42-44`), WebGL check (`lines 34-47`), `prefers-reduced-motion: reduce` check (`lines 250-259`), 2D `<canvas>` + accessible button list fallback (`lines 359-409`) | `ui/packages/mfe-topology/src/BabylonTopologyTwin.tsx:30-419` |
| `TopologyView.test.tsx` | 5 Vitest unit tests (skeleton/auth/destroy, XSS-safe inspector + `navigateToHost`, Inventory check tab, 2D default, 3D fallback + shared selection) | `ui/packages/mfe-topology/src/TopologyView.test.tsx:109-328` |

### 1.2 Backend (`api/`, `connectors/`, `storage/postgres/migrations/`)

| Component | Current State | Key Citations |
|-----------|---------------|---------------|
| `GET /api/v1/topology` | Queries `entities` (`LIMIT 500`, max `2000`), `entity_relationships` (`LIMIT limit*4`), and open `incidents` + `incident_alerts`. Returns `TopologyNode` (`id`, `entity_type`, `external_id`, `name`, `attributes`, `last_seen_at`, `active_incident_count`, `max_severity`), `TopologyEdge`, `CorrelatedIncidentSummary`. Requires `topology:read`. | `api/app/routers/topology.py:27-65, 148-248, 301-307` |
| `GET /api/v1/topology/cmdb-diff` | Queries `entities` where `entity_type IN ('host', 'cmdb_ci')` (`LIMIT 2000`); splits `host` by presence of `attributes->>'cmdb_sys_id'` and lists `cmdb_ci` as `cmdb_unmonitored`. Requires `topology:read`. | `api/app/routers/topology.py:67-81, 250-295, 310-315` |
| `POST /api/v1/connectors/servicenow/sync` & `/webhook` | SSRF-validated (`validate_webhook_url`), runs `sync_servicenow_cmdb` / `ingest_servicenow_webhook` inside RLS tx. Requires `connectors:sync`. | `api/app/routers/topology.py:318-374` |
| `api/app/routers/resolution.py` | `GET /api/v1/resolution/candidates`, `POST /api/v1/resolution/merge`, `POST /api/v1/resolution/{link_id}/split` (both mutations audited via `AuditLogger`). Uses `require_role` (`lines 212, 229, 263`). | `api/app/routers/resolution.py:215-288` |
| `api/app/routers/rca.py` | `GET/POST /api/v1/incidents/{incident_id}/rca` returns `root_cause_entity_id`, `candidates`, `evidence_items`. | `api/app/routers/rca.py:228-269` |
| `api/app/routers/metrics.py` | `GET /api/v1/metrics/query?metric_name=...&host_id=...&window=15m` (`require_permission("metrics:read")`) returns `points` for mini-chart. | `api/app/routers/metrics.py:36-55` |
| `connectors/servicenow/client.py` | Read-only `ServiceNowClient` (`fetch_table_incremental`, `fetch_cis`, `fetch_relationships`) with SSRF guard and 429/5xx retry. **No write/POST method exists yet.** | `connectors/servicenow/client.py:122-297` |
| `connectors/resolution/service.py` | `EntityResolutionService` populates `entity_resolution_candidates` (`status = 'pending' \| 'merged' \| 'rejected'`) and `entity_merge_links`. | `connectors/resolution/service.py:23-60` |
| Postgres schema | `entities`, `entity_relationships` (`00001_init_core.sql:72-93`); `incident_alerts`, `connector_watermarks` (`00004_topology_correlation.sql:2-65`); `entity_source_records`, `entity_merge_links`, `entity_resolution_candidates` (`00005_rca_resolution_enterprise.sql:18-69`); `connector_configs` (`00007_saas_connections.sql:22-41`). All enforce `FORCE ROW LEVEL SECURITY` via `app.tenant_id`. | `storage/postgres/migrations/00001_init_core.sql:72-93`, `00005:33-68`, `00007:22-41` |
| `api/tests/test_topology.py` | Tests evaluator clustering, `GET /api/v1/topology`, `GET /api/v1/topology/cmdb-diff`, and ServiceNow sync SSRF + webhook ingest. | `api/tests/test_topology.py:38-375` |

### 1.3 RBAC & Audit

- `api/app/rbac.py:14-64`:
  - `viewer`: has `topology:read`, `metrics:read`, `hosts:read`, `incidents:read`, `rca:read`, `resolution:read`.
  - `operator`: adds `connectors:sync`, `resolution:write`, `incidents:write`.
  - `admin`: has all permissions.
- `api/app/audit.py:120-147`: `PostgresAuditLogger.log(tenant_id, actor_id, action, resource_type, resource_id, metadata)` writes to append-only `audit_logs` (`00005_rca_resolution_enterprise.sql:88-103`).

### 1.4 Navigation, Design System & i18n

- `ui/packages/shell/src/router/AppRouter.tsx:115-129, 195-203, 303`:
  - `/service-map` → `<TopologyView />` (legacy `/topology` redirects to `/service-map`).
  - `/servers/:hostId` → `<HostDetailView />`.
  - `/integrations` → `<ConnectionsHubView />` (gated by `RoleGuard allowedRoles={['operator', 'admin']}`).
- `ui/packages/shell/src/i18n/en.json:15, 40-43, 123-124, 559-565`:
  - `nav.serviceMap`: `"Service Map"`
  - `common.inventoryCheck`: `"Inventory check"`, `common.possibleDuplicateServers`: `"Possible duplicate servers"`
  - `emptyStates.topology.title`: `"No service map connections yet"` (must be updated to `"No relationships discovered yet"` per `U10-10`).
- `ui/packages/design-system/src/index.ts:1-73`: Exports `PageHeader`, `TechnicalDetails`, `EmptyState`, `ErrorPanel`, `FreshnessBadge`, `DataTable`, `Drawer`, `Modal`, `StatusPill`, `Sparkline`, `Badge`, `Button`, `Input`, `Select`, `Dropdown`.
- Home 3D removal verified: `ui/packages/mfe-overview/src/HomeSections.test.tsx:331-354` confirms `BabylonFleetTwin` / 3D Twin is already removed from Home (Phase 25).

### 1.5 E2E (`e2e/`)

- `e2e/navigation.spec.ts:6, 23`: Verifies sidebar `"Service Map"` → `#/service-map` and legacy `/#/topology` → `#/service-map`.
- `e2e/a11y.spec.ts:8`: Audits `/#/topology` (redirects to `#/service-map`).
- `e2e/truth.spec.ts`: Covers Home, Servers & Devices, Problems, Alert Rules; does not yet assert Service Map.

---

## 2. Gap Analysis Mapped 1-to-1 to `U10-01`..`U10-10`

| Req ID | Requirement Summary | Current Gap |
|--------|---------------------|-------------|
| **U10-01** | Readable graph (`F-30`): no overlapping labels, type icons (`server`, `database`, `service`, `switch`, `container`), size by importance, color by health (`healthy`/`warning`/`critical`/`unknown`), edge labels hidden by default and shown on hover/selection | `TopologyGraph.tsx:39-92` renders fixed `32x32` circles, shows all node & edge labels at all zoom levels, has no type icons, no importance sizing, and maps backend `name`/`max_severity`/`active_incident_count` inconsistently (`topologyApi.ts:5-13` vs `topology.py:27-36`). |
| **U10-02** | Legend & controls: legend; zoom, fit, search node, filter by type/health/environment/tag; plain layout names (`"Tree"`, `"Layers"`, `"Spread"`) instead of `"Force (COSE)"` | Missing legend, zoom/fit buttons, search input, type/health/environment/tag filters. `TopologyView.tsx:316-317` uses `"Auto layout"`/`"Hierarchy layout"` and `TechnicalDetails` (`line 506`) says `"Force-directed (COSE)"`. |
| **U10-03** | Node detail drawer: name, type, health, open problems, key metrics mini-chart, owner, tags, dependencies (upstream/downstream), `"Open server page"` (`#/servers/:id`), `"Show blast radius"` | `TopologyView.tsx:405-463` uses a raw `<aside>` (not `Drawer`), shows raw `ID`/`External ID`, lacks mini-chart, owner/tags, upstream/downstream list, `#/servers/:id` link (links to `#/metrics`), and `"Show blast radius"` button. |
| **U10-04** | Blast radius & path highlight: select node → highlight everything that depends on it and everything it depends on; show affected business services | No 2D blast-radius traversal or dimming of unrelated nodes/edges; no affected business services summary. (Only 1-hop neighbor highlight exists in 3D fallback `BabylonTopologyTwin.tsx:127-140`.) |
| **U10-05** | Problem overlay: problems highlighted on map; `"Show path from cause to impact"` | `topology.incidents` is fetched (`TopologyView.tsx:243`) but never overlaid on `TopologyGraph.tsx` nodes/edges, and there is no `"Show path from cause to impact"` action. |
| **U10-06** | Hide fixtures & IDs (`F-11`): real names only; unresolved duplicates shown with `"Possible duplicate"` badge instead of raw candidate IDs | `TopologyView.tsx:427-436` displays raw `ID` and `External ID` prominently in the inspector; `GET /api/v1/topology` does not surface pending duplicate flags from `entity_resolution_candidates`, so no `"Possible duplicate"` badge is shown. |
| **U10-07** | Inventory check tab: `"Servers monitored but missing from your CMDB"` and `"CMDB items not seen in monitoring"`, with export and `"Create CMDB record"` (opt-in write-back, audited + RBAC `[HUMAN REVIEW]`) | `CmdbDiffTab.tsx:112, 129` uses old headings (`"Monitored hosts missing from CMDB"`, `"CMDB CIs unmonitored"`), lacks CSV/JSON export, and has no `"Create CMDB record"` write-back endpoint or UI modal. |
| **U10-08** | Grouped view: collapse by `environment`/`site`/`service` to stay readable at 1,000+ items; progressive expansion | No grouping/clustering support; `GET /api/v1/topology` defaults to `limit=500` and renders all nodes flat. |
| **U10-09** | 3D view: optional, lazy, off by default, 2D fallback, reduced-motion, removed from Home | Already lazy, off by default (`TopologyView.tsx:42-44, 165`), has WebGL fallback and `prefers-reduced-motion` (`BabylonTopologyTwin.tsx:250-259, 359-409`), and removed from Home (`HomeSections.test.tsx:331-354`). Needs verification that reduced-motion also applies to 2D layout animations (`animate: false`). |
| **U10-10** | Empty state: `"No relationships discovered yet"` with how discovery works and `"Connect your CMDB"` action | `en.json:560` says `"No service map connections yet"`; `TopologyView.tsx:356` has `"Connect your CMDB"` hardcoded (not i18n) and links to `#/integrations`. |

---

## 3. Architecture & Contract Decisions

### 3.1 API-to-UI Contract Alignment (`topology.py` ↔ `topologyApi.ts`)
- Backend `TopologyNode` (`api/app/routers/topology.py:27-36`) returns `name`, `active_incident_count`, `max_severity`. Frontend `topologyApi.ts:5-13` expects `label`, `severity`, `incident_count`.
- **Decision:** Normalize in `topologyApi.ts` (`fetchTopology`) so `TopologyNode` uses `name` (falling back to `node.label ?? node.name ?? node.external_id ?? node.id`), `health: 'healthy' | 'warning' | 'critical' | 'unknown'` derived from `max_severity ?? severity` (`'ok' | 'info' -> 'healthy'`, `'warning' -> 'warning'`, `'critical' -> 'critical'`, else `'unknown'` or `'healthy'` when `active_incident_count === 0` and host is online), and `incident_count: node.active_incident_count ?? node.incident_count ?? 0`.
- Extend backend `TopologyNode` (`api/app/routers/topology.py:27-36`) with:
  - `possible_duplicate: bool = False` (computed from `entity_resolution_candidates WHERE status = 'pending'` in `get_topology`)
  - `duplicate_count: int = 0`
  - `environment: str | None = None` / `site: str | None = None` / `service: str | None = None` / `owner: str | None = None` / `tags: dict[str, str] = Field(default_factory=dict)` (extracted from `attributes` JSONB cleanly on backend or normalized in UI).

### 3.2 2D Graph Readability (`U10-01`, `U10-02`, `F-30`)
- **Type Icons:** Generate deterministic offline SVG data-URI icons (zero external assets) per `entity_type` (`server`/`host`, `database`/`db`, `service`/`api`, `switch`/`network`/`gateway`, `container`/`pod`) and bind via Cytoscape `background-image` + `background-fit: contain`.
- **Size by Importance:** Compute node size (`28px`–`48px`) from degree (`inDegree + outDegree`) + `active_incident_count` + tier (`service`/`database` slightly larger than leaf `container`).
- **Color by Health:**
  - `healthy`: `#10b981` (dark) / `#059669` (light)
  - `warning`: `#f59e0b` (dark) / `#d97706` (light)
  - `critical`: `#ef4444` (dark) / `#dc2626` (light)
  - `unknown`: `#64748b` (dark) / `#94a3b8` (light)
- **Label Collision & Edge Labels:**
  - Node labels: hidden below zoom threshold (`zoom < 0.65`) unless node is `:selected`, hovered, or in active blast-radius / problem path; when visible, use `'text-max-width': '96px'`, `'text-wrap': 'ellipsis'`, `'text-background-color'`, `'text-background-opacity': 0.85` for readability.
  - Edge labels: `label: ''` by default (`U10-01`); show `data(label)` only on `edge:selected` or `edge.hovered` class.
- **Plain Layout Names (`U10-02`):**
  - Map UI options to Cytoscape layouts:
    - `"Tree"` → `breadthfirst` (`directed: true, spacingFactor: 1.35`)
    - `"Layers"` → `concentric` (or `breadthfirst` grid-tiered)
    - `"Spread"` → `cose` (`animate: false`, `nodeRepulsion: 8000`, `idealEdgeLength: 100`)
  - Default to `"Spread"` (`cose`) or `"Tree"` (`breadthfirst`) and remove `"Force-directed (COSE)"` from `TechnicalDetails` (replace with plain engine note or keep technical details behind `TechnicalDetails` without jargon in primary controls).

### 3.3 Node Detail Drawer, Mini-Chart & `#/servers/:id` (`U10-03`, `U10-06`)
- Replace `<aside>` in `TopologyView.tsx:406` with `@hummingbird/design-system` `Drawer` (`blocking={false}` or `side="right"`).
- Display:
  - Name (`node.name`), type badge (`node.entity_type`), `StatusPill` for health (`healthy`/`warning`/`critical`/`unknown`), and `"Possible duplicate"` `Badge` (`tone="warn"`) if `node.possible_duplicate` is true (`U10-06` — **never** show raw `entity_resolution_candidates.id` or `node.id` in primary view; put internal IDs inside `TechnicalDetails` if needed).
  - Open problems list (filtered from `topology.incidents` where `root_cause_entity_id === node.id` or `host_id === node.external_id`), linking to `#/problems/:id`.
  - Key metrics mini-chart: fetch `GET /api/v1/metrics/query?metric_name=system.cpu.utilization&host_id=<external_id>&window=15m` (for `host`/`server` nodes) and render `Sparkline` from `@hummingbird/design-system` (with graceful `"No recent metrics"` state if empty).
  - Owner & tags (`attributes.owner`, `attributes.environment`, `attributes.site`, `attributes.tags`).
  - Upstream dependencies (incoming edges: `edge.target === node.id`) and Downstream dependencies (outgoing edges: `edge.source === node.id`), clickable to select that neighbor.
  - Actions: `"Open server page"` → `window.location.hash = '#/servers/' + encodeURIComponent(node.external_id || node.name)` (for host/server entities) and `"Show blast radius"` toggle button.

### 3.4 Blast Radius & Problem Path Overlay (`U10-04`, `U10-05`)
- **Backend + Frontend Graph Traversal:**
  - Add `GET /api/v1/topology/blast-radius?entity_id=<uuid>` (or compute client-side over loaded graph + backend endpoint for server-side 10,000-node completeness):
    - Bidirectional BFS from `entity_id`: **upstream** (`target -> source`, what it depends on) and **downstream** (`source -> target`, what depends on it).
    - Returns `{ root_entity_id, upstream_ids, downstream_ids, affected_services: [{ id, name, entity_type }] }`.
  - In `TopologyGraph.tsx`, when blast-radius mode is active for `selectedNodeId`, add Cytoscape class `.dimmed` (`opacity: 0.18`) to all non-participating nodes/edges and `.blast-upstream` / `.blast-downstream` highlight styles to participating nodes/edges. Show affected business services banner/list in the drawer or map overlay.
- **Problem Overlay & Cause-to-Impact Path (`U10-05`):**
  - Overlay problem badges/pulses on nodes with `active_incident_count > 0` or matching open `incidents`.
  - Add `"Show path from cause to impact"` control (when an incident is selected or from the problem overlay bar): traces shortest directed path(s) from `incident.root_cause_entity_id` to impacted downstream services/hosts and highlights the path edges/nodes.

### 3.5 Inventory Check Tab & Opt-In Audited CMDB Write-Back (`U10-07`) `[HUMAN REVIEW]`
- Rename tab sections in `CmdbDiffTab.tsx` to:
  - `"Servers monitored but missing from your CMDB"`
  - `"CMDB items not seen in monitoring"`
- Add **Export CSV / JSON** button (client-side Blob download, matching `Problems` / `Hosts` export pattern, zero external calls).
- Add **"Create CMDB record"** action on rows in `"Servers monitored but missing from your CMDB"` (visible only to `operator` / `admin` roles):
  - **Confirmation Modal (`Modal`):** Explicit opt-in preview showing CI `name`, `sys_class_name` (e.g., `cmdb_ci_linux_server`), `fqdn`, `ip_address`, and target ServiceNow connector.
  - **Backend Endpoint:** `POST /api/v1/topology/cmdb-diff/create-record` (`require_permission("connectors:sync")`):
    - Validates `entity_id` belongs to `auth.tenant_id` (RLS).
    - Looks up active `servicenow` entry in `connector_configs` (`00007_saas_connections.sql:22-41`) or accepts explicit validated `connector_id` / `instance_url` with `validate_webhook_url(..., allow_private=...)` SSRF check.
    - Adds `create_ci(payload)` (`POST /api/now/table/cmdb_ci`) to `connectors/servicenow/client.py` (with SSRF guard, timeout, retry).
    - Updates `entities.attributes` with `cmdb_sys_id` in the same RLS transaction so the server moves from missing-from-CMDB to matched.
    - Records immutable audit entry via `PostgresAuditLogger.log(auth.tenant_id, auth.actor_id, "cmdb.create_record", "entity", entity_id, {"cmdb_sys_id": ..., "ci_class": ...})`.
  - **Demo / Unconfigured Connector Handling:** If no ServiceNow connector is configured for the tenant, return `422` / `400` with actionable message linking to `#/integrations` (never fake a write-back in live mode).

### 3.6 Grouped View for 1,000+ Items (`U10-08`)
- Add `"Group by"` control (`None` | `Environment` | `Site` | `Service`) in the toolbar.
- When `nodes.length > 200` (or user selects a grouping), group nodes into collapsible Cytoscape compound/aggregate group nodes (e.g., `group:env:prod`) showing aggregate count + worst health color (`critical > warning > healthy > unknown`) and aggregated inter-group edges.
- Clicking a group node progressively expands that group (`expandedGroupIds` in `topologySlice.ts`) to reveal its member nodes without rendering all 1,000+ nodes at once.
- Also allow `GET /api/v1/topology?limit=2000` when needed.

### 3.7 Empty State (`U10-10`)
- Update `ui/packages/shell/src/i18n/en.json:560-562`:
  - `title`: `"No relationships discovered yet"`
  - `description`: explain how discovery works (agents, remote collectors, and CMDB connectors automatically map dependencies as telemetry arrives)
  - `primaryAction`: `"Connect your CMDB"` → navigates to `#/integrations`.

---

## 4. Open Questions (RESOLVED)

1. **Where does `"Connect your CMDB"` navigate?**
   - **Resolved:** `#/integrations` (`AppRouter.tsx:195-203` renders `ConnectionsHubView`, which manages `servicenow` and other connectors; `/connections` redirects to `/integrations` at `line 306`).
2. **Which route does `"Open server page"` use?**
   - **Resolved:** `#/servers/:hostId` (`AppRouter.tsx:115-121`), using `encodeURIComponent(node.external_id || node.name)`.
3. **How are ServiceNow credentials/URLs resolved for `"Create CMDB record"` write-back?**
   - **Resolved:** `connector_configs` table (`00007_saas_connections.sql:22-41`) stores `kind = 'servicenow'`, `base_url`, `secret_ref`, `allow_private` per `tenant_id`. The write-back endpoint should read the tenant's enabled `servicenow` `connector_configs` row (with `validate_webhook_url` SSRF check) and return `422` with `"No ServiceNow CMDB connector configured"` if none exists. `[HUMAN REVIEW]` required for SSRF + Vault `secret_ref` + `PostgresAuditLogger` + `require_permission("connectors:sync")`.
4. **How is `"Possible duplicate"` surfaced without exposing raw IDs (`U10-06`, `F-11`)?**
   - **Resolved:** `PostgresTopologyStore.get_topology` queries `entity_resolution_candidates WHERE status = 'pending'` and sets `possible_duplicate: true` on matching `TopologyNode`s. The UI displays a `"Possible duplicate"` `Badge` (`tone="warn"`) and a link/note to review duplicates, omitting raw `entity_resolution_candidates.id` UUIDs from the UI.
5. **What test/lint/build commands verify Phase 31?**
   - **Resolved:**
     - Backend: `api\.venv\Scripts\python.exe -m pytest api\tests\test_topology.py -q` and `api\.venv\Scripts\ruff.exe check api connectors`
     - Frontend: `npm --prefix ui run lint`, `npm --prefix ui test -- packages/mfe-topology/src/TopologyView.test.tsx`, `npm --prefix ui run build`
     - E2E: Playwright specs in `e2e/` (`$env:NODE_PATH=(Resolve-Path ui\node_modules).Path`) covering `U10-01`..`U10-10` with dark/light screenshots.
