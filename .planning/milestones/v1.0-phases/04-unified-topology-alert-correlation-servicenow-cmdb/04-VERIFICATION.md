---
phase: 04-unified-topology-alert-correlation-servicenow-cmdb
verified: 2026-12-05T14:12:40Z
status: passed
score: 4/4 must-haves verified
covered_files:
  - ".github/workflows/ci.yml"
  - ".planning/phases/04-unified-topology-alert-correlation-servicenow-cmdb/04-01-PLAN.md"
  - ".planning/phases/04-unified-topology-alert-correlation-servicenow-cmdb/04-01-SUMMARY.md"
  - ".planning/phases/04-unified-topology-alert-correlation-servicenow-cmdb/04-02-PLAN.md"
  - ".planning/phases/04-unified-topology-alert-correlation-servicenow-cmdb/04-02-SUMMARY.md"
  - ".planning/phases/04-unified-topology-alert-correlation-servicenow-cmdb/04-03-PLAN.md"
  - ".planning/phases/04-unified-topology-alert-correlation-servicenow-cmdb/04-03-SUMMARY.md"
  - ".planning/phases/04-unified-topology-alert-correlation-servicenow-cmdb/04-04-PLAN.md"
  - ".planning/phases/04-unified-topology-alert-correlation-servicenow-cmdb/04-04-SUMMARY.md"
  - ".planning/phases/04-unified-topology-alert-correlation-servicenow-cmdb/04-05-PLAN.md"
  - ".planning/phases/04-unified-topology-alert-correlation-servicenow-cmdb/04-05-SUMMARY.md"
  - "ai/correlation/engine.py"
  - "api/app/evaluator.py"
  - "api/app/main.py"
  - "api/app/routers/topology.py"
  - "connectors/canonical/models.py"
  - "connectors/servicenow/client.py"
  - "connectors/servicenow/mapper.py"
  - "connectors/servicenow/mock_server.py"
  - "connectors/servicenow/sync.py"
  - "gateway/cmd/gateway/main.go"
  - "gateway/internal/auth/bearer.go"
  - "gateway/internal/otlp/server.go"
  - "gateway/internal/promwrite/handler.go"
  - "scripts/verify-phase4-topology.ps1"
  - "storage/postgres/migrations/00004_topology_correlation.sql"
  - "storage/postgres/rls_test.go"
  - "ui/packages/mfe-topology/src/CmdbDiffTab.tsx"
  - "ui/packages/mfe-topology/src/TopologyGraph.tsx"
  - "ui/packages/mfe-topology/src/TopologyView.tsx"
  - "ui/packages/shell/src/router/AppRouter.tsx"
covered_digest: "v4:sha256:882ef9420e5cebcff1a0da60e825679813ef01741721a4bf347415d4d0ec888e"
behavior_unverified: 0
overrides_applied: 0
---

# Phase 4: Unified Topology, Alert Correlation & ServiceNow CMDB Verification Report

