# Hummingbird

## What This Is

Hummingbird is a lightweight, hybrid, self-hosted enterprise observability and correlation platform that sits on top of existing tools (Dynatrace, ManageEngine, ServiceNow CMDB) with AI that never leaves the customer network. It pairs a sub-10 MB Rust host agent and Go agentless collectors with unified multi-source topology, deterministic-first root-cause analysis (RCA), and air-gapped LLM explanations — targeting 10,000 hosts (~500k metrics/sec) on-prem/air-gapped first, plus a single-node Lite profile.

## Core Value

Deliver accurate, deterministic-first topology correlation and root-cause analysis across hybrid agent, agentless, and CMDB/monitoring sources inside the customer's own network — starting from a sub-10 MB Rust host agent and high-throughput Go/ClickHouse ingestion pipeline.

## Requirements

### Validated

(None yet — ship to validate)

### Active

- [ ] **FOUND-01**: Canonical Protobuf/gRPC ingestion contract (`proto/hummingbird/ingest/v1/ingest.proto`) with `tenant_id`, `host_id`, and `schema_version` on every envelope
- [ ] **FOUND-02**: Multi-tenant ClickHouse (`26.8 LTS`) and PostgreSQL (`19` + `pgvector 0.8.7` + RLS) initial migrations with `Gorilla`+`ZSTD` for float gauges and `Delta`+`ZSTD` for timestamps/counters
- [ ] **FOUND-03**: Local Podman dev stack (`deploy/compose/compose.yml`) with Kafka (`4.3.x` KRaft), ClickHouse, PostgreSQL+pgvector, Valkey (`9.2.1`), and SeaweedFS (`4.x`), plus CI workflow (`.github/workflows/ci.yml`)
- [ ] **INGEST-01**: Sub-10 MB RSS (<= 7 MB release binary) Rust host agent (`agent/`) collecting host metrics with bounded SQLite WAL disk buffering and mTLS gRPC transport
- [ ] **INGEST-02**: High-throughput Go mTLS ingestion gateway (`gateway/`) validating `tenant_id` claims and publishing bounded batches to the queue abstraction (`kafka` / `lite`)
- [ ] **INGEST-03**: Go batch writer (`storage/writer/`) consuming from queue and batch-inserting `metrics_series` and `metrics_samples` into ClickHouse
- [ ] **API-01**: FastAPI control-plane (`api/`) with storage abstraction, `/healthz`, `/metrics`, and tenant-enforced `GET /api/v1/metrics/query`
- [ ] **UI-01**: React (`19.3.1`) + TypeScript + Vite (`8.3.8`) frontend (`ui/`) rendering live ECharts (`6.1.0`) time-series charts from `/api/v1/metrics/query`
- [ ] **COLL-01**: Full Rust agent host collection (processes/services, log tailing with SQLite offset persistence, remote config pull, signed self-update with rollback, external/WASM check runner)
- [ ] **COLL-02**: Go agentless collectors (`collectors/` for SNMP v2c/v3, WMI/WinRM, SSH, K8s, Cloud) with Vault-backed per-tenant credentials, rate-limiting, and tenant/site sharding
- [ ] **ALERT-01**: ClickHouse `logs` and `events` tables, stateless alert evaluator, alert rule CRUD, incident persistence in Postgres, and webhook/ITSM notifications
- [ ] **UI-02**: Host inventory, log explorer, alert rule builder, and incident list views in `ui/`
- [ ] **TOPO-01**: Canonical OTel-aligned entity/relationship/alert/ticket model (`connectors/canonical/`) and read-only ServiceNow CMDB connector (`connectors/servicenow/`)
- [ ] **INGEST-04**: OTLP gRPC/HTTP ingestion and Prometheus remote-scrape/receive endpoints in `gateway/`
- [ ] **AI-01**: Time-window + topology-proximity alert correlation (`ai/correlation/`) collapsing alert storms into incidents
- [ ] **UI-03**: Interactive Cytoscape.js (`3.35.0`) unified topology map and CMDB accuracy diff view
- [ ] **AI-02**: Deterministic topology + classical ML RCA engine (`ai/rca/`) producing ranked root-cause candidates with mandatory evidence paths
- [ ] **AI-03**: Air-gapped LLM & RAG service (`ai/llm/`) supporting vLLM (`v0.34.0` GPU) and Ollama (`v0.40.x` GGUF CPU fallback), `pgvector` HNSW retrieval, strict PII masking, and read-only validated queries
- [ ] **CONN-01**: Read-only Dynatrace Environment v2 / Smartscape and ManageEngine OpManager REST connectors (`connectors/dynatrace/`, `connectors/manageengine/`)
- [ ] **CONN-02**: Entity resolution engine (`connectors/resolution/`) with confidence scoring, field-level source-of-truth rules, and manual merge/split UI
- [ ] **SEC-01**: OIDC/SAML SSO, granular RBAC, immutable admin/write-back audit logs, and AI evidence drawer in `api/` and `ui/`
- [ ] **EDGE-01**: Multi-output Rust agent (`agent/` Cargo feature flags for OTLP, Prometheus remote write, customer Kafka, syslog, HTTP, file) and PromQL-compatible query endpoint in `api/`
- [ ] **DELIV-01**: Single Helm chart (`deploy/helm/` for k8s, OpenShift, RKE2, k3s with Strimzi KRaft + Lite profile) and air-gapped offline bundle builder (`deploy/airgap/`)

