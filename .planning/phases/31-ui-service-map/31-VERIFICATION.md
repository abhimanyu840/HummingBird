---
phase: 31-ui-service-map
verified: 2026-12-07T13:58:15Z
status: passed
score: 10/10 must-haves verified
covered_files:
  - .planning/phases/31-ui-service-map/31-01-PLAN.md
  - .planning/phases/31-ui-service-map/31-01-SUMMARY.md
  - .planning/phases/31-ui-service-map/31-02-PLAN.md
  - .planning/phases/31-ui-service-map/31-02-SUMMARY.md
  - .planning/phases/31-ui-service-map/31-03-PLAN.md
  - .planning/phases/31-ui-service-map/31-03-SUMMARY.md
  - .planning/phases/31-ui-service-map/31-04-PLAN.md
  - .planning/phases/31-ui-service-map/31-04-SUMMARY.md
  - .planning/phases/31-ui-service-map/31-05-PLAN.md
  - .planning/phases/31-ui-service-map/31-05-SUMMARY.md
  - .planning/phases/31-ui-service-map/31-06-PLAN.md
  - .planning/phases/31-ui-service-map/31-06-SUMMARY.md
  - .planning/phases/31-ui-service-map/31-07-PLAN.md
  - .planning/phases/31-ui-service-map/31-07-SUMMARY.md
  - api/app/routers/topology.py
  - api/tests/test_topology.py
  - connectors/servicenow/client.py
  - e2e/service-map-u10.spec.ts
  - ui/packages/mfe-topology/src/CmdbDiffTab.tsx
  - ui/packages/mfe-topology/src/TopologyDrawer.tsx
  - ui/packages/mfe-topology/src/TopologyGraph.tsx
  - ui/packages/mfe-topology/src/TopologyView.test.tsx
  - ui/packages/mfe-topology/src/TopologyView.tsx
  - ui/packages/mfe-topology/src/topology.stylex.ts
  - ui/packages/mfe-topology/src/topologyApi.ts
  - ui/packages/mfe-topology/src/topologyGraphUtils.ts
  - ui/packages/mfe-topology/src/topologyIcons.ts
  - ui/packages/mfe-topology/src/topologySlice.ts
  - ui/packages/shell/src/i18n/en.json
covered_digest: "v4:sha256:7d2dbba657d78da905f60f612a2a15f1823f79655b849911db09f0d5e53b7a74"
behavior_unverified: 0
overrides_applied: 0
human_review_items:
  - item: "ServiceNowClient.create_ci outbound write-back"
    location: "connectors/servicenow/client.py:253-270"
    details: "Validates table name against ^[a-z0-9_]{1,64}$ (_TABLE_NAME_RE at :20) and reuses _request_with_retry (:184-235) with SSRF-validated base_url."
  - item: "connectors:sync RBAC on CMDB write-back"
    location: "api/app/routers/topology.py:577-583"
    details: "POST /api/v1/topology/cmdb-diff/create-record requires require_permission('connectors:sync'); viewer role rejected (403)."
  - item: "Postgres FORCE ROW LEVEL SECURITY / tenant isolation"
    location: "api/app/routers/topology.py:207-228, 408-475, 586-694"
    details: "PostgresTopologyStore._run_tx_sync and run_async_in_tx execute SELECT set_config('app.tenant_id', %s, true) before querying entities, entity_relationships, incidents, entity_resolution_candidates, and connector_configs."
  - item: "validate_webhook_url SSRF protection"
    location: "api/app/routers/topology.py:516, 637; connectors/servicenow/client.py:50-66, 136-139"
    details: "Both ServiceNow sync and CMDB write-back validate instance/connector URLs via validate_webhook_url(..., allow_private=...) and raise 422 on SSRF failure."
  - item: "env:HUMMINGBIRD_* secret_ref pointer resolution"
    location: "api/app/routers/topology.py:568-572, 661"
    details: "_resolve_servicenow_bearer_token resolves only env:HUMMINGBIRD_* environment pointers without logging or echoing secrets."
  - item: "PostgresAuditLogger immutable audit entry"
    location: "api/app/routers/topology.py:696-712"
    details: "Logs cmdb.create_record on entity with cmdb_sys_id, ci_class, and connector_name."
  - item: "Opt-in Create CMDB record modal in UI"
    location: "ui/packages/mfe-topology/src/CmdbDiffTab.tsx:144-175, 273-281; TopologyView.tsx:518"
    details: "Button is hidden unless canWriteCmdb (operator/admin), opens explicit confirmation Modal with CI class selector, disables confirm in demo mode, and links unconfigured connector errors to #/integrations."
---

# Phase 31 (U10): Service Map Verification Report

