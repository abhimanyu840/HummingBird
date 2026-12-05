# Roadmap: Hummingbird

## Overview

End-to-end build of Hummingbird from shared contracts and multi-tenant data schemas (Phase 1), through a proven end-to-end vertical slice with a hard Rust agent footprint gate (Phase 2), to full host/agentless collection (Phase 3), unified topology and ServiceNow CMDB correlation (Phase 4), deterministic + air-gapped LLM RCA and Tier-1 connectors (Phase 5), and multi-output agent + air-gapped Helm delivery (Phase 6).

## Phases

- [x] **Phase 1: Foundations, Contracts & Dev Stack** - Canonical Protobuf contracts, ClickHouse & Postgres+pgvector migrations, Podman Compose dev stack, and CI workflow (completed 2026-12-04)
- [x] **Phase 2: Vertical Slice & Agent Footprint Gate** - End-to-end metric flow (Rust agent -> mTLS Go gateway -> Kafka -> writer -> ClickHouse -> FastAPI -> React ECharts) with <= 7 MB binary / <= 10 MB RSS gate (completed 2026-12-05)
- [x] **Phase 3: MVP Host Collection, Agentless Collectors & Alerting** - Full Rust agent collectors/log tailing, Go agentless collectors (SNMP/WMI/SSH/K8s/Cloud), logs/events, alert evaluator, and 1,000-host load gate (completed 2026-12-05)
- [x] **Phase 4: Unified Topology, Alert Correlation & ServiceNow CMDB** - Canonical OTel entity model, read-only ServiceNow CMDB sync, OTLP/Prometheus ingest, alert storm correlation, and Cytoscape.js topology UI (completed 2026-12-05)
- [x] **Phase 5: Self-Hosted AI, Dynatrace/ManageEngine Connectors & Enterprise Hardening** - Deterministic + ML RCA, air-gapped vLLM/Ollama RAG with PII masking, Dynatrace + ManageEngine connectors, entity resolution, and SSO/RBAC/audit (completed 2026-12-05)
- [x] **Phase 6: Multi-Output Agent, PromQL Endpoint & Air-Gapped Helm Delivery** - Feature-flagged agent outputs, PromQL API, single Helm chart (k8s/OpenShift/RKE2/k3s + Lite), and offline air-gap bundle + 24h 500k metrics/sec soak test (completed 2026-12-06)

## Phase Details

### Phase 1: Foundations, Contracts & Dev Stack
**Goal:** Establish shared Protobuf contracts, multi-tenant ClickHouse and PostgreSQL+pgvector schemas, Podman Compose dev environment, and CI checks before building application services.
**Mode:** mvp
**Depends on:** Nothing (first phase)
**Requirements:** FOUND-01, FOUND-02, FOUND-03, FOUND-04
**Success Criteria** (what must be TRUE):
  1. `proto/hummingbird/ingest/v1/ingest.proto` defines versioned multi-tenant envelopes (`tenant_id`, `host_id`, `schema_version`) and compiles cleanly for Rust and Go.
  2. `podman compose -f deploy/compose/compose.yml up -d` starts Kafka KRaft, ClickHouse, PostgreSQL+pgvector, Valkey, and SeaweedFS healthy.
  3. ClickHouse and PostgreSQL initial migrations apply cleanly with zero errors, enforcing `Gorilla`+`ZSTD` on float gauges and Postgres RLS on `tenant_id`.
  4. `.github/workflows/ci.yml` defines lint/test jobs for Rust, Go, Python, and TypeScript.
**Plans:** 3 plans
Plans:
- [x] 01-01-PLAN.md — Canonical `hummingbird.ingest.v1` Protobuf contracts (`buf` v2) and committed Go stubs
- [x] 01-02-PLAN.md — `goose/v3` migration runner, ClickHouse telemetry schema, and PostgreSQL+pgvector RLS schema
- [x] 01-03-PLAN.md — Podman Compose dev stack (`standard`/`lite`), `.github/workflows/ci.yml`, and live integration verification

