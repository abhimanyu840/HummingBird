# Phase 2: Vertical Slice & Agent Footprint Gate - Research

**Researched:** 2026-12-05
**Domain:** End-to-end telemetry pipeline (Rust mTLS gRPC agent, Go mTLS gateway + Kafka/Lite writer, ClickHouse, FastAPI + SSE + Postgres RLS auth, React + ECharts)
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Provide a dev certificate generator (Go CLI/script) creating a local dev CA, gateway server cert, and per-tenant agent client certs with `spiffe://hummingbird/tenant/<uuid>/host/<host_id>` in the X.509 SAN URI. `gateway/` terminates mTLS, extracts `tenant_id` from the verified client cert SAN, and rejects any `Envelope.tenant_id` mismatch with `PERMISSION_DENIED`. — **Reversibility:** costly — changing cert SAN URI structure requires re-issuing agent/gateway certs and updating `gateway/` auth middleware.
- **D-02:** In `standard` mode (`QUEUE_BACKEND=kafka`), `gateway/` publishes serialized Protobuf `Envelope` bytes to Kafka topic `hummingbird.metrics.v1` (consumed in batches by `storage/writer/`). In `lite` mode (`QUEUE_BACKEND=none`), `gateway/` writes through a shared `Sink` interface directly to the ClickHouse batch writer without Kafka. — **Reversibility:** costly — changing Kafka topic payload format or `Sink` interface affects `gateway/` and `storage/writer/`.
- **D-03:** `agent/` (Cargo workspace: `agent-core`, `agent-metrics`, `agent-buffer`, `agent-transport`) collects `system.cpu.utilization` (and `system.memory.utilization`) via `sysinfo` behind a swappable `MetricsSource` trait (allowing `procfs`/Win32 swap if RSS exceeds budget), buffers in bounded SQLite WAL (`rusqlite`) with oldest-first eviction, and ships via `tonic` + `rustls` (mTLS) using `protox` + `tonic-build`. Enforced by an automated release binary (`<= 7 MB`) and idle RSS (`<= 10 MB`) benchmark script.
- **D-04:** `api/` (FastAPI) authenticates `tenant_id` on `/api/v1/metrics/*` via `Authorization: Bearer <token>` hashed with SHA-256 and matched against PostgreSQL `api_tokens` (using the Phase 1 seeded dev token for local dev), with zero unauthenticated tenant spoofing headers.
- **D-05:** `ui/` (React 19.3.1 + TypeScript + Vite 8.3.8 + ECharts 6.1.0, `npm`) renders a focused Live Metrics dashboard (host/metric selector, `15m`/`1h`/`6h` time-range picker, ECharts line chart) backed by `GET /api/v1/metrics/query` for initial window backfill and `GET /api/v1/metrics/stream` (FastAPI SSE pushing `1–2s` live metric updates) for real-time chart updates.

### Agent's Discretion
- Exact `gateway/` batch flush size/interval defaults and `storage/writer/` ClickHouse batch insert buffer size.
- Exact `api/` SSE polling/tailing interval (`1–2s`) over ClickHouse `metrics_samples` (vs Valkey pub/sub) for Phase 2 simplicity.
- Exact `ui/` styling/layout within a clean dark/light observability dashboard shell.

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within Phase 2 scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| INGEST-01 | Rust host agent (`agent/`) collects host metrics, buffers in bounded SQLite WAL with oldest-first eviction, ships over mTLS gRPC, and stays <= 7 MB release binary and <= 10 MB idle RSS | `tonic 0.14.9` (`default-features = false`, `channel`, `codegen`, `tls-ring`), `tonic-prost 0.14.9`, `tonic-prost-build 0.14.9` + `protox 0.10.0`, `rusqlite 0.43.0` (`bundled`), `sysinfo 0.40.5` (`default-features = false`, `system`), `tokio 1.54.1` (`rt`, `macros`, `time`, `signal`). Release profile `opt-level = "z"`, `lto = true`, `codegen-units = 1`, `panic = "abort"`, `strip = true`. |
| INGEST-02 | Go ingestion gateway (`gateway/`) terminates mTLS, validates `tenant_id` claims, bounds in-memory batches, and publishes to the queue abstraction (`kafka` / `lite`) | `google.golang.org/grpc v1.85.0` (`credentials.NewTLS`, `tls.RequireAndVerifyClientCert`, `peer.FromContext(ctx)` SAN URI `spiffe://hummingbird/tenant/<uuid>/host/<host_id>`), `github.com/twmb/franz-go v1.22.4` for Kafka producer, shared `Sink` interface for `kafka` vs `lite` (`none`). |
| INGEST-03 | Go batch writer (`storage/writer/`) consumes from the queue and batch-inserts `metrics_series` and `metrics_samples` into ClickHouse | `github.com/twmb/franz-go v1.22.4` consumer group (`hummingbird.metrics.v1`), `github.com/ClickHouse/clickhouse-go/v2 v2.52.0` `PrepareBatch` + `Append` + `Send` into `metrics_series` (ReplacingMergeTree) and `metrics_samples` (MergeTree) with deterministic UUIDv5 `series_id`. |
| API-01 | FastAPI control plane (`api/`) exposes `/healthz`, `/metrics`, and tenant-enforced `GET /api/v1/metrics/query` over a storage abstraction layer | `fastapi 0.165.1` (includes `fastapi.sse.EventSourceResponse` + `ServerSentEvent`), `pydantic 2.14.3`+, `clickhouse-connect 1.14.0`, `psycopg[binary] 3.3.9`, `prometheus-client 0.26.0`, `uvicorn 0.49.0+`. Note: `api_tokens` has `FORCE ROW LEVEL SECURITY` in `00001_init_core.sql:180-185` — requires a `SECURITY DEFINER` Postgres function to resolve `token_hash -> tenant_id` before `SET LOCAL app.tenant_id`. |
| UI-01 | React (`19.3.1`) + TypeScript + Vite (`8.3.8`) app (`ui/`) renders a live ECharts (`6.1.0`) time-series chart from `/api/v1/metrics/query` | `react 19.3.1`, `react-dom 19.3.1`, `vite 8.4.1`, `echarts 6.1.0`, `@microsoft/fetch-event-source 2.0.1` (required because native browser `EventSource` cannot send `Authorization: Bearer` headers). |
</phase_requirements>

