# PROJECT CONTEXT: Hybrid Enterprise Observability & Correlation Platform

> Give this file to the AI at the start of EVERY session. Follow it strictly.
> If a request conflicts with this file, STOP and ask before proceeding.

---

## 1. What We Are Building

An enterprise monitoring platform that combines:
- **Dynatrace-level insight** (topology, correlation, AI root cause)
- **ManageEngine-level flexibility** (agentless collection, ITSM integration, simple pricing)
- A **tiny Rust agent** (lowest memory footprint is the headline feature)
- **Self-hosted AI** (no telemetry leaves the customer network)
- A **"sits on top" layer** that integrates with existing tools (Dynatrace, ManageEngine, CMDBs like ServiceNow)

**Target customer:** Enterprise (banks, telecom, government, large corporates). Priorities: scale, security, governance, on-prem/air-gapped support.

**Positioning (do not overclaim):**
> "A lightweight, hybrid, self-hosted observability and correlation layer that works with the tools you already have, with AI that never leaves your network."

We are NOT claiming to be a full Dynatrace replacement.

---

## 2. Core Principles (Always Follow)

1. **Hybrid collection:** agentless first (SNMP, WMI, SSH, APIs), optional lightweight agent for deeper data.
2. **Security first:** auth, RBAC, tenancy isolation, secrets, and signing are designed in from day one, never retrofitted.
3. **Explainable AI:** every AI conclusion must show its evidence. No black boxes.
4. **Deterministic first, LLM second:** root cause comes from topology + classical ML; the LLM only explains and summarizes.
5. **Use proven building blocks.** Fewer custom lines = fewer bugs.
6. **Stateless services, horizontal scaling.** State lives only in designated stores.
7. **Everything must work air-gapped and on-prem.** No hard dependency on any external SaaS or internet.
8. **Open standards:** OpenTelemetry, Prometheus, syslog, OTLP. No lock-in.
9. **Multi-tenancy from the start.** Every table, topic, query, and API carries `tenant_id`.
10. **Small, independent modules.** One responsibility per package/service.

---

## 3. Tech Stack (FIXED, do not substitute without asking)

| Layer | Technology |
|---|---|
| Frontend | React (TypeScript). Charts: ECharts / D3. Topology: Cytoscape.js |
| Control-plane API | Python + FastAPI |
| AI / ML services | Python (separate services) |
| Ingestion gateway | Go (or Rust). High throughput, NOT Python |
| Host agent | **Rust** |
| Agentless collectors (SNMP/WMI/SSH/cloud/connectors) | Go (Python acceptable for connectors) |
| Message queue | Kafka (KRaft mode, managed by Strimzi) |
| Telemetry DB | ClickHouse |
| Relational DB | PostgreSQL (+ pgvector for embeddings) |
| Cache | Valkey |
| Cold/long-term storage | S3-compatible (Ceph / SeaweedFS) |
| Agent local storage | SQLite |
| Load balancer / ingress | Envoy, HAProxy, NGINX, or Traefik (**NOT custom-built**) |
| Orchestration | Kubernetes (k8s / OpenShift / RKE2) and k3s for small/edge, single Helm chart |
| Containers | OCI-compliant images, rootless, Docker or Podman for build |
| Secrets | Vault or encrypted Kubernetes secrets |

### Optional / add only if needed later
- VictoriaMetrics (PromQL-native metrics, light edge profile)
- Graph DB (Memgraph / Neo4j) if topology traversal gets slow
- Qdrant if pgvector can't keep up
- Redpanda or NATS JetStream as lighter queue for lite/k3s installs

### DO NOT USE
- InfluxDB as the primary DB (ClickHouse covers it)
- A custom-written load balancer
- ZooKeeper-based Kafka
- A general-purpose DB for telemetry
- Direct agent-to-database connections (see Section 6)
- Python for the high-throughput ingestion path

---

## 4. High-Level Architecture

```
[Rust Agent] ---mTLS gRPC/HTTPS---> [Ingestion Gateway] ---> [Kafka] ---> [Writers] ---> [ClickHouse]  (metrics, logs, traces, events)
[Agentless Collectors (SNMP/WMI/SSH/Cloud)] ------------------^                    \--> [PostgreSQL]  (everything else)

[Connectors: Dynatrace / ManageEngine / CMDB] --> [Canonical Model + Entity Resolution] --> [Unified Topology Graph]
                                                                                              |
[React UI] <--> [FastAPI Control Plane] <--> [Postgres, ClickHouse, Valkey]      [Correlation + RCA + AI services]
```

