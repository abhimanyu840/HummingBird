# Requirements: Hummingbird

**Defined:** 2026-12-05
**Core Value:** Deliver accurate, deterministic-first topology correlation and root-cause analysis across hybrid agent, agentless, and CMDB/monitoring sources inside the customer's own network — starting from a sub-10 MB Rust host agent and high-throughput Go/ClickHouse ingestion pipeline.

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases.

### Foundations & Contracts (Phase 1)

- [x] **FOUND-01**: Canonical Protobuf/gRPC ingestion contract (`proto/hummingbird/ingest/v1/ingest.proto`) carries `tenant_id`, `host_id`, and `schema_version` on every envelope
- [x] **FOUND-02**: ClickHouse (`26.8 LTS`) initial migration defines `metrics_series` (`LowCardinality` labels only, no `LowCardinality` on `series_id`/`host_id`) and `metrics_samples` (`Gorilla`+`ZSTD` for float gauges, `Delta`+`ZSTD` for timestamps/counters, TTL, 1m/5m/1h rollups)
- [x] **FOUND-03**: PostgreSQL (`19` + `pgvector 0.8.7`) initial migration defines multi-tenant tables (`tenants`, `users`, `roles`, `api_tokens`, `audit_logs`, `entities`, `entity_relationships`, `alert_rules`, `incidents`, `connectors`, `rag_documents` HNSW) with Row-Level Security
- [x] **FOUND-04**: Local Podman dev stack (`deploy/compose/compose.yml`) starts Kafka (`4.3.x` KRaft), ClickHouse, PostgreSQL+pgvector, Valkey (`9.2.1`), and SeaweedFS (`4.x`) healthy, and `.github/workflows/ci.yml` runs per-language lint/test gates

### Vertical Slice & Footprint Gate (Phase 2)

- [x] **INGEST-01**: Rust host agent (`agent/`) collects host metrics, buffers in bounded SQLite WAL with oldest-first eviction, ships over mTLS gRPC, and stays <= 7 MB release binary and <= 10 MB idle RSS
- [x] **INGEST-02**: Go ingestion gateway (`gateway/`) terminates mTLS, validates `tenant_id` claims, bounds in-memory batches, and publishes to the queue abstraction (`kafka` / `lite`)
- [x] **INGEST-03**: Go batch writer (`storage/writer/`) consumes from the queue and batch-inserts `metrics_series` and `metrics_samples` into ClickHouse
- [x] **API-01**: FastAPI control plane (`api/`) exposes `/healthz`, `/metrics`, and tenant-enforced `GET /api/v1/metrics/query` over a storage abstraction layer
- [x] **UI-01**: React (`19.3.1`) + TypeScript + Vite (`8.3.8`) app (`ui/`) renders a live ECharts (`6.1.0`) time-series chart from `/api/v1/metrics/query`

### MVP Collection & Alerting (Phase 3)

- [x] **COLL-01**: Rust agent collects processes/services, tails logs with SQLite offset persistence, pulls remote config, supports signed self-update with rollback, and runs external/WASM checks
- [x] **COLL-02**: Go agentless collectors (`collectors/` for SNMP v2c/v3, WMI/WinRM, SSH, K8s, Cloud) fetch Vault-backed per-tenant credentials with rate-limiting, backoff, and tenant/site sharding
- [x] **ALERT-01**: ClickHouse `logs`/`events` tables, alert rule CRUD, and stateless alert evaluator persist incidents in Postgres and dispatch webhooks/ITSM notifications
- [x] **UI-02**: `ui/` provides host inventory, log explorer, alert rule builder, and incident list views
- [x] **SCALE-01**: 1,000-host simulated load test sustains >= 50k metrics/sec with zero dropped batches on graceful restart and 100% cross-tenant isolation test pass rate

### Unified Topology & ServiceNow CMDB (Phase 4)

- [x] **TOPO-01**: Canonical OTel-aligned entity/relationship/alert/ticket model (`connectors/canonical/`) normalizes multi-source inventory
- [x] **CONN-01**: Read-only ServiceNow CMDB connector (`connectors/servicenow/`) syncs CIs and relationships incrementally into Postgres
- [x] **INGEST-04**: `gateway/` supports OTLP gRPC/HTTP ingestion and Prometheus remote-scrape/receive endpoints
- [x] **AI-01**: Time-window + topology-proximity correlation (`ai/correlation/`) collapses alert storms (100 raw alerts -> <= 5 incidents with evidence links)
- [x] **UI-03**: `ui/` renders an interactive Cytoscape.js (`3.35.0`) unified topology map and CMDB accuracy diff view

### Self-Hosted AI, Tier-1 Connectors & Hardening (Phase 5)