## Project Constraints (from AGENTS.md)

- **Multi-tenancy everywhere:** Every table, Kafka topic, query, and API endpoint enforces `tenant_id`; cross-tenant isolation tests are mandatory (`AGENTS.md`).
- **Agent isolation:** Agents talk ONLY to `gateway/` over mTLS; never embed ClickHouse/Postgres drivers or DB credentials in `agent/` (`AGENTS.md`).
- **Bounded resources:** All buffers, queues, retries, and SQLite disk caches must have hard caps and oldest-first eviction (`AGENTS.md`).
- **Rust agent discipline:** `[profile.release]` uses `opt-level = "z"`, `lto = true`, `codegen-units = 1`, `panic = "abort"`, `strip = true`; no `unsafe` or `unwrap()` in production code; run `cargo fmt`, `cargo clippy -- -D warnings`, `cargo test` (`AGENTS.md`).
- **Python prohibited on ingestion path:** Go handles high-throughput gRPC/mTLS ingestion and batch writing; Python is only for `api/` control plane (`AGENTS.md`).
- **Security human-review gate:** Auth/SSO, agent enrollment/tokens, RBAC/tenancy, and dynamic SQL require human review before merge (`AGENTS.md`).
- **Windows 11 / PowerShell 5.1 environment:** Local dev uses PowerShell (`;` chaining, no `&&`), `python` (not `python3`), `npm` (not `pnpm`), and `podman compose` (`AGENTS.md`).

## Summary

Phase 2 proves the entire Hummingbird vertical slice end to end while locking in the most critical architectural constraint: the Rust host agent must stay `<= 7 MB` release binary and `<= 10 MB` idle RSS. Probing the local Windows 11 toolchain revealed two decisive facts that shape the implementation: (1) `cmake` is installed, but **`nasm` and `perl` are not installed**, meaning `tonic`'s `tls-ring` feature (`tokio-rustls/ring`) should be used instead of `tls-aws-lc` (`aws-lc-rs`) so the agent builds cleanly on Windows 11 MSVC without requiring NASM, and (2) `tonic` 0.14.9 split `prost` codegen into `tonic-prost` + `tonic-prost-build` and bundles `axum` + `server` in its default features — disabling default features (`default-features = false, features = ["channel", "codegen", "tls-ring"]`) keeps the client-only agent binary minimal.

Across the backend and frontend, reading the Phase 1 schemas surfaced two subtle integration traps that would otherwise fail at runtime. First, `storage/postgres/migrations/00001_init_core.sql:180-185` enables `FORCE ROW LEVEL SECURITY` on `api_tokens` using `current_setting('app.tenant_id', true)`. Because `api/` connects as `hummingbird_app` (`NOBYPASSRLS`) and does not know `tenant_id` prior to validating the Bearer token, a direct `SELECT` on `api_tokens` returns 0 rows; a small `00002_auth_token_lookup.sql` migration adding a `SECURITY DEFINER` lookup function resolves this cleanly without weakening RLS. Second, the browser's native `EventSource` API cannot send `Authorization: Bearer` headers, so `ui/` must use `@microsoft/fetch-event-source` (`2.0.1`) to stream `GET /api/v1/metrics/stream` with the Bearer token.