- Agents talk ONLY to the ingestion gateway.
- Fan-out to databases happens server-side only.
- Optional per-site **relay/collector node** can sit between agents and the central platform.

---

## 5. Databases: Roles and Rules

### ClickHouse (telemetry)
**Do:**
- Use `MergeTree`, partitioned by day or month, ordered by `(tenant_id, metric_id, timestamp)`.
- Keep a **separate series table** (labels/tags); the big samples table stores only `series_id`, timestamp, value.
- Use `LowCardinality` for tag columns; `Delta` + `ZSTD` codecs for timestamps/values.
- Use **materialized views** for rollups (1m, 5m, 1h) and **TTL** for retention/downsampling.
- Insert in **large batches** from Kafka consumers.

**Don't:**
- Insert row by row.
- Let agents write directly.
- Put relational/config data here.

### PostgreSQL (relational)
Stores: tenants, users, RBAC, connectors, incidents, CMDB-style entities, alert rules, topology (start with tables + recursive queries), audit logs. pgvector stores embeddings for RAG (past incidents, runbooks, tickets).

### Valkey
Sessions, rate limiting, short-lived state, caching. Never the source of truth.

### SQLite (agent only, plus optional lite mode)
- Agent disk buffer, collection offsets (e.g., log file positions), config cache, enrollment info.
- WAL mode. **Size cap with oldest-first eviction** so a long outage cannot fill the host disk.
- Not used as the main server DB (single writer, no HA).

### Rules for all DBs
- Put a **storage abstraction layer** between app code and databases.
- Partition by tenant and time. Tiered retention: hot / warm / cold.
- Every stateful component needs a documented **backup, restore, and upgrade path**.
- Keep SQL portable where lite mode must support SQLite.

### Time-series requirement
Final product must serve time-series data well: rollups, retention policies, downsampling, and (later) a **PromQL-compatible endpoint** so Grafana works against the platform.

---

## 6. The Rust Agent

### Goals
- **Lowest memory and CPU possible.** Target **under 10 MB RAM**, binary ~2-5 MB, single static binary, zero runtime dependencies.
- Runs on servers without Rust or any runtime installed (like Telegraf).

### Scope (keep it SMALL)
Host metrics, process/service status, log tailing, buffering, secure shipping, self-update. Nothing else.

### Platforms
- Linux (x86_64, aarch64) and Windows: supported.
- AIX, Solaris, mainframes: **not supported by agent**; use agentless collection.

### Recommended crates (do not reinvent)
`tokio` (async), `sysinfo` / `procfs` (metrics), `tonic` (gRPC), `serde`, `rustls` (TLS), `rusqlite` (buffer), `wmi` (Windows), `tracing` (logs).

### Build settings
```
[profile.release]
opt-level = "z"   # or 3, measure both
lto = true
codegen-units = 1
panic = "abort"
strip = true
```
Build with `musl` target for static Linux binaries. Use `mimalloc`/`jemalloc` if musl's allocator hurts performance. Test glibc compatibility on old distros.

### Code style for AI-generated Rust
- Prefer **owned data, channels, and `Arc`**. Avoid complex lifetimes.
- No `unsafe` unless approved.
- No `unwrap()`/`expect()` in non-test code; handle errors with `thiserror`/`anyhow`.
- Run `cargo clippy -- -D warnings` and `cargo test` after every change and fix failures.
- Keep modules small and trait-based.

### Required agent behavior
- **Pulls config from the server.** No need to touch hosts to change collection.
- **mTLS** to the gateway; secure enrollment with short-lived tokens.
- **Signed binaries and verified auto-updates** (with rollback).
- **Disk buffering** (SQLite) when the server is unreachable; capped size.
- **Resource caps:** configurable CPU and memory limits; the agent must never harm the host.
- **Per-destination buffer and retry queue** so one slow target never blocks others.
- **Extension model:** small external executables or WASM for custom checks, so the agent need not be rebuilt.
- Graceful shutdown; no data loss on restart.

