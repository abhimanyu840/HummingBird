# Phase 4: Unified Topology, Alert Correlation & ServiceNow CMDB - Research

**Researched:** 2026-12-05
**Domain:** Multi-source canonical topology modeling, ServiceNow CMDB incremental sync, OTLP/Prometheus gateway ingestion with dual auth, deterministic time-window + topology-proximity alert correlation, and Cytoscape.js MFE visualization
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** `connectors/canonical/` defines the OTel-aligned canonical `Entity`, `Relationship`, `Alert`, and `Ticket` schema. `connectors/servicenow/` implements read-only `sys_updated_on` watermark incremental polling plus a webhook ingest endpoint, matching ServiceNow CIs to agent-discovered hosts by normalized FQDN/hostname/IP in Postgres `entities`/`entity_relationships`, with a local mock ServiceNow server for E2E verification. — **Reversibility:** costly — changing canonical entity/relationship attribute keys affects Phase 5 Dynatrace/ManageEngine connectors and entity resolution.
- **D-02:** `gateway/` exposes OTLP gRPC (`4317`), OTLP HTTP (`4318`), and Prometheus remote-write (`POST /api/v1/write`) endpoints, accepting EITHER verified mTLS SPIFFE SAN (`spiffe://hummingbird/tenant/<uuid>/...`) OR `Authorization: Bearer <api_token>` (validated via SHA-256 against Postgres `resolve_api_token`) so standard OTel/Prometheus clients work without tenant spoofing.
- **D-03:** `ai/correlation/` (Python, integrated with `api/app/evaluator.py`) groups raw alert firings using a 5-minute sliding time window + 2-hop topology proximity traversal over `entity_relationships`, persisting correlated `incidents` and evidence links (`incident_alerts` / evidence metadata) in Postgres so 100 correlated alerts collapse into <= 5 incidents.
- **D-04:** Add `@hummingbird/mfe-topology` (`#/topology`) to the `ui/packages/*` npm-workspaces MFE monorepo using StyleX (`@stylexjs/stylex` + `@hummingbird/design-system` Dark/Light tokens), Redux Toolkit `combineSlices`, content-shaped Skeletons, and `cytoscape` (`3.35.0`) for the interactive topology graph (severity overlays, node/edge inspector drawer, cross-MFE host drilldown) plus a CMDB Accuracy Diff tab ("monitored hosts missing from CMDB" / "CMDB CIs unmonitored"). — **Reversibility:** reversible — isolated inside `ui/packages/mfe-topology` and `ui/packages/shell` route registration.

### Agent's Discretion
- Exact Postgres migration numbering (`00004_topology_correlation.sql`) for `incident_alerts` / CMDB sync watermarks.
- Exact `cytoscape` layout algorithm (`cose` vs `breadthfirst` / `dagre`) and ECharts/StyleX palette mapping for node severity states.
- Exact OTLP/Prometheus metric-name normalization rules into `metrics_series`/`metrics_samples`.

### Deferred Ideas (OUT OF SCOPE)
- Dynatrace Environment v2, ManageEngine OpManager, full `connectors/resolution/` merge/split UI, deterministic/ML RCA, and air-gapped vLLM/Ollama RAG remain in Phase 5.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| TOPO-01 | Canonical OTel-aligned entity/relationship/alert/ticket model (`connectors/canonical/`) normalizes multi-source inventory | Python Pydantic v2 models in `connectors/canonical/` (`Entity`, `Relationship`, `Alert`, `Ticket`) aligned with OTel semantic conventions (`host.name`, `host.id`, `net.host.ip`, `service.name`) and mapped directly to Postgres `entities` & `entity_relationships` (`storage/postgres/migrations/00001_init_core.sql:71-93`). |
| CONN-01 | Read-only ServiceNow CMDB connector (`connectors/servicenow/`) syncs CIs and relationships incrementally into Postgres | Async `httpx` client querying `/api/now/table/cmdb_ci` and `/api/now/table/cmdb_rel_ci` with `sysparm_limit`/`sysparm_offset`, `sys_updated_on>=<watermark>` encoded query, `429 Retry-After` + exponential backoff, SSRF-safe URL validation (`api/app/ssrf.py`), and normalized FQDN/hostname/IP merge into `entities`. |
| INGEST-04 | `gateway/` supports OTLP gRPC/HTTP ingestion and Prometheus remote-scrape/receive endpoints | `go.opentelemetry.io/proto/otlp` (`v1.11.1`) for OTLP gRPC (`:4317`) & OTLP HTTP (`:4318`, `/v1/metrics`, `/v1/logs`), `github.com/golang/snappy` (`v1.0.0`) + `protowire` for Prometheus remote-write (`POST /api/v1/write`), dual-auth (mTLS SPIFFE SAN or `Authorization: Bearer` via Postgres `resolve_api_token`), normalizing into `ingestv1.Envelope` -> `sink.Sink`. |
| AI-01 | Time-window + topology-proximity correlation (`ai/correlation/`) collapses alert storms (100 raw alerts -> <= 5 incidents with evidence links) | `00004_topology_correlation.sql` adds `incident_alerts` + `sync_watermarks` with `FORCE ROW LEVEL SECURITY`; `ai/correlation/` runs 5-minute sliding window + 2-hop recursive CTE / BFS over `entity_relationships` and integrates into `api/app/evaluator.py:109` (`evaluate_once`) to collapse correlated firings into existing/new incidents with evidence rows. |
| UI-03 | `ui/` renders an interactive Cytoscape.js (`3.35.0`) unified topology map and CMDB accuracy diff view | `ui/packages/mfe-topology` (`@hummingbird/mfe-topology`) registered at `#/topology` in `ui/packages/shell`, using `cytoscape` (`3.35.0`, bundled `index.d.ts` — no `@types/cytoscape`), `cose` layout, StyleX `tokens.stylex.ts` Dark/Light styling, Redux Toolkit `combineSlices`, Skeleton fallbacks, and a CMDB Accuracy Diff tab. |
</phase_requirements>