**Primary recommendation:** Build the vertical slice in dependency order — (1) dev mTLS PKI generator + `gateway/` + `storage/writer/` (shared `Sink` interface supporting `kafka` and `lite`), (2) `agent/` Cargo workspace with `tls-ring` + `protox` + `rusqlite` (`bundled`) + `sysinfo` (`system` only) + automated size/RSS benchmark gate, (3) `00002_auth_token_lookup.sql` + `api/` FastAPI (`clickhouse-connect`, `psycopg`, `fastapi.sse.EventSourceResponse`), and (4) `ui/` React + ECharts + `@microsoft/fetch-event-source` dashboard.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Host metric collection & SQLite WAL buffering | Rust Agent (`agent/`) | — | Runs on target hosts; must stay <= 7 MB binary / <= 10 MB RSS; isolated from DBs (`AGENTS.md`). |
| mTLS termination & `tenant_id` SAN verification | Go Gateway (`gateway/`) | Dev PKI CLI (`deploy/pki/` or `gateway/cmd/pki/`) | Gateway is the sole trust boundary for agents (`D-01`); rejects `Envelope.tenant_id` mismatches before queuing. |
| Queue buffering & ClickHouse batch insertion | Go Writer (`storage/writer/`) | Kafka (`hummingbird.metrics.v1`) / `Sink` interface | High-throughput ingestion path (`D-02`); `lite` mode invokes `Sink` directly, `standard` mode decouples via Kafka. |
| Bearer token SHA-256 auth & RLS enforcement | FastAPI Control Plane (`api/`) | PostgreSQL (`api_tokens` + `SECURITY DEFINER` fn) | Control plane authenticates API callers (`D-04`) and enforces `tenant_id` on every ClickHouse query. |
| Time-series query & SSE live tailing | FastAPI Control Plane (`api/`) | ClickHouse (`metrics_series`, `metrics_samples`) | Parameterized ClickHouse queries for `/api/v1/metrics/query` and 1–2s SSE polling for `/api/v1/metrics/stream` (`D-05`). |
| Live metric visualization | React UI (`ui/`) | FastAPI SSE + REST | Browser renders ECharts time-series chart (`D-05`), backfilling via REST and appending via `@microsoft/fetch-event-source`. |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `tonic` | `0.14.9` `[VERIFIED: crates.io]` | Rust gRPC HTTP/2 client (`default-features = false`, `features = ["channel", "codegen", "tls-ring"]`) | Standard async Rust gRPC; disabling `router`/`server` drops `axum`; `tls-ring` avoids NASM on Windows 11. |
| `tonic-prost` / `tonic-prost-build` | `0.14.9` `[VERIFIED: crates.io]` | Prost codec & codegen for `tonic` 0.14+ | Required split crates in `tonic 0.14.x` (`cargo info tonic-prost`). |
| `protox` | `0.10.0` `[VERIFIED: crates.io]` | Pure-Rust `.proto` compiler (`compile_fds`) | Eliminates external `protoc` binary dependency in `build.rs` (`D-03`). |
| `prost` / `prost-types` | `0.14.6` `[VERIFIED: crates.io]` | Protobuf runtime + `Timestamp` | Matches `tonic-prost 0.14.9`. |
| `tokio` | `1.54.1` `[VERIFIED: crates.io]` | Async runtime (`features = ["rt", "macros", "time", "signal"]`) | Required by `tonic`; single-threaded `current_thread` runtime minimizes idle RSS. |
| `rusqlite` | `0.43.0` `[VERIFIED: crates.io]` | Bounded SQLite WAL buffer (`features = ["bundled"]`) | Static SQLite linkage; zero host SQLite runtime dependency (`D-03`). |
| `sysinfo` | `0.40.5` `[VERIFIED: crates.io]` | Host CPU/memory metrics (`default-features = false`, `features = ["system"]`) | Cross-platform (Windows + Linux); disabling `component`/`disk`/`network`/`user` trims binary size. |
| `google.golang.org/grpc` | `v1.85.0` `[VERIFIED: proto/gen/go/go.mod:6]` | Go mTLS gRPC server | Already pinned in `proto/gen/go/go.mod:6`. |
| `github.com/twmb/franz-go` | `v1.22.4` `[VERIFIED: go list]` | Pure-Go Kafka 4.3.x producer & consumer group | Zero CGo (unlike `confluent-kafka-go`), works natively on Windows 11 & Linux. |
| `github.com/ClickHouse/clickhouse-go/v2` | `v2.52.0` `[VERIFIED: storage/go.mod:6]` | Native ClickHouse batch writer (`PrepareBatch`) | Already pinned in `storage/go.mod:6`. |
| `fastapi` | `0.165.1` `[VERIFIED: PyPI]` | Control plane REST + SSE (`fastapi.sse.EventSourceResponse`) | Built-in `EventSourceResponse` & `ServerSentEvent` (`[CITED: fastapi.tiangolo.com/reference/sse/]`). |
| `pydantic` | `2.14.4` `[VERIFIED: PyPI]` | Request/response schemas | Native FastAPI integration. |
| `clickhouse-connect` | `1.14.0` `[VERIFIED: PyPI]` | Async ClickHouse HTTP client (`get_async_client`) | Official ClickHouse Python driver with parameterized queries (`[CITED: github.com/clickhouse/clickhouse-connect]`). |
| `psycopg[binary]` | `3.3.9` `[VERIFIED: PyPI]` | PostgreSQL async/sync driver | Prebuilt binary wheels for Windows 11 + Linux; native `asyncio` support. |
| `react` / `react-dom` | `19.3.1` `[VERIFIED: npm]` | UI framework | Locked in `D-05`. |
| `vite` | `8.4.1` `[VERIFIED: npm]` | Frontend build/dev server | `8.3.8`+ locked in `D-05` (latest `8.4.1`). |
| `echarts` | `6.1.0` `[VERIFIED: npm]` | Time-series canvas/SVG charting | Locked in `D-05`. |
| `@microsoft/fetch-event-source` | `2.0.1` `[VERIFIED: npm]` | Fetch-based SSE client with custom headers | Required to pass `Authorization: Bearer` on `GET /api/v1/metrics/stream` (`[CITED: github.com/azure/fetch-event-source]`). |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `uvicorn` | `0.55.0` `[VERIFIED: PyPI]` | ASGI server for FastAPI | Always for `api/` local dev & container entrypoint. |
| `prometheus-client` | `0.26.0` `[VERIFIED: PyPI]` | `/metrics` Prometheus exposition for `api/` | Required by `API-01` (`/metrics` endpoint). |
| `github.com/google/uuid` | `v1.6.0` `[VERIFIED: storage/go.mod:7]` | Deterministic UUIDv5 `series_id` generation | Generating stable `series_id` from `(tenant_id, host_id, metric_name, sorted_labels)`. |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `tonic` `tls-ring` | `tonic` `tls-aws-lc` | `aws-lc-rs` requires NASM + Perl on Windows MSVC (`nasm` is missing on this host); `tls-ring` compiles cleanly. |
| `@microsoft/fetch-event-source` | Native `EventSource` | Native `EventSource` cannot send `Authorization: Bearer` headers (`D-04` forbids unauthenticated/query-param spoofing). |
| `fastapi.sse.EventSourceResponse` | `sse-starlette` | FastAPI `0.165.1` has built-in `fastapi.sse.EventSourceResponse`, avoiding an extra dependency. |