**Phase Goal:** Build the canonical OTel-aligned topology model, read-only ServiceNow CMDB connector, OTLP/Prometheus ingestion, alert storm correlation, and interactive Cytoscape.js topology map.
**Verified:** 2026-12-05T14:12:40Z
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
| --- | --- | --- | --- |
| 1 | ServiceNow CMDB CIs and relationships sync incrementally into Postgres and merge with agent-discovered hosts in the canonical model (`TOPO-01`, `CONN-01`, `D-01`). | ✓ VERIFIED | `connectors/canonical/models.py:104-160` defines OTel-aligned `CanonicalEntity`, `CanonicalRelationship`, `CanonicalAlert`, `CanonicalTicket` with `normalize_fqdn`, `normalize_short_hostname`, `normalize_ip`. `connectors/servicenow/sync.py:49-160` merges CIs onto `entity_type = 'host'` by FQDN, short hostname, and IP under `app.tenant_id` RLS, persisting unmatched CIs as `cmdb_ci` and advancing `connector_watermarks`. `api\.venv\Scripts\pytest.exe` passed 10/10 tests in `connectors/tests/` (`test_canonical.py`, `test_servicenow.py`); `04-05-SUMMARY.md:71` records live Compose E2E sync (`cis_fetched=3`, `hosts_matched=1`, `cis_created_or_updated=2`, `relationships_upserted=2`). |
| 2 | `gateway/` ingests OTLP gRPC/HTTP and Prometheus remote-scrape/receive metrics (`INGEST-04`, `D-02`). | ✓ VERIFIED | `gateway/internal/auth/bearer.go:103-160` implements `DualAuthenticator` (mTLS SPIFFE SAN or SHA-256 Bearer token via `resolve_api_token($1)` with 60s TTL / 10,000-entry LRU cache). `gateway/internal/otlp/server.go:36-120` serves OTLP gRPC `MetricsService`/`LogsService` and HTTP `/v1/metrics`, `/v1/logs`. `gateway/internal/promwrite/handler.go:30-120` serves `POST /api/v1/write` with Snappy decompression and `protowire` decoding. `gateway/cmd/gateway/main.go:97-147` wires `:9443`, `:4317`, and `:4318`. `go test ./...` in `gateway/` passed all 6 packages. |
| 3 | 100 correlated raw alerts collapse into `<= 5` incidents with topology/time-window evidence links (`AI-01`, `D-03`). | ✓ VERIFIED | `storage/postgres/migrations/00004_topology_correlation.sql:2-65` defines `incident_alerts` and `connector_watermarks` with `ENABLE` + `FORCE ROW LEVEL SECURITY`. `ai/correlation/engine.py:44-160` implements 5-minute sliding window + 2-hop undirected BFS (`find_two_hop_neighborhood`, `correlate_alert_firing`). `api/app/evaluator.py:209-227` routes `evaluate_once` through `correlate_alert_firing`. `ai/tests/test_correlation.py` and `api/tests/test_topology.py` pass (`test_100_alert_storm_collapses_into_at_most_5_incidents`, `test_evaluator_collapses_100_correlated_firings_into_at_most_5_incidents`); `04-05-SUMMARY.md:75` records live Compose E2E collapsing 100 alerts into `2` incidents with `100` `incident_alerts` rows. |
| 4 | `ui/` renders an interactive Cytoscape.js topology graph and CMDB accuracy diff view (`UI-03`, `D-04`). | ✓ VERIFIED | `ui/packages/mfe-topology/src/TopologyGraph.tsx:19-160` renders `cytoscape` (`3.35.0`) with severity overlays, `cose`/`breadthfirst` layouts, Dark/Light StyleX theme sync, and `cy.destroy()` cleanup. `ui/packages/mfe-topology/src/TopologyView.tsx:47-160` and `CmdbDiffTab.tsx:11-104` implement the inspector drawer, host drilldown, and CMDB Accuracy Diff tables. `ui/packages/shell/src/router/AppRouter.tsx:24-26,60-65` lazy-loads `@hummingbird/mfe-topology` at `#/topology`. `ui/` `npm run lint`, `npm test` (6/6), and `npm run build` (668 modules, 1.19s) all exited 0. |

**Score:** 4/4 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
| --- | --- | --- | --- |
| `connectors/canonical/models.py` | OTel-aligned `CanonicalEntity`, `CanonicalRelationship`, `CanonicalAlert`, `CanonicalTicket` | ✓ VERIFIED | 162 lines; Pydantic v2 models + FQDN/hostname/IP normalization |
| `connectors/servicenow/client.py`, `mapper.py`, `sync.py`, `mock_server.py` | Read-only ServiceNow CMDB incremental sync + webhook + mock server | ✓ VERIFIED | Incremental `sys_updated_on` watermark, `429 Retry-After`, SSRF guard, RLS host merge |
| `gateway/internal/auth/bearer.go` | `DualAuthenticator` (mTLS SPIFFE SAN + SHA-256 Bearer token) | ✓ VERIFIED | 294 lines; bounded 60s / 10k-entry cache; ignores `X-Tenant-ID` |
| `gateway/internal/otlp/server.go`, `gateway/internal/promwrite/handler.go`, `gateway/cmd/gateway/main.go` | OTLP gRPC `:4317`, OTLP HTTP `:4318`, Prometheus `/api/v1/write` | ✓ VERIFIED | 484 + 359 + 208 lines; wired into `gateway/cmd/gateway/main.go` |
| `storage/postgres/migrations/00004_topology_correlation.sql`, `storage/postgres/rls_test.go` | `incident_alerts`, `connector_watermarks` with `FORCE ROW LEVEL SECURITY` | ✓ VERIFIED | 73-line migration; `TestRLSPhase4TopologyCorrelation` in `rls_test.go` |
| `ai/correlation/engine.py`, `api/app/evaluator.py` | 5m + 2-hop alert storm correlation integrated into evaluator | ✓ VERIFIED | 322 lines in `engine.py`; called at `api/app/evaluator.py:220` |
| `api/app/routers/topology.py`, `api/app/main.py` | `GET /api/v1/topology`, `/api/v1/topology/cmdb-diff`, `POST /api/v1/connectors/servicenow/*` | ✓ VERIFIED | 373 lines; mounted in `api/app/main.py:35`; SSRF-guarded sync |
| `ui/packages/mfe-topology/`, `ui/packages/shell/src/router/AppRouter.tsx` | Cytoscape.js `3.35.0` `@hummingbird/mfe-topology` at `#/topology` | ✓ VERIFIED | `TopologyGraph.tsx`, `TopologyView.tsx`, `CmdbDiffTab.tsx` wired in `AppRouter.tsx` |
| `scripts/verify-phase4-topology.ps1`, `.github/workflows/ci.yml` | Live Compose E2E script & CI lint/test coverage | ✓ VERIFIED | 562-line E2E script; CI runs `ruff` + `pytest` across `api`, `connectors`, `ai` |

### Key Link Verification