## Summary

Phase 4 unifies Hummingbird's telemetry, inventory, and alerting layers around a single canonical graph without breaking the strict multi-tenancy, Rust footprint, or Go ingestion-path boundaries established in Phases 1–3. Three architectural facts from the existing codebase shape the cleanest design:

1. **Python for `connectors/` and `ai/correlation/`, Go for `gateway/`:** `api/app/evaluator.py` (`api/requirements.txt`) already uses Python 3.11 + `psycopg[binary]==3.3.9` + `httpx>=0.28.0` + `pydantic==2.14.4` to evaluate alerts and write Postgres `incidents`. Placing `connectors/canonical/`, `connectors/servicenow/`, and `ai/correlation/` in Python lets `api/` invoke ServiceNow sync (`POST /api/v1/connectors/servicenow/sync`), webhook ingest, and alert correlation in-process with zero new Python dependencies, while keeping all high-throughput metric/log ingestion (`INGEST-04`) strictly in Go (`gateway/`).
2. **Zero-bloat OTLP + Prometheus Remote Write in `gateway/`:** `go.opentelemetry.io/proto/otlp` (`v1.11.1`) targets `go 1.26.0` and `google.golang.org/protobuf v1.36.12` — an exact dependency match with `gateway/go.mod`. For Prometheus remote-write (`POST /api/v1/write`), importing the full `github.com/prometheus/prometheus` monorepo (`v0.316.0`) would pull hundreds of unrelated cloud SDK dependencies into `gateway/go.mod`; instead, `github.com/golang/snappy` (`v1.0.0`, raw block `snappy.Decode`) paired with a compact `google.golang.org/protobuf/encoding/protowire` decoder for `WriteRequest` (`TimeSeries`, `Label`, `Sample`) keeps `gateway/` lean and 100% wire-compatible. Both OTLP and Prometheus paths convert payloads into `ingestv1.Envelope` and reuse `sink.Sink` (`gateway/internal/sink/sink.go:23-26`) so Kafka and Lite modes work identically.
3. **Cytoscape.js `3.35.0` bundles its own TypeScript types:** `@types/cytoscape` (`3.31.0`) is deprecated on npm with a stub message (`"cytoscape provides its own type definitions, so you do not need this installed"`). Installing `cytoscape@^3.35.0` alone in `ui/` avoids deprecated type conflicts and integrates cleanly with Vite 8, StyleX (`@stylexjs/stylex`), and Redux Toolkit `combineSlices`.