**Installation:**
```powershell
# Go (gateway + writer)
go get github.com/twmb/franz-go@v1.22.4

# Python (api/)
pip install "fastapi==0.165.1" "uvicorn[standard]==0.55.0" "pydantic==2.14.4" "clickhouse-connect==1.14.0" "psycopg[binary]==3.3.9" "prometheus-client==0.26.0"

# Frontend (ui/)
npm install react@19.3.1 react-dom@19.3.1 echarts@6.1.0 @microsoft/fetch-event-source@2.0.1
npm install -D vite@8.4.1 typescript @types/react @types/react-dom
```

## Package Legitimacy Audit

Run via `gsd-tools.cjs query package-legitimacy check` and registry CLI checks (`cargo search`, `go list`, `npm view`, `pip index versions`).

| Package | Registry | Age / Published | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----------------|-----------|-------------|---------|-------------|
| `react` | npm | 2026-10-14 | 271.3M/wk | github.com/react/react | `OK` | Approved |
| `react-dom` | npm | 2026-10-14 | 256.6M/wk | github.com/react/react | `OK` | Approved |
| `echarts` | npm | 2026-05-19 | 11.1M/wk | github.com/apache/echarts | `OK` | Approved |
| `@microsoft/fetch-event-source` | npm | 2021-04-25 | 4.9M/wk | github.com/Azure/fetch-event-source | `OK` | Approved |
| `vite` | npm | 2026-12-02 (8.4.1) | 291.0M/wk | github.com/vitejs/vite | `SUS` (`too-new` patch) | Flagged — official Vite repo, 291M/wk, no postinstall script; planner adds verify checkpoint |
| `fastapi` | PyPI | 2026-12-03 (0.165.1) | — | github.com/fastapi/fastapi | `SUS` (`too-new`, `unknown-downloads`) | Flagged — official FastAPI repo; planner adds verify checkpoint |
| `uvicorn` | PyPI | 2026-11-28 (0.55.0) | — | github.com/Kludex/uvicorn | `SUS` (`too-new`, `unknown-downloads`) | Flagged — official Uvicorn repo; planner adds verify checkpoint |
| `pydantic` | PyPI | 2026-11-19 (2.14.4) | — | github.com/pydantic/pydantic | `SUS` (`too-new`, `unknown-downloads`) | Flagged — official Pydantic repo; planner adds verify checkpoint |
| `clickhouse-connect` | PyPI | 2026-12-01 (1.14.0) | — | github.com/ClickHouse/clickhouse-connect | `SUS` (`too-new`, `unknown-downloads`) | Flagged — official ClickHouse repo; planner adds verify checkpoint |
| `psycopg` | PyPI | 2026-11-12 (3.3.9) | — | psycopg.org | `SUS` (`too-new`, `unknown-downloads`) | Flagged — official Psycopg repo; planner adds verify checkpoint |

All 4 npm runtime packages checked via `npm view <pkg> scripts.postinstall` returned empty (`null` — no postinstall scripts).
**Packages removed due to `SLOP` verdict:** none.
**Packages flagged as suspicious `SUS`:** `vite`, `fastapi`, `uvicorn`, `pydantic`, `clickhouse-connect`, `psycopg` (all flagged solely due to recent Nov/Dec 2026 patch releases and PyPI missing download count metadata; planner should include standard install/import verification).

## Architecture Patterns

### System Architecture Diagram