| From | To | Via | Status | Details |
| --- | --- | --- | --- | --- |
| `connectors/servicenow/sync.py` | Postgres `entities` & `entity_relationships` | `SELECT set_config('app.tenant_id', %s, true)` | ✓ WIRED | Merges CIs onto `host` entities and updates `connector_watermarks` |
| `gateway/cmd/gateway/main.go` | `otlp.Server` & `promwrite.Handler` | `DualAuthenticator` -> `sink.Sink` | ✓ WIRED | Serves `:4317` (gRPC) and `:4318` (HTTP `/v1/metrics`, `/v1/logs`, `/api/v1/write`) |
| `api/app/evaluator.py` | `ai/correlation/engine.py` | `correlate_alert_firing(cur, tenant_id, firing)` | ✓ WIRED | Gates `pending_notifications` on `corr.created` |
| `api/app/routers/topology.py` | `api/app/main.py` | `app.include_router(topology_router.router)` | ✓ WIRED | Exposes `/api/v1/topology`, `/api/v1/topology/cmdb-diff`, `/api/v1/connectors/servicenow/*` |
| `ui/packages/shell/src/router/AppRouter.tsx` | `ui/packages/mfe-topology` | `lazy(() => import('@hummingbird/mfe-topology'))` | ✓ WIRED | Registered on `case 'topology'` (`#/topology`) |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| --- | --- | --- | --- |
| Python lint (`api`, `connectors`, `ai`) | `api\.venv\Scripts\ruff.exe check api connectors ai` | `All checks passed!` (exit 0) | ✓ PASS |
| Python unit & correlation tests | `$env:PYTHONPATH=".;api"; api\.venv\Scripts\pytest.exe api/tests connectors/tests ai/tests -v` | `35 passed, 4 warnings in 2.82s` (exit 0) | ✓ PASS |
| Go `gateway/` vet & tests | `Push-Location gateway; go vet ./...; go test ./...` | 6/6 test packages passed (exit 0) | ✓ PASS |
| Go `storage/` vet & short tests | `Push-Location storage; go vet ./...; go test -short ./...` | All packages passed (exit 0) | ✓ PASS |
| UI TypeScript, Vitest & Vite build | `Push-Location ui; npm run lint; npm test; npm run build` | `tsc --noEmit` 0 errors; 2 files / 6 tests passed; 668 modules built in 1.19s | ✓ PASS |
| Live Podman Compose E2E (`04-05-SUMMARY.md`) | `scripts/verify-phase4-topology.ps1` (at `HEAD` `5e3ac5f`) | Documented pass in `04-05-SUMMARY.md:67-76`: PG `00004` + 4/4 RLS tests, ServiceNow sync (`matched=1`, `unmonitored=2`), OTLP+Prom `401` auth checks & ClickHouse ingest (`otlp=1`, `prom=1`), 100-alert storm -> `2` incidents / `100` `incident_alerts`, `/api/v1/topology` (`14` nodes, `10` edges, `2` incidents) | ✓ PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
| --- | --- | --- | --- | --- |
| `TOPO-01` | `04-01-PLAN.md` | Canonical OTel-aligned entity/relationship/alert/ticket model (`connectors/canonical/`) | ✓ SATISFIED | `connectors/canonical/models.py`, `connectors/tests/test_canonical.py` |
| `CONN-01` | `04-01-PLAN.md` | Read-only ServiceNow CMDB connector (`connectors/servicenow/`) incremental Postgres sync | ✓ SATISFIED | `connectors/servicenow/{client,mapper,sync,mock_server}.py`, `test_servicenow.py` |
| `INGEST-04` | `04-02-PLAN.md` | `gateway/` OTLP gRPC/HTTP ingestion and Prometheus remote-write endpoints | ✓ SATISFIED | `gateway/internal/{auth/bearer.go,otlp/server.go,promwrite/handler.go}`, `go test ./...` |
| `AI-01` | `04-03-PLAN.md` | Time-window + topology-proximity correlation (`ai/correlation/`) collapsing 100 -> `<= 5` | ✓ SATISFIED | `ai/correlation/engine.py`, `api/app/evaluator.py`, `00004_topology_correlation.sql` |
| `UI-03` | `04-04-PLAN.md` | `ui/` interactive Cytoscape.js (`3.35.0`) unified topology map & CMDB accuracy diff | ✓ SATISFIED | `ui/packages/mfe-topology/`, `TopologyView.test.tsx`, `npm run build` |

### Anti-Patterns Found

None. No `TBD`/`FIXME`/`XXX` debt markers or stub implementations found in Phase 4 deliverables.

### Human Verification Required

None — automated unit, build, RLS, and live Compose E2E checks cover all Phase 4 success criteria.

### Gaps Summary

No gaps found. All 4 Phase 4 roadmap success criteria, 5 requirements (`TOPO-01`, `CONN-01`, `INGEST-04`, `AI-01`, `UI-03`), and 4 context decisions (`D-01`–`D-04`) are verified in the codebase.

---

_Verified: 2026-12-05T14:12:40Z_
_Verifier: the agent (gsd-verifier)_