- [x] **AI-02**: Deterministic topology + classical ML RCA engine (`ai/rca/`) produces ranked root-cause candidates with mandatory evidence paths
- [x] **AI-03**: Air-gapped LLM & RAG service (`ai/llm/`) supports vLLM (`v0.34.0` GPU) and Ollama (`v0.40.x` GGUF CPU fallback), `pgvector` retrieval, strict PII masking, and read-only validated queries
- [x] **CONN-02**: Read-only Dynatrace Environment v2 / Smartscape and ManageEngine OpManager REST connectors (`connectors/dynatrace/`, `connectors/manageengine/`) sync into the canonical model
- [x] **CONN-03**: Entity resolution engine (`connectors/resolution/`) merges entities by hostname/FQDN/IP/serial/cloud ID with confidence scores, source-of-truth rules, and manual merge/split UI
- [x] **SEC-01**: `api/` and `ui/` enforce OIDC/SAML SSO, granular RBAC, immutable admin/write-back audit logs, and an AI evidence drawer

### Multi-Output Agent, PromQL & Air-Gapped Delivery (Phase 6)

- [x] **EDGE-01**: Rust agent supports Cargo feature-flagged output traits for OTLP, Prometheus remote write, customer Kafka, syslog, HTTP, and file
- [x] **API-02**: `api/` provides a PromQL-compatible query endpoint backed by ClickHouse rollups
- [x] **DELIV-01**: Single Helm chart (`deploy/helm/`) supports k8s, OpenShift (non-root, read-only rootfs), RKE2, and k3s with Strimzi KRaft CRDs and a Lite profile (`ClickHouse + Postgres`, no Kafka)
- [x] **DELIV-02**: Offline air-gap bundle builder (`deploy/airgap/`) packages OCI tarballs, Helm `.tgz`, language caches, quantized GGUF models, SBOMs, and runbooks for <30 min disconnected install and 24h 500k metrics/sec soak test

## v2 Requirements

Deferred to future release. Tracked but not in current roadmap.

- **AI-04**: Optional Qdrant vector store backend if incident/runbook embeddings exceed 10M+ vectors
- **AI-05**: Guarded remediation/write-back actions with multi-step human approval workflows

## Out of Scope

| Feature | Reason |
|---|---|
| InfluxDB primary telemetry store | Rejected in favor of ClickHouse MergeTree (`init.md:69`) |
| ZooKeeper-based Kafka | Kafka 4.0+ / Strimzi >= 0.46.0 removed ZooKeeper; KRaft-only (`init.md:51,71`) |
| Python on high-throughput ingestion path | Prohibited; Go handles 500k metrics/sec (`init.md:48,74`) |
| Direct agent-to-DB writes | Agents communicate only with `gateway/` over mTLS (`init.md:89,190-192`) |
| Deep code-level APM / eBPF auto-instrumentation | Explicitly out of scope for v1 (`init.md:344`) |
| AIX/Solaris/mainframe native agent | Covered via agentless collectors only (`init.md:143,348`) |

## Traceability

| Requirement | Phase | Status |
|---|---|---|
| FOUND-01 | Phase 1 | Complete |
| FOUND-02 | Phase 1 | Complete |
| FOUND-03 | Phase 1 | Complete |
| FOUND-04 | Phase 1 | Complete |
| INGEST-01 | Phase 2 | Complete |
| INGEST-02 | Phase 2 | Complete |
| INGEST-03 | Phase 2 | Complete |
| API-01 | Phase 2 | Complete |
| UI-01 | Phase 2 | Complete |
| COLL-01 | Phase 3 | Complete |
| COLL-02 | Phase 3 | Complete |
| ALERT-01 | Phase 3 | Complete |
| UI-02 | Phase 3 | Complete |
| SCALE-01 | Phase 3 | Complete |
| TOPO-01 | Phase 4 | Complete |
| CONN-01 | Phase 4 | Complete |
| INGEST-04 | Phase 4 | Complete |
| AI-01 | Phase 4 | Complete |
| UI-03 | Phase 4 | Complete |
| AI-02 | Phase 5 | Complete |
| AI-03 | Phase 5 | Complete |
| CONN-02 | Phase 5 | Complete |
| CONN-03 | Phase 5 | Complete |
| SEC-01 | Phase 5 | Complete |
| EDGE-01 | Phase 6 | Complete |
| API-02 | Phase 6 | Complete |
| DELIV-01 | Phase 6 | Complete |
| DELIV-02 | Phase 6 | Complete |

**Coverage:**
- v1 requirements: 28 total
- Mapped to phases: 28
- Unmapped: 0

---
*Requirements defined: 2026-12-05*
*Last updated: 2026-12-06 after Phase 6 verification*