```
+-------------------------------------------------------------------------+
| Host (Windows 11 / Linux)                                               |
|  [agent-metrics: sysinfo] -> [agent-buffer: SQLite WAL (bounded)]       |
|         -> [agent-transport: tonic + rustls mTLS client cert]           |
+------------------------------------+------------------------------------+
                                     | gRPC IngestService (mTLS + SAN URI)
                                     v
+-------------------------------------------------------------------------+
| gateway/ (Go)                                                           |
|  [mTLS Verifier: extract spiffe://.../tenant/<uuid>/host/<id>]          |
|         -> [Reject Envelope.tenant_id mismatch (PERMISSION_DENIED)]      |
|         -> [Sink Interface]                                             |
|               |-- QUEUE_BACKEND=kafka -> [franz-go Producer] -> Kafka   |
|               |                                  (hummingbird.metrics.v1)|
|               '-- QUEUE_BACKEND=none  -> [Direct Writer Sink]           |
+------------------------------------+------------------------------------+
                                     | Protobuf Envelope bytes
                                     v
+-------------------------------------------------------------------------+
| storage/writer/ (Go)                                                    |
|  [franz-go Consumer Group] OR [Direct Sink]                             |
|         -> [Series Cache + PrepareBatch]                                |
|         -> ClickHouse (metrics_series + metrics_samples)                |
+------------------------------------+------------------------------------+
                                     | SQL (parameterized, tenant_id)
                                     v
+-------------------------------------------------------------------------+
| api/ (FastAPI)                                                          |
|  [Auth Middleware: Bearer -> SHA-256 -> PG SECURITY DEFINER fn]         |
|  [GET /api/v1/metrics/query]  --> ClickHouse backfill                   |
|  [GET /api/v1/metrics/stream] --> EventSourceResponse (1-2s poll)       |
+------------------------------------+------------------------------------+
                                     | HTTP/SSE + Authorization: Bearer
                                     v
+-------------------------------------------------------------------------+
| ui/ (React 19 + Vite 8 + ECharts 6)                                     |
|  [REST Query Backfill] + [@microsoft/fetch-event-source SSE]            |
|         -> [ECharts Time-Series Line Chart]                             |
+-------------------------------------------------------------------------+
```

### Recommended Project Structure
```
agent/
├── Cargo.toml                 # Workspace + [profile.release] size/LTO settings
├── crates/
│   ├── agent-core/            # Config, MetricsSource trait, orchestrator loop
│   ├── agent-metrics/         # sysinfo ("system" feature only) CPU & memory collector
│   ├── agent-buffer/          # rusqlite ("bundled") WAL bounded queue + oldest-first eviction
│   └── agent-transport/       # protox + tonic-prost-build + tonic mTLS client
gateway/
├── go.mod                     # replace -> ../proto/gen/go and ../storage
├── cmd/
│   ├── gateway/main.go        # gRPC mTLS server + Sink wiring
│   └── pki/main.go            # Dev CA, gateway cert, per-tenant agent cert generator
└── internal/
    ├── auth/mtls.go           # SAN URI spiffe://hummingbird/tenant/<uuid>/host/<id> parser
    ├── ingest/server.go       # IngestBatch / IngestStream handlers
    └── sink/sink.go           # Sink interface + KafkaSink (franz-go) + LiteSink
storage/
└── writer/                    # Shared ClickHouse BatchWriter (PrepareBatch) + Kafka consumer
api/
├── pyproject.toml             # FastAPI, clickhouse-connect, psycopg, prometheus-client
└── app/
    ├── main.py                # FastAPI app, /healthz, /metrics, CORS
    ├── auth.py                # Bearer SHA-256 -> Postgres SECURITY DEFINER lookup
    ├── storage.py             # Storage abstraction (ClickHouse queries)
    └── routers/metrics.py     # GET /api/v1/metrics/query + GET /api/v1/metrics/stream (SSE)
ui/
├── package.json
└── src/
    ├── api/metrics.ts         # fetchQuery + fetchEventSource SSE client
    └── components/MetricChart.tsx # ECharts 6 instance with ResizeObserver + StrictMode cleanup
```

### Pattern 1: Deterministic `series_id` Generation in `storage/writer/`
**What:** `metrics_samples` stores `(tenant_id, series_id, timestamp, value, counter_value)` while `metrics_series` stores `(tenant_id, series_id, host_id, metric_name, unit, kind, labels, updated_at)` (`00001_init_telemetry.sql:3-24`).
**When to use:** On every `MetricSample` batch write.
**How:** Compute `series_id` deterministically via `uuid.NewSHA1(namespaceUUID, canonicalKey)` where `canonicalKey = tenant_id + "|" + host_id + "|" + metric_name + "|" + sorted(labels)`. Maintain an in-memory LRU/map of seen `series_id`s in `storage/writer/` so `metrics_series` is only inserted once per process/cache miss (with `ReplacingMergeTree(updated_at)` handling idempotent deduplication across restarts).

### Pattern 2: Bounded SQLite WAL Eviction in `agent-buffer`
**What:** `rusqlite` (`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;`) with a hard `max_rows` / `max_bytes` cap.
**When to use:** Whenever `IngestBatch` fails or the agent is offline.
**How:** Before inserting a new serialized `Envelope` blob, check `COUNT(*)` (or `page_count * page_size`); if at cap, `DELETE FROM queue WHERE id IN (SELECT id FROM queue ORDER BY id ASC LIMIT ?1)` inside the same transaction so oldest batches are evicted first (`D-03`, `AGENTS.md`).