**Primary recommendation:** Implement `00004_topology_correlation.sql` first, build `connectors/canonical/` + `connectors/servicenow/` and `ai/correlation/` in Python alongside `api/` topology/CMDB-diff routes, extend `gateway/` with dual-auth OTLP + Snappy/protowire Prometheus receivers, and add `ui/packages/mfe-topology` using `cytoscape@3.35.0` (`cose` layout).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| OTLP gRPC/HTTP & Prometheus Remote-Write ingestion | Ingestion Gateway (`gateway/`, Go) | Queue / Storage (`sink.Sink` -> ClickHouse) | Go handles high-throughput binary Protobuf/Snappy decoding and dual-auth (`mTLS` or `resolve_api_token`) before publishing `Envelope`s; Python is prohibited on the ingestion path (`AGENTS.md`). |
| Canonical model & ServiceNow CMDB incremental sync | Connectors (`connectors/canonical/`, `connectors/servicenow/`, Python) | Control Plane (`api/`, FastAPI) | ServiceNow Table API polling is low-frequency control-plane I/O that writes Postgres `entities`/`entity_relationships` with RLS; `api/` triggers sync and receives webhooks. |
| Alert storm correlation (5m window + 2-hop topology) | AI / Correlation (`ai/correlation/`, Python) | Control Plane (`api/app/evaluator.py`) | Deterministic time + graph correlation runs inside the evaluator transaction against Postgres `entity_relationships` and `incidents`/`incident_alerts`. |
| Topology graph, CMDB Accuracy Diff & inspector UI | Browser / Client (`ui/packages/mfe-topology`, React + Cytoscape.js) | Control Plane (`api/app/routers/topology.py`) | `api/` computes tenant-scoped graph/diff JSON; browser renders interactive Cytoscape.js canvas and StyleX inspector drawer. |
| Tenant isolation & correlation/watermark persistence | Database / Storage (`storage/postgres/migrations/00004_topology_correlation.sql`) | — | Postgres `FORCE ROW LEVEL SECURITY` + `SET LOCAL app.tenant_id` enforces tenant boundaries on `incident_alerts` and `connector_watermarks`. |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `go.opentelemetry.io/proto/otlp` | `v1.11.1` (`2026-09-30`) | OTLP gRPC & HTTP Protobuf structs/services (`ExportMetricsServiceRequest`, `ExportLogsServiceRequest`) | Official OpenTelemetry Go proto module; matches `gateway/go.mod` `go 1.26.0` and `protobuf v1.36.12` [VERIFIED: Go proxy `go.opentelemetry.io/proto/otlp/@v/v1.11.1.mod`] |
| `github.com/golang/snappy` | `v1.0.0` (`2023-12-25`) | Raw block Snappy decompression for Prometheus remote-write payloads | Official Go Snappy package required by Prometheus Remote Write v1 (`Content-Encoding: snappy`) [VERIFIED: Go proxy `github.com/golang/snappy/@latest`] |
| `github.com/jackc/pgx/v5` | `v5.13.0` | Postgres connection pool in `gateway/` for `resolve_api_token(TEXT)` Bearer auth | Already used in `storage/go.mod:9` (`github.com/jackc/pgx/v5 v5.13.0`) [VERIFIED: `storage/go.mod:9`] |
| `cytoscape` | `3.35.0` (`2026-11-10`) [WARNING: flagged as suspicious — verify before using.] | Interactive topology graph rendering, `cose`/`breadthfirst` layouts, tap/hover events | Locked in `04-CONTEXT.md` D-04 & `REQUIREMENTS.md` UI-03; bundles `index.d.ts` (`30.58M` weekly downloads, official `cytoscape/cytoscape.js` repo, flagged `too-new` only because `3.35.0` published `2026-11-10`) [VERIFIED: `npm view cytoscape`, Context7 `/cytoscape/cytoscape.js`] |
| `httpx` + `pydantic` + `psycopg[binary]` | `>=0.28.0` / `2.14.4` / `3.3.9` | ServiceNow async REST client, canonical OTel models, Postgres RLS queries | Already installed in `api/requirements.txt:3-7` — zero new Python dependencies needed [VERIFIED: `api/requirements.txt:3-7`] |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `google.golang.org/protobuf/encoding/protowire` | `v1.36.12` (stdlib of `protobuf`) | Zero-dependency wire decoding of Prometheus `WriteRequest` (`TimeSeries`, `Label`, `Sample`) | Already in `gateway/go.mod:16`; avoids importing 200+ transitive deps from `github.com/prometheus/prometheus` [VERIFIED: `gateway/go.mod:16`] |
| `@hummingbird/design-system` + `@stylexjs/stylex` | `^0.19.2` | Dark/Light theme tokens, `Skeleton`, `Card`, `Badge`, `Button`, `TableRegion` | All UI components in `ui/packages/mfe-topology` [VERIFIED: `ui/package.json:18`, `ui/packages/design-system/src/index.ts:1-16`] |
| `@reduxjs/toolkit` | `^2.16.0` | `combineSlices` dynamic slice injection (`topologySlice`) | Matches `ui/packages/mfe-hosts/src/hostsSlice.ts:41-45` [VERIFIED: `ui/package.json:17`, `ui/packages/mfe-hosts/src/hostsSlice.ts:41-45`] |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `github.com/golang/snappy` + `protowire` decoder | `github.com/prometheus/prometheus/prompb` (`v0.316.0`) | Importing `prometheus/prometheus` pulls massive cloud/storage transitive dependencies into `gateway/go.mod`; `protowire` decodes the 4-message `WriteRequest` schema in ~90 lines with zero extra deps. |
| Python `connectors/` | Go `connectors/` | `api/` (FastAPI) owns `POST /api/v1/connectors/servicenow/sync` and `ai/correlation/` owns canonical `Alert`/`Entity`; keeping `connectors/` in Python avoids cross-language RPC/subprocess overhead for low-frequency CMDB polling. |
| Built-in `cose` layout in `cytoscape` | `cytoscape-dagre` | `cose` is built into `cytoscape@3.35.0` (no extra npm package or `dagre` CJS interop issues in Vite 8) and handles general multi-tier infra/service graphs cleanly; `breadthfirst` is also built-in for hierarchical root-cause views. |

**Installation:**
```powershell
# In ui/ (requires human approval per AGENTS.md & Package Legitimacy Gate):
npm install cytoscape@3.35.0

# In gateway/:
go get go.opentelemetry.io/proto/otlp@v1.11.1 github.com/golang/snappy@v1.0.0 github.com/jackc/pgx/v5@v5.13.0
```

## Package Legitimacy Audit

> Ran `gsd-tools.cjs query package-legitimacy check --ecosystem npm cytoscape @types/cytoscape` plus `npm view` and Go proxy checks (`2026-12-05`).

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| `cytoscape` (`3.35.0`) | npm | `2026-11-10` (25d) | `30,583,819/wk` | `github.com/cytoscape/cytoscape.js` | `[SUS]` (`too-new`) | Flagged — planner must add `checkpoint:human-verify` before `npm install` (official repo, 30.5M/wk, `postinstall: null`) |
| `@types/cytoscape` (`3.31.0`) | npm | `2025-10-10` | `502,388/wk` | `none` | `[SUS]` (`deprecated`, `no-repository`) | **REMOVED** — deprecated stub; `cytoscape@3.35.0` ships `index.d.ts` natively |
| `go.opentelemetry.io/proto/otlp` (`v1.11.1`) | Go proxy | `2026-09-30` | Official OTel | `github.com/open-telemetry/opentelemetry-proto-go` | `[OK]` | Approved |
| `github.com/golang/snappy` (`v1.0.0`) | Go proxy | `2023-12-25` | Official Go | `github.com/golang/snappy` | `[OK]` | Approved |
| `github.com/jackc/pgx/v5` (`v5.13.0`) | Go proxy | Existing in `storage/go.mod` | Standard PG driver | `github.com/jackc/pgx` | `[OK]` | Approved (already in `storage/go.mod:9`) |

**Packages removed due to [SLOP] or deprecation verdict:** `@types/cytoscape` (deprecated stub — do not install).
**Packages flagged as suspicious [SUS]:** `cytoscape` (`3.35.0`) — planner inserts `checkpoint:human-verify` before `npm install cytoscape@3.35.0`.

## Architecture Patterns

### System Architecture Diagram