**Phase Goal:** Replace the old "Service Topology" page with a readable, interactive, truth-grounded **Service Map** (`ui/packages/mfe-topology`) backed by real topology/CMDB/problem/metrics APIs covering `U10-01`..`U10-10`.
**Verified:** 2026-12-07T13:58:15Z
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths / Requirements Coverage (`U10-01`..`U10-10`)

| # | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| 1 | `U10-01`: Readable graph — no overlapping labels, type icons (`server`, `database`, `service`, `switch`, `container`), size by importance, color by health, edge labels hidden by default and shown on hover/selection | ✓ VERIFIED | `ui/packages/mfe-topology/src/topologyIcons.ts:7-89` generates cached offline SVG data URIs for all 5 categories; `topologyGraphUtils.ts:61-70` (`computeNodeImportanceSize`); `TopologyGraph.tsx:70-127, 184-205, 232-240, 338-342` sets health colors, `zoom-compact` label hiding, `edge { label: '' }` by default, and `edge:selected, edge.hovered { label: 'data(label)' }`. |
| 2 | `U10-02`: Legend, zoom, fit, search, filters (type/health/environment/tag), plain layout names (`"Tree"`, `"Layers"`, `"Spread"`) | ✓ VERIFIED | `TopologyGraph.tsx:514-637` renders zoom `-`/`+`/`Fit` toolbar and health+entity-type legend; `TopologyView.tsx:593-695` renders `Spread` (`cose`), `Tree` (`breadthfirst`), `Layers` (`concentric`), search input, type/health/environment/tag filters, and clear filters button. |
| 3 | `U10-03`: Node detail drawer with name, type, health, open problems, 15m CPU mini-chart, owner, tags, upstream/downstream dependencies, `"Open server page"` (`#/servers/:id`), `"Show blast radius"` | ✓ VERIFIED | `TopologyDrawer.tsx:259-606` uses `@hummingbird/design-system` `Drawer` (`blocking={false}`), `StatusPill`, `Sparkline` (`fetchNodeCpuSparkline` at `topologyApi.ts:281-300`), owner/environment/site/tags, upstream/downstream dependency buttons, `#/servers/${encodeURIComponent(serverTarget)}` at `:420`, and `Show blast radius` toggle at `:425-432`. |
| 4 | `U10-04`: Blast radius & path highlight — highlight upstream/downstream dependencies and show affected business services | ✓ VERIFIED | `api/app/routers/topology.py:184-198, 408-475, 500-506` provides `GET /api/v1/topology/blast-radius` bidirectional BFS; `TopologyGraph.tsx:403-480` applies `blast-root`, `blast-upstream`, `blast-downstream`, `blast-edge`, and `dimmed`; `TopologyDrawer.tsx:571-593` lists `Affected business services`. |
| 5 | `U10-05`: Problem overlay — problems highlighted on map and `"Show path from cause to impact"` | ✓ VERIFIED | `TopologyView.tsx:699-744` renders the Problem overlay bar with incident selector and `"Show path from cause to impact"` toggle; `topologyGraphUtils.ts:135-190` (`computeCauseToImpactPath`) + `TopologyGraph.tsx:420-479` highlight `problem-node` and `problem-path`. |
| 6 | `U10-06`: Hide fixtures and IDs — real names only; unresolved duplicates shown with `"Possible duplicate"` badge instead of raw candidate IDs | ✓ VERIFIED | `api/app/routers/topology.py:271-287, 329-330` aggregates `entity_resolution_candidates WHERE status = 'pending'` into `possible_duplicate` and `duplicate_count` without exposing candidate UUIDs; `TopologyDrawer.tsx:451-453` renders `<Badge tone="warn">Possible duplicate</Badge>`. |
| 7 | `U10-07`: Inventory check tab — `"Servers monitored but missing from your CMDB"` and `"CMDB items not seen in monitoring"`, CSV/JSON export, opt-in `"Create CMDB record"` modal | ✓ VERIFIED | `CmdbDiffTab.tsx:26-27, 95-112, 177-229, 273-281` renders plain headings, CSV export with formula-injection escaping (`escapeCsvCell`) + JSON export, and RBAC-gated `"Create CMDB record"` confirmation modal backed by `POST /api/v1/topology/cmdb-diff/create-record` (`api/app/routers/topology.py:577-720`). |
| 8 | `U10-08`: Grouped view — collapse by `environment`/`site`/`service`, progressive expansion | ✓ VERIFIED | `TopologyView.tsx:605-616` renders `Group by` (`None`, `Environment`, `Site`, `Service`); `topologyGraphUtils.ts:204-299` (`buildGroupedElements`) collapses multi-node buckets with rolled-up worst health and aggregated edges; `TopologyGraph.tsx:352-355` toggles group expansion on tap. |
| 9 | `U10-09`: 3D view — optional, lazy, off by default, 2D fallback & reduced-motion support, removed from Home | ✓ VERIFIED | `TopologyView.tsx:68-70, 279, 567-588, 828-837` lazy-loads `BabylonTopologyTwin`, defaults `rendererMode` to `'2d'`; `TopologyGraph.tsx:325` sets `animate: false`; `ui/packages/mfe-overview/src/HomeSections.test.tsx:351-354` confirms 3D Twin is absent from Home. |
| 10 | `U10-10`: Empty state — `"No relationships discovered yet"` with how discovery works and `"Connect your CMDB"` action | ✓ VERIFIED | `ui/packages/shell/src/i18n/en.json:579-585` defines `"No relationships discovered yet"` and `"Connect your CMDB"`; `TopologyView.tsx:768-798` renders `EmptyState` with `#/integrations` action. |