### Agent outputs (multiple destinations)
The agent may send to several **protocol endpoints**, not databases:
- Our ingestion gateway (primary, default)
- OTLP (any OpenTelemetry backend)
- Prometheus remote write
- Kafka (customer's own pipeline)
- InfluxDB line protocol over HTTP (write-only token), syslog, HTTP, file

Implementation rules:
- Outputs implemented behind a Rust trait; each is a **Cargo feature flag** so builds only include what is needed.
- Per-destination filtering (e.g., only security logs to SIEM).
- Credentials must be **write-only, scoped tokens**.

**DO NOT:**
- Put DB drivers (ClickHouse native, Postgres, etc.) in the agent.
- Give the agent credentials with read/delete rights.
- Make the agent write directly to our databases.

---

## 7. Agentless Collectors (Server-Side)

- Protocols: SNMP (v2c/v3), WMI/WinRM, SSH, JMX, NetFlow/sFlow, syslog, database queries (Postgres, MySQL, Oracle, MSSQL), cloud APIs (AWS/Azure/GCP), Kubernetes API, Prometheus scrape, OTLP receive.
- Written in Go (memory is not a constraint here).
- Credentials stored in Vault, per-tenant, least privilege.
- Auto-discovery of devices and relationships; feed the topology graph.
- Must support horizontal scaling and sharding by tenant/site.
- Rate-limit and back off to avoid overwhelming monitored systems.

---

## 8. "Sits On Top" Layer (Connectors)

Integrate with Dynatrace, ManageEngine, and CMDBs (ServiceNow, BMC Helix, Device42, iTop).

### Connector sources
- **Dynatrace:** Environment API v2 (metrics, entities, problems, events), Smartscape topology API, DQL, webhooks.
- **ManageEngine:** REST APIs for OpManager, Applications Manager, ServiceDesk Plus, Endpoint Central (coverage varies per product, verify each).
- **ServiceNow CMDB:** Table and CMDB APIs (CIs and relationships).

### Architecture rules
1. **Connector framework:** every tool is a plugin implementing the same interface (pull/receive entities, metrics, alerts, tickets).
2. **Canonical data model:** normalize all data into our schema (align with OpenTelemetry semantic conventions). The rest of the platform must not care about the source.
3. **Entity resolution:** match the same asset across tools by hostname, FQDN, IP, serial number, cloud instance ID. Store **confidence scores** and provide **manual merge/split UI**.
4. **Source-of-truth rules per field** (e.g., CMDB owns ownership; Dynatrace owns runtime topology). Configurable.
5. **Unified topology graph** merged from all sources.
6. **Correlation and RCA** run over the combined graph.

### Do
- Start **read-only**. One connector per category first (ServiceNow CMDB, Dynatrace, OpManager).
- Prefer **webhooks and incremental polling** over full pulls.
- Respect API rate limits and vendor license terms.
- Make **write-back opt-in, approval-gated, and fully audited.**

### Don't
- Store customer API keys outside the vault.
- Do full data pulls on a schedule.
- Assume field names are stable across vendor versions; version the connectors.

---

## 9. AI Layer (Self-Hosted)

### Components
- **Classical ML** (anomaly detection, forecasting, alert correlation) for heavy lifting. Cheaper, faster, more reliable than LLMs on metrics.
- **Topology-based deterministic RCA.**
- **Self-hosted open-weight LLM** (Llama, Mistral, Qwen, etc.) via vLLM or Ollama for: natural-language queries, incident summaries, plain-English root-cause explanations.
- **RAG** over past incidents, runbooks, tickets using embeddings in pgvector.

### Rules
- **Deterministic RCA first; LLM explains.** The LLM never makes up a diagnosis.
- Every AI output must include **evidence** (metrics, events, topology path, timestamps) and a confidence indicator.
- **Bring Your Own Model (BYOM):** customer can plug in a local model, private cloud model, or vendor API of their choice.
- **Air-gapped mode:** fully offline; models shipped in the installer; safe model update and rollback path.
- **PII masking** before any data reaches any model.
- Clear guarantee: **no customer data is used to train external models.**
- **Tiered deployment:** small quantized models on CPU for basics; larger models on GPU for advanced features. Publish hardware sizing guidance.
- **Guardrails on automation:** AI may *suggest* remediation; execution requires **approval and is logged**. Never auto-execute destructive actions.
- Optional on-prem fine-tuning on customer data.

### Don't
- Call external AI APIs by default.
- Let the LLM query raw databases without a validated query layer.
- Ship an AI feature without an evidence view.

---

## 10. Product Features

### Must-have (enterprise gatekeepers)
1. **Scale:** tens of thousands of hosts, high-cardinality metrics, multi-region collectors.
2. **Security/compliance:** SSO/SAML/OIDC, granular RBAC, audit logs, encryption in transit and at rest; design for SOC 2, ISO 27001, GDPR, HIPAA.
3. **Multi-tenancy:** isolated data and permissions per business unit/customer.
4. **HA and DR:** clustered, no single point of failure.
5. **Integrations:** ServiceNow, Jira, Splunk, PagerDuty, Ansible, Terraform provider, open REST APIs.

### Differentiators
- Hybrid agentless/agent collection
- Auto-discovery plus auto-topology map
- Alert correlation into single incidents; noise reduction
- Plain-English, explainable root cause
- Unified view: network + infra + apps + ITSM (alerts create tickets; tickets show affected services)
- Business-impact and SLO/SLA views
- **Change correlation** ("incident began 5 min after deployment X")
- Cost/FinOps visibility per service/team
- Data control: tiered retention, data residency
- Auto-remediation with approvals and audit trail (later phase)
- Predictive capacity planning
- Transparent flat pricing (per device/host)
- Install and see value in under 30 minutes
- CMDB accuracy checks ("40 monitored servers missing from CMDB")
- Native OpenTelemetry, Prometheus, syslog support
- Natural-language search; mobile app (later)

---

## 11. Security Requirements (Review By Hand)

AI-generated code in these areas MUST be human-reviewed before merge:
- Authentication, SSO, session handling
- Agent enrollment and token handling
- Update signing and verification
- RBAC and tenant isolation
- Secrets and credential handling
- Connector credential storage
- Any SQL built from user input

### Rules
- mTLS between agents and gateway.
- Never log secrets, tokens, or PII.
- Parameterized queries only. No string-built SQL.
- Every query and API enforces `tenant_id`; add tests that prove cross-tenant access is impossible.
- Least privilege for every service account and API token.
- Containers: non-root, read-only filesystem where possible, no privileged pods (must work on OpenShift).
- Dependencies pinned and scanned; generate SBOMs.
- Audit log for all admin actions, write-backs, and remediation executions.

---

## 12. Deployment

- Single **Helm chart** for k8s, OpenShift, RKE2, and k3s.
- **Air-gapped install:** private registry, bundled images, offline Helm package, bundled models.
- **Kafka:** KRaft mode with Strimzi. Partition by tenant and host; define retention. Keep code behind a **queue abstraction** so Redpanda/NATS can be swapped in for small installs.
- **Lite profile (single node):** ClickHouse + Postgres (or SQLite), no Kafka. Clearly documented as "small scale, no HA".
- Platform must **monitor itself** (metrics, logs, health) and never be a black box.
- Backup/restore and upgrade procedures for Kafka, ClickHouse, Postgres, vector data.
- Load balancing via Envoy/HAProxy/NGINX/Traefik. The only custom logic allowed: **collector-aware routing** (sticky agent routing, tenant sharding, regional failover), built **on top of** an existing proxy or inside the ingestion layer.

---

## 13. What We Can and Cannot Monitor

### Supported
| Area | Method |
|---|---|
| Servers/VMs (CPU, memory, disk, processes, services) | Rust agent |
| Logs | Agent tailing, syslog, Windows Event Log |
| Network devices | Agentless SNMP, syslog, NetFlow/sFlow |
| Legacy (AIX, Solaris, mainframe) | Agentless SSH/SNMP/APIs |
| Windows | Agent or WMI/WinRM |
| Databases | Agentless queries |
| Containers/Kubernetes | Agent/DaemonSet + K8s API + Prometheus scrape |
| Cloud | API collectors |
| Existing tools | Connector layer |
| Applications | OTLP and Prometheus endpoints |

### Known gaps (do NOT build or promise early)
1. Deep code-level APM auto-instrumentation (OneAgent equivalent). Use OTel traces and the Dynatrace connector.
2. Browser/mobile RUM, session replay, full browser synthetics. (Basic HTTP/ping/port checks are OK.)
3. Fully automatic dependency discovery. Expect partial maps at first (flows + CMDB + traces).
4. AI maturity comparable to Davis AI.
5. Agent support for AIX/Solaris/mainframes.
6. Security monitoring (vuln scanning, runtime protection, SIEM).
7. End-user device management (Endpoint Central territory).

---

## 14. Build Order (Phases)

**Phase 0: Foundations**
- Define data model (metrics, logs, traces, events, topology, tenants), plugin/connector interfaces, API contracts, multi-tenancy and auth design.

**Phase 1: Vertical slice (do this first)**
- One Rust agent sending one metric -> gateway -> Kafka -> ClickHouse -> one React chart. Do NOT build all layers in parallel.

**Phase 2: MVP**
- Rust agent with host metrics, log tailing, SQLite buffer.
- Ingestion gateway and Kafka pipeline.
- ClickHouse and Postgres storage; dashboards; basic alerting.
- Agentless SNMP/WMI/SSH collectors.

**Phase 3**
- Auto-discovery and topology map.
- Alert correlation and noise reduction.
- OTLP ingestion; Prometheus scrape.
- First CMDB connector (ServiceNow), read-only.

**Phase 4**
- Self-hosted AI: deterministic RCA first, then LLM explanations and RAG.
- Dynatrace and ManageEngine connectors; entity resolution UI.
- Multi-tenancy hardening, SSO, audit, compliance work.

**Phase 5**
- Multiple agent outputs (OTLP, remote write, Kafka).
- PromQL-compatible endpoint.
- Auto-remediation with approvals, capacity forecasting, FinOps, deeper APM, basic synthetics.

---

## 15. Rules for the AI Assistant (How To Work On This Project)

### DO
1. **Read this file first** every session. Ask if anything is unclear.
2. Work in **small, well-scoped tasks** (one module/package at a time).
3. **Define interfaces/traits first**, then implement behind them.
4. **Write tests alongside code**, especially for ingestion, buffering, auth/RBAC, tenancy isolation, and anything touching data loss.
5. After every Rust change: `cargo fmt`, `cargo clippy -- -D warnings`, `cargo test`.
6. After every Go change: `go vet`, `golangci-lint`, `go test -race`.
7. After every Python change: `ruff`, `mypy`, `pytest`.
8. Use the **approved stack and crates**. Prefer established libraries.
9. Add **bounds to everything:** buffers, queues, goroutines/tasks, retries, batch sizes, memory. No unbounded growth.
10. Handle errors explicitly. Return clear error types; log with context (never secrets).
11. Add **metrics and structured logging** to every service (we monitor ourselves).
12. Document each module in a short README: purpose, interfaces, config, failure modes.
13. Make config **declarative and validated**; fail fast on bad config.
14. Write **database migrations** for every schema change (reversible where possible).
15. Add **load/benchmark tests** for ingestion paths. Measure agent RAM and CPU and report numbers.
16. Flag anything security-sensitive for human review.
17. When uncertain, propose 2 options with tradeoffs instead of silently picking one.

### DON'T
1. Don't introduce new languages, databases, or major frameworks without asking.
2. Don't build a custom load balancer, database, queue, or auth system.
3. Don't make the agent write directly to databases or hold DB credentials.
4. Don't add heavy dependencies to the agent (keep binary and memory tiny).
5. Don't use `unsafe`, `unwrap()` in production paths, or `panic` for control flow in Rust.
6. Don't write unbounded loops, buffers, or retries.
7. Don't hardcode secrets, URLs, tenant IDs, or credentials.
8. Don't skip `tenant_id` on any table, topic, query, or API.
9. Don't build string-concatenated SQL.
10. Don't call external internet services at runtime (must work air-gapped).
11. Don't let the LLM execute actions or run unvalidated queries.
12. Don't ship AI outputs without evidence.
13. Don't implement features from the "Known gaps" list unless asked.
14. Don't rewrite large working files "to improve them". Make minimal, targeted changes.
15. Don't leave TODOs/stubs silently. List them explicitly in the summary.
16. Don't invent API fields for Dynatrace/ManageEngine/ServiceNow; check official docs and flag assumptions.
17. Don't claim something works without running the build and tests.

### Definition of Done (per task)
- Builds cleanly; linters pass; tests pass (including new tests).
- Bounded resource usage verified.
- Tenancy and auth considered and tested where relevant.
- Metrics/logging added.
- README/docs updated.
- Summary lists: what changed, what was assumed, what is left, and any security-sensitive parts for human review.

---

## 16. Suggested Repo Layout

```
/agent/                Rust agent (cargo workspace)
/gateway/              Ingestion gateway (Go)
/collectors/           Agentless collectors (Go), one package per protocol
/connectors/           Dynatrace, ManageEngine, CMDB connectors + canonical model
/api/                  FastAPI control plane
/ai/                   Correlation, RCA, ML, LLM/RAG services (Python)
/ui/                   React frontend
/storage/              Storage abstraction + schemas + migrations
/deploy/helm/          Helm chart (k8s, OpenShift, k3s)
/deploy/airgap/        Offline bundle tooling
/docs/                 Architecture, ADRs, runbooks
/tests/                Integration, load, chaos tests
CLAUDE.md              This file
```

---

## 17. Open Decisions (Ask the Human Before Assuming)

- SaaS, on-prem, or both as the primary deployment? (Default: on-prem/self-hosted first.)
- Which ITSM/CMDB connector to build first? (Default: ServiceNow.)
- Is lowest agent memory THE headline claim? (Default: yes; publish benchmarks against Telegraf and OneAgent.)
- Required platforms beyond Linux/Windows for agent? (Default: agentless for the rest.)
- Target scale for v1 (hosts, metrics/sec)? Needed to size Kafka/ClickHouse.
- Compliance certifications to target first?
- Pricing model details (default: flat per device/host).

---

*End of context file. Keep this updated as decisions change; record decisions in `/docs/adr/`.*