# Phase 6: Multi-Output Agent, PromQL Endpoint & Air-Gapped Helm Delivery - Research

**Researched:** 2026-12-05
**Domain:** Rust Multi-Output Agent (`EDGE-01`), PromQL-over-ClickHouse API (`API-02`), Multi-Platform Helm + Strimzi KRaft (`DELIV-01`), Air-Gap Bundle & 500k/sec Soak (`DELIV-02`)
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** `agent/` defines an async `OutputSink` trait with per-destination bounded retry queues in `agent-buffer`. Default Cargo features compile `native-grpc` + `file` + `syslog` + `http` (preserving the `<= 7 MB` binary / `<= 10 MB` idle RSS gate), while `otlp`, `prom-remote-write`, and `kafka` are opt-in Cargo feature flags. — **Reversibility:** reversible — Cargo feature flags and `OutputSink` implementations are modular.
- **D-02:** `api/` exposes Grafana-compatible PromQL endpoints (`/api/v1/query`, `/api/v1/query_range`, `/api/v1/series`, `/api/v1/labels`, `/api/v1/label/{name}/values`) supporting metric + label matchers (`=`, `!=`, `=~`), `rate()`, `avg_over_time()`, and `sum`/`avg`/`min`/`max` `by (...)`, routed automatically to ClickHouse `metrics_samples`, `metrics_1m`, `metrics_5m`, or `metrics_1h` by step/window with strict `tenant_id` enforcement. — **Reversibility:** reversible — isolated inside `api/app/promql/` and `api/app/routers/promql.py`.
- **D-03:** `deploy/helm/hummingbird/` provides one Helm chart supporting `standard` (Strimzi KRaft `KafkaNodePool` + `Kafka` CRs, zero ZooKeeper), `lite` (`ClickHouse + Postgres`, no Kafka), and OpenShift/RKE2/k3s security contexts (non-root, `readOnlyRootFilesystem: true`, `allowPrivilegeEscalation: false`, `capabilities.drop: [ALL]`). Validate locally on Windows 11 via `podman run --rm ... alpine/helm` (`helm lint` + `helm template` across profiles) and in `.github/workflows/ci.yml`. — **Reversibility:** costly — Helm values schema governs customer air-gapped deployments.
- **D-04:** `deploy/airgap/` provides the offline bundle builder (`build-bundle.ps1` / `build-bundle.sh` + manifest + `install-airgap.sh` + backup/restore runbooks + CycloneDX/SPDX SBOM + GGUF model manifest) verified via dry-run/archive tests locally. `tests/load/` adds a configurable `--duration` (e.g. `24h`) and `--target-rps` (e.g. `500000`) soak mode with latency/drop-rate reporting; local verification runs a short burst test on Podman Compose while the 24h 500k/sec soak profile is ready for target cluster hardware.

### Agent's Discretion
- Exact Cargo crate choices for `prom-remote-write` (`prost` + `snap` vs lightweight HTTP) and `kafka` (`rskafka` pure Rust vs `rdkafka`, noting `rskafka` avoids CMake/librdkafka C toolchain issues on Windows).
- Exact PromQL parser implementation (clean recursive-descent / regex AST parser in pure Python stdlib avoiding heavy external parser dependencies).
- Exact Helm chart template helper naming and `values-lite.yaml` / `values-openshift.yaml` override files.

### Deferred Ideas (OUT OF SCOPE)
None — final phase of v1 roadmap.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| EDGE-01 | Rust agent supports Cargo feature-flagged output traits for OTLP, Prometheus remote write, customer Kafka, syslog, HTTP, and file | `OutputSink` trait + `dest_id`-partitioned SQLite `queue` in `agent-buffer`; default `native-grpc` + `file` + `syslog` + `http` reusing existing `hyper` (`1.13.0`) + `tokio-rustls` (`0.26.6`) + `prost` (`0.14.6`) to stay `<= 7 MB` / `<= 10 MB`; opt-in `otlp`, `prom-remote-write` (`snap 1.1.2` + `prost`), `kafka` (`rskafka 0.6.0` pure Rust). |
| API-02 | `api/` provides a PromQL-compatible query endpoint backed by ClickHouse rollups | Pure Python recursive-descent PromQL AST parser (`api/app/promql/`) + ClickHouse SQL compiler routing `step`/`window` to `metrics_samples`, `metrics_1m`, `metrics_5m`, `metrics_1h` (`avgMerge`/`minMerge`/`maxMerge`/`countMerge`) with mandatory `tenant_id` filter and Prometheus HTTP API v1 JSON envelopes. |
| DELIV-01 | Single Helm chart (`deploy/helm/`) supports k8s, OpenShift (non-root, read-only rootfs), RKE2, and k3s with Strimzi KRaft CRDs and a Lite profile (`ClickHouse + Postgres`, no Kafka) | Single chart `deploy/helm/hummingbird/` with `values.yaml` (`standard`), `values-lite.yaml`, `values-openshift.yaml`; Strimzi `kafka.strimzi.io/v1beta2` `KafkaNodePool` + `Kafka` CRs (`strimzi.io/kraft: enabled`, `strimzi.io/node-pools: enabled`); OpenShift `securityContext` + `emptyDir` writable mounts; validated via `alpine/helm` container. |
| DELIV-02 | Offline air-gap bundle builder (`deploy/airgap/`) packages OCI tarballs, Helm `.tgz`, language caches, quantized GGUF models, SBOMs, and runbooks for <30 min disconnected install and 24h 500k metrics/sec soak test | `deploy/airgap/` (`build-bundle.ps1`, `build-bundle.sh`, `install-airgap.sh`, `backup-restore.md`, CycloneDX/SPDX SBOM generator, GGUF model manifest) + `tests/load/main.go` soak mode (`--duration`, `--target-rps`, p50/p95/p99 latency, drop-rate). |
</phase_requirements>

