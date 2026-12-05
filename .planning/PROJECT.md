# Hummingbird

## What This Is

Hummingbird is a lightweight, hybrid, self-hosted enterprise observability and correlation platform that sits on top of existing tools (Dynatrace, ManageEngine, ServiceNow CMDB) with AI that never leaves the customer network. It pairs a sub-10 MB Rust host agent and Go agentless collectors with unified multi-source topology, deterministic-first root-cause analysis (RCA), and air-gapped LLM explanations — targeting 10,000 hosts (~500k metrics/sec) on-prem/air-gapped first, plus a single-node Lite profile.

## Core Value

Deliver accurate, deterministic-first topology correlation and root-cause analysis across hybrid agent, agentless, and CMDB/monitoring sources inside the customer's own network — starting from a sub-10 MB Rust host agent and high-throughput Go/ClickHouse ingestion pipeline.

## Requirements

### Validated

- ✓ **FOUND-01..04**: Canonical `hummingbird.ingest.v1` Protobuf/gRPC contracts, ClickHouse `26.8 LTS` + PostgreSQL `19`/`pgvector` RLS schemas, Podman Compose (`standard` + `lite`), and CI workflow — v1.0 (Phase 1)
- ✓ **INGEST-01..03, API-01, UI-01**: Sub-10 MB Rust host agent (`2.51 MB` binary / `7.05 MB` RSS), mTLS SPIFFE SAN Go gateway, ClickHouse batch writer, FastAPI `/query` + SSE `/stream`, and React/ECharts UI — v1.0 (Phase 2)
- ✓ **COLL-01..02, ALERT-01, UI-02, SCALE-01**: Rust process/service/log-tailing/Ed25519 self-update/exec+WASM checks (`2.55 MB` / `7.58 MB`), Go agentless collectors (`snmp`, `winrm`, `ssh`, `k8s`, `cloud` + Vault), ClickHouse `logs`/`events` + stateless evaluator + SSRF-safe webhooks, MFE+StyleX+RTK console, and `91,737.41 metrics/sec` zero-drop load + `6/6` cross-tenant isolation — v1.0 (Phase 3)
- ✓ **TOPO-01, CONN-01, INGEST-04, AI-01, UI-03**: Canonical OTel model + ServiceNow CMDB incremental sync, gateway OTLP gRPC/HTTP + Prometheus remote-write with dual auth, 5m + 2-hop topology alert correlation (`100 -> 2` incidents), and `@hummingbird/mfe-topology` Cytoscape.js + CMDB Diff UI — v1.0 (Phase 4)
- ✓ **AI-02..03, CONN-02..03, SEC-01**: Deterministic BFS + z-score/EWMA RCA, air-gapped vLLM/Ollama/template RAG with PII masking & citation stripping, Dynatrace + ManageEngine connectors, weighted entity resolution merge/split, OIDC/SAML SSO + RBAC + immutable `audit_logs` trigger, and AI Evidence Drawer + `@hummingbird/mfe-admin` — v1.0 (Phase 5)
- ✓ **EDGE-01, API-02, DELIV-01..02**: Multi-output Rust agent (`native-grpc`, `file`, `syslog`, `http` default at `2.70 MB` / `7.65 MB` + opt-in `otlp`, `prom-remote-write`, `kafka`), Grafana-compatible PromQL API over ClickHouse rollups, single Helm chart (`standard`/`lite`/`openshift`) validated via `alpine/helm`, and `deploy/airgap/` bundle builder + CycloneDX 1.5 SBOM + 500k/sec soak harness — v1.0 (Phase 6)
- ✓ **AGENT-V2-01..04**: Fast/slow cadence split + O(N) top-N process scan + CPU/RAM guardrails (`HUMMINGBIRD_MAX_MEM_MB`, `HUMMINGBIRD_MAX_CPU_PCT`), Windows/Linux disk + network + load metrics, optional feature-flagged `clickhouse-http` (`RowBinary`) & `postgres` (`pgwire` v3) direct DB sinks (`2.76 MiB` release binary, zero new crates), and live SSE push streaming (`agent` -> `gateway` `live.Hub` -> `api` relay -> `ui` `Live Push`) — v2.1 (2026-12-06)

### Active

