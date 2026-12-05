# Phase 4: Unified Topology, Alert Correlation & ServiceNow CMDB - Context

**Gathered:** 2026-12-05
**Status:** Ready for planning

<domain>
## Phase Boundary

Build the canonical OTel-aligned entity/relationship model (`connectors/canonical/`), read-only ServiceNow CMDB connector (`connectors/servicenow/`), OTLP gRPC/HTTP and Prometheus remote-write ingestion in `gateway/`, deterministic time-window + topology-proximity alert correlation (`ai/correlation/`), and an interactive Cytoscape.js topology map + CMDB accuracy diff MFE (`ui/packages/mfe-topology`).

</domain>

<decisions>
## Implementation Decisions

### Canonical Model & ServiceNow CMDB Sync
- **D-01:** `connectors/canonical/` defines the OTel-aligned canonical `Entity`, `Relationship`, `Alert`, and `Ticket` schema. `connectors/servicenow/` implements read-only `sys_updated_on` watermark incremental polling plus a webhook ingest endpoint, matching ServiceNow CIs to agent-discovered hosts by normalized FQDN/hostname/IP in Postgres `entities`/`entity_relationships`, with a local mock ServiceNow server for E2E verification. — **Reversibility:** costly — changing canonical entity/relationship attribute keys affects Phase 5 Dynatrace/ManageEngine connectors and entity resolution.

### OTLP & Prometheus Ingestion Auth
- **D-02:** `gateway/` exposes OTLP gRPC (`4317`), OTLP HTTP (`4318`), and Prometheus remote-write (`POST /api/v1/write`) endpoints, accepting EITHER verified mTLS SPIFFE SAN (`spiffe://hummingbird/tenant/<uuid>/...`) OR `Authorization: Bearer <api_token>` (validated via SHA-256 against Postgres `resolve_api_token`) so standard OTel/Prometheus clients work without tenant spoofing.

### Alert Storm Correlation
- **D-03:** `ai/correlation/` (Python, integrated with `api/app/evaluator.py`) groups raw alert firings using a 5-minute sliding time window + 2-hop topology proximity traversal over `entity_relationships`, persisting correlated `incidents` and evidence links (`incident_alerts` / evidence metadata) in Postgres so 100 correlated alerts collapse into <= 5 incidents.

### Cytoscape.js Topology & CMDB Diff MFE
- **D-04:** Add `@hummingbird/mfe-topology` (`#/topology`) to the `ui/packages/*` npm-workspaces MFE monorepo using StyleX (`@stylexjs/stylex` + `@hummingbird/design-system` Dark/Light tokens), Redux Toolkit `combineSlices`, content-shaped Skeletons, and `cytoscape` (`3.35.0`) for the interactive topology graph (severity overlays, node/edge inspector drawer, cross-MFE host drilldown) plus a CMDB Accuracy Diff tab ("monitored hosts missing from CMDB" / "CMDB CIs unmonitored"). — **Reversibility:** reversible — isolated inside `ui/packages/mfe-topology` and `ui/packages/shell` route registration.

### Agent's Discretion
- Exact Postgres migration numbering (`00004_topology_correlation.sql`) for `incident_alerts` / CMDB sync watermarks.
- Exact `cytoscape` layout algorithm (`cose` vs `breadthfirst` / `dagre`) and ECharts/StyleX palette mapping for node severity states.
- Exact OTLP/Prometheus metric-name normalization rules into `metrics_series`/`metrics_samples`.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase 1–3 Schemas & Services
- `storage/postgres/migrations/00001_init_core.sql` — `entities`, `entity_relationships`, `connectors`, `incidents`, `FORCE ROW LEVEL SECURITY`
- `storage/postgres/migrations/00002_auth_token_lookup.sql` — `resolve_api_token(TEXT)` `SECURITY DEFINER`
- `storage/postgres/migrations/00003_alerting_extensions.sql` — `webhook_targets`, `incidents.dedup_key`
- `gateway/internal/auth/mtls.go` & `gateway/internal/sink/sink.go` — mTLS SPIFFE SAN extraction and `Sink` abstraction
- `api/app/evaluator.py` & `api/app/routers/alerts.py` — Phase 3 stateless alert evaluator and incidents API
- `ai-workspace/plans/hummingbird-frontend-mfe-plan.md` — MFE + StyleX + Redux Toolkit `combineSlices` + Skeleton architecture

### Project Specs & Rules
- `init.md` — Canonical model (`init.md:217-233`), OTLP/Prometheus ingest (`init.md:371`), correlation (`init.md:237-245`), CMDB diff (`init.md:286`)
- `AGENTS.md` — Multi-tenancy, Windows 11 PowerShell, package approval gate

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `ui/packages/design-system/` & `ui/packages/shell/` — Ready for registering `#/topology` lazy MFE and `combineSlices` reducer.
- `gateway/internal/sink/sink.go` — `Sink` interface ready to receive normalized `Envelope` batches from OTLP/Prometheus handlers.
- `api/app/evaluator.py` — Stateless alert evaluator ready to route firings through `ai/correlation/`.

### Integration Points
- `connectors/servicenow/` -> Postgres `entities` & `entity_relationships` (with `SET LOCAL app.tenant_id`).
- `gateway/` OTLP/Prometheus -> `Sink` -> Kafka/ClickHouse `metrics_series` & `metrics_samples`.
- `api/` -> `GET /api/v1/topology`, `GET /api/v1/topology/cmdb-diff`, `POST /api/v1/connectors/servicenow/sync` -> `ui/packages/mfe-topology`.

</code_context>

<specifics>
## Specific Ideas

- Verify `mfe-topology` with Vitest + `/browser` (Cytoscape canvas, CMDB Accuracy Diff tab, Dark/Light theme toggle).
- Verify 100 correlated alerts collapsing into <= 5 incidents with full topology/time-window evidence links.

</specifics>

<deferred>
## Deferred Ideas

- Dynatrace Environment v2, ManageEngine OpManager, full `connectors/resolution/` merge/split UI, deterministic/ML RCA, and air-gapped vLLM/Ollama RAG remain in Phase 5.

</deferred>

---

*Phase: 04-unified-topology-alert-correlation-servicenow-cmdb*
*Context gathered: 2026-12-05*
