# Hummingbird

Hummingbird is a lightweight, hybrid, self-hosted enterprise observability and correlation platform that sits on top of existing tools (Dynatrace, ManageEngine, ServiceNow CMDB) with AI that never leaves the customer network. Its headline differentiators are a sub-10 MB Rust host agent, agentless collection breadth, unified multi-source topology, and deterministic-first RCA with air-gapped LLM explanations — targeting 10,000 hosts (~500k metrics/sec) on-prem/air-gapped first, plus a single-node Lite profile.

Status: new project, 0 commits (`git init -b main` initialized; remote `origin` set to `https://github.com/abhimanyu840/HummingBird.git`). Files on disk: `init.md` (468 lines, 23,339 bytes), `.gitignore`, `AGENTS.md`, `ai-workspace/plans/hummingbird-architecture-research.md`, and `ai-workspace/plans/hummingbird-e2e-plan.md`. No application source code or test suite exists yet.

## Stack

- **Host agent:** Rust (`rustc 1.94.0` / `cargo 1.94.0` verified) — static binary, <10 MB RAM target, zero runtime dependencies; rejected Go/Python due to runtime memory overhead (`init.md:135-136`).
- **Ingestion gateway & agentless collectors:** Go (`go1.26.1` verified) — high-throughput gRPC/mTLS ingestion and protocol collectors; Python is prohibited on the ingestion path (`init.md:48,74`).
- **Control-plane API & AI/ML:** Python (`Python 3.11.9` verified) + FastAPI (`0.165.1`) + Pydantic (`2.14.3`) — rapid API/ML/RAG iteration; vLLM (`v0.34.0` GPU) + Ollama (`v0.40.x` GGUF CPU fallback) for air-gapped LLMs.
- **Frontend:** React (`19.3.1`) + TypeScript + Vite (`8.3.8`) (`node v24.10.0`, `npm 11.6.1` verified; `pnpm` NOT FOUND) — ECharts (`6.1.0`)/D3 + Cytoscape.js (`3.35.0`) topology.
- **Telemetry & relational stores:** ClickHouse (`26.8 LTS` MergeTree, `Gorilla`+`ZSTD` for float gauges, `Delta`+`ZSTD` for timestamps/counters) + PostgreSQL (`19`) + `pgvector` (`0.8.7`) + Valkey (`9.2.1`) + SeaweedFS (`4.x` S3) + SQLite (`rusqlite 0.43.0` agent buffer). Rejected InfluxDB primary (`init.md:69`).
- **Queue & orchestration:** Kafka (`4.3.x` KRaft mode via Strimzi `1.3.1`, no ZooKeeper) behind a queue abstraction; Kubernetes (`kubectl v1.34.1` verified; `helm` NOT FOUND locally) + **Podman (`6.2.0` verified)** (`podman compose` -> `Docker Compose v5.0.2` verified) for local dev.

## Commands

| Task | Command | Status |
|---|---|---|
| repo status | `git status` | `verified` — ran here, clean repo on `main` |
| toolchain check | `rustc --version; go version; python --version; node --version; podman --version` | `verified` — all 5 resolved on Windows 11 |
| local dev stack | `podman compose -f deploy/compose/compose.yml up -d` | `unverified` — `podman compose` resolves (`Docker Compose v5.0.2`), `compose.yml` not yet created |
| build / run / test | *(none yet — no `Cargo.toml`, `go.mod`, `pyproject.toml`, `package.json`)* | `unverified` — nothing to build or run yet |
| helm lint / template | `helm lint deploy/helm/` | `unverified` — `helm` is not installed locally and chart does not exist yet |

## Layout