## Summary

Phase 6 completes the v1 Hummingbird roadmap across four independent deliverables: (1) turning the Rust host agent into a multi-output shipper behind Cargo feature flags without regressing the strict `<= 7 MB` binary / `<= 10 MB` idle RSS gate, (2) adding a Grafana-compatible PromQL HTTP API backed by ClickHouse's existing 1m/5m/1h `AggregatingMergeTree` rollup tables, (3) delivering a single multi-platform Helm chart supporting standard Strimzi KRaft, Lite (no Kafka), and OpenShift restricted-v2 security contexts, and (4) providing an offline air-gap bundle builder plus a 500k metrics/sec soak mode in `tests/load/`.

The existing codebase already provides strong building blocks for every deliverable. In `agent/Cargo.lock`, `http 1.6.0`, `hyper 1.13.0`, `hyper-util 0.1.21`, `prost 0.14.6`, `rustls 0.23.48`, and `tokio-rustls 0.26.6` are already compiled into `agent-transport` [VERIFIED: agent/Cargo.lock:304-1113]. Reusing `hyper` + `tokio-rustls` for the default `http` sink (and `otlp` / `prom-remote-write` HTTP POSTs) avoids pulling in `reqwest` or `ureq`, keeping the default binary well under 7 MB. For ClickHouse rollups, `storage/clickhouse/migrations/00001_init_telemetry.sql` already defines `metrics_1m`, `metrics_5m`, and `metrics_1h` with `AggregateFunction(min|max|avg|count, Float64)` [VERIFIED: storage/clickhouse/migrations/00001_init_telemetry.sql:30-112], so PromQL range queries can route coarse steps directly to `avgMerge`/`minMerge`/`maxMerge`/`countMerge` while keeping `tenant_id` mandatory in every `WHERE` clause.