### Phase 2: Vertical Slice & Agent Footprint Gate
**Goal:** Prove one live host metric flowing end to end from the Rust agent through mTLS gRPC, Go gateway, Kafka, batch writer, ClickHouse, and FastAPI to a React ECharts chart, while meeting the agent footprint gate.
**Mode:** mvp
**UI hint**: yes
**Depends on:** Phase 1
**Requirements:** INGEST-01, INGEST-02, INGEST-03, API-01, UI-01
**Success Criteria** (what must be TRUE):
  1. Rust agent release binary is <= 7 MB and idle RSS is <= 10 MB with bounded SQLite WAL disk buffering enabled.
  2. Live metric from `agent` flows over mTLS gRPC -> `gateway` -> Kafka -> `storage/writer` -> ClickHouse `metrics_samples` with matching row counts.
  3. `GET /api/v1/metrics/query` enforces `tenant_id` isolation and returns the metric series to `ui/`.
  4. `ui/` renders the live metric in an ECharts time-series chart.
**Plans:** 5/5 plans executed
Plans:
- [x] 02-01-PLAN.md — Rust host agent workspace (`agent/`), bounded SQLite WAL, mTLS `tls-ring`, and footprint gate (`<= 7 MB` / `<= 10 MB`)
- [x] 02-02-PLAN.md — Dev mTLS PKI generator, Go `gateway/` (`Sink` for Kafka/Lite), and Go `storage/writer/` ClickHouse batch writer
- [x] 02-03-PLAN.md — Postgres `00002_auth_token_lookup.sql` (`SECURITY DEFINER`) and FastAPI `api/` (`/healthz`, `/metrics`, `/api/v1/metrics/query` + `/stream` SSE)
- [x] 02-04-PLAN.md — React 19 + TypeScript + Vite 8 + ECharts 6 Live Metrics dashboard (`ui/`)
- [x] 02-05-PLAN.md — Live Podman Compose vertical slice & footprint gate verification + `.github/workflows/ci.yml` updates

### Phase 3: MVP Host Collection, Agentless Collectors & Alerting
**Goal:** Expand the vertical slice into a deployable MVP with full Rust host collection, Go agentless protocol collectors, logs/events storage, rule-based alerting, and a 1,000-host load gate.
**Mode:** mvp
**UI hint**: yes
**Depends on:** Phase 2
**Requirements:** COLL-01, COLL-02, ALERT-01, UI-02, SCALE-01
**Success Criteria** (what must be TRUE):
  1. Rust agent supports process/service monitoring, log tailing with SQLite offset persistence, remote config pull, signed self-update with rollback, and external/WASM checks.
  2. Go agentless collectors (`snmp`, `wmi`, `ssh`, `k8s`, `cloud`) collect metrics using Vault-backed per-tenant credentials with rate-limiting and sharding.
  3. Stateless alert evaluator evaluates rules over ClickHouse/streams, persists incidents in Postgres, and fires webhook/ITSM notifications.
  4. `ui/` displays host inventory, log explorer, alert rule builder, and incident list views.
  5. 1,000-host simulated load test sustains >= 50k metrics/sec with zero dropped batches on graceful restart and 100% cross-tenant isolation tests passing.
