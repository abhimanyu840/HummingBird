---
gsd_state_version: "1.0"
milestone: v2.3
milestone_name: Validation, Hardening & Gap Closure
current_phase: 16
current_phase_name: "Stabilize, Decide & Lock (Step 1: STAB-01..09)"
status: "v2.3 Step 1 (Stabilize) in progress on branch wip/stabilize-v2.3; v2.0 Phases 7, 8, 9 complete (Phases 10, 11 queued)"
stopped_at: "Step 1 stabilization in progress"
last_updated: "2026-12-06T16:22:00.000Z"
last_activity: 2026-12-06
last_activity_desc: "Split uncommitted work onto wip/stabilize-v2.3 and updated roadmap for 02-improvement.md (STAB-01..08)"
state_head: 9900900
progress:
  total_phases: 1
  completed_phases: 2
  total_plans: 2
  completed_plans: 4
  percent: 100
---

# Project State

## Project Reference

See: `.planning/PROJECT.md` (updated 2026-12-05)

**Core value:** Deliver accurate, deterministic-first topology correlation and root-cause analysis across hybrid agent, agentless, and CMDB/monitoring sources inside the customer's own network — starting from a sub-10 MB Rust host agent and high-throughput Go/ClickHouse ingestion pipeline.
**Current focus:** v2.3 Step 1 — Stabilize (`STAB-01..09`) on `wip/stabilize-v2.3` (`v2.0` Phases 7–9 complete; Phases 10–11 queued)

## Current Position

Phase: 26 (U5: Servers & Devices) — COMPLETE (`passed` 10/10 requirements, 5/5 plans; `[HUMAN REVIEW]` pending on `26-01` agent update; next: Phase 27 / U6)
Plan: 5 of 5 complete (`26-01` through `26-05` + `26-VERIFICATION.md`)
Status: Phase 26 (U5) shipped (pending `[HUMAN REVIEW]` sign-off on `POST /api/v1/connections/agents/{host_id}/update`); ready for `/gsd-plan-phase 27` (U6: Metrics)
Last activity: 2026-12-06 — Completed Phase 26 (U5) Servers & Devices across Postgres/ClickHouse/FastAPI, Design System, Shell, and `mfe-hosts` (including `U5-07` alert suppression)

## Performance Metrics

**Velocity:**
- Total plans completed: 27
- Average duration: ~10m
- Total execution time: 4.4 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|---|---|---|---|
| 1 | 3 | 3 | ~14m |
| 2 | 5 | 5 | ~17m |
| 3 | 5 | 5 | ~9m |
| 4 | 5 | 5 | ~9m |
| 5 | 5 | 5 | ~6m |
| 6 | 4 | 4 | ~8m |

**Per-Plan Metrics:**

| Plan | Duration | Tasks | Files |
|---|---|---|---|
| Phase 02 P01 | 14m | 3 tasks | 13 files |
| Phase 02 P02 | 10m | 3 tasks | 16 files |
| Phase 02 P03 | 5m | 3 tasks | 11 files |
| Phase 02 P04 | 38m | 3 tasks | 10 files |
| Phase 02 P05 | 17m | 2 tasks | 4 files |
| Phase 03 P01 | ~9m | 3 tasks | 13 files |
| Phase 03 P02 | 5m | 3 tasks | 19 files |
| Phase 03 P03 | 7m | 3 tasks | 19 files |
| Phase 03 P04 | ~10m | 3 tasks | 20+ files |
| Phase 03 P05 | ~15m | 3 tasks | 8 files |
| Phase 04 P01 | ~5m | 3 tasks | 11 files |
| Phase 04 P02 | ~5m | 3 tasks | 9 files |
| Phase 04 P03 | ~5m | 3 tasks | 10 files |
| Phase 04 P04 | ~5m | 3 tasks | 17 files |
| Phase 04 P05 | ~27m | 3 tasks | 5 files |
| Phase 05 P01 | ~6m | 3 tasks | 18 files |
| Phase 05 P02 | ~6m | 3 tasks | 10 files |
| Phase 05 P03 | ~5m | 4 tasks | 10 files |
| Phase 05 P04 | ~5m | 3 tasks | 19 files |
| Phase 05 P05 | ~10m | 3 tasks | 5 files |
| Phase 06 P01 | ~15m | 3 tasks | 11 files |
| Phase 06 P02 | ~5m | 3 tasks | 7 files |
| Phase 06 P03 | ~6m | 3 tasks | 15 files |
| Phase 06 P04 | ~6m | 3 tasks | 11 files |