### Anti-Patterns to Avoid
- **Enabling `tonic` default features in `agent/`:** Pulls in `axum` and HTTP/2 server machinery, bloating the binary past 7 MB.
- **Querying `api_tokens` directly as `hummingbird_app`:** Fails silently due to `FORCE ROW LEVEL SECURITY` (`00001_init_core.sql:180-185`).
- **Using native `EventSource` in `ui/`:** Cannot send `Authorization: Bearer` headers.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Protobuf compilation without `protoc` | Custom `.proto` parser or requiring `protoc` on Windows | `protox` + `tonic-prost-build::configure().compile_fds(...)` | Zero external binary dependency, works identically on Windows & Linux CI. |
| Browser SSE with Bearer Auth | Custom `fetch` + `TextDecoder` chunked `\n\n` parser | `@microsoft/fetch-event-source` | Handles partial UTF-8 frames, retry backoff, visibility pause, and `AbortController`. |
| FastAPI SSE wire framing | Manual `data: ...\n\n` string formatting | `fastapi.sse.EventSourceResponse` + `ServerSentEvent` | Built into FastAPI `0.165.1`; handles JSON serialization, `id`, `event`, `retry`, `comment` keep-alives. |
| Kafka protocol / consumer groups | Raw TCP Kafka framing | `github.com/twmb/franz-go` | Pure Go, zero CGo, full Kafka 4.3 KRaft support. |

## Common Pitfalls

### Pitfall 1: PostgreSQL `api_tokens` `FORCE ROW LEVEL SECURITY` Blocks Token Lookup
**What goes wrong:** `api/` connects as `hummingbird_app` (`NOBYPASSRLS`) and runs `SELECT tenant_id FROM api_tokens WHERE token_hash = $1`. Because `00001_init_core.sql:180-185` enforces `FORCE ROW LEVEL SECURITY` with `tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid`, and `app.tenant_id` is unset before auth, Postgres returns 0 rows (every token fails with 401).
**How to avoid:** Add a Phase 2 Postgres migration `00002_auth_token_lookup.sql` (run by `hummingbird_migrator` which has `BYPASSRLS`) creating a `SECURITY DEFINER` function:
```sql
CREATE OR REPLACE FUNCTION resolve_api_token(p_token_hash TEXT)
RETURNS TABLE (tenant_id UUID, role_id UUID, expires_at TIMESTAMPTZ)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT tenant_id, role_id, expires_at
    FROM api_tokens
    WHERE token_hash = p_token_hash
      AND (expires_at IS NULL OR expires_at > now())
    LIMIT 1;
$$;
GRANT EXECUTE ON FUNCTION resolve_api_token(TEXT) TO hummingbird_app;
```
**Warning signs:** Seeded dev token `hb_dev_token_local_only_00000001` (`storage/cmd/migrate/main.go:32`) returns 401 Unauthorized.

### Pitfall 2: `aws-lc-rs` Fails on Windows 11 Without NASM
**What goes wrong:** `tonic`'s `tls-aws-lc` feature compiles `aws-lc-sys`, which fails on Windows 11 `x86_64-pc-windows-msvc` when `nasm.exe` is not installed.
**How to avoid:** Use `tonic = { version = "0.14.9", default-features = false, features = ["channel", "codegen", "tls-ring"] }`.

### Pitfall 3: `tonic 0.14` Split `tonic-prost-build` Crate
**What goes wrong:** Using `tonic_build::configure()` without `tonic-prost-build` in `tonic 0.14.9` fails because Prost codegen moved to `tonic-prost` + `tonic-prost-build`.
**How to avoid:** Add `tonic-prost = "0.14.9"` to `[dependencies]` and `tonic-prost-build = "0.14.9"` + `protox = "0.10.0"` to `[build-dependencies]`.

### Pitfall 4: React 19 `StrictMode` Double-Mount & ECharts Resize
**What goes wrong:** In React 19 dev mode, `useEffect` mounts, unmounts, and remounts; if `echarts.init(el)` is not paired with `chart.dispose()` and a `ResizeObserver`, ECharts logs `"There is a chart instance already initialized on the dom"` or renders at 0x0 width.
**How to avoid:** Store the chart instance in a `useRef`, call `chart.dispose()` in the `useEffect` cleanup, and attach a `ResizeObserver` calling `chart.resize()`.

### Pitfall 5: `agent` Idle RSS > 10 MB Due to Multi-Thread Tokio or `sysinfo` Defaults
**What goes wrong:** `#[tokio::main]` spawns one thread per CPU core (each reserving stack/arena memory), and `sysinfo` default features allocate caches for disks/networks/users/WMI.
**How to avoid:** Use `#[tokio::main(flavor = "current_thread")]` and `sysinfo = { version = "0.40.5", default-features = false, features = ["system"] }`.

## Code Examples

### Rust `build.rs` with `protox` + `tonic-prost-build`
```rust
// Source: [CITED: docs.rs/tonic-prost-build/0.14.9] & [CITED: docs.rs/protox/0.10.0]
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let fds = protox::compile(
        ["../../proto/hummingbird/ingest/v1/ingest.proto"],
        ["../../proto"],
    )?;
    tonic_prost_build::configure()
        .build_server(false)
        .build_client(true)
        .compile_fds(fds)?;
    Ok(())
}
```