```mermaid
flowchart LR
    subgraph Sources["External Telemetry & CMDB Sources"]
        OTEL["OTel SDK / Collector\n(gRPC :4317, HTTP :4318)"]
        PROM["Prometheus Remote Write\n(POST /api/v1/write)"]
        SNOW["ServiceNow CMDB\n(Table API + Webhook)"]
    end

    subgraph Gateway["Go Ingestion Gateway (gateway/)"]
        AUTH["Dual Auth Gate\n(mTLS SPIFFE SAN OR\nBearer -> resolve_api_token)"]
        NORM["OTLP & Snappy/Prom\nNormalizer -> Envelope"]
        SINK["sink.Sink\n(Kafka or Lite BatchWriter)"]
    end

    subgraph ControlPlane["Python Control Plane & AI (api/, connectors/, ai/)"]
        SYNC["connectors/servicenow\nIncremental Watermark Sync\n+ FQDN/Host/IP Merge"]
        EVAL["api/app/evaluator.py\nAlert Rule Evaluator"]
        CORR["ai/correlation/\n5m Window + 2-Hop BFS"]
        TOPOAPI["api/app/routers/topology.py\n/topology, /cmdb-diff,\n/servicenow/sync"]
    end

    subgraph Stores["Data Stores"]
        CH[("ClickHouse\nmetrics_series\nmetrics_samples\nlogs")]
        PG[("PostgreSQL (RLS)\nentities, entity_relationships\nincidents, incident_alerts\nconnector_watermarks")]
    end

    subgraph UI["Frontend MFE (ui/packages/mfe-topology)"]
        CY["Cytoscape.js 3.35.0\nTopology Graph + Inspector"]
        DIFF["CMDB Accuracy Diff Tab"]
    end

    OTEL --> AUTH
    PROM --> AUTH
    AUTH --> NORM --> SINK --> CH
    SNOW --> SYNC --> PG
    EVAL --> CH
    EVAL --> CORR --> PG
    PG --> TOPOAPI --> CY
    PG --> TOPOAPI --> DIFF
```

### Recommended Project Structure
```text
connectors/
├── pyproject.toml                   # ruff + pytest config, pythonpath = ["."]
├── canonical/
│   ├── __init__.py
│   └── models.py                    # OTel-aligned Entity, Relationship, Alert, Ticket
└── servicenow/
    ├── __init__.py
    ├── client.py                    # Async Table API client (pagination, watermark, 429 Retry-After)
    ├── mapper.py                    # cmdb_ci / cmdb_rel_ci -> canonical Entity / Relationship
    ├── sync.py                      # Postgres RLS upsert + host-to-CI FQDN/hostname/IP merge
    └── mock_server.py               # Local mock ServiceNow HTTP server for E2E & tests

ai/
├── pyproject.toml                   # ruff + pytest config
└── correlation/
    ├── __init__.py
    └── engine.py                    # 5-min sliding window + 2-hop topology BFS/CTE correlator

storage/postgres/migrations/
└── 00004_topology_correlation.sql   # incident_alerts, connector_watermarks, topology indexes, RLS

gateway/internal/
├── auth/bearer.go                   # Dual-auth: mTLS SPIFFE SAN OR Bearer SHA-256 -> resolve_api_token
├── otlp/server.go                   # OTLP gRPC (:4317) + OTLP HTTP (:4318 /v1/metrics, /v1/logs)
└── promwrite/handler.go             # Snappy + protowire WriteRequest decoder -> Envelope

api/app/routers/
└── topology.py                      # GET /api/v1/topology, GET /api/v1/topology/cmdb-diff,
                                     # POST /api/v1/connectors/servicenow/sync,
                                     # POST /api/v1/connectors/servicenow/webhook

ui/packages/mfe-topology/
├── package.json
└── src/
    ├── index.ts
    ├── topologyApi.ts               # Typed fetch for /topology, /cmdb-diff, /servicenow/sync
    ├── topologySlice.ts             # Redux Toolkit slice injected into rootReducer
    ├── topology.stylex.ts           # StyleX styles using @hummingbird/design-system tokens
    ├── TopologyGraph.tsx            # Cytoscape.js 3.35.0 canvas + theme sync + tap handlers
    ├── CmdbDiffTab.tsx              # "Monitored missing from CMDB" / "CMDB CIs unmonitored"
    └── TopologyView.tsx             # Main MFE view + inspector drawer + Skeleton fallback
```

### Pattern 1: Dual-Auth in `gateway/` (`mTLS SPIFFE SAN` OR `Bearer Token`)
**What:** Existing `gateway/internal/auth/mtls.go:59` (`AuthorizeEnvelope`) requires a verified client certificate on the gRPC connection. For OTLP gRPC (`:4317`), OTLP HTTP (`:4318`), and Prometheus remote-write (`POST /api/v1/write`), standard collectors/SDKs frequently authenticate with `Authorization: Bearer <api_token>` over server-TLS (or plaintext in local dev).
**When to use:** On all Phase 4 OTLP and Prometheus endpoints.
**How it works:**
1. First check if a verified mTLS peer cert with `spiffe://hummingbird/tenant/<uuid>/host/<host_id>` is present (`ParseSpiffeSAN` in `gateway/internal/auth/mtls.go:22`). If valid, use its `tenant_id` (and `host_id` if present).
2. Otherwise, extract `Authorization: Bearer <token>` from HTTP header or gRPC incoming metadata (`metadata.FromIncomingContext`), compute lowercase hex SHA-256, and query `SELECT tenant_id, role_id, expires_at FROM resolve_api_token($1)` in Postgres (matching `storage/postgres/migrations/00002_auth_token_lookup.sql:3-15` and `api/app/auth.py:62-99`).
3. Reject with `401 Unauthorized` / `codes.Unauthenticated` if neither succeeds, or if `expires_at <= now()`. Never trust `X-Tenant-ID` or unauthenticated resource attributes to set `tenant_id`.
4. Cache verified `token_hash -> (tenant_id, expires_at)` in a bounded in-memory TTL cache (e.g., 60s, max 10,000 entries) so high-throughput OTLP/Prometheus batches do not hit Postgres on every request.