```
ai-workspace/plans/   # architecture research & e2e plan — created
ai-workspace/scratch/ # temporary local scratch (gitignored) — created
proto/                # canonical gRPC/Protobuf ingest & config contracts — planned (Phase 0)
storage/              # ClickHouse & Postgres migrations + storage abstraction — planned (Phase 0)
agent/                # Rust host agent Cargo workspace — planned (Phase 1)
gateway/              # Go mTLS gRPC/HTTP ingestion gateway — planned (Phase 1)
collectors/           # Go agentless collectors (SNMP/WMI/SSH/Cloud/K8s) — planned (Phase 2)
connectors/           # ServiceNow CMDB, Dynatrace, ManageEngine + entity resolution — planned (Phase 3-4)
api/                  # FastAPI control plane — planned (Phase 1)
ai/                   # Correlation, deterministic RCA, ML, vLLM/Ollama RAG — planned (Phase 3-4)
ui/                   # React + TypeScript (npm) frontend — planned (Phase 1)
deploy/               # Compose dev stack, single Helm chart, airgap bundle — planned (Phase 0, 5)
```

## Conventions

- **Multi-tenancy everywhere:** Every table, Kafka topic, query, and API endpoint enforces `tenant_id`; cross-tenant isolation tests are mandatory (`init.md:36,307`).
- **Agent isolation:** Agents talk ONLY to `gateway/` over mTLS; never embed ClickHouse/Postgres drivers or DB credentials in `agent/` (`init.md:89,190-192`).
- **Bounded resources:** All buffers, queues, retries, and SQLite disk caches must have hard caps and oldest-first eviction (`init.md:118,397`).
- **Rust agent discipline:** `[profile.release]` uses `opt-level = "z"`, `lto = true`, `codegen-units = 1`, `panic = "abort"`, `strip = true`; no `unsafe` or `unwrap()` in production code; run `cargo fmt`, `cargo clippy -- -D warnings`, `cargo test` (`init.md:149-163,393`).
- **AI discipline:** Deterministic topology/ML RCA first; LLM only summarizes/explains with cited evidence and PII masking; never auto-execute destructive actions (`init.md:30-31,246-259`).
- **Security human-review gate:** Auth/SSO, agent enrollment/tokens, update signing, RBAC/tenancy, Vault secrets, and dynamic SQL require human review before merge (`init.md:292-312`).

## First slice

1. **Phase 0:** Create `proto/` ingest contract, ClickHouse + Postgres initial migrations, and `deploy/compose/compose.yml` (Kafka `4.3.x` KRaft, ClickHouse `26.8 LTS`, Postgres `19`+`pgvector`, Valkey `9.2.1`, SeaweedFS `4.x` via `podman compose`).
2. **Phase 1:** Build `agent/` (1 host metric) -> mTLS gRPC -> `gateway/` -> Kafka -> `storage/writer/` -> ClickHouse -> `api/` -> `ui/` ECharts chart.

Done when: A live metric from `agent` renders in `ui/`, ClickHouse `metrics_samples` row count matches sent count, and `agent` release binary is <= 7 MB with idle RSS <= 10 MB.

## Not yet built

- All application directories (`proto/`, `storage/`, `agent/`, `gateway/`, `collectors/`, `connectors/`, `api/`, `ai/`, `ui/`, `deploy/`, `tests/`) — not started.
- No test suite yet (`cargo test`, `go test -race`, `pytest`, `vitest` will be added per module starting in Phase 1).
- No CI workflows, no auth/SSO, no Helm chart, no air-gap bundle.

## Verification

- Today: `git remote -v` and toolchain `--version` checks are the only verifiable commands.
- First buildable target: Phase 0 `podman compose -f deploy/compose/compose.yml up -d` healthy + migrations exit 0.

## What I could not verify

- Actual `agent` RSS and binary size with `tokio` + `tonic` + `rustls` + `rusqlite` + `sysinfo` (must be measured in Phase 1).
- ClickHouse 500k metrics/sec ingestion throughput on target hardware.
- `helm` chart linting locally (`helm` CLI is not installed on this Windows host).

## Open questions

1. **Air-gapped AI hardware baseline:** What minimum GPU VRAM / CPU RAM spec should `deploy/airgap/` target for default vLLM (`v0.34.0`) / Ollama (`v0.40.x` GGUF) models?
2. **Compliance ordering:** Which compliance target (`SOC 2`, `ISO 27001`, `GDPR`, `HIPAA`) is prioritized for v1 enterprise customers (`init.md:463`)?
