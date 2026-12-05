# Project Retrospective

*A living document updated after each milestone. Lessons feed forward into future planning.*

## Milestone: v1.0 — MVP

**Shipped:** 2026-12-06
**Phases:** 6 | **Plans:** 27

### What Was Built
- **Phase 1 (Foundations, Contracts & Dev Stack):** `buf` v2 `hummingbird.ingest.v1` Protobuf/gRPC contracts + committed Go stubs, unified `goose/v3` CLI + ClickHouse (`Gorilla`+`ZSTD` gauges, `Delta`+`ZSTD` timestamps/counters, 1m/5m/1h rollups) & PostgreSQL `19`+`pgvector` RLS migrations, Podman Compose (`standard` KRaft + `lite`), and GitHub Actions CI.
- **Phase 2 (Vertical Slice & Agent Footprint Gate):** Rust `agent/` (`2.51 MB` binary, `7.05 MB` idle RSS after swapping `sysinfo` for Win32/`procfs` behind `MetricsSource`), mTLS SPIFFE SAN Go `gateway/`, ClickHouse `storage/writer/`, FastAPI `/query` + SSE `/stream`, and React 19 + Vite 8 + ECharts 6 UI.
- **Phase 3 (MVP Host Collection, Agentless Collectors & Alerting):** Rust log-tailing (`log_offsets`), `PullConfig`, `ring` Ed25519 self-update, exec/`wasmi` checks (`2.55 MB` / `7.58 MB`); Go `collectors/` (`snmp`, `winrm`, `ssh`, `k8s`, `cloud` + Vault); ClickHouse `logs`/`events` + stateless evaluator + SSRF-safe webhooks; npm-workspaces MFE + StyleX + Redux Toolkit UI; `91,737.41 metrics/sec` zero-drop load + `6/6` isolation tests.
- **Phase 4 (Unified Topology, Alert Correlation & ServiceNow CMDB):** Canonical OTel models + ServiceNow incremental sync, OTLP gRPC/HTTP + Prometheus remote-write with dual auth, 5m + 2-hop topology correlation (`100 -> 2` incidents), and `@hummingbird/mfe-topology` Cytoscape.js + CMDB Diff UI.
- **Phase 5 (Self-Hosted AI, Dynatrace/ManageEngine Connectors & Enterprise Hardening):** Deterministic BFS + z-score/EWMA RCA, air-gapped vLLM/Ollama/template RAG with PII masking & citation verification, Dynatrace + ManageEngine connectors, weighted entity resolution merge/split, OIDC/SAML SSO + RBAC + immutable `audit_logs` trigger, and AI Evidence Drawer + `@hummingbird/mfe-admin`.
- **Phase 6 (Multi-Output Agent, PromQL Endpoint & Air-Gapped Helm Delivery):** Multi-output Rust agent (`native-grpc`, `file`, `syslog`, `http` default at `2.70 MB` / `7.65 MB` + opt-in `otlp`, `prom-remote-write`, `kafka`), Grafana-compatible PromQL API over ClickHouse rollups, single Helm chart (`standard`/`lite`/`openshift`) validated via `alpine/helm`, and `deploy/airgap/` bundle builder + CycloneDX 1.5 SBOM + 500k/sec soak harness.

### What Worked
- **Contracts-first + Vertical slice + Footprint gate:** Catching `sysinfo`'s `11.41 MB` RSS in Phase 2 via the automated footprint gate and swapping behind `MetricsSource` kept the Rust agent under `<= 7 MB` binary / `<= 10 MB` RSS all the way through Phase 6 (`2.70 MB` / `7.65 MB`).
- **Live Podman Compose E2E scripts per phase:** Running `verify-vertical-slice.ps1`, `verify-phase3-scale.ps1`, `verify-phase4-topology.ps1`, `verify-phase5-ai-enterprise.ps1`, and `verify-phase6-delivery.ps1` caught real integration bugs early (e.g., `franz-go` retry on transient ClickHouse OOM, `ServiceNowClient` context manager, `mfe-incidents` `PATCH` alignment, and Postgres `FORCE ROW LEVEL SECURITY` `SECURITY DEFINER` token lookup).
- **Container-backed tooling on Windows 11:** Using `bufbuild/buf` and `alpine/helm` via `podman run` kept local validation working without needing native Windows installs of `buf`, `protoc`, or `helm`.

### What Was Inefficient
- **32-bit MinGW `gcc` on Windows 11:** `go test -race` failed locally on Windows (`64-bit mode not compiled in`), requiring `-race` to be delegated to Ubuntu CI runners.
- **Parallel 4-subagent bursts:** Launching 4 heavy `gsd-executor` subagents simultaneously triggered `429 RESOURCE_EXHAUSTED` in Phase 4; batching in pairs (`2` at a time) eliminated quota errors.

### Patterns Established
- `FORCE ROW LEVEL SECURITY` + `SET LOCAL app.tenant_id` on all tenant-scoped Postgres tables, paired with `SECURITY DEFINER` pre-auth lookup (`resolve_api_token`) and `BEFORE UPDATE OR DELETE` audit immutability trigger.
- `npm` workspaces MFE architecture (`design-system`, `shell`, `mfe-*`) with StyleX Dark/Light tokens, Redux Toolkit `combineSlices`, and content-shaped Skeletons.
- Pure-Python stdlib + `httpx` AI/RCA/PromQL modules avoiding heavy native ML/XML dependencies on Windows and air-gapped targets.

### Key Lessons
- Always run a live E2E verification script against real ClickHouse/Postgres/Kafka containers at the end of every phase — unit tests alone miss schema/codec/OOM/RLS interactions.
- Keep `agent/` default Cargo features minimal (`hyper`+`tokio-rustls` reuse) and gate heavier sinks (`otlp`, `prom-remote-write`, `kafka`) behind opt-in Cargo features.

### Cost Observations
- Notable: Batching Wave 1 subagents in pairs (`2` concurrent) prevented `429` retries and improved completion predictability.

---

## Cross-Milestone Trends

| Milestone | Phases | Plans | Shipped | Agent Binary / RSS | Peak Local Throughput |
|---|---|---|---|---|---|
| v1.0 MVP | 6 | 27 | 2026-12-06 | `2.70 MB` / `7.65 MB` | `91,737.41 metrics/sec` |

*Last updated: 2026-12-06 after v1.0 milestone completion*
