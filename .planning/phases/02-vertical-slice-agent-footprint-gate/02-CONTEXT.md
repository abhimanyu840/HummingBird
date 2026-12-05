# Phase 2: Vertical Slice & Agent Footprint Gate - Context

**Gathered:** 2026-12-05
**Status:** Ready for planning

<domain>
## Phase Boundary

Prove one live host metric flowing end to end (`agent/` -> mTLS gRPC -> `gateway/` -> Kafka/Lite Sink -> `storage/writer/` -> ClickHouse -> `api/` -> `ui/` ECharts) while meeting the Rust agent `<= 7 MB` release binary and `<= 10 MB` idle RSS footprint gate.

</domain>

<decisions>
## Implementation Decisions

### mTLS PKI & Tenant Identity Binding
- **D-01:** Provide a dev certificate generator (Go CLI/script) creating a local dev CA, gateway server cert, and per-tenant agent client certs with `spiffe://hummingbird/tenant/<uuid>/host/<host_id>` in the X.509 SAN URI. `gateway/` terminates mTLS, extracts `tenant_id` from the verified client cert SAN, and rejects any `Envelope.tenant_id` mismatch with `PERMISSION_DENIED`. — **Reversibility:** costly — changing cert SAN URI structure requires re-issuing agent/gateway certs and updating `gateway/` auth middleware.

### Queue Abstraction & Lite Mode Wiring
- **D-02:** In `standard` mode (`QUEUE_BACKEND=kafka`), `gateway/` publishes serialized Protobuf `Envelope` bytes to Kafka topic `hummingbird.metrics.v1` (consumed in batches by `storage/writer/`). In `lite` mode (`QUEUE_BACKEND=none`), `gateway/` writes through a shared `Sink` interface directly to the ClickHouse batch writer without Kafka. — **Reversibility:** costly — changing Kafka topic payload format or `Sink` interface affects `gateway/` and `storage/writer/`.

### Rust Agent Collector & Footprint Gate
- **D-03:** `agent/` (Cargo workspace: `agent-core`, `agent-metrics`, `agent-buffer`, `agent-transport`) collects `system.cpu.utilization` (and `system.memory.utilization`) via `sysinfo` behind a swappable `MetricsSource` trait (allowing `procfs`/Win32 swap if RSS exceeds budget), buffers in bounded SQLite WAL (`rusqlite`) with oldest-first eviction, and ships via `tonic` + `rustls` (mTLS) using `protox` + `tonic-build`. Enforced by an automated release binary (`<= 7 MB`) and idle RSS (`<= 10 MB`) benchmark script.

### API Tenant Authentication
- **D-04:** `api/` (FastAPI) authenticates `tenant_id` on `/api/v1/metrics/*` via `Authorization: Bearer <token>` hashed with SHA-256 and matched against PostgreSQL `api_tokens` (using the Phase 1 seeded dev token for local dev), with zero unauthenticated tenant spoofing headers.

### Live Telemetry UI & Streaming
- **D-05:** `ui/` (React 19.3.1 + TypeScript + Vite 8.3.8 + ECharts 6.1.0, `npm`) renders a focused Live Metrics dashboard (host/metric selector, `15m`/`1h`/`6h` time-range picker, ECharts line chart) backed by `GET /api/v1/metrics/query` for initial window backfill and `GET /api/v1/metrics/stream` (FastAPI SSE pushing `1–2s` live metric updates) for real-time chart updates.

### Agent's Discretion
- Exact `gateway/` batch flush size/interval defaults and `storage/writer/` ClickHouse batch insert buffer size.
- Exact `api/` SSE polling/tailing interval (`1–2s`) over ClickHouse `metrics_samples` (vs Valkey pub/sub) for Phase 2 simplicity.
- Exact `ui/` styling/layout within a clean dark/light observability dashboard shell.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase 1 Contracts & Schemas
- `proto/hummingbird/ingest/v1/ingest.proto` — `Envelope`, `IngestService/IngestBatch`, `IngestStream`, `ConfigService/PullConfig`
- `proto/hummingbird/ingest/v1/metrics.proto` — `MetricBatch`, `MetricSample`
- `storage/clickhouse/migrations/00001_init_telemetry.sql` — `metrics_series`, `metrics_samples`, `metrics_1m`/`5m`/`1h`
- `storage/postgres/migrations/00001_init_core.sql` — `tenants`, `api_tokens` (`token_hash` SHA-256), RLS policies
- `deploy/compose/compose.yml` — `standard` and `lite` Compose stacks

### Project Specs & Rules
- `init.md` — Rust agent constraints (`init.md:135-163`), Go gateway (`init.md:48,74`), API/UI (`init.md:53-54`)
- `AGENTS.md` — Rust release profile, bounded buffers, multi-tenancy, agent isolation rules
- `.planning/phases/01-foundations-contracts-dev-stack/01-CONTEXT.md` — Phase 1 locked decisions (`D-01`–`D-07`)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `proto/gen/go/hummingbird/ingest/v1/` — Committed Go Protobuf/gRPC stubs ready for `gateway/` and `storage/writer/`.
- `storage/cmd/migrate/main.go` — Existing `goose/v3` migration & idempotent dev seed CLI (seeds default dev tenant + SHA-256 `api_tokens` row).

### Established Patterns
- Go modules (`proto/gen/go/go.mod`, `storage/go.mod`) on `go 1.26.1`.
- Podman Compose `standard` and `lite` profiles in `deploy/compose/compose.yml`.

### Integration Points
- `agent/` -> `gateway/` via mTLS gRPC (`hummingbird.ingest.v1.IngestService`).
- `gateway/` -> Kafka (`hummingbird.metrics.v1`) -> `storage/writer/` -> ClickHouse (`metrics_series`, `metrics_samples`).
- `api/` -> ClickHouse (`metrics_series`, `metrics_samples`) + Postgres (`api_tokens` auth).
- `ui/` -> `api/` (`GET /api/v1/metrics/query` + `GET /api/v1/metrics/stream` SSE).

</code_context>

<specifics>
## Specific Ideas

- Live telemetry in `ui/` via SSE (`GET /api/v1/metrics/stream`) paired with `GET /api/v1/metrics/query` backfill.
- Automated footprint gate verifying `agent` release binary `<= 7 MB` and idle RSS `<= 10 MB`.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within Phase 2 scope.

</deferred>

---

*Phase: 02-vertical-slice-agent-footprint-gate*
*Context gathered: 2026-12-05*