**Primary recommendation:** Implement `OutputSink` + `dest_id`-keyed SQLite queues reusing `hyper`/`tokio-rustls`/`prost` (and `snap` + `rskafka` for opt-in features), build a zero-dependency pure-Python PromQL AST-to-ClickHouse compiler in `api/app/promql/`, author a single `deploy/helm/hummingbird/` chart validated with `alpine/helm` via Podman, and extend `tests/load/main.go` with rate-paced soak workers and percentile reporting alongside `deploy/airgap/`.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Multi-output buffering & shipping (`OutputSink`, `dest_id` WAL) | Edge Agent (`agent/`) | Gateway (`gateway/`) | Agent owns local collection, bounded SQLite retry queues per destination, and wire formatting; `native-grpc` talks only to `gateway/`. |
| PromQL parsing, AST -> ClickHouse SQL, Prometheus JSON envelope | Control-Plane API (`api/app/promql/`, `api/app/routers/promql.py`) | ClickHouse (`storage/clickhouse/`) | API owns auth (`get_current_tenant`), `tenant_id` enforcement, PromQL semantics, and rollup table selection; ClickHouse executes parameterized aggregations. |
| Kubernetes / OpenShift / Lite deployment & Strimzi KRaft CRDs | Delivery (`deploy/helm/hummingbird/`) | CI (`.github/workflows/ci.yml`) | Helm chart templates workloads, security contexts, and optional Strimzi CRDs; CI + `alpine/helm` container enforce lint/template correctness. |
| Air-gap packaging & 500k/sec soak verification | Delivery (`deploy/airgap/`) & Load Harness (`tests/load/`) | — | Bundle scripts package OCI tarballs, Helm `.tgz`, SBOMs, and GGUF manifests; `tests/load/` drives sustained gRPC load and reports percentiles/drops. |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `hyper` / `http` / `tokio-rustls` | `1.13.0` / `1.6.0` / `0.26.6` | Default `http` output sink & HTTP transport for `otlp`/`prom-remote-write` | Already in `agent/Cargo.lock` via `tonic`; zero new TLS/HTTP stack bloat [VERIFIED: agent/Cargo.lock:304-1010] |
| `prost` | `0.14.6` | Protobuf encoding for `native-grpc`, `otlp`, and `prom-remote-write` | Already in `agent/Cargo.lock` [VERIFIED: agent/Cargo.lock:619-620] |
| `snap` | `1.1.2` | Snappy block compression for `prom-remote-write` | Pure Rust, zero C deps, `OK` in legitimacy check [VERIFIED: cargo search & gsd-tools package-legitimacy] |
| `rskafka` | `0.6.0` | Pure Rust Kafka producer for opt-in `kafka` feature | Avoids CMake/librdkafka C toolchain issues on Windows 11; `OK` in legitimacy check [VERIFIED: cargo search & gsd-tools package-legitimacy] |
| `opentelemetry-proto` | `0.33.1` | Optional OTLP `ExportMetricsServiceRequest` / `ExportLogsServiceRequest` types | Official OTel Rust crate, `OK` in legitimacy check; or hand-authored minimal `prost` structs if smaller [VERIFIED: cargo search & gsd-tools package-legitimacy] |
| Python 3.11 stdlib (`re`, `dataclasses`, `math`) | `3.11.9` | Recursive-descent PromQL parser & AST | Zero external parser dependencies, fast, easy to audit for SQL injection [VERIFIED: python --version] |
| Strimzi Operator CRDs | `kafka.strimzi.io/v1beta2` | `KafkaNodePool` + `Kafka` KRaft mode (no ZooKeeper) | Matches `AGENTS.md` Strimzi `1.3.1` / Kafka `4.3.x` KRaft requirement [CITED: strimzi.io docs] |
| `alpine/helm` | container | Local Helm `lint` & `template` on Windows 11 | `helm` CLI is not installed locally; Podman runs `alpine/helm` cleanly [VERIFIED: Get-Command helm] |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `rusqlite` | `0.43.0` | Per-destination bounded SQLite WAL queue (`dest_id` column) | Already in `agent-buffer`; extend `queue` schema with `dest_id TEXT NOT NULL DEFAULT 'default'` [VERIFIED: agent/crates/agent-buffer/src/lib.rs:6,255-259] |
| `clickhouse-connect` | `1.14.0` | Parameterized ClickHouse queries from `api/app/promql/` | Already in `api/requirements.txt:4` [VERIFIED: api/requirements.txt:4] |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `hyper` + `tokio-rustls` (already in `Cargo.lock`) | `reqwest` or `ureq` | `reqwest` adds ~2-3 MB to release binary and duplicates TLS/HTTP machinery; `hyper` is already linked by `tonic`. |
| `rskafka` (`0.6.0`, pure Rust) | `rdkafka` | `rdkafka` requires CMake + `librdkafka` C build on Windows 11 MSVC; `rskafka` compiles cleanly in pure Rust. |
| Pure Python recursive-descent PromQL parser | `promql-parser` (Rust/PyO3) or `lark` | Avoids native wheel compilation in air-gapped Python builds and keeps AST-to-ClickHouse SQL translation explicit and injection-safe. |

**Installation (new Rust crates only, gated behind Cargo features):**
```toml
# agent/crates/agent-transport/Cargo.toml (or agent-core/Cargo.toml)
snap = { version = "1.1.2", optional = true }
rskafka = { version = "0.6.0", optional = true, default-features = false }
opentelemetry-proto = { version = "0.33.1", optional = true, default-features = false, features = ["gen-tonic", "metrics", "logs"] }
```

## Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| `snap` | crates.io | 10 yrs (2016-08-02) | 2,819,074/wk | `github.com/BurntSushi/rust-snappy` | `[OK]` | Approved (opt-in `prom-remote-write`) |
| `rskafka` | crates.io | 4 yrs (2022-01-27) | 103,396/wk | `github.com/influxdata/rskafka/` | `[OK]` | Approved (opt-in `kafka`) |
| `opentelemetry-proto` | crates.io | 4 yrs (2022-09-13) | 5,915,975/wk | `github.com/open-telemetry/opentelemetry-rust` | `[OK]` | Approved (opt-in `otlp`) |

**Packages removed due to `[SLOP]` verdict:** none
**Packages flagged as suspicious `[SUS]`:** none

## Architecture Patterns

### System Architecture Diagram

```
[EDGE-01: agent/]
  Metrics/Logs -> FanOutRouter -> [dest_id="native-grpc"] -> SQLite WAL -> MtlsIngestClient (default)
                               -> [dest_id="file"]        -> SQLite WAL -> NDJSON FileSink (default)
                               -> [dest_id="syslog"]      -> SQLite WAL -> RFC5424 SyslogSink (default)
                               -> [dest_id="http"]        -> SQLite WAL -> Hyper/Rustls HttpSink (default)
                               -> [dest_id="otlp"]        -> SQLite WAL -> OtlpSink (feature="otlp")
                               -> [dest_id="prom-rw"]    -> SQLite WAL -> PromRemoteWriteSink (feature="prom-remote-write")
                               -> [dest_id="kafka"]       -> SQLite WAL -> RskafkaSink (feature="kafka")

[API-02: api/]
  Grafana -> GET/POST /api/v1/query(_range) -> AuthContext (tenant_id) -> PromQL Parser -> AST
          -> Rollup Router (step < 60s: metrics_samples | >=60s: metrics_1m | >=300s: metrics_5m | >=3600s: metrics_1h)
          -> ClickHouse (WHERE tenant_id = %(tenant_id)s) -> Prometheus JSON Envelope

[DELIV-01 & DELIV-02]
  deploy/helm/hummingbird/ --(standard)--> Strimzi KafkaNodePool + Kafka (KRaft, no ZK) + CH + PG + Valkey + SeaweedFS
                           --(lite)------> CH + PG + Valkey (no Kafka)
                           --(openshift)-> runAsNonRoot + readOnlyRootFilesystem + emptyDir mounts
  deploy/airgap/ ---------> build-bundle.{ps1,sh} -> OCI tarballs + Helm .tgz + wheels/crates + GGUF + SBOM
  tests/load/main.go -----> --duration 24h --target-rps 500000 -> gRPC workers -> p50/p95/p99 + drop-rate
```