### Pattern 2: ServiceNow CMDB Incremental Sync & Host-to-CI Merge
**What:** Read-only incremental sync from ServiceNow `/api/now/table/cmdb_ci` and `/api/now/table/cmdb_rel_ci` using a persisted `sys_updated_on` watermark.
**Key details:**
- **Pagination:** `sysparm_limit=500` (configurable) + `sysparm_offset=0, 500, ...` with `sysparm_fields=sys_id,name,fqdn,host_name,ip_address,sys_class_name,operational_status,sys_updated_on` and `sysparm_query=sys_updated_on>=<watermark>^ORDERBYsys_updated_on`.
- **Rate-limit handling:** On HTTP `429`, read `Retry-After` header (seconds), sleep up to a bounded cap, and retry with exponential backoff + jitter.
- **Host-to-CI merge heuristic:** When upserting a ServiceNow CI into Postgres `entities`, check existing `entities` (with `SET LOCAL app.tenant_id`) for a matching agent-discovered host (`entity_type = 'host'`) by normalized:
  1. `fqdn` (lowercase, stripped trailing dot), else
  2. `hostname` (short hostname before first `.`, lowercase), else
  3. primary `ip_address` (excluding loopback `127.0.0.1`/`::1`).
  If matched, enrich the existing host entity's `attributes` with `cmdb_sys_id`, `cmdb_class`, `cmdb_ci_name`, `cmdb_synced_at`, `source_cmdb: true` (preserving `external_id` and `name` of the host), rather than creating a duplicate node. Unmatched CIs are inserted with `entity_type = 'cmdb_ci'` (or mapped OTel type) and `external_id = 'servicenow:' + sys_id`. This directly powers the CMDB Accuracy Diff (`monitored_missing_from_cmdb` = `host` entities without `cmdb_sys_id`; `cmdb_unmonitored` = `cmdb_ci` entities not matched to any monitored host).

### Pattern 3: 5-Minute Sliding Window + 2-Hop Topology Alert Correlation
**What:** `ai/correlation/engine.py` runs inside `evaluate_once` (`api/app/evaluator.py:109`) or via a dedicated correlation helper whenever raw alert firings occur.
**Algorithm:**
1. Given a firing `(tenant_id, rule_id, host_id, entity_id, severity, fired_at, metric_name, value, threshold)`:
2. Resolve `entity_id` from `entities` by `(tenant_id, external_id = host_id)` or `name = host_id` (if no entity exists yet, auto-register a `host` entity or correlate by `host_id`).
3. Find all `1-hop` and `2-hop` neighbor `entity_id`s in `entity_relationships` (undirected traversal: `source_entity_id` <-> `target_entity_id` up to depth 2 using a Postgres `WITH RECURSIVE` CTE or in-transaction adjacency map).
4. Query open `incidents` for the tenant where `updated_at >= fired_at - interval '5 minutes'` (5-minute sliding window) AND (`root_cause_entity_id` or any linked `incident_alerts.entity_id` is in the 2-hop neighborhood set, OR matches the same `host_id`).
5. If a matching open incident exists: attach a new row to `incident_alerts` (with `rule_id`, `entity_id`, `host_id`, `metric_name`, `value`, `threshold`, `hop_distance`, `correlation_reason`, `fired_at`), bump `incidents.updated_at = fired_at`, and escalate `incidents.severity` if the new alert is higher (`critical > warning > info`).
6. If no matching open incident exists: create a new `incidents` row (`root_cause_entity_id = entity_id`) and insert the initial `incident_alerts` evidence row.
7. **Storm collapse guarantee:** 100 raw alerts firing across connected hosts/services within 2 hops and 5 minutes collapse into 1 incident per connected component (easily <= 5 incidents across 1–5 topology clusters), with every raw alert preserved in `incident_alerts` for evidence inspection.

### Anti-Patterns to Avoid
- **Trusting `X-Tenant-ID` or OTel `tenant.id` resource attributes without auth:** Always derive `tenant_id` exclusively from verified mTLS SPIFFE SAN or `resolve_api_token(sha256(bearer))` (`api/app/auth.py:112`).
- **Importing `github.com/prometheus/prometheus/prompb` directly:** Pulls hundreds of unrelated dependencies; use `snappy` + `protowire`.
- **Installing `@types/cytoscape`:** Deprecated stub that conflicts with `cytoscape@3.35.0`'s bundled `index.d.ts`.
- **Rendering Cytoscape labels with `innerHTML` or unescaped HTML tooltips:** Keep Cytoscape node/edge `label` as plain text (`data(label)`) and render the inspector drawer in React JSX so XSS payloads in CI names or alert summaries are automatically escaped.
- **Unbounded in-memory caches or unbounded ServiceNow pagination:** Cap the gateway Bearer token cache size, cap ServiceNow `sysparm_limit` + max pages per sync, and bound `incident_alerts` queries.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| OTLP Protobuf definitions | Custom `.proto` copies of OTel metrics/logs | `go.opentelemetry.io/proto/otlp` (`v1.11.1`) | Official OTLP gRPC & HTTP structs, JSON/protopb marshaling, and service interfaces |
| Snappy block decompression | Custom LZ77/Snappy decoder | `github.com/golang/snappy` (`v1.0.0`) | Prometheus Remote Write uses raw block Snappy; `snappy.Decode` handles bounds and corrupt-input errors safely |
| Graph layout & pan/zoom canvas | Custom SVG/Canvas force-directed graph | `cytoscape` (`3.35.0`) `cose` / `breadthfirst` | Handles hundreds/thousands of nodes, hit-testing, zoom/pan, tap/hover events, and headless unit testing |
| SSRF protection for ServiceNow URLs | Regex URL check | `validate_webhook_url` (`api/app/ssrf.py:27`) | Already validates scheme, DNS resolution, and blocks RFC1918/loopback/link-local unless `allow_private=True` for local mock testing |
| Multi-tenant DB isolation | `WHERE tenant_id = ...` only | Postgres `FORCE ROW LEVEL SECURITY` + `SELECT set_config('app.tenant_id', %s, true)` | Matches `00001_init_core.sql:194-206` and `api/app/routers/alerts.py:200-203` |