### Go Gateway mTLS SAN URI Extraction
```go
// Source: [CITED: github.com/grpc/grpc-go/blob/master/credentials/tls.go]
p, ok := peer.FromContext(ctx)
if !ok {
    return "", "", status.Error(codes.Unauthenticated, "missing peer")
}
tlsInfo, ok := p.AuthInfo.(credentials.TLSInfo)
if !ok || len(tlsInfo.State.VerifiedChains) == 0 {
    return "", "", status.Error(codes.Unauthenticated, "unverified client certificate")
}
leaf := tlsInfo.State.VerifiedChains[0][0]
// Parse leaf.URIs for spiffe://hummingbird/tenant/<uuid>/host/<host_id>
```

### Go ClickHouse `PrepareBatch` Insert
```go
// Source: [CITED: github.com/clickhouse/clickhouse-go/blob/main/docs/clickhouse-api.mdx]
batch, err := conn.PrepareBatch(ctx, "INSERT INTO metrics_samples (tenant_id, series_id, timestamp, value, counter_value)")
if err != nil {
    return err
}
defer batch.Close()
// batch.Append(tenantUUID, seriesUUID, ts, val, counterVal)
return batch.Send()
```

### FastAPI SSE Endpoint (`EventSourceResponse`)
```python
# Source: [CITED: fastapi.tiangolo.com/reference/sse/]
from collections.abc import AsyncIterable
from fastapi.sse import EventSourceResponse, ServerSentEvent

@router.get("/stream", response_class=EventSourceResponse)
async def stream_metrics(...) -> AsyncIterable[ServerSentEvent]:
    yield ServerSentEvent(comment="connected")
    # poll ClickHouse every 1-2s for timestamp > last_ts and yield ServerSentEvent(data=..., event="sample")
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `tonic-build` monolithic Prost codegen | `tonic-prost` + `tonic-prost-build` | `tonic 0.14.x` | Must use `tonic_prost_build::configure()` in `build.rs`. |
| `sse-starlette` third-party package | Built-in `fastapi.sse.EventSourceResponse` | FastAPI `0.135+` (`0.165.1` current) | Zero extra SSE dependency in `api/`. |
| `confluent-kafka-go` (librdkafka CGo) | `twmb/franz-go` pure Go | Mature (`v1.22.4`) | No C compiler needed on Windows 11; full Kafka 4.3 support. |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `agent/` idle RSS on Windows 11 with `tokio` (`current_thread`) + `tonic` (`tls-ring`) + `rusqlite` (`bundled`) + `sysinfo` (`system`) will stay `<= 10 MB` | Summary / Standard Stack | If `sysinfo` Windows `Win32_System_Performance` PDH/registry handles push RSS > 10 MB, `D-03` explicitly anticipated swapping `MetricsSource` to direct Win32 `GetSystemTimes` + `GlobalMemoryStatusEx` (or `procfs` on Linux). |
| A2 | `clickhouse-connect` `1.14.0` `get_async_client` works cleanly with `UUID` and `DateTime64(3, 'UTC')` parameters on ClickHouse `26.8.55` | Standard Stack / API | Low risk; fallback is synchronous `get_client` via `asyncio.to_thread` if async parameter binding hits an edge case. |

## Open Questions

1. **Dev PKI artifact location**
   - What we know: `D-01` requires a Go CLI/script generating a local dev CA, gateway cert, and per-tenant agent client certs.
   - Recommendation: Place the generator at `gateway/cmd/pki/main.go` and output gitignored dev certs to `deploy/certs/` (add `deploy/certs/` to `.gitignore`).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| `rustc` / `cargo` | `agent/` | ✓ | `1.94.0` (`x86_64-pc-windows-msvc`) | — |
| `go` | `gateway/`, `storage/writer/` | ✓ | `go1.26.1 windows/amd64` | — |
| `python` | `api/` | ✓ | `3.11.9` | — |
| `node` / `npm` | `ui/` | ✓ | `v24.10.0` / `11.6.1` | — |
| `podman` | Compose stack | ✓ | `6.2.0` | — |
| `cmake` | C/C++ build if needed | ✓ | installed | — |
| `nasm` / `perl` | `aws-lc-rs` (avoided) | ✗ | — | Use `tonic` `tls-ring` feature (`ring`) |

**Missing dependencies with no fallback:** None.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Rust (`agent/`) | `cargo test` + `cargo clippy --all-targets -- -D warnings` + `cargo fmt --check` (built-in) |
| Go (`gateway/`, `storage/`) | `go test ./...` + `go vet ./...` (`-race` in Linux CI; Windows lacks 64-bit MinGW `gcc`) |
| Python (`api/`) | `pytest` + `ruff check .` (to be added in `api/` Wave 0) |
| Frontend (`ui/`) | `npm run build` (`tsc && vite build`) + `vitest` (to be added in `ui/` Wave 0) |
| E2E / Footprint Gate | PowerShell / Go / Python verification script against running Podman Compose stack |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| INGEST-01 | SQLite bounded eviction, `sysinfo` sample, release binary `<= 7 MB`, idle RSS `<= 10 MB` | unit + footprint gate | `cd agent; cargo test; cargo build --release` | ❌ Wave 0 |
| INGEST-02 | mTLS SAN extraction, `tenant_id` mismatch -> `PERMISSION_DENIED`, `Sink` (`kafka`/`lite`) | unit | `cd gateway; go test ./...` | ❌ Wave 0 |
| INGEST-03 | `PrepareBatch` insert into `metrics_series` + `metrics_samples` | unit + integration | `cd storage; go test ./...` | ❌ Wave 0 |
| API-01 | Bearer SHA-256 auth (401 on invalid/spoofed), `/healthz`, `/metrics`, `/api/v1/metrics/query`, `/stream` | unit + integration | `cd api; pytest` | ❌ Wave 0 |
| UI-01 | TypeScript compile, Vite build, ECharts + SSE component test | build + unit | `cd ui; npm run build; npm test` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** Module-local `cargo test` / `go test ./...` / `pytest` / `npm run build`
- **Per wave merge:** Full module checks + Podman Compose vertical slice smoke test
- **Phase gate:** Live end-to-end metric flow (`agent` -> `gateway` -> `storage/writer` -> ClickHouse -> `api` -> `ui`) + `agent` binary `<= 7 MB` and idle RSS `<= 10 MB`

### Wave 0 Gaps
- [ ] `agent/` Cargo workspace & unit tests
- [ ] `gateway/` Go module & unit tests
- [ ] `storage/writer/` Go package & unit tests
- [ ] `api/` `pyproject.toml`, `pytest` suite
- [ ] `ui/` `package.json`, `vitest` / `vite build` config

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | mTLS client certs with `spiffe://` SAN URI (`gateway/`); SHA-256 Bearer tokens (`api/`) |
| V3 Session Management | no | Stateless Bearer tokens & mTLS connections |
| V4 Access Control | yes | `Envelope.tenant_id` matched against verified mTLS SAN (`PERMISSION_DENIED` on mismatch); Postgres `FORCE RLS` + `SECURITY DEFINER` token lookup; `tenant_id` filter on every ClickHouse query |
| V5 Input Validation | yes | Protobuf schema + UUID validation in `gateway/`; Pydantic query params + ClickHouse parameterized `%(name)s` bindings in `api/` |
| V6 Cryptography | yes | `rustls` (`ring`) TLS 1.3/1.2 in `agent/`; Go `crypto/tls` `RequireAndVerifyClientCert` in `gateway/`; `hashlib.sha256` in `api/` |