### Recommended Project Structure
```
agent/crates/
├── agent-buffer/src/lib.rs          # Add dest_id column + per-destination enqueue/peek/ack
├── agent-transport/src/
│   ├── lib.rs                       # Existing MtlsIngestClient + ConfigClient
│   ├── sink.rs                      # OutputSink trait, FileSink, SyslogSink, HttpSink
│   ├── otlp.rs                      # #[cfg(feature = "otlp")]
│   ├── prom_remote_write.rs         # #[cfg(feature = "prom-remote-write")]
│   └── kafka.rs                     # #[cfg(feature = "kafka")]
api/app/
├── promql/
│   ├── __init__.py
│   ├── lexer.py                     # Tokenizer for PromQL identifiers, matchers, durations, ops
│   ├── parser.py                    # Recursive-descent AST (VectorSelector, MatrixSelector, Call, AggrExpr)
│   └── compiler.py                  # AST -> parameterized ClickHouse SQL + rollup table selector
└── routers/promql.py                # /api/v1/query, /api/v1/query_range, /api/v1/series, /api/v1/labels, /api/v1/label/{name}/values
deploy/
├── helm/hummingbird/                # Chart.yaml, values.yaml, values-lite.yaml, values-openshift.yaml, templates/
└── airgap/                          # build-bundle.ps1, build-bundle.sh, install-airgap.sh, backup-restore.md, sbom, gguf-manifest.json
```

### Pattern 1: `OutputSink` Trait & Per-Destination Bounded Queues (`EDGE-01`)
**What:** Extend `agent-buffer`'s SQLite `queue` table (`agent/crates/agent-buffer/src/lib.rs:255-259`) with `dest_id TEXT NOT NULL DEFAULT 'native-grpc'` and an index `(dest_id, id)`. Enforce `max_rows` and `max_bytes` **per `dest_id`** so one offline destination (e.g., customer Kafka) never evicts batches queued for `native-grpc` or `file`.
**When to use:** Whenever multiple outputs are configured; single-destination `native-grpc` keeps identical behavior with `dest_id = "native-grpc"`.
**Example:**
```rust
// Trait design matching existing BatchShipper pattern in agent/crates/agent-core/src/lib.rs:257-261
pub type SinkFuture<'a> = Pin<Box<dyn Future<Output = Result<(), String>> + Send + 'a>>;

pub trait OutputSink: Send + Sync {
    fn dest_id(&self) -> &str;
    fn send_batch(&mut self, batch_id: &str, envelope: &Envelope) -> SinkFuture<'_>;
}
```
- **`file` sink (default):** Appends newline-delimited JSON (NDJSON) via `tokio::fs::OpenOptions` with bounded file rotation (`max_file_bytes`, `max_rotated_files`). Zero new crates.
- **`syslog` sink (default):** Formats RFC 5424 (`<PRI>1 TIMESTAMP HOST APP PROCID MSGID - MSG`) over `tokio::net::UdpSocket` or `tokio::net::TcpStream` (newline-delimited). Zero new crates.
- **`http` sink (default):** Uses `hyper` (`1.13.0`) + `hyper-util` (`0.1.21`) + `tokio-rustls` (`0.26.6`) already in `agent/Cargo.lock` to POST JSON/Protobuf envelopes with optional Bearer token. Avoids `reqwest` binary bloat.
- **`prom-remote-write` (opt-in):** Encodes `WriteRequest` (`TimeSeries` -> `Label{__name__, ...}` + `Sample{value, timestamp_ms}`) using `prost` (`0.14.6`), compresses with `snap::raw::Encoder::compress_vec` (`snap 1.1.2`), and POSTs with `Content-Type: application/x-protobuf`, `Content-Encoding: snappy`, `X-Prometheus-Remote-Write-Version: 0.1.0` [CITED: prometheus.io remote write spec]. Matches `gateway/internal/promwrite/handler.go:90-100`.
- **`otlp` (opt-in):** Sends OTLP HTTP `/v1/metrics` & `/v1/logs` (`application/x-protobuf`) or gRPC via `tonic` (`0.14.9`). Matches `gateway/internal/otlp/server.go:61-65`.
- **`kafka` (opt-in):** Uses `rskafka` (`0.6.0`) `ClientBuilder::new(brokers).build()` + `partition_client(..., UnknownTopicHandling::Retry)` + `produce(records, Compression::Snappy)` [CITED: docs.rs/rskafka]. Pure Rust, compiles on Windows 11 MSVC without CMake/librdkafka.