**Key insight:** Reusing `sink.Sink` (`gateway/`), `validate_webhook_url` (`api/app/ssrf.py`), `resolve_api_token` (`00002_auth_token_lookup.sql`), and `rootReducer` (`ui/packages/shell`) eliminates duplicate plumbing and preserves Phase 1–3 security guarantees.

## Common Pitfalls

### Pitfall 1: `cytoscape` + `@types/cytoscape` TypeScript Conflict
**What goes wrong:** Installing `@types/cytoscape` alongside `cytoscape@3.35.0` causes TypeScript errors or outdated API signatures because `@types/cytoscape` (`3.31.0`) is deprecated.
**How to avoid:** Install only `cytoscape@3.35.0` (which includes `index.d.ts` in `package.json`).
**Warning signs:** `npm install` printing `npm warn deprecated @types/cytoscape@3.31.0`.

### Pitfall 2: Cytoscape Instance Leak & Theme Desync in React 19
**What goes wrong:** React 19 StrictMode mounts, unmounts, and remounts effects; failing to call `cy.destroy()` leaks WebGL/Canvas listeners, and hardcoding hex colors in Cytoscape `style` breaks Dark/Light theme switching.
**How to avoid:** Always call `cy.destroy()` in the `useEffect` cleanup function, and read resolved theme colors (`dark` vs `light` palette matching `tokens.stylex.ts` / `themes.stylex.ts`) via `cy.style().fromJson(...)` whenever `resolvedTheme` changes.
**Warning signs:** Duplicate graphs rendered in container or unreadable dark labels on light background.

### Pitfall 3: Prometheus Snappy Framing vs Block Format
**What goes wrong:** Prometheus Remote Write v1 uses **raw block Snappy** (`snappy.Decode(nil, body)`), NOT Snappy framed stream (`snappy.NewReader`). Using `NewReader` fails on valid Prometheus payloads.
**How to avoid:** Always use `snappy.Decode(nil, compressedBody)` with a `http.MaxBytesReader` body cap (e.g., 32–64 MiB) before decompression.
**Warning signs:** `snappy: corrupt input` errors on requests from Prometheus or `curl`/test clients.

### Pitfall 4: Postgres `hummingbird_app` RLS Blocking New Phase 4 Tables
**What goes wrong:** Creating `incident_alerts` or `connector_watermarks` in `00004_topology_correlation.sql` without `GRANT SELECT, INSERT, UPDATE, DELETE ... TO hummingbird_app` and `FORCE ROW LEVEL SECURITY` + `tenant_isolation` policy causes runtime permission errors or cross-tenant leaks.
**How to avoid:** Follow the exact pattern in `00001_init_core.sql:145-234` and `00003_alerting_extensions.sql:32-39` for every new table, and add RLS isolation tests in `storage/postgres/rls_test.go`.
**Warning signs:** `permission denied for table incident_alerts` or `tests/isolation` failing.

### Pitfall 5: `incidents.dedup_key` Unique Index Blocking Correlated Multi-Rule Alerts
**What goes wrong:** `00003_alerting_extensions.sql:16-18` has `CREATE UNIQUE INDEX idx_incidents_open_dedup ON incidents (tenant_id, dedup_key) WHERE status = 'open'`. If `ai/correlation/` tries to insert a new incident with the same `dedup_key` or relies only on `dedup_key` instead of attaching to an existing correlated open incident via `incident_alerts`, correlation either fails or skips evidence linking.
**How to avoid:** In `ai/correlation/`, query for an existing open correlated incident first (5m window + 2-hop topology); if found, `INSERT INTO incident_alerts ... ON CONFLICT DO NOTHING` and update `incidents.updated_at`; only insert a new `incidents` row (with a unique correlation `dedup_key` like `corr:<root_entity_id>:<bucket_id>` or `NULL`) when no open neighbor incident exists in the 5-minute window.

### Pitfall 6: Python `connectors/` / `ai/` Not on `api/` Import Path or CI
**What goes wrong:** `api/pyproject.toml:9` sets `pythonpath = ["."]`, which only includes `api/`. Importing `connectors.servicenow` or `ai.correlation` from `api/app/` fails unless the repo root is on `PYTHONPATH` or `connectors`/`ai` are installed editable in `api/.venv`.
**How to avoid:** Install `connectors` and `ai` (or configure `pythonpath = [".", ".."]` in `api/pyproject.toml` and `PYTHONPATH=..` in CI/scripts) and update `.github/workflows/ci.yml` to run `ruff check` and `pytest` across `api`, `connectors`, and `ai`.

## Code Examples

### 1. OTLP & Prometheus Dual-Auth (`gateway/internal/auth/`)
Matches existing `ParseSpiffeSAN` (`gateway/internal/auth/mtls.go:22-55`) and `resolve_api_token` (`storage/postgres/migrations/00002_auth_token_lookup.sql:3-15`):
```go
// Dual-auth resolution order:
// 1. If TLS peer cert has a valid spiffe://hummingbird/tenant/<uuid>/host/<host_id> SAN -> return (tenantID, hostID).
// 2. Else extract Authorization: Bearer <token>, SHA-256 hex digest, check bounded TTL cache,
//    then query Postgres: SELECT tenant_id, role_id, expires_at FROM resolve_api_token($1).
```