**Plans:** 5/5 plans executed
Plans:
- [x] 03-01-PLAN.md — Rust `agent/` expansion (process/service metrics, rotation-safe SQLite log tailing, `PullConfig`, `ring` Ed25519 self-update + rollback, external/WASM checks) + footprint gate (`COLL-01`)
- [x] 03-02-PLAN.md — Go `collectors/` module (SNMP v2c/v3, WinRM/WMI, SSH, K8s, Cloud) with Vault KVv2 `CredentialProvider`, rate-limiting, and FNV-1a sharding (`COLL-02`)
- [x] 03-03-PLAN.md — ClickHouse `00002_logs_events.sql`, multi-topic `gateway/` + `storage/writer/`, `ConfigService/PullConfig`, `api/` logs/hosts/alerts CRUD, stateless evaluator + SSRF-safe webhooks (`ALERT-01`)
- [x] 03-04-PLAN.md — React `ui/` expansion: Host Inventory, Log Explorer, Alert Rule Builder, and Incident List views + Vitest tests (`UI-02`)
- [x] 03-05-PLAN.md — 1,000-host `>= 50k metrics/sec` load & graceful-restart zero-drop test, 100% cross-tenant isolation suite, and CI `-race` updates (`SCALE-01`)

### Phase 4: Unified Topology, Alert Correlation & ServiceNow CMDB
**Goal:** Build the canonical OTel-aligned topology model, read-only ServiceNow CMDB connector, OTLP/Prometheus ingestion, alert storm correlation, and interactive Cytoscape.js topology map.
**Mode:** mvp
**UI hint**: yes
**Depends on:** Phase 3
**Requirements:** TOPO-01, CONN-01, INGEST-04, AI-01, UI-03
**Success Criteria** (what must be TRUE):
  1. ServiceNow CMDB CIs and relationships sync incrementally into Postgres and merge with agent-discovered hosts in the canonical model.
  2. `gateway/` ingests OTLP gRPC/HTTP and Prometheus remote-scrape/receive metrics.
  3. 100 correlated raw alerts collapse into <= 5 incidents with topology/time-window evidence links.
  4. `ui/` renders an interactive Cytoscape.js topology graph and CMDB accuracy diff view.
**Plans:** 5/5 plans executed
Plans:
- [x] 04-01-PLAN.md — Canonical OTel inventory model (`connectors/canonical/`) and ServiceNow CMDB incremental connector (`connectors/servicenow/`) (`TOPO-01`, `CONN-01`)
- [x] 04-02-PLAN.md — Go `gateway/` OTLP gRPC (`:4317`), OTLP HTTP (`:4318`), Prometheus remote-write (`POST /api/v1/write`), and dual-auth (`INGEST-04`)
- [x] 04-03-PLAN.md — Postgres `00004_topology_correlation.sql`, 5m + 2-hop alert correlation (`ai/correlation/`), and `api/` topology/CMDB-diff/ServiceNow routes (`AI-01`)
- [x] 04-04-PLAN.md — Cytoscape.js `3.35.0` `@hummingbird/mfe-topology` (`#/topology`) + CMDB Accuracy Diff tab (`UI-03`)
- [x] 04-05-PLAN.md — Postgres RLS tests, live Podman Compose Phase 4 E2E (`scripts/verify-phase4-topology.ps1`), and CI updates

### Phase 5: Self-Hosted AI, Dynatrace/ManageEngine Connectors & Enterprise Hardening
**Goal:** Deliver deterministic + classical ML RCA, air-gapped vLLM/Ollama RAG explanations, Dynatrace and ManageEngine connectors, entity resolution, and enterprise SSO/RBAC/audit controls.
**Mode:** mvp
**UI hint**: yes
**Depends on:** Phase 4
**Requirements:** AI-02, AI-03, CONN-02, CONN-03, SEC-01
**Success Criteria** (what must be TRUE):
  1. Injected downstream fault produces a deterministic RCA root cause plus plain-English air-gapped LLM summary with cited metric/topology evidence offline (no internet).
  2. Dynatrace Environment v2 / Smartscape and ManageEngine OpManager connectors sync read-only entities/metrics into the canonical model.
  3. Entity resolution merges multi-source entities with confidence scores, source-of-truth rules, and manual merge/split UI.
  4. OIDC/SAML SSO, granular RBAC, immutable audit logs, and cross-tenant security tests pass.