### Pattern 2: Pure-Python PromQL Parser & ClickHouse Rollup Router (`API-02`)
**What:** A recursive-descent parser in `api/app/promql/` producing a typed AST (`Selector`, `MatrixSelector`, `RateCall`, `AvgOverTimeCall`, `AggregateExpr`), compiled into parameterized ClickHouse SQL (`%(param)s`) with mandatory `tenant_id = %(tenant_id)s`.
**Rollup routing rules** (matching `storage/clickhouse/migrations/00001_init_telemetry.sql:17-112`):
- `step < 60s` (or raw instant query with window `< 5m`): query `metrics_samples` joined with `metrics_series FINAL`.
- `60s <= step < 300s`: query `metrics_1m` using `avgMerge(avg_val)`, `minMerge(min_val)`, `maxMerge(max_val)`, `countMerge(sample_count)` grouped by `toStartOfInterval(window_start, INTERVAL %(step_s)s SECOND)`.
- `300s <= step < 3600s`: query `metrics_5m` with `*Merge(...)`.
- `step >= 3600s`: query `metrics_1h` with `*Merge(...)`.
- **`rate(m[5m])`:** On `metrics_samples`, compute `(max(counter_value) - min(counter_value)) / %(range_s)s` (or `greatest(value - lagInFrame(value) ...)` / `runningDifference` clamped `>= 0` for counter resets) per `series_id` bucket. Note: `metrics_1m`/`5m`/`1h` only aggregate `value` (`Float64`), not `counter_value` (`UInt64`), so `rate()` over counters must either query `metrics_samples` (within 30-day TTL) or use `value` when counters are mirrored to `value`.
- **Label matchers (`=`, `!=`, `=~`):** Map `__name__` -> `m.metric_name`, `host_id` -> `m.host_id`, and any other label `k` -> `m.labels[%(k)s]`. For `=~`, use ClickHouse `match(col, %(pattern)s)`. Never interpolate user strings into SQL — always bind via `clickhouse-connect` `%(name)s` parameters.
- **Response envelope:** Exact Prometheus HTTP API v1 format (`status: "success"`, `data: {resultType: "matrix"|"vector", result: [{metric: {"__name__": ..., ...}, values: [[ts_float, "val_str"], ...]}]}`) [CITED: prometheus.io/docs/prometheus/latest/querying/api/].

### Pattern 3: Single Helm Chart (`DELIV-01`)
**What:** One chart `deploy/helm/hummingbird/` with `profile: standard | lite` and `platform: kubernetes | openshift | rke2 | k3s`.
- **`standard` profile:** Renders Strimzi `apiVersion: kafka.strimzi.io/v1beta2` `KafkaNodePool` (with `roles: [controller, broker]`, `labels: { strimzi.io/cluster: ... }`) and `Kafka` CR (with `metadata.annotations: { strimzi.io/kraft: enabled, strimzi.io/node-pools: enabled }`), zero ZooKeeper [CITED: strimzi.io KRaft docs].
- **`lite` profile (`values-lite.yaml`):** Sets `kafka.enabled: false`, `gateway.queueBackend: lite`, `storageWriter.queueBackend: lite` — deploys only ClickHouse + Postgres + Valkey + Hummingbird services.
- **OpenShift (`values-openshift.yaml`):** Sets `podSecurityContext.runAsNonRoot: true`, `seccompProfile: { type: RuntimeDefault }`, container `securityContext: { allowPrivilegeEscalation: false, readOnlyRootFilesystem: true, capabilities: { drop: ["ALL"] } }`, omits hardcoded `runAsUser` (or makes it nullable) so OpenShift's restricted-v2 SCC assigns UID dynamically, and mounts `emptyDir` at `/tmp` and any writable cache/log dirs.

### Pattern 4: Air-Gap Bundle & 500k/sec Soak Harness (`DELIV-02`)
**What:**
- `deploy/airgap/build-bundle.ps1` and `build-bundle.sh`: Export OCI image tarballs (`podman save` / `skopeo`), package `helm package deploy/helm/hummingbird`, bundle offline Python wheels (`pip download`) / npm cache / Rust vendor (`cargo vendor`), generate CycloneDX/SPDX SBOM JSON, write `gguf-manifest.json` (model SHA-256 + quantization + VRAM/RAM requirements), and emit `manifest.json` with SHA-256 checksums for every artifact. Support `--dry-run` so CI and local Windows tests can validate manifest generation and archive assembly without downloading multi-GB LLMs.
- `tests/load/main.go`: Extend existing `main.go` (`91,737.41 metrics/sec` baseline) with `--duration` (e.g., `24h`), `--target-rps` (e.g., `500000`), token-bucket/ticker pacing per worker, reservoir/histogram latency tracking (p50, p95, p99), and drop-rate calculation (`dropped / attempted`).