### 2. Prometheus Remote Write Decoder (`gateway/internal/promwrite/handler.go`)
```go
// Using github.com/golang/snappy + google.golang.org/protobuf/encoding/protowire:
// 1. Limit body with http.MaxBytesReader(w, r.Body, 32<<20)
// 2. raw, err := snappy.Decode(nil, compressed)
// 3. Parse WriteRequest field 1 (repeated TimeSeries):
//    - TimeSeries field 1: repeated Label { field 1: name string, field 2: value string }
//    - TimeSeries field 2: repeated Sample { field 1: value float64 (Fixed64), field 2: timestamp int64 (Varint ms) }
// 4. Group by host_id (label "instance" or "host" or "host_name", fallback "prometheus-remote")
//    and emit *ingestv1.Envelope{TenantId: tenantID, HostId: hostID, SchemaVersion: 1, Payload: &ingestv1.Envelope_Metrics{...}}
```

### 3. Cytoscape.js Initialization & Cleanup (`ui/packages/mfe-topology/src/TopologyGraph.tsx`)
Source: Context7 `/cytoscape/cytoscape.js` (`core/init.md`, `core/on.md`, `core/destroy.md`):
```typescript
import cytoscape from 'cytoscape';

const cy = cytoscape({
  container: containerRef.current,
  elements: [...nodes, ...edges],
  style: buildCytoscapeStyle(resolvedTheme),
  layout: { name: 'cose', animate: false },
});

cy.on('tap', 'node', (evt) => {
  onSelectNode(evt.target.id());
});

return () => {
  cy.destroy();
};
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `@types/cytoscape` separate package | Bundled `index.d.ts` inside `cytoscape@3.35.0` | `2025-10` deprecation | Do not install `@types/cytoscape` |
| Monolithic `prometheus/prometheus` Go import for `prompb` | `golang/snappy` + `protowire` (or OTel `otlp` v1.11.1) | Current Go best practice | Avoids 200+ indirect cloud/storage deps in `gateway/go.mod` |
| Single-alert-per-incident (`dedup_key = rule:host`) | 5m sliding window + 2-hop topology correlation (`incident_alerts`) | Phase 4 (`AI-01`) | Collapses 100+ storm alerts into <= 5 actionable incidents |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `cose` built-in Cytoscape layout produces readable graphs for typical 10–200 node topology views without needing `cytoscape-dagre` | Standard Stack / Alternatives | Low — `breadthfirst` and `grid` are also built into `cytoscape@3.35.0` and can be offered as a layout selector toggle |
| A2 | ServiceNow CMDB `cmdb_ci` records in customer/mock instances expose `sys_id`, `name`, `fqdn`, `host_name`, `ip_address`, `sys_class_name`, `operational_status`, `sys_updated_on` | Pattern 2 | Low — `sysparm_fields` is configurable and `mapper.py` can gracefully handle missing optional fields |
| A3 | `gateway/` OTLP/Prometheus Bearer auth can use `HUMMINGBIRD_PG_APP_DSN` (same default DSN as `api/app/config.py:27-30`) with an in-memory/mock `TokenVerifier` interface for unit tests without live Postgres | Pattern 1 | Low — matches `api/app/auth.py:25-30` (`TokenVerifier` protocol) |

## Open Questions

1. **ClickHouse ingestion of OTLP Logs (`/v1/logs`) vs Metrics (`/v1/metrics`):**
   - What we know: `gateway/internal/sink/sink.go:93-102` already routes `Envelope_Metrics` -> `TopicMetrics` and `Envelope_Logs` -> `TopicLogs`.
   - Recommendation: Support both OTLP `/v1/metrics` and `/v1/logs` (and gRPC `MetricsService` + `LogsService`) in `gateway/internal/otlp/`, normalizing both into `ingestv1.Envelope` so `sink.Sink` handles them uniformly.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Go toolchain | `gateway/`, `storage/` | ✓ | `go1.26.1 windows/amd64` | — |
| Python + venv | `api/`, `connectors/`, `ai/` | ✓ | `Python 3.11.9` (`api/.venv`) | — |
| Node.js + npm | `ui/packages/mfe-topology` | ✓ | `v24.22.1` / `npm 11.19.1` | — |
| Podman Compose | Local Postgres + ClickHouse + Kafka | ✓ | `podman 6.2.0` | — |
| MinGW `gcc` (for `go test -race`) | Local `-race` tests | ✗ | — | Run `go test ./...` locally; `-race` runs in Linux CI (`.github/workflows/ci.yml:44`) |

**Missing dependencies with no fallback:** None.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Go (`gateway/`, `storage/`) | `go test ./...` (and `go vet ./...`; `-race` in Linux CI) |
| Python (`api/`, `connectors/`, `ai/`) | `pytest` (`api/.venv/Scripts/pytest.exe`) + `ruff check` |
| Frontend (`ui/`) | `vitest run` (`npm test`), `tsc --noEmit` (`npm run lint`), `vite build` (`npm run build`) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| TOPO-01 | Canonical `Entity`, `Relationship`, `Alert`, `Ticket` normalization | unit | `api\.venv\Scripts\pytest.exe connectors/tests/test_canonical.py -q` | ❌ Wave 0 |
| CONN-01 | ServiceNow incremental watermark sync, pagination, `429 Retry-After`, FQDN/host/IP merge | unit + mock | `api\.venv\Scripts\pytest.exe connectors/tests/test_servicenow.py -q` | ❌ Wave 0 |
| INGEST-04 | OTLP gRPC/HTTP + Prometheus Snappy remote-write + dual-auth (`mTLS` or `Bearer`) | unit | `cd gateway; go test ./internal/auth/... ./internal/otlp/... ./internal/promwrite/...` | ❌ Wave 0 |
| AI-01 | 5m window + 2-hop topology correlation collapses 100 alerts -> <= 5 incidents + RLS | unit + RLS | `api\.venv\Scripts\pytest.exe ai/tests/test_correlation.py api/tests/test_topology.py -q` | ❌ Wave 0 |
| UI-03 | `mfe-topology` Cytoscape canvas, theme toggle, CMDB Accuracy Diff tab, lazy chunk | unit + build | `cd ui; npm run lint; npm test; npm run build` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** Run the targeted module suite (`go test`, `pytest`, or `npm test`).
- **Per wave merge:** Full `go vet ./...; go test ./...`, `ruff check`, `pytest`, `npm run lint; npm test; npm run build`.
- **Phase gate:** All unit/integration suites green + live E2E verification (mock ServiceNow sync, OTLP/Prom ingest, 100-> <=5 storm collapse, `/browser` topology + CMDB diff inspection) before `/gsd-verify-work`.

### Wave 0 Gaps
- [ ] `connectors/pyproject.toml` + `connectors/tests/`
- [ ] `ai/pyproject.toml` + `ai/tests/`
- [ ] `storage/postgres/migrations/00004_topology_correlation.sql` + RLS test cases in `storage/postgres/rls_test.go`

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | Dual-auth in `gateway/`: verified mTLS SPIFFE SAN (`ParseSpiffeSAN`) OR `Authorization: Bearer` SHA-256 lookup via `SECURITY DEFINER` `resolve_api_token(TEXT)` — never trust `X-Tenant-ID` |
| V3 Session Management | no | Stateless Bearer API tokens + mTLS client certs |
| V4 Access Control | yes | Postgres `FORCE ROW LEVEL SECURITY` + `SELECT set_config('app.tenant_id', %s, true)` on all new tables (`incident_alerts`, `connector_watermarks`) |
| V5 Input Validation | yes | Pydantic v2 models for canonical/ServiceNow/topology payloads; `http.MaxBytesReader` (32–64 MiB) on OTLP/Prometheus HTTP bodies; `validate_webhook_url` (`api/app/ssrf.py`) on ServiceNow instance URLs; plain-text Cytoscape labels + React JSX escaping |
| V6 Cryptography | yes | SHA-256 token hashing (`crypto/sha256` in Go, `hashlib.sha256` in Python); TLS 1.2+ |

### Known Threat Patterns for Phase 4 Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Tenant spoofing via OTLP `tenant.id` attribute or `X-Tenant-ID` header | Spoofing / EoP | Ignore unauthenticated tenant claims; bind `tenant_id` solely from verified mTLS SAN or `resolve_api_token` |
| SSRF via user-configured ServiceNow `instance_url` | Tampering / Info Disclosure | Validate `instance_url` with `validate_webhook_url(..., allow_private=...)` before outbound `httpx` calls |
| Zip-bomb / Snappy decompression OOM on `POST /api/v1/write` or OTLP HTTP | Denial of Service | Enforce `http.MaxBytesReader` on compressed body AND cap decompressed slice length |
| Stored XSS via ServiceNow CI names or alert titles in Cytoscape / drawer | Tampering | Render Cytoscape node labels as plain text (`data(label)`), never HTML overlays; render drawer fields via React JSX |
| Cross-tenant data leak in `incident_alerts` or `connector_watermarks` | Info Disclosure | `ENABLE` + `FORCE ROW LEVEL SECURITY` + `tenant_isolation` policy + `tests/isolation` verification |

## Sources

### Primary (HIGH confidence)
- Context7 `/cytoscape/cytoscape.js` — `cytoscape()` initialization, `cy.on('tap', 'node', ...)`, `cy.destroy()`
- Context7 `/open-telemetry/opentelemetry-proto` — OTLP/gRPC & OTLP/HTTP (`/v1/metrics`, `/v1/logs`, 64 MiB body limit, `429`/`413` codes)
- Go module proxy (`proxy.golang.org`) — `go.opentelemetry.io/proto/otlp@v1.11.1`, `github.com/golang/snappy@v1.0.0`, `github.com/prometheus/prometheus@v0.316.0`
- `npm view` — `cytoscape@3.35.0` (`types = 'index.d.ts'`), `@types/cytoscape@3.31.0` (deprecated stub)
- In-repo files read this session: `04-CONTEXT.md`, `REQUIREMENTS.md`, `STATE.md`, `00001_init_core.sql`, `00002_auth_token_lookup.sql`, `00003_alerting_extensions.sql`, `gateway/go.mod`, `gateway/internal/auth/mtls.go`, `gateway/internal/sink/sink.go`, `api/app/evaluator.py`, `api/app/auth.py`, `api/app/routers/alerts.py`, `api/app/ssrf.py`, `ui/package.json`, `ui/vite.config.ts`, `ui/packages/shell/src/router/AppRouter.tsx`, `ui/packages/shell/src/store/uiShellSlice.ts`, `ui/packages/mfe-hosts/src/hostsSlice.ts`

### Secondary (MEDIUM confidence)
- WebSearch: ServiceNow Table API (`cmdb_ci`, `cmdb_rel_ci`, `sysparm_limit`, `sysparm_offset`, `sys_updated_on`, `429 Retry-After`)
- WebSearch: Prometheus Remote Write v1 (`Content-Type: application/x-protobuf`, `Content-Encoding: snappy`, `X-Prometheus-Remote-Write-Version: 0.1.0`, `WriteRequest` schema)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all Go/npm/Python versions verified against registries and existing repo manifests
- Architecture: HIGH — directly extends Phase 1–3 contracts (`Envelope`, `Sink`, `resolve_api_token`, `evaluate_once`, `combineSlices`, `tokens.stylex.ts`)
- Pitfalls: HIGH — verified `@types/cytoscape` deprecation, Snappy block vs framed format, and `dedup_key` index constraint

**Research date:** 2026-12-05
**Valid until:** 2027-01-04 (30 days for stable stack)