- **SAAS-01 (Charcoal SaaS Shell & Design System):** Charcoal-black (`#121417`) dark theme + Alabaster light theme, self-hosted `@fontsource/plus-jakarta-sans` & `@fontsource/jetbrains-mono`, collapsible left rail, `Cmd+K` command palette, tenant/workspace switcher, SSO/token sign-in modal, and Live vs. MNC Pitch Demo mode (`#/overview` default).
- **SAAS-02 (Connections & Data Sources Backend):** Postgres `00006_saas_connections.sql` (`FORCE ROW LEVEL SECURITY`) + FastAPI `/api/v1/connections/*` & `/api/v1/overview` for DB connections, connector configs, live connection tests, agent enrollment tokens, and AI engine settings.
- **SAAS-03 (Babylon.js 3D Fleet & Topology Twins):** Tree-shaken `@babylonjs/core` ES6 `BabylonCanvas` with WebGL2/2D fallback & `prefers-reduced-motion`, powering the 3D Fleet Cluster Twin (`#/overview`) and 3D Service/Infrastructure Topology & Blast-Radius Twin (`#/topology`, with 2D Cytoscape toggle).
- **SAAS-04 (Connections & Data Sources Hub UI):** `@hummingbird/mfe-connections` (`#/connections`) covering Databases & Storage (ClickHouse, Postgres, Valkey, SeaweedFS), Enterprise Connectors & Agentless Collectors, Host Agent Onboarding Wizard, and AI/LLM Engine config.
- **SAAS-05 (PromQL Studio & Operational MFE Polish):** PromQL query editor in `@hummingbird/mfe-metrics` wired to `api/app/routers/promql.py` + Charcoal SaaS polish, accessible responsive tables, and native `<dialog>`/`popover` drawers across `mfe-hosts`, `mfe-logs`, `mfe-alerts`, `mfe-incidents`, and `mfe-admin`.

### Out of Scope

- **InfluxDB as primary store** — rejected in favor of ClickHouse MergeTree (`init.md:69`)
- **ZooKeeper-based Kafka** — Kafka 4.0+ / Strimzi >= 0.46.0 removed ZooKeeper; KRaft-only (`init.md:51,71`)
- **Python on high-throughput ingestion path** — prohibited; Go handles 500k metrics/sec (`init.md:48,74`)
- **Direct agent-to-DB writes** — agents communicate only with `gateway/` over mTLS (`init.md:89,190-192`)
- **Deep code-level APM / eBPF auto-instrumentation** — explicitly out of scope for v1 (`init.md:344`)
- **AIX/Solaris/mainframe native agent** — covered via agentless collectors only (`init.md:143,348`)
- **Qdrant vector DB in v1** — `pgvector` HNSW handles <= 10M vectors for v1; Qdrant reserved only if scale exceeds 10M+ (`init.md:65`)

## Context

- **v1.0 MVP shipped (2026-12-06):** 6 phases, 27 plans, 28/28 v1 requirements implemented across `proto/`, `storage/`, `agent/`, `gateway/`, `collectors/`, `connectors/`, `ai/`, `api/`, `ui/`, `deploy/`, and `tests/`.
- **Verified local toolchain (Windows 11):** `rustc 1.94.0`, `go 1.26.1`, `python 3.11.9`, `node v24.10.0`, `npm 11.6.1`, `podman 6.2.0`, `kubectl v1.34.1`. (`helm` validated via `alpine/helm` container; `-race` Go tests run in Linux CI.)
- **Target-hardware items remaining:** Full 24h `500k metrics/sec` soak run and live disconnected `k3s`/`k8s` `< 30 min` install timing on target cluster hardware.

## Constraints

- **Multi-tenancy**: Every table, Kafka topic, query, and API endpoint enforces `tenant_id`; cross-tenant isolation tests are mandatory (`init.md:36,307`).
- **Agent isolation**: Agents talk only to `gateway/` over mTLS; never embed ClickHouse/Postgres drivers or DB credentials in `agent/`.
- **Bounded resources**: All buffers, queues, retries, and SQLite disk caches must enforce hard caps and oldest-first eviction (`init.md:118,397`).
- **Rust discipline**: `[profile.release]` uses `opt-level = "z"`, `lto = true`, `codegen-units = 1`, `panic = "abort"`, `strip = true`; no `unsafe` or `unwrap()` in production code.
- **Security human-review gate**: Auth/SSO, agent enrollment/tokens, update signing, RBAC/tenancy, Vault secrets, and dynamic SQL require human review before merge (`init.md:292-312`).

## Key Decisions

| Decision | Rationale | Outcome |
|---|---|---|
| Contracts first + Vertical slice before horizontal expansion | Proved end-to-end ingestion and `<10 MB` Rust agent footprint (`2.70 MB` binary / `7.65 MB` RSS) before scaling out | ✓ Good |
| ClickHouse `Gorilla`+`ZSTD` for float gauges, `Delta`+`ZSTD` for timestamps/counters; no `LowCardinality` on `series_id`/`host_id` | Prevented compression/CPU degradation and powered PromQL rollups | ✓ Good |
| Podman (`podman compose`) for local dev; `npm` workspaces MFE + StyleX + RTK for `ui/` | Verified locally on Windows 11 with `alpine/helm` container validation | ✓ Good |
| ServiceNow CMDB first (read-only), then Dynatrace + ManageEngine + weighted resolution | Unified canonical OTel entity/CI graph with confidence scoring and merge/split | ✓ Good |
| Deterministic topology/ML RCA first; air-gapped vLLM/Ollama/template RAG with PII masking | Zero external SaaS leakage and 100% cited evidence paths | ✓ Good |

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
*Last updated: 2026-12-06 after v1.0 milestone completion*