### Anti-Patterns to Avoid
- **Adding `reqwest` to `agent/`:** Pulls in `serde_json`, `url`, `mime`, `encoding_rs`, etc., risking the `<= 7 MB` release binary gate (`scripts/check-agent-footprint.ps1:3`). Use `hyper` + `tokio-rustls` already in `Cargo.lock`.
- **Single shared SQLite `queue` without `dest_id`:** One failing destination would stall or evict batches for healthy destinations.
- **Interpolating PromQL label names/values into ClickHouse SQL:** Always use `clickhouse-connect` `%(param)s` bind parameters and validate label/metric identifiers against `^[a-zA-Z_][a-zA-Z0-9_.:-]*$`.
- **Using ZooKeeper in Strimzi CRs:** Violates `AGENTS.md` and Strimzi KRaft-only architecture (`strimzi.io/kraft: enabled` + `strimzi.io/node-pools: enabled` required).
- **Hardcoding `runAsUser: 1000` in OpenShift values:** OpenShift `restricted-v2` SCC rejects pods with a fixed UID outside the namespace's allocated UID range unless `runAsUser` is omitted/null.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Snappy compression in Rust | Custom LZ77/Snappy encoder | `snap` (`1.1.2`) | Snappy framing/block format edge cases; `snap` is pure Rust and standard. |
| Kafka wire protocol in Rust | Raw TCP Kafka framing | `rskafka` (`0.6.0`) | Kafka ProduceRequest v9+, CRC32C, metadata/partition discovery are complex. |
| Helm chart validation | Custom YAML regex linter | `podman run --rm -v "${PWD}/deploy/helm:/charts:Z" alpine/helm lint` + `template` | Real Helm Go template engine catches syntax, schema, and indentation errors. |
| HTTP/TLS client in Rust agent | Raw `TcpStream` + HTTP/1.1 parser | `hyper` (`1.13.0`) + `tokio-rustls` (`0.26.6`) | Already in `agent/Cargo.lock`; handles HTTP/1.1 keep-alive, chunking, and TLS correctly. |

## Common Pitfalls

### Pitfall 1: `metrics_series` `ReplacingMergeTree` Duplicates in PromQL
**What goes wrong:** Querying `metrics_series` without `FINAL` returns duplicate series rows after label/host updates, inflating PromQL `/api/v1/series` and `JOIN` results.
**Why it happens:** `metrics_series` uses `ENGINE = ReplacingMergeTree(updated_at)` (`storage/clickhouse/migrations/00001_init_telemetry.sql:14`). Background merges are asynchronous.
**How to avoid:** Always use `metrics_series AS m FINAL` (matching `api/app/storage.py:24`) or `GROUP BY series_id` with `any(labels)`.
**Warning signs:** Duplicate series objects in `/api/v1/series` or doubled sample points in `query_range`.

### Pitfall 2: Querying `AggregatingMergeTree` Columns Directly
**What goes wrong:** `SELECT avg_val FROM metrics_1m` fails or returns binary aggregate state bytes instead of floats.
**Why it happens:** `metrics_1m`, `metrics_5m`, and `metrics_1h` store `AggregateFunction(avg, Float64)` states (`storage/clickhouse/migrations/00001_init_telemetry.sql:35-38`).
**How to avoid:** Always use `avgMerge(avg_val)`, `minMerge(min_val)`, `maxMerge(max_val)`, `countMerge(sample_count)` with `GROUP BY` in ClickHouse SQL.
**Warning signs:** ClickHouse `Type mismatch` or `Illegal type AggregateFunction(...)` errors.

### Pitfall 3: `agent` Binary Size Exceeding 7 MB Gate
**What goes wrong:** Adding `file` + `syslog` + `http` to default features pushes `agent-core.exe` over `7,340,032` bytes (`scripts/check-agent-footprint.ps1:3`).
**Why it happens:** Pulling heavy crates (`reqwest`, `serde_json`, `chrono`) or enabling `all-features` by default.
**How to avoid:** Keep `otlp`, `prom-remote-write`, `kafka` opt-in (`default = ["native-grpc", "file", "syslog", "http"]`); implement `file`/`syslog` with `tokio`/`std` and `http` with existing `hyper` + `tokio-rustls`; run `scripts/check-agent-footprint.ps1` after every change.

### Pitfall 4: Windows 11 `rdkafka` Build Failure
**What goes wrong:** `cargo build --features kafka` fails on Windows 11 because `rdkafka-sys` requires CMake, Perl/NASM, or `librdkafka` C++ toolchain.
**Why it happens:** `rdkafka` wraps the C library `librdkafka`.
**How to avoid:** Use `rskafka = "0.6.0"` (pure Rust), which compiles on Windows 11 MSVC with zero native C dependencies.

## Code Examples

### PromQL ClickHouse Rollup Query (Pattern)
```sql
-- Verified column names from storage/clickhouse/migrations/00001_init_telemetry.sql:30-43
SELECT
    m.metric_name,
    m.host_id,
    m.labels,
    toUnixTimestamp(toStartOfInterval(r.window_start, INTERVAL %(step_s)s SECOND)) AS ts,
    avgMerge(r.avg_val) AS val
FROM metrics_1m AS r
INNER JOIN metrics_series AS m FINAL
    ON r.tenant_id = m.tenant_id AND r.series_id = m.series_id
WHERE r.tenant_id = %(tenant_id)s
  AND m.metric_name = %(metric_name)s
  AND r.window_start >= %(start)s
  AND r.window_start <= %(end)s
GROUP BY m.metric_name, m.host_id, m.labels, ts
ORDER BY ts ASC
```