**Score:** 10/10 truths verified (0 behavior-unverified)

### Behavioral & Command Verification Outputs

| Check | Command | Result | Status |
| --- | --- | --- | --- |
| Backend pytest | `api\.venv\Scripts\python.exe -m pytest api\tests\test_topology.py -v` | `12 passed, 5 warnings in 3.24s` | ✓ PASS |
| Backend ruff | `api\.venv\Scripts\ruff.exe check api\app\routers\topology.py connectors\servicenow\client.py api\tests\test_topology.py` | `All checks passed!` | ✓ PASS |
| UI TypeScript lint | `npm --prefix ui run lint` | `tsc --noEmit` exit code `0` | ✓ PASS |
| UI unit tests | `npm --prefix ui test -- packages/mfe-topology/src/TopologyView.test.tsx` | `1 passed (1)` file, `7 passed (7)` tests | ✓ PASS |
| UI production build | `npm --prefix ui run build` | `tsc -b && vite build` (`1359 modules transformed`, built in `8.48s`) | ✓ PASS |
| Playwright E2E | `Push-Location ui; $env:NODE_PATH = (Resolve-Path node_modules).Path; npx playwright test ../e2e/service-map-u10.spec.ts ../e2e/truth.spec.ts --reporter=list` | `4 passed (12.9s)` | ✓ PASS |

### Air-Gap, Scope & Anti-Pattern Checks

- **Zero external CDNs / fonts / images:** `Select-String` on `ui/packages/mfe-topology/src/*.{ts,tsx}` for `https?://` returned only the XML namespace `http://www.w3.org/2000/svg` inside static SVG templates (`ui/packages/mfe-topology/src/topologyIcons.ts:64,66,68,70,73`). `e2e/service-map-u10.spec.ts:7-11` (`assertLocalUrl`) enforces zero non-localhost requests at runtime.
- **Zero `U11+` scope creep:** `git diff --name-only b4163d9^..e33d5e6` confirms only the 15 Phase 31 files (`api/app/routers/topology.py`, `api/tests/test_topology.py`, `connectors/servicenow/client.py`, `e2e/service-map-u10.spec.ts`, `ui/packages/mfe-topology/src/*`, `ui/packages/shell/src/i18n/en.json`) were modified; no `U11+` packages (`mfe-integrations`, `mfe-admin`, `mfe-dashboards`, `mfe-slo`) were touched.
- **Zero debt markers:** `Select-String` for `TBD|FIXME|XXX|TODO|PLACEHOLDER` across Phase 31 backend and frontend files returned only UI input `placeholder=` attributes (`TopologyView.tsx:630,680`).

### `[HUMAN REVIEW]` Security-Sensitive Items

1. `ServiceNowClient.create_ci` (`connectors/servicenow/client.py:253-270`) — strict table-name regex `^[a-z0-9_]{1,64}$` (`:20`) and shared 429/5xx retry (`_request_with_retry`, `:184-235`).
2. `connectors:sync` RBAC (`api/app/routers/topology.py:580`) — guards `POST /api/v1/topology/cmdb-diff/create-record`.
3. Postgres RLS (`api/app/routers/topology.py:207-228`) — `SELECT set_config('app.tenant_id', %s, true)` in `PostgresTopologyStore`.
4. `validate_webhook_url` SSRF protection (`api/app/routers/topology.py:516,637`, `connectors/servicenow/client.py:50-66,136-139`).
5. `env:HUMMINGBIRD_*` `secret_ref` resolution (`api/app/routers/topology.py:568-572,661`) — resolves env pointer without logging secrets.
6. `PostgresAuditLogger` (`api/app/routers/topology.py:696-712`) — records `cmdb.create_record` audit trail.
7. Opt-in `"Create CMDB record"` modal (`ui/packages/mfe-topology/src/CmdbDiffTab.tsx:144-175,273-281`, `TopologyView.tsx:518`) — RBAC-gated (`operator`/`admin`), explicit confirmation, disabled in demo mode, `#/integrations` link on unconfigured connector errors.

---

_Verified: 2026-12-07T13:58:15Z_
_Verifier: gsd-verifier_