### Out of Scope

- **InfluxDB as primary store** — rejected in favor of ClickHouse MergeTree (`init.md:69`)
- **ZooKeeper-based Kafka** — Kafka 4.0+ / Strimzi >= 0.46.0 removed ZooKeeper; KRaft-only (`init.md:51,71`)
- **Python on high-throughput ingestion path** — prohibited; Go handles 500k metrics/sec (`init.md:48,74`)
- **Direct agent-to-DB writes** — agents communicate only with `gateway/` over mTLS (`init.md:89,190-192`)
- **Deep code-level APM / eBPF auto-instrumentation** — explicitly out of scope for v1 (`init.md:344`)
- **AIX/Solaris/mainframe native agent** — covered via agentless collectors only (`init.md:143,348`)
- **Qdrant vector DB in v1** — `pgvector` HNSW handles <= 10M vectors for v1; Qdrant reserved only if scale exceeds 10M+ (`init.md:65`)

## Context

- **Repo state:** 0 commits on `main` (`origin`: `https://github.com/abhimanyu840/HummingBird.git`); specification in `init.md` (468 lines), architecture research in `ai-workspace/plans/hummingbird-architecture-research.md`, and E2E plan in `ai-workspace/plans/hummingbird-e2e-plan.md`.
- **Verified local toolchain (Windows 11):** `rustc 1.94.0`, `cargo 1.94.0`, `go 1.26.1`, `python 3.11.9`, `node v24.10.0`, `npm 11.6.1`, `podman 6.2.0` (`podman compose` -> `Docker Compose v5.0.2`), `kubectl v1.34.1`. `helm` and `pnpm` are absent locally (UI standardizes on `npm`; Helm validation runs in CI/container unless `helm` is installed before Phase 5).
- **Scale & footprint targets:** 10,000 hosts (~500k metrics/sec) enterprise target + single-node Lite profile; Rust agent <= 7 MB release binary and <= 10 MB idle RSS.

## Constraints

- **Multi-tenancy**: Every table, Kafka topic, query, and API endpoint enforces `tenant_id`; cross-tenant isolation tests are mandatory (`init.md:36,307`).
- **Agent isolation**: Agents talk only to `gateway/` over mTLS; never embed ClickHouse/Postgres drivers or DB credentials in `agent/`.
- **Bounded resources**: All buffers, queues, retries, and SQLite disk caches must enforce hard caps and oldest-first eviction (`init.md:118,397`).
- **Rust discipline**: `[profile.release]` uses `opt-level = "z"`, `lto = true`, `codegen-units = 1`, `panic = "abort"`, `strip = true`; no `unsafe` or `unwrap()` in production code.
- **Security human-review gate**: Auth/SSO, agent enrollment/tokens, update signing, RBAC/tenancy, Vault secrets, and dynamic SQL require human review before merge (`init.md:292-312`).

## Key Decisions

| Decision | Rationale | Outcome |
|---|---|---|
| Contracts first (Phase 0) + Vertical slice (Phase 1) before horizontal expansion | Proves end-to-end ingestion and <10 MB Rust agent footprint gate before adding collectors/connectors (`init.md:360`) | — Pending |
| ClickHouse `Gorilla`+`ZSTD` for float gauges, `Delta`+`ZSTD` for timestamps/counters; no `LowCardinality` on `series_id`/`host_id` | Prevents compression/CPU degradation on high-cardinality float telemetry | — Pending |
| Podman (`podman compose`) for local dev; `npm` for `ui/` | Verified available on Windows 11 host (`podman 6.2.0`, `npm 11.6.1`); `pnpm` absent | — Pending |
| ServiceNow CMDB first (read-only), then Dynatrace + ManageEngine | Establishes canonical OTel-aligned entity/CI model early (`hummingbird-e2e-plan.md`) | — Pending |
| Deterministic topology/ML RCA first; air-gapped vLLM GPU + Ollama GGUF CPU fallback | Explainable evidence-backed RCA with zero external SaaS leakage (`init.md:30-31,246-259`) | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-12-05 after initialization*