**Plans:** 5/5 plans executed
Plans:
- [x] 05-01-PLAN.md — Postgres `00005_rca_resolution_enterprise.sql`, Dynatrace & ManageEngine connectors, and weighted entity resolution (`CONN-02`, `CONN-03`)
- [x] 05-02-PLAN.md — Deterministic upstream BFS + ClickHouse z-score/EWMA RCA (`ai/rca/`) and PII-masked, citation-verified LLM/RAG (`ai/llm/`) (`AI-02`, `AI-03`)
- [x] 05-03-PLAN.md — OIDC/SAML SSO, RBAC, immutable `audit_logs` writer, and RCA/Resolution/Enterprise FastAPI routers (`SEC-01`)
- [x] 05-04-PLAN.md — AI Evidence Drawer (`mfe-incidents`) and `@hummingbird/mfe-admin` (`#/admin`) for Resolution, Audit Logs, and SSO (`SEC-01`, `CONN-03`, `AI-02`)
- [x] 05-05-PLAN.md — Postgres `00005` RLS + `audit_logs` immutability tests, live Podman Compose E2E (`verify-phase5-ai-enterprise.ps1`), and CI verification (`AI-02`, `AI-03`, `CONN-02`, `CONN-03`, `SEC-01`)

### Phase 6: Multi-Output Agent, PromQL Endpoint & Air-Gapped Helm Delivery
**Goal:** Complete multi-output Rust agent feature flags, PromQL compatibility, single Helm chart (including Lite profile), and offline air-gap bundle verified at 500k metrics/sec.
**Mode:** mvp
**Depends on:** Phase 5
**Requirements:** EDGE-01, API-02, DELIV-01, DELIV-02
**Success Criteria** (what must be TRUE):
  1. Rust agent builds with feature-flagged outputs (OTLP, Prometheus remote write, customer Kafka, syslog, HTTP, file).
  2. `api/` serves PromQL-compatible queries backed by ClickHouse rollups.
  3. Disconnected k3s/k8s install from `deploy/airgap/` bundle succeeds in under 30 minutes via `deploy/helm/`.
  4. 10,000-host (~500k metrics/sec) soak test passes for 24h.
**Plans:** 4/4 plans executed
Plans:
- [x] 06-01-PLAN.md — Multi-output Rust agent (`OutputSink`, `dest_id` queues, default `native-grpc`/`file`/`syslog`/`http` + opt-in `otlp`/`prom-remote-write`/`kafka`, footprint gate) (`EDGE-01`)
- [x] 06-02-PLAN.md — Pure-Python PromQL parser & ClickHouse rollup compiler (`/api/v1/query`, `/api/v1/query_range`, `/api/v1/series`, `/api/v1/labels`) (`API-02`)
- [x] 06-03-PLAN.md — Single multi-platform Helm chart (`standard` Strimzi KRaft, `lite`, `openshift` `restricted-v2`) (`DELIV-01`)
- [x] 06-04-PLAN.md — Offline air-gap bundle builder (`deploy/airgap/`), 500k/sec soak harness (`tests/load/`), CI & Phase 6 E2E verification (`DELIV-02`)

## Progress

| Phase | Plans Complete | Status | Completed |
|---|---|---|---|
| 1. Foundations, Contracts & Dev Stack | 3/3 | Complete | 2026-12-04 |
| 2. Vertical Slice & Agent Footprint Gate | 5/5 | Complete | 2026-12-05 |
| 3. MVP Host Collection, Agentless Collectors & Alerting | 5/5 | Complete | 2026-12-05 |
| 4. Unified Topology, Alert Correlation & ServiceNow CMDB | 5/5 | Complete | 2026-12-05 |
| 5. Self-Hosted AI, Dynatrace/ManageEngine Connectors & Enterprise Hardening | 5/5 | Complete | 2026-12-05 |
| 6. Multi-Output Agent, PromQL Endpoint & Air-Gapped Helm Delivery | 4/4 | Complete | 2026-12-06 |