### Strimzi KRaft `KafkaNodePool` + `Kafka` CRs (`DELIV-01`)
```yaml
# Source: strimzi.io KRaft & Node Pools documentation
apiVersion: kafka.strimzi.io/v1beta2
kind: KafkaNodePool
metadata:
  name: {{ include "hummingbird.fullname" . }}-kafka-pool
  labels:
    strimzi.io/cluster: {{ include "hummingbird.fullname" . }}-kafka
spec:
  replicas: {{ .Values.kafka.replicas }}
  roles:
    - controller
    - broker
  storage:
    type: persistent-claim
    size: {{ .Values.kafka.storageSize }}
---
apiVersion: kafka.strimzi.io/v1beta2
kind: Kafka
metadata:
  name: {{ include "hummingbird.fullname" . }}-kafka
  annotations:
    strimzi.io/node-pools: enabled
    strimzi.io/kraft: enabled
spec:
  kafka:
    version: {{ .Values.kafka.version }}
    listeners:
      - name: plain
        port: 9092
        type: internal
        tls: false
  entityOperator:
    topicOperator: {}
    userOperator: {}
```

### Local Helm Validation on Windows 11 via Podman
```powershell
podman run --rm -v "${PWD}/deploy/helm:/charts:Z" docker.io/alpine/helm:latest lint /charts/hummingbird
podman run --rm -v "${PWD}/deploy/helm:/charts:Z" docker.io/alpine/helm:latest template hb /charts/hummingbird
podman run --rm -v "${PWD}/deploy/helm:/charts:Z" docker.io/alpine/helm:latest template hb /charts/hummingbird -f /charts/hummingbird/values-lite.yaml
podman run --rm -v "${PWD}/deploy/helm:/charts:Z" docker.io/alpine/helm:latest template hb /charts/hummingbird -f /charts/hummingbird/values-openshift.yaml
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Strimzi `Kafka` with ZooKeeper | Strimzi `KafkaNodePool` + `Kafka` (`strimzi.io/kraft: enabled`, `strimzi.io/node-pools: enabled`) | Kafka 4.0 / Strimzi 0.46+ | ZooKeeper completely removed; `KafkaNodePool` mandatory for KRaft. |
| Single hardcoded gRPC shipper in `agent` | `OutputSink` trait + per-`dest_id` SQLite queues + Cargo feature flags | Phase 6 (`EDGE-01`) | Enables multi-destination fan-out without breaking `<7 MB` default footprint. |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `opentelemetry-proto` (`0.33.1`) with `features = ["gen-tonic", "metrics", "logs"]` compiles cleanly under `agent-transport` without conflicting with `tonic 0.14.9` / `prost 0.14.6` | Standard Stack | If `opentelemetry-proto` pins an incompatible `prost`/`tonic` major version, hand-author minimal OTLP `prost` structs (30 lines) instead. |
| A2 | `alpine/helm` container image runs cleanly under `podman machine start` on this Windows 11 host | Environment Availability | If Podman machine cannot pull `alpine/helm` or is offline, Helm validation runs in `.github/workflows/ci.yml` (`azure/setup-helm@v4`). |

## Open Questions

1. **Counter `rate()` on coarse rollups (`metrics_1m`/`5m`/`1h`)**:
   - What we know: `metrics_samples` has `counter_value UInt64`, whereas `metrics_1m`/`5m`/`1h` only store `AggregateFunction(min|max|avg|count, Float64)` on `value`.
   - Recommendation: Route `rate()` queries to `metrics_samples` (30-day TTL) using `counter_value` (or `value` if `counter_value == 0`), and route `avg_over_time()` / bare range queries to `metrics_1m`/`5m`/`1h` based on `step`.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| `rustc` / `cargo` | `EDGE-01` Rust agent | ✓ | `1.94.0` | — |
| `go` | `DELIV-02` `tests/load/` | ✓ | `go1.26.1` | — |
| `python` | `API-02` PromQL API & pytest | ✓ | `3.11.9` | — |
| `node` | `ui/` (no changes planned, CI parity) | ✓ | `v24.22.1` | — |
| `podman` | Compose & `alpine/helm` | ✓ (daemon stopped) | `6.2.0` | Start with `podman machine start` |
| `helm` CLI | `DELIV-01` local lint/template | ✗ | — | `podman run ... alpine/helm` + GitHub Actions CI |

**Missing dependencies with no fallback:** None.
**Missing dependencies with fallback:** `helm` CLI locally -> `alpine/helm` container via Podman and `azure/setup-helm@v4` in `.github/workflows/ci.yml`.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Rust | `cargo test` (`agent/Cargo.toml`) |
| Python | `pytest` (`api/pyproject.toml`, `PYTHONPATH=.:api`) |
| Go | `go test` (`tests/go.mod`) |
| Helm | `alpine/helm lint` + `helm template` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| EDGE-01 | `dest_id` SQLite isolation, `OutputSink` fan-out, feature-flag builds, `<=7 MB` / `<=10 MB` gate | unit + footprint | `cargo test --manifest-path agent/Cargo.toml; pwsh -File scripts/check-agent-footprint.ps1` | ✅ (extend existing) |
| API-02 | PromQL lexer/parser, ClickHouse rollup routing, tenant isolation, Prometheus JSON envelope | unit | `pytest api/tests/test_promql.py` | ❌ Wave 0 |
| DELIV-01 | Helm `lint` & `template` for `standard`, `lite`, `openshift` | lint/template | `podman run --rm -v "${PWD}/deploy/helm:/charts:Z" alpine/helm lint /charts/hummingbird` | ❌ Wave 0 |
| DELIV-02 | Air-gap bundle dry-run + `tests/load/` soak percentiles/drop-rate | unit + dry-run | `go test ./load/...` (in `tests/`) + `pwsh -File deploy/airgap/build-bundle.ps1 -DryRun` | ✅ (extend `tests/load/load_test.go`) |

### Sampling Rate
- **Per task commit:** Module-specific `cargo test`, `pytest`, or `go test`
- **Per wave merge:** Full `cargo test` + `pytest` + `go test` + `ruff check`
- **Phase gate:** Footprint gate (`check-agent-footprint.ps1`), Helm lint/template across all 3 profiles, air-gap dry-run, and short Compose load burst green.

### Wave 0 Gaps
- [ ] `api/tests/test_promql.py` — covers `API-02` parser, SQL compiler, rollup selection, and tenant isolation
- [ ] `deploy/helm/hummingbird/` — chart files for `DELIV-01`
- [ ] `deploy/airgap/` — bundle scripts & manifests for `DELIV-02`

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | Existing `get_current_tenant` (`api/app/auth.py`) on all PromQL endpoints |
| V3 Session Management | no | Uses existing Bearer / OIDC / SAML auth |
| V4 Access Control | yes | Mandatory `tenant_id = %(tenant_id)s` in every PromQL ClickHouse query; OpenShift `restricted-v2` non-root `securityContext` |
| V5 Input Validation | yes | PromQL parser + regex-validated identifiers + parameterized `clickhouse-connect` `%(param)s` queries (zero SQL interpolation) |
| V6 Cryptography | yes | Existing `rustls` mTLS + TLS for `http`/`otlp`/`prom-remote-write` sinks; SHA-256 manifest verification in `install-airgap.sh` |

### Known Threat Patterns for Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| ClickHouse SQL injection via PromQL label/metric names | Tampering | Validate identifiers against `^[a-zA-Z_][a-zA-Z0-9_.:-]*$` and bind all values via `%(name)s` |
| Cross-tenant PromQL data leak | Information Disclosure | Inject `tenant_id = %(tenant_id)s` from `AuthContext` at the compiler root; never accept `tenant_id` from PromQL label matchers as an override |
| Supply-chain tampering in air-gap bundle | Tampering | Generate & verify SHA-256 checksums (`manifest.json`) + CycloneDX/SPDX SBOMs in `build-bundle` / `install-airgap.sh` |
| Privileged container breakout on OpenShift/k8s | Elevation of Privilege | `runAsNonRoot: true`, `readOnlyRootFilesystem: true`, `allowPrivilegeEscalation: false`, `capabilities.drop: ["ALL"]`, `seccompProfile: RuntimeDefault` |

## Sources

### Primary (HIGH confidence)
- In-repo files read this session: `agent/Cargo.toml`, `agent/Cargo.lock`, `agent/crates/agent-buffer/src/lib.rs`, `agent/crates/agent-core/src/lib.rs`, `storage/clickhouse/migrations/00001_init_telemetry.sql`, `api/app/storage.py`, `tests/load/main.go`, `scripts/check-agent-footprint.ps1`, `gateway/internal/promwrite/handler.go`, `gateway/internal/otlp/server.go`
- Context7 `/websites/prometheus_io` — Prometheus HTTP API v1 (`/api/v1/query`, `/api/v1/query_range`, `/api/v1/series`, `/api/v1/labels`, `/api/v1/label/{name}/values`)
- Context7 `/strimzi/strimzi-kafka-operator` — `KafkaNodePool` and `Kafka` CRDs in KRaft mode
- `gsd-tools query package-legitimacy check` & `cargo search` — `snap 1.1.2`, `rskafka 0.6.0`, `opentelemetry-proto 0.33.1`

### Secondary (MEDIUM confidence)
- WebSearch: `rskafka` `ClientBuilder` / `PartitionClient` produce API; Prometheus Remote Write `WriteRequest` Snappy headers

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - All core crates verified in `Cargo.lock` or via `package-legitimacy check` + `cargo search`
- Architecture: HIGH - Directly extends existing `agent-buffer`, ClickHouse rollup MVs, `api/app/storage.py`, and `tests/load/main.go`
- Pitfalls: HIGH - Grounded in observed ClickHouse schemas (`ReplacingMergeTree`, `AggregatingMergeTree`) and Windows 11 toolchain constraints

**Research date:** 2026-12-05
**Valid until:** 2027-01-04 (30 days)