## Accumulated Context

### Decisions

- Contracts first (Phase 1) + vertical slice (Phase 2) before horizontal expansion (`init.md:360`).
- ClickHouse `Gorilla`+`ZSTD` for float gauges, `Delta`+`ZSTD` for timestamps/counters; no `LowCardinality` on `series_id`/`host_id`.
- Podman (`podman compose`) for local dev; `npm` for `ui/`.
- Vertical MVP (`**Mode:** mvp`) phase structure selected during project initialization (mapped Phase 0–5 from `hummingbird-e2e-plan.md` to GSD Phases 1–6).
- Phase 1: Excluded `RPC_REQUEST_RESPONSE_UNIQUE`, `RPC_REQUEST_STANDARD_NAME`, `RPC_RESPONSE_STANDARD_NAME` in `proto/buf.yaml`; separated `hummingbird_migrator` (`BYPASSRLS`) and `hummingbird_app` (`NOBYPASSRLS`) in Postgres; mounted `pgdata` at `/var/lib/postgresql:Z` for PG 19.
- Phase 2: Swapped `agent-metrics` `MetricsSource` to Win32 `GetSystemTimes` + `GlobalMemoryStatusEx` / Linux `/proc/stat` + `/proc/meminfo` (2.51 MB release binary, 7.05 MB idle `WorkingSet64`); bound mTLS SPIFFE SAN URI `spiffe://hummingbird/tenant/<uuid>/host/<host_id>`; added `resolve_api_token(TEXT)` `SECURITY DEFINER` + `set_config('app.tenant_id', ..., true)` in Postgres; standardized `ui/` on React 19 + Vite 8 + ECharts 6 + `@microsoft/fetch-event-source`.
- Phase 3: Reused `ring 0.17.14` for Ed25519 self-update verification and gated `wasmi 2.0.5` behind `wasm-checks` (`2.55 MB` default release binary); added `collectors/` (SNMP, WinRM, SSH, K8s, Cloud) with Vault KVv2 + FNV-1a sharding; added ClickHouse `logs`/`events`, Postgres `webhook_targets` RLS + `list_active_tenant_ids()`, SSRF-safe webhook evaluator; expanded `ui/` into npm-workspaces StyleX + Redux Toolkit `combineSlices` MFE console (`mfe-metrics`, `mfe-hosts`, `mfe-logs`, `mfe-alerts`, `mfe-incidents`); verified `91,737.41 metrics/sec` across 1,000 hosts with zero-drop restart (`200k==200k`) and `6/6` cross-tenant isolation.
- Phase 4: Added OTel-aligned `connectors/canonical/` and read-only `connectors/servicenow/` (`sys_updated_on` watermark + webhook + `MockServiceNowServer` + FQDN/hostname/IP host merge under RLS); added `gateway/` `DualAuthenticator` (mTLS SPIFFE SAN or SHA-256 Bearer via `resolve_api_token`), OTLP gRPC (`:4317`)/HTTP (`:4318`), and Snappy + `protowire` Prometheus `/api/v1/write`; added Postgres `00004_topology_correlation.sql` (`incident_alerts`, `connector_watermarks` with `FORCE ROW LEVEL SECURITY`), 5m + 2-hop BFS `ai/correlation/`, `api/app/routers/topology.py`, and `@hummingbird/mfe-topology` (`cytoscape@3.35.0`) at `#/topology`; verified `35/35` pytest, `gateway/` `go test ./...`, `ui/` build (`668` modules), and live Compose E2E (`100` alerts -> `2` incidents, `100` `incident_alerts` evidence rows).
- Phase 5: Added Postgres `00005_rca_resolution_enterprise.sql` (`rca_results`, `entity_source_records`, `entity_merge_links`, `entity_resolution_candidates`, `sso_providers` with `FORCE ROW LEVEL SECURITY` + `trg_audit_logs_immutable`); added read-only `connectors/dynatrace/`, `connectors/manageengine/`, and weighted `connectors/resolution/` (`1.0/0.90/0.85/0.65`, `servicenow > dynatrace > manageengine > agent`); added deterministic upstream BFS + ClickHouse z-score/EWMA `ai/rca/` and PII-masked, citation-verified `ai/llm/` (`VLLMProvider`, `OllamaProvider`, `DeterministicTemplateProvider`, `pgvector` HNSW); added OIDC RS256/ES256 JWT/JWKS + SAML 2.0 XML-DSig (`defusedxml` + `cryptography`), 4-role RBAC, `append_audit_log`, and `rca`/`resolution`/`enterprise` routers; added `AiEvidenceDrawer` (`mfe-incidents`) and `@hummingbird/mfe-admin` (`#/admin`); verified `55/55` pytest, `9/9` vitest, `675`-module Vite build, `rls_test.go` (6/6 live), and offline Compose E2E (`verify-phase5-ai-enterprise.ps1`).
- Phase 6: Added `dest_id`-partitioned SQLite WAL queues in `agent-buffer` and async `OutputSink` trait in `agent-transport` (default `native-grpc`/`file`/`syslog`/`http` via `hyper` + `tokio-rustls`; opt-in `otlp`, `prom-remote-write` via `snap`, `kafka` via pure-Rust `rskafka`), preserving `2.7 MB` release binary / `7.65 MB` idle `WorkingSet64`; added pure-Python PromQL lexer/parser/compiler (`api/app/promql/`, `api/app/routers/promql.py`) routing to `metrics_samples`/`metrics_1m`/`metrics_5m`/`metrics_1h` with `tenant_id` binding (`27 passed`); added single Helm chart (`deploy/helm/hummingbird/`) for `standard` (Strimzi KRaft), `lite` (no Kafka), and `openshift` (`restricted-v2`) validated via `alpine/helm`; added `deploy/airgap/` bundle builder + CycloneDX 1.5 SBOM + `install-airgap.sh`, `--duration`/`--target-rps` soak mode in `tests/load/` (`6/6` Go tests), and `.github/workflows/ci.yml` Helm/air-gap/all-features gates.
- v2.1 Agent Power & Optimization (2026-12-06): Split fast (10s) vs. slow (60s process/service) cadences and switched top-N process scan to O(N) `select_nth_unstable_by` without pre-truncate `String` allocations; enforced `HUMMINGBIRD_MAX_MEM_MB` (default `10`) & `HUMMINGBIRD_MAX_CPU_PCT` (default `2.0`) via `self_rss_bytes()`; added Windows (`GetDiskFreeSpaceExW`, `GetIfTable2`) and Linux (`/proc/loadavg`, `/proc/net/dev`) host metrics (`2.73 MiB` default binary); added optional feature-flagged `clickhouse-http` (`RowBinary` + UUIDv5) and `postgres` (`pgwire` v3 + MD5) sinks (`2.76 MiB` binary, zero new crates); added `gateway/` `live.Hub` + `live.TapSink` (`/v1/live/stream`), `api/` `/api/v1/metrics/stream?source=gateway` relay with ClickHouse fallback, and `ui/` `Live Push` toggle + new metric selectors.

### Pending Todos

- None (6/6 phases, 28/28 v1 requirements complete). Target-cluster soak (`24h` at `500k metrics/sec`) and disconnected `k3s`/`k8s` install timing (`< 30 min`) remain ready for target cluster hardware.

### Blockers/Concerns

- Local Windows host lacks `helm`, `pnpm`, and 64-bit MinGW `gcc` (for Go `-race`); `ui/` standardizes on `npm`, `-race` runs in Linux CI (`.github/workflows/ci.yml`), and Helm validation runs via `docker.io/alpine/helm:latest` or Linux CI.

## Session Continuity

Last session: 2026-12-06T06:24:34.281Z
Stopped at: Phase 9 context gathered
Resume file: .planning/phases/09-babylon-js-3d-fleet-topology-twins-command-center-noc-wallbo/09-CONTEXT.md

## Operator Next Steps

- Start the next milestone with /gsd-new-milestone