### Known Threat Patterns for Phase 2 Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Cross-tenant spoofing via `Envelope.tenant_id` | Spoofing / EoP | `gateway/` extracts `tenant_id` from `VerifiedChains[0][0].URIs` and rejects any mismatch with `codes.PermissionDenied`. |
| Unauthenticated tenant header spoofing on `/api/v1/metrics/*` | Spoofing | `api/` derives `tenant_id` exclusively from `resolve_api_token(sha256(bearer_token))`; ignores any `X-Tenant-ID` header. |
| SQL injection in ClickHouse `/api/v1/metrics/query` | Tampering | Use `clickhouse-connect` `parameters={...}` bind placeholders; never f-string user inputs (`metric_name`, `host_id`, `tenant_id`). |

## Sources

### Primary (HIGH confidence)
- Context7 `/websites/rs_tonic` — `ClientTlsConfig`, `Certificate`, `Identity`, `include_file_descriptor_set!`
- Context7 `/grpc/grpc-go` — `credentials.TLSInfo`, `peer.FromContext`, `tls.RequireAndVerifyClientCert`
- Context7 `/twmb/franz-go` — `kgo.NewClient`, `ProduceSync`, `PollFetches`, `ConsumerGroup`
- Context7 `/clickhouse/clickhouse-go` — `PrepareBatch`, `Append`, `Send`, `Close`
- Context7 `/websites/fastapi_tiangolo` — `fastapi.sse.EventSourceResponse`, `ServerSentEvent`
- Context7 `/clickhouse/clickhouse-connect` — `get_async_client`, `query(parameters=...)`
- Context7 `/azure/fetch-event-source` — `fetchEventSource` with `Authorization` header & `AbortController`
- Context7 `/apache/echarts-doc` — `setOption`, `resize`, `dispose`
- In-repo files: `proto/hummingbird/ingest/v1/ingest.proto`, `proto/hummingbird/ingest/v1/metrics.proto`, `storage/clickhouse/migrations/00001_init_telemetry.sql`, `storage/postgres/migrations/00001_init_core.sql`, `storage/cmd/migrate/main.go`, `deploy/compose/compose.yml`, `.github/workflows/ci.yml`

### Secondary (MEDIUM confidence)
- WebSearch: `protox::compile` + `tonic_prost_build::configure().compile_fds(...)` pattern
- Registry CLI outputs (`cargo search`, `cargo info`, `go list`, `npm view`, `pip index versions`, `gsd-tools.cjs query package-legitimacy check`)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all versions verified against registries and local toolchain (`rustc 1.94.0`, `go 1.26.1`, `Python 3.11.9`, `node v24.10.0`, `podman 6.2.0`).
- Architecture: HIGH — directly aligns with Phase 1 contracts and `02-CONTEXT.md` locked decisions.
- Pitfalls: HIGH — Windows 11 missing `nasm`, Postgres `api_tokens` `FORCE RLS` trap, and native `EventSource` header limitation all verified directly from files and tools.

**Research date:** 2026-12-05
**Valid until:** 2027-01-04 (30 days)
