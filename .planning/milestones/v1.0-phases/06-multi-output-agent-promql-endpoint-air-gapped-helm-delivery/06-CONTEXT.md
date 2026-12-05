# Phase 6: Multi-Output Agent, PromQL Endpoint & Air-Gapped Helm Delivery - Context

**Gathered:** 2026-12-05
**Status:** Ready for planning

<domain>
## Phase Boundary

Complete the multi-output Rust agent (`EDGE-01`), Grafana-compatible PromQL API backed by ClickHouse rollups (`API-02`), single multi-platform Helm chart supporting k8s/OpenShift/RKE2/k3s + Lite profile (`DELIV-01`), and offline air-gap bundle builder + 500k metrics/sec 24h soak harness (`DELIV-02`).

</domain>

<decisions>
## Implementation Decisions

### Multi-Output Rust Agent Feature Flags
- **D-01:** `agent/` defines an async `OutputSink` trait with per-destination bounded retry queues in `agent-buffer`. Default Cargo features compile `native-grpc` + `file` + `syslog` + `http` (preserving the `<= 7 MB` binary / `<= 10 MB` idle RSS gate), while `otlp`, `prom-remote-write`, and `kafka` are opt-in Cargo feature flags. — **Reversibility:** reversible — Cargo feature flags and `OutputSink` implementations are modular.

### PromQL-Compatible Query Endpoint
- **D-02:** `api/` exposes Grafana-compatible PromQL endpoints (`/api/v1/query`, `/api/v1/query_range`, `/api/v1/series`, `/api/v1/labels`, `/api/v1/label/{name}/values`) supporting metric + label matchers (`=`, `!=`, `=~`), `rate()`, `avg_over_time()`, and `sum`/`avg`/`min`/`max` `by (...)`, routed automatically to ClickHouse `metrics_samples`, `metrics_1m`, `metrics_5m`, or `metrics_1h` by step/window with strict `tenant_id` enforcement. — **Reversibility:** reversible — isolated inside `api/app/promql/` and `api/app/routers/promql.py`.

### Single Helm Chart & Container Validation
- **D-03:** `deploy/helm/hummingbird/` provides one Helm chart supporting `standard` (Strimzi KRaft `KafkaNodePool` + `Kafka` CRs, zero ZooKeeper), `lite` (`ClickHouse + Postgres`, no Kafka), and OpenShift/RKE2/k3s security contexts (non-root, `readOnlyRootFilesystem: true`, `allowPrivilegeEscalation: false`, `capabilities.drop: [ALL]`). Validate locally on Windows 11 via `podman run --rm ... alpine/helm` (`helm lint` + `helm template` across profiles) and in `.github/workflows/ci.yml`. — **Reversibility:** costly — Helm values schema governs customer air-gapped deployments.

### Air-Gap Bundle & 500k Metrics/Sec Soak Harness
- **D-04:** `deploy/airgap/` provides the offline bundle builder (`build-bundle.ps1` / `build-bundle.sh` + manifest + `install-airgap.sh` + backup/restore runbooks + CycloneDX/SPDX SBOM + GGUF model manifest) verified via dry-run/archive tests locally. `tests/load/` adds a configurable `--duration` (e.g. `24h`) and `--target-rps` (e.g. `500000`) soak mode with latency/drop-rate reporting; local verification runs a short burst test on Podman Compose while the 24h 500k/sec soak profile is ready for target cluster hardware.

### Agent's Discretion
- Exact Cargo crate choices for `prom-remote-write` (`prost` + `snap` vs lightweight HTTP) and `kafka` (`rskafka` pure Rust vs `rdkafka`, noting `rskafka` avoids CMake/librdkafka C toolchain issues on Windows).
- Exact PromQL parser implementation (clean recursive-descent / regex AST parser in pure Python stdlib avoiding heavy external parser dependencies).
- Exact Helm chart template helper naming and `values-lite.yaml` / `values-openshift.yaml` override files.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Existing Codebase & Plans
- `agent/Cargo.toml` & `agent/crates/agent-core/src/main.rs` — Existing Rust workspace (`2.55 MB` binary / `7.58 MB` idle RSS baseline)
- `storage/clickhouse/migrations/00001_init_telemetry.sql` — `metrics_series`, `metrics_samples`, `metrics_1m`, `metrics_5m`, `metrics_1h` rollup MVs
- `api/app/storage.py` & `api/app/auth.py` — ClickHouse query layer and tenant auth
- `tests/load/main.go` — Existing 1,000-host Go load generator (`91,737.41 metrics/sec` baseline)
- `.github/workflows/ci.yml` — CI pipeline to extend with `helm lint`/`template` and multi-feature agent checks

### Project Specs & Rules
- `init.md` — Multi-output agent (`init.md:176-188`), PromQL (`init.md:128,381`), Helm/OpenShift/Lite (`init.md:317-320`), Air-gap <30 min (`init.md:285`)
- `AGENTS.md` — Rust release profile, bounded buffers, multi-tenancy, Windows 11 PowerShell

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `agent/crates/agent-buffer/` — SQLite WAL buffer ready for per-destination retry queues.
- `storage/clickhouse/migrations/00001_init_telemetry.sql` — `metrics_1m` / `metrics_5m` / `metrics_1h` `AggregatingMergeTree` tables ready for PromQL rollup routing.
- `tests/load/main.go` — Ready to extend with `--duration` and `--target-rps 500000` soak reporting.

### Integration Points
- `api/app/routers/promql.py` -> `api/app/main.py` (mounts `/api/v1/query`, `/api/v1/query_range`, `/api/v1/series`, `/api/v1/labels`).
- `deploy/helm/hummingbird/` -> `deploy/airgap/` (packages `.tgz` chart + image manifest + offline caches + GGUF model + SBOM).

</code_context>

<specifics>
## Specific Ideas

- Validate `agent` default binary size `<= 7 MB` and idle RSS `<= 10 MB` even after adding `file`, `syslog`, and `http` outputs (`scripts/check-agent-footprint.ps1`).
- Validate `deploy/helm/hummingbird/` with `alpine/helm` container for `standard`, `lite`, and `openshift` value overlays.

</specifics>

<deferred>
## Deferred Ideas

None — final phase of v1 roadmap.

</deferred>

---

*Phase: 06-multi-output-agent-promql-endpoint-air-gapped-helm-delivery*
*Context gathered: 2026-12-05*
