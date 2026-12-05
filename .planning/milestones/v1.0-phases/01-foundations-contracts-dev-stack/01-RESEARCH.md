# Phase 1: Foundations, Contracts & Dev Stack - Research

**Researched:** 2026-12-05
**Domain:** Protobuf/gRPC Contracts (`buf` + Go + Rust), ClickHouse `26.8 LTS` & PostgreSQL `19`+`pgvector 0.8.7` Schemas (`goose`), Podman Compose Dev Stack, and GitHub Actions CI
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Standardize on `buf` CLI (`buf.yaml` + `buf.gen.yaml`) for proto linting and breaking-change checks in CI (note: neither `buf` nor `protoc` is installed on the local Windows host, so CI/container runs `buf`).
- **D-02:** Commit generated Go stubs in `proto/gen/go/` so Go builds/tests require zero local `buf`/`protoc` installation; Rust uses `tonic-build` at build time (preferring `protox` or container-backed `protoc` if local `protoc` is absent). — **Reversibility:** costly — changing stub layout touches `go.mod` imports and `agent/` build scripts across services.
- **D-03:** `IngestService` uses client-streaming/unary `IngestBatch` RPCs for telemetry (`metrics`, `logs`, `events`, `heartbeats`), paired with a separate `ConfigService/PullConfig` unary RPC for agent config pull. Every envelope carries `tenant_id`, `host_id`, and `schema_version`. — **Reversibility:** one-way — changing published `hummingbird.ingest.v1` RPC signatures or envelope fields breaks wire compatibility with deployed agents.
- **D-04:** Use a dedicated SQL migration runner (`goose` or `golang-migrate`) for ClickHouse and PostgreSQL schemas rather than container-only entrypoint scripts, paired with an idempotent dev seed script creating a default dev tenant and API token.
- **D-05:** `deploy/compose/compose.yml` exposes standard host ports (`9092` Kafka, `8123`/`9000` ClickHouse, `5432` Postgres, `6379` Valkey, `8333` SeaweedFS) and supports Compose profiles (`standard` with Kafka 4.3.x KRaft vs `lite` without Kafka). Use rootless OCI images and `:Z` volume labels compatible with `podman compose` (`Podman 6.2.0` -> `Docker Compose v5.0.2`).
- **D-06:** Enforce `tenant_id` in PostgreSQL via transaction-scoped `SET LOCAL app.tenant_id = '<uuid>'` with `FORCE ROW LEVEL SECURITY` on all tenant-scoped tables, plus a dedicated migrator/worker role with `BYPASSRLS` for schema migrations and cross-tenant background workers. — **Reversibility:** one-way — altering RLS session variable contracts requires migrating all database policies and connection-pool middleware.
- **D-07:** Encode `CODEC(Gorilla, ZSTD(1))` on floating-point gauge `value` columns and `CODEC(Delta, ZSTD(1))` on `timestamp` and monotonic counter columns; do NOT use `LowCardinality` on high-cardinality IDs (`series_id`, `host_id`). — **Reversibility:** one-way — changing MergeTree sorting keys or column codecs on `metrics_samples` requires table recreation/migration.

### the agent's Discretion
- Exact `goose` vs `golang-migrate` selection (whichever has cleaner ClickHouse + Postgres driver support in Go).
- Exact SeaweedFS S3 bucket initialization mechanism in `compose.yml` and CI runner image tags.
- Exact `buf.yaml` lint rule exclusions (if any) beyond `STANDARD`.

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within Phase 1 scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| **FOUND-01** | Canonical Protobuf/gRPC ingestion contract (`proto/hummingbird/ingest/v1/ingest.proto`) carries `tenant_id`, `host_id`, and `schema_version` on every envelope | `buf.yaml` v2 (`STANDARD` lint + `FILE` breaking) + `buf.gen.yaml` v2 (`managed` mode with `go_package_prefix`) generating committed stubs into `proto/gen/go/`; Rust builds via `tonic-build`/`tonic-prost-build` + pure-Rust `protox` (`compile_fds`) with zero local `protoc` |
| **FOUND-02** | ClickHouse (`26.8 LTS`) initial migration defines `metrics_series` (`LowCardinality` labels only, no `LowCardinality` on `series_id`/`host_id`) and `metrics_samples` (`Gorilla`+`ZSTD` for float gauges, `Delta`+`ZSTD` for timestamps/counters, TTL, 1m/5m/1h rollups) | `clickhouse/clickhouse-server:26.8.55-alpine` verified on Docker Hub; `ReplacingMergeTree` for `metrics_series`, `MergeTree` for `metrics_samples` with `CODEC(Gorilla, ZSTD(1))` / `CODEC(Delta, ZSTD(1))`, cascading `AggregatingMergeTree` 1m->5m->1h MVs (`minState`/`maxState`/`avgState`/`countState`), managed via `pressly/goose/v3` with `-- +goose NO TRANSACTION` |
| **FOUND-03** | PostgreSQL (`19` + `pgvector 0.8.7`) initial migration defines multi-tenant tables (`tenants`, `users`, `roles`, `api_tokens`, `audit_logs`, `entities`, `entity_relationships`, `alert_rules`, `incidents`, `connectors`, `rag_documents` HNSW) with Row-Level Security | `pgvector/pgvector:0.8.7-pg19-trixie` verified on Docker Hub; `FORCE ROW LEVEL SECURITY` + `nullif(current_setting('app.tenant_id', true), '')::uuid` policies; non-owner `hummingbird_app` role (`NOBYPASSRLS`) + `hummingbird_migrator` role (`BYPASSRLS`); `rag_documents` HNSW index (`vector_cosine_ops`, `m = 16`, `ef_construction = 64`) |
| **FOUND-04** | Local Podman dev stack (`deploy/compose/compose.yml`) starts Kafka (`4.3.x` KRaft), ClickHouse, PostgreSQL+pgvector, Valkey (`9.2.1`), and SeaweedFS (`4.x`) healthy, and `.github/workflows/ci.yml` runs per-language lint/test gates | Verified OCI tags (`apache/kafka:4.3.2`, `clickhouse/clickhouse-server:26.8.55-alpine`, `pgvector/pgvector:0.8.7-pg19-trixie`, `valkey/valkey:9.2.1-alpine`, `chrislusf/seaweedfs:4.56`) with `standard` and `lite` Compose profiles, healthchecks, and `:Z` volumes; `.github/workflows/ci.yml` using `bufbuild/buf-action@v1` + per-language lint/test jobs |
</phase_requirements>

## Project Constraints (from AGENTS.md)

- **Multi-tenancy everywhere:** Every table, Kafka topic, query, and API endpoint enforces `tenant_id`; cross-tenant isolation tests are mandatory (`AGENTS.md`, `init.md:36,307`).
- **Agent isolation:** Agents talk ONLY to `gateway/` over mTLS; never embed ClickHouse/Postgres drivers or DB credentials in `agent/` (`AGENTS.md`, `init.md:89,190-192`).
- **Bounded resources:** All buffers, queues, retries, and SQLite disk caches must have hard caps and oldest-first eviction (`AGENTS.md`, `init.md:118,397`).
- **Rust agent discipline:** `[profile.release]` uses `opt-level = "z"`, `lto = true`, `codegen-units = 1`, `panic = "abort"`, `strip = true`; no `unsafe` or `unwrap()` in non-test code; run `cargo fmt`, `cargo clippy -- -D warnings`, `cargo test` (`AGENTS.md`, `init.md:149-163,393`).
- **Security human-review gate:** Auth/SSO, agent enrollment/tokens, update signing, RBAC/tenancy, Vault secrets, and dynamic SQL require human review before merge (`AGENTS.md`, `init.md:292-312`).
- **Migrations & SQL discipline:** Parameterized queries only, no string-built SQL (`init.md:306`); reversible database migrations where possible (`init.md:402`); storage abstraction layer between app code and DBs (`init.md:122`).
- **Local Windows 11 environment:** PowerShell 5.1 shell (`;` chaining), `npm` (not `pnpm`), `podman compose` (`Podman 6.2.0` -> `Docker Compose v5.0.2`), no local `buf`, `protoc`, `goose`, `migrate`, or `helm`.

## Summary

Phase 1 establishes the foundational contracts, schemas, local dev infrastructure, and CI guardrails for Hummingbird before any application services are built in Phase 2. Every container image tag required by the locked stack is published and verified on Docker Hub: `apache/kafka:4.3.2` (KRaft-native, no ZooKeeper), `clickhouse/clickhouse-server:26.8.55-alpine` (`26.8 LTS`), `pgvector/pgvector:0.8.7-pg19-trixie` (`PostgreSQL 19` + `pgvector 0.8.7`), `valkey/valkey:9.2.1-alpine`, and `chrislusf/seaweedfs:4.56`.

For Protobuf tooling, `buf` v2 (`buf.yaml` + `buf.gen.yaml` with `managed.enabled: true`) handles linting, breaking-change detection (`bufbuild/buf-action@v1` in CI), and committed Go stub generation into `proto/gen/go/`. Because neither `buf` nor `protoc` is installed on the local Windows 11 host, Rust builds should use pure-Rust `protox` (`protox::compile`) paired with `tonic-build`/`tonic-prost-build` (`.compile_fds(...)`) in `build.rs`—eliminating any `protoc` binary requirement for local developers and air-gapped builds. For database migrations, **`pressly/goose/v3`** is the clear winner over `golang-migrate`: it natively supports both `clickhouse-go/v2` (`DialectClickHouse` with `-- +goose NO TRANSACTION`) and `pgx/v5/stdlib` (`DialectPostgres`) in a single Go CLI/library, supports multi-statement SQL blocks cleanly via `-- +goose StatementBegin/End` without semicolon-splitting bugs, and allows Go-based idempotent seeding.

One critical local environment finding: the Windows 11 `podman-machine-default` WSL2 VM is currently provisioned with **2 GiB RAM** (`podman machine list` verified). Running all 5 stateful containers simultaneously (`Kafka` JVM + `ClickHouse` + `PostgreSQL` + `Valkey` + `SeaweedFS`) will exceed 2 GiB unless Compose `mem_limit` caps are tuned tightly (e.g., Kafka `KAFKA_HEAP_OPTS="-Xmx384m -Xms256m"`, ClickHouse `max_server_memory_usage`), or the Podman machine is resized to 4–6 GiB (with the `lite` profile omitting Kafka as a low-RAM fallback).

**Primary recommendation:** Standardize on `pressly/goose/v3` (single Go migration runner binary in `storage/cmd/migrate/`), `buf` v2 with committed `proto/gen/go/` stubs + `protox` for Rust, `pgvector/pgvector:0.8.7-pg19-trixie` with `FORCE ROW LEVEL SECURITY` + `hummingbird_app`/`hummingbird_migrator` roles, and memory-bounded Podman Compose services with `standard` and `lite` profiles.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Protobuf Wire Contracts (`hummingbird.ingest.v1`) | Contracts (`proto/`) | CI (`.github/workflows/ci.yml`) | Single source of truth for `agent/` (Rust) and `gateway/` (Go); `buf` enforces lint/breaking rules in CI |
| Telemetry Time-Series Schema & Rollups | Database / Storage (`storage/clickhouse/`) | Ingestion Writers (Phase 2) | ClickHouse `MergeTree` + `AggregatingMergeTree` MVs own raw retention, compression codecs, and 1m/5m/1h downsampling |
| Relational, CMDB, RBAC & RAG Schema + RLS | Database / Storage (`storage/postgres/`) | Control-Plane API (Phase 2) | PostgreSQL owns `tenant_id` isolation via `FORCE ROW LEVEL SECURITY` and `pgvector` HNSW indexes |
| Schema Migration & Dev Seeding | Tooling (`storage/cmd/migrate/`) | Compose / CI | `goose/v3` Go runner executes versioned DDL and idempotent dev tenant/token seeding outside container entrypoints |
| Local Dev Infrastructure & Profiles | Dev Orchestration (`deploy/compose/`) | — | Podman Compose provisions `standard` (with Kafka KRaft) and `lite` (no Kafka) backing stores on standard host ports |

## Standard Stack

### Core
| Library / Image | Version | Purpose | Why Standard |
|-----------------|---------|---------|--------------|
| `apache/kafka` | `4.3.2` | KRaft-only message broker (`standard` profile) | Official Apache image; Kafka 4.0+ removed ZooKeeper completely (`[CITED: hub.docker.com/r/apache/kafka]`) |
| `clickhouse/clickhouse-server` | `26.8.55-alpine` | Telemetry MergeTree DB (`26.8 LTS`) | Official LTS branch (supported until Aug 2027) matching `init.md` (`[VERIFIED: Docker Hub API v2]`) |
| `pgvector/pgvector` | `0.8.7-pg19-trixie` | Relational DB + HNSW vector store | Official `pgvector 0.8.7` on `PostgreSQL 19` Debian Trixie (`[VERIFIED: Docker Hub API v2]`) |
| `valkey/valkey` | `9.2.1-alpine` | Ephemeral cache / rate-limit store | Official Valkey `9.2.1` Alpine image (`[VERIFIED: Docker Hub API v2]`) |
| `chrislusf/seaweedfs` | `4.56` | S3-compatible cold/object storage | Official SeaweedFS `4.x` image with built-in S3 gateway (`[VERIFIED: Docker Hub API v2]`) |
| `buf` | `v2` (`bufbuild/buf-action@v1`) | Protobuf lint, breaking check, Go codegen | Industry-standard Protobuf CLI; `buf-action@v1` replaces deprecated standalone actions (`[CITED: buf.build/docs]`) |
| `github.com/pressly/goose/v3` | `v3.x` (latest) | Unified ClickHouse + Postgres SQL migrations | Supports both `DialectClickHouse` and `DialectPostgres` in one Go binary (`[CITED: github.com/pressly/goose]`) |
| `github.com/ClickHouse/clickhouse-go/v2` | `v2.51.0` (or latest v2) | ClickHouse `database/sql` driver for `goose` | Official ClickHouse Go v2 driver (`[CITED: github.com/pressly/goose]`) |
| `github.com/jackc/pgx/v5` | `v5.x` (latest) | PostgreSQL `pgx/v5/stdlib` driver for `goose` | Standard high-perf Go Postgres driver compatible with `goose.DialectPostgres` (`[CITED: github.com/pressly/goose]`) |

### Supporting (Rust Build-Time Protobuf & Go Stubs)
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `protox` | `0.10.x` (crates.io `OK`) | Pure-Rust `.proto` compiler (`FileDescriptorSet`) | In `agent/` `build.rs` so Rust builds work on Windows 11 / air-gapped hosts without `protoc` (`[VERIFIED: crates.io]`) |
| `tonic-build` / `tonic-prost-build` | `0.14.x` (crates.io `OK`) | Rust gRPC client/server codegen from `FileDescriptorSet` | Paired with `protox::compile` -> `.compile_fds(...)` (`[VERIFIED: crates.io]`) |
| `google.golang.org/protobuf` | `v1.36.x` | Go Protobuf runtime for `proto/gen/go/` | Required by `buf.gen.yaml` generated Go stubs (`[CITED: buf.build/docs]`) |
| `google.golang.org/grpc` | `v1.85.0` (or latest) | Go gRPC runtime for `proto/gen/go/` | Required by `protoc-gen-go-grpc` generated service stubs (`[ASSUMED]` exact patch) |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `pressly/goose/v3` | `golang-migrate/migrate` | `golang-migrate` requires `?x-multi-statement=true` which naively splits on `;` (breaking string literals containing semicolons) and lacks Go-code migrations for idempotent seeding; `goose` uses `-- +goose StatementBegin/End` and `clickhouse-go/v2` cleanly |
| `protox` (`compile_fds`) | Container-backed `protoc` | Running `protoc` inside a container for every `cargo build` adds Docker/Podman latency and breaks offline `cargo test`; `protox` is pure Rust and zero-dependency |
| `chrislusf/seaweedfs:4.56` `weed mini` | `weed server -s3` + `s3.json` | `weed mini` auto-creates `S3_BUCKET` from env vars without external JSON files, whereas `weed server -s3 -s3.config=/etc/seaweedfs/s3.json` gives explicit IAM identity control. Recommend `weed server -s3` + `s3.json` + init container or `weed mini` for minimal Compose footprint |

**Container Image Verification (Docker Hub API v2, queried 2026-12-05):**
- `apache/kafka:4.3.2` — published `2026-10-20` (`4.4.0` also available `2026-10-22`; `4.3.2` matches `4.3.x` constraint)
- `clickhouse/clickhouse-server:26.8.55-alpine` — published `2026-12-04` (`26.8` LTS branch)
- `pgvector/pgvector:0.8.7-pg19-trixie` — published `2026-11-20` (`PostgreSQL 19` + `pgvector 0.8.7`)
- `valkey/valkey:9.2.1-alpine` — published `2026-11-26`
- `chrislusf/seaweedfs:4.56` — published `2026-11-30`

## Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| `tonic` | crates.io | 8 yrs (`2018-07-18`) | 9,809,593/wk | `github.com/grpc/grpc-rust` | `[OK]` | Approved |
| `prost` | crates.io | 9 yrs (`2017-06-25`) | 15,262,920/wk | `github.com/tokio-rs/prost` | `[OK]` | Approved |
| `protox` | crates.io | 4 yrs (`2022-07-25`) | 755,318/wk | `github.com/andrewhickman/protox` | `[OK]` | Approved |
| `tonic-build` | crates.io | 7 yrs (`2019-09-10`) | 5,543,597/wk | `github.com/grpc/grpc-rust` | `[OK]` | Approved |

**Packages removed due to `[SLOP]` verdict:** none
**Packages flagged as suspicious `[SUS]`:** none

*(Note: Go modules `github.com/pressly/goose/v3`, `github.com/ClickHouse/clickhouse-go/v2`, `github.com/jackc/pgx/v5`, `google.golang.org/grpc`, and `google.golang.org/protobuf` are standard ecosystem packages verified via Context7 / official docs; `package-legitimacy check` supports `npm`/`pypi`/`crates`.)*

## Architecture Patterns

### System Architecture Diagram (Phase 1 Contracts & Dev Stack)

```
  [proto/hummingbird/ingest/v1/*.proto]
         |
         +---(CI: buf lint + buf breaking + buf generate)---> [proto/gen/go/hummingbird/ingest/v1/]
         |                                                             (committed Go module)
         +---(Build-time: protox::compile -> tonic_build::compile_fds)---> [agent/ (Phase 2)]

  [storage/clickhouse/migrations/*.sql] --+
                                          +---> [storage/cmd/migrate/ (Go + goose/v3)]
  [storage/postgres/migrations/*.sql]  ---+          |
                                                     +---> ClickHouse 26.8 LTS (:8123/:9000)
                                                     +---> PostgreSQL 19 + pgvector (:5432) [BYPASSRLS role]
                                                     +---> Idempotent Dev Seed (default tenant + API token)

  [deploy/compose/compose.yml]
         |-- profile: standard --> Kafka 4.3.2 KRaft (:9092) + ClickHouse + Postgres + Valkey + SeaweedFS
         +-- profile: lite     --> ClickHouse + Postgres + Valkey + SeaweedFS (no Kafka)
```

### Recommended Project Structure (Phase 1)
```
.github/
└── workflows/
    └── ci.yml                       # Buf lint/breaking, Go/Rust/Python/UI checks + migration smoke job
proto/
├── buf.yaml                         # v2: STANDARD lint, FILE breaking
├── buf.gen.yaml                     # v2: managed go_package_prefix -> gen/go
├── hummingbird/
│   └── ingest/
│       └── v1/
│           ├── ingest.proto         # IngestService (IngestBatch) + ConfigService (PullConfig) + Envelope
│           ├── metrics.proto        # MetricBatch, MetricSample, Gauge/Counter types
│           ├── logs.proto           # LogBatch, LogRecord
│           └── events.proto         # EventBatch, EventRecord, Heartbeat
└── gen/
    └── go/
        ├── go.mod                   # Standalone Go module for generated stubs
        └── hummingbird/ingest/v1/   # Committed *.pb.go and *_grpc.pb.go
storage/
├── go.mod                           # Migration runner Go module (goose/v3, clickhouse-go/v2, pgx/v5)
├── cmd/
│   └── migrate/
│       └── main.go                  # CLI: up, down, status, seed (idempotent dev tenant + token)
├── clickhouse/
│   └── migrations/
│       └── 00001_init_telemetry.sql # -- +goose NO TRANSACTION; metrics_series, metrics_samples, 1m/5m/1h MVs
└── postgres/
    └── migrations/
        └── 00001_init_core.sql      # Roles, pgvector, 11 multi-tenant tables, HNSW index, FORCE RLS policies
deploy/
└── compose/
    ├── compose.yml                  # Podman Compose (standard + lite profiles, :Z volumes, healthchecks)
    ├── .env.example                 # Default dev credentials (never real secrets)
    └── seaweedfs/
        └── s3.json                  # Local dev S3 identity/credentials for SeaweedFS
```

### Pattern 1: Buf v2 + Committed Go Stubs + Zero-`protoc` Rust Build
**What:** Use `buf.yaml` v2 (`version: v2`) with `STANDARD` lint and `FILE` breaking rules, and `buf.gen.yaml` v2 with `managed.enabled: true` and `go_package_prefix` pointing to `github.com/abhimanyu840/HummingBird/proto/gen/go`. Commit `proto/gen/go/` to git so `go build` / `go test` never require `buf` or `protoc` locally. For Rust, `protox::compile` compiles `.proto` files in pure Rust into a `FileDescriptorSet` passed to `tonic_build::configure().compile_fds(...)` (or `tonic_prost_build` in `0.14.x`).
**When to use:** Always on Windows 11 / air-gapped environments lacking `protoc` and `buf`.

### Pattern 2: Unified `goose/v3` Migration Runner + Idempotent Dev Seed
**What:** Build a small Go CLI (`storage/cmd/migrate/main.go`) embedding `storage/clickhouse/migrations/*.sql` and `storage/postgres/migrations/*.sql` via `embed.FS` using `pressly/goose/v3`.
- ClickHouse migrations **must** have `-- +goose NO TRANSACTION` as line 1 (`[CITED: github.com/pressly/goose/blob/main/doc/dialect-clickhouse.md]`), and wrap multi-statement DDL if needed in `-- +goose StatementBegin` / `-- +goose StatementEnd`.
- Idempotent dev seeding runs via a `seed` subcommand (or `INSERT ... ON CONFLICT (id) DO NOTHING` in Postgres) creating a deterministic dev `tenant_id` (e.g., `00000000-0000-0000-0000-000000000001`) and hashed dev API token.

### Pattern 3: PostgreSQL `FORCE ROW LEVEL SECURITY` + Role Separation
**What:** Never let application services connect as the `postgres` superuser or table owner (`hummingbird_migrator`).
1. Create two roles: `hummingbird_migrator` (`BYPASSRLS`, owns schema/runs migrations & cross-tenant workers) and `hummingbird_app` (`NOBYPASSRLS`, `NOSUPERUSER`, granted `SELECT, INSERT, UPDATE, DELETE` on tenant tables).
2. On every tenant-scoped table, enable and force RLS:
   ```sql
   ALTER TABLE <table_name> ENABLE ROW LEVEL SECURITY;
   ALTER TABLE <table_name> FORCE ROW LEVEL SECURITY;
   CREATE POLICY tenant_isolation ON <table_name>
       FOR ALL
       USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
       WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
   ```
3. Using `nullif(current_setting('app.tenant_id', true), '')::uuid` guarantees fail-closed behavior (`NULL` -> zero rows visible, `WITH CHECK` rejects writes) when `app.tenant_id` is unset or empty (`[CITED: postgresql.org/docs]`).
4. Note on `tenants` table itself: `tenants` uses `id = nullif(current_setting('app.tenant_id', true), '')::uuid` for `hummingbird_app`, while `hummingbird_migrator` (`BYPASSRLS`) can create/seed tenants.

### Pattern 4: ClickHouse `metrics_series` + `metrics_samples` + Cascading 1m/5m/1h Rollups
**What:** Separate high-cardinality label metadata (`metrics_series`) from numeric samples (`metrics_samples`):
- `metrics_series`: `ENGINE = ReplacingMergeTree(updated_at)`, `ORDER BY (tenant_id, metric_name, series_id)`. Use `LowCardinality(String)` ONLY on bounded/low-cardinality columns like `metric_name`, `unit`, `kind`; **never** on `series_id` or `host_id` (`FixedString(16)`/`UUID` or `String`). Labels stored as `Map(LowCardinality(String), String)`.
- `metrics_samples`: `ENGINE = MergeTree()`, `PARTITION BY toYYYYMMDD(timestamp)` (or `toYYYYMM` for smaller scale; daily `toYYYYMMDD` enables clean TTL drops at 10k-host scale), `ORDER BY (tenant_id, series_id, timestamp)`.
  - `timestamp DateTime64(3, 'UTC') CODEC(Delta(8), ZSTD(1))`
  - `value Float64 CODEC(Gorilla, ZSTD(1))` (for gauges)
  - `counter_value UInt64 CODEC(Delta(8), ZSTD(1))` or separate counter column / table (for monotonic counters)
  - `TTL toDateTime(timestamp) + INTERVAL 30 DAY DELETE`
- Cascading Materialized Views: `metrics_samples` -> `mv_metrics_1m` -> `metrics_1m` (`AggregatingMergeTree`) -> `mv_metrics_5m` -> `metrics_5m` -> `mv_metrics_1h` -> `metrics_1h`, storing `AggregateFunction(min/max/avg/count, Float64)`. Querying uses `minMerge`, `maxMerge`, `avgMerge`, `countMerge`.

### Anti-Patterns to Avoid
- **Connecting FastAPI/Go API as table owner or superuser:** Silently bypasses RLS unless `FORCE ROW LEVEL SECURITY` is set, and superuser/`BYPASSRLS` bypasses even `FORCE ROW LEVEL SECURITY`.
- **`LowCardinality(String)` on `series_id` or `host_id`:** Degrades ClickHouse dictionary encoding and memory/merge performance when distinct values exceed ~100k.
- **Unbounded `kafka` JVM heap in local Compose:** Default Kafka JVM heap (`1G+`) will OOM the 2 GiB `podman-machine-default` VM on Windows 11.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Protobuf linting & breaking checks | Custom regex/Python proto parser | `buf` (`buf.yaml` v2 + `bufbuild/buf-action@v1`) | Wire-compatibility rules (field number reuse, enum shifts, package versioning) are subtle and error-prone |
| Pure-Rust `.proto` parsing without `protoc` | Shelling out to container `protoc` in `build.rs` | `protox` + `tonic_build::configure().compile_fds(...)` | Zero external binary dependencies on Windows 11 or air-gapped CI |
| SQL migration tracking & multi-DB execution | Custom `psql`/`clickhouse-client` bash loops | `pressly/goose/v3` (`DialectClickHouse` + `DialectPostgres`) | Tracks applied versions atomically, handles `-- +goose NO TRANSACTION` and `StatementBegin/End` |
| Tenant query filtering in every SQL statement | Manual `WHERE tenant_id = $1` discipline alone | PostgreSQL `FORCE ROW LEVEL SECURITY` + `SET LOCAL app.tenant_id` | Defense-in-depth at the DB engine level prevents accidental cross-tenant leaks from missed `WHERE` clauses |

## Common Pitfalls

### Pitfall 1: Podman Machine 2 GiB RAM Limit on Windows 11
**What goes wrong:** `podman compose -f deploy/compose/compose.yml up -d` starts Kafka (JVM) + ClickHouse + Postgres + Valkey + SeaweedFS, and the Linux VM OOM-kills ClickHouse or Kafka.
**Why it happens:** Verified `podman machine list` shows `podman-machine-default` has `2GiB` RAM by default.
**How to avoid:** Set explicit `KAFKA_HEAP_OPTS: "-Xmx384m -Xms256m"`, ClickHouse `max_server_memory_usage` (e.g. 512 MB in dev config), and `mem_limit` in `compose.yml`; document `podman machine set --memory 4096` (requires stop/start) in `deploy/compose/README.md`, and provide the `lite` profile (no Kafka) for 2 GiB machines.
**Warning signs:** Container exits with code `137` (SIGKILL / OOM) shortly after startup.

### Pitfall 2: `:Z` Volume Labels on Windows 11 WSL2 Podman
**What goes wrong:** Named volumes vs host bind mounts behave differently with `:Z` on Windows WSL2.
**Why it happens:** `:Z` relabels SELinux contexts (required on Fedora/RHEL rootless Podman, ignored/no-op on WSL2/Windows). However, binding Windows paths (`./data:/data:Z`) can hit slow 9p/drvfs I/O or permission errors with Postgres (`initdb` requires `0700` owned by UID 999).
**How to avoid:** Use **named Podman volumes** (`pgdata:/var/lib/postgresql/data:Z`, `chdata:/var/lib/clickhouse:Z`) for database data directories, and `:ro,Z` only for small read-only config files (`s3.json`). `[ASSUMED]` exact `:Z` no-op behavior on Windows 11 Podman 6.2.0 until `compose up` is executed in Phase 1.

### Pitfall 3: Goose ClickHouse Transaction Error
**What goes wrong:** `goose up` against ClickHouse fails with `transactions are not supported` or similar driver error.
**Why it happens:** By default, `goose` wraps each SQL migration file in a SQL transaction, which ClickHouse does not support for DDL.
**How to avoid:** Every ClickHouse migration file in `storage/clickhouse/migrations/` MUST begin with `-- +goose NO TRANSACTION` on line 1 (`[CITED: github.com/pressly/goose/blob/main/doc/dialect-clickhouse.md]`).

### Pitfall 4: `pg_hba.conf` / Connection Pool Leak with `SET LOCAL app.tenant_id`
**What goes wrong:** Tenant context leaks between requests if `SET app.tenant_id` (session-scoped) is used instead of `SET LOCAL app.tenant_id` (transaction-scoped), or if `SET LOCAL` is executed outside an explicit `BEGIN ... COMMIT` transaction.
**Why it happens:** Outside a transaction block, `SET LOCAL` has no effect (or warns and resets immediately). Inside a transaction block, `SET LOCAL` automatically resets when the transaction commits or rolls back, making it safe with connection pools (`pgxpool` / `asyncpg`).
**How to avoid:** Always wrap tenant-scoped queries in `BEGIN; SELECT set_config('app.tenant_id', $1, true); ... COMMIT;` (note: `SET LOCAL` does not accept `$1` bind parameters in PostgreSQL—use `SELECT set_config('app.tenant_id', $1, true)` which is parameterized and transaction-local!).

### Pitfall 5: `buf breaking` in CI Without Full Git History
**What goes wrong:** `buf breaking --against ".git#branch=main"` fails in GitHub Actions with `not a git repository` or missing `main` ref.
**Why it happens:** `actions/checkout@v4` defaults to `fetch-depth: 1` (shallow clone).
**How to avoid:** Set `fetch-depth: 0` on `actions/checkout@v4` in `.github/workflows/ci.yml` (`[CITED: buf.build/docs]`).

## Code Examples

### `proto/buf.yaml` (v2)
```yaml
# Source: https://buf.build/docs/configuration/v2/buf-yaml/
version: v2
modules:
  - path: .
lint:
  use:
    - STANDARD
breaking:
  use:
    - FILE
```

### `proto/buf.gen.yaml` (v2)
```yaml
# Source: https://buf.build/docs/configuration/v2/buf-gen-yaml/
version: v2
clean: true
managed:
  enabled: true
  override:
    - file_option: go_package_prefix
      value: github.com/abhimanyu840/HummingBird/proto/gen/go
plugins:
  - remote: buf.build/protocolbuffers/go:v1.36.11
    out: gen/go
    opt: paths=source_relative
  - remote: buf.build/grpc/go:v1.5.1
    out: gen/go
    opt: paths=source_relative
```

### Rust `build.rs` with `protox` (Zero `protoc` Dependency)
```rust
// Source: https://docs.rs/protox/latest/protox/ & https://docs.rs/tonic-build/
fn main() -> Result<(), Box<dyn std::error::Error>> {
    println!("cargo:rerun-if-changed=../proto/hummingbird/ingest/v1/");
    let fds = protox::compile(
        [
            "../proto/hummingbird/ingest/v1/ingest.proto",
            "../proto/hummingbird/ingest/v1/metrics.proto",
            "../proto/hummingbird/ingest/v1/logs.proto",
            "../proto/hummingbird/ingest/v1/events.proto",
        ],
        ["../proto"],
    )?;
    tonic_build::configure()
        .build_server(false)
        .build_client(true)
        .compile_fds(fds)?;
    Ok(())
}
```

### ClickHouse `goose` Migration Skeleton (`storage/clickhouse/migrations/00001_init_telemetry.sql`)
```sql
-- +goose NO TRANSACTION
-- +goose Up
CREATE TABLE IF NOT EXISTS metrics_series
(
    tenant_id   UUID,
    series_id   UUID,
    host_id     String,
    metric_name LowCardinality(String),
    unit        LowCardinality(String),
    kind        LowCardinality(String),
    labels      Map(LowCardinality(String), String),
    updated_at  DateTime64(3, 'UTC') DEFAULT now64(3)
)
ENGINE = ReplacingMergeTree(updated_at)
ORDER BY (tenant_id, metric_name, series_id);

CREATE TABLE IF NOT EXISTS metrics_samples
(
    tenant_id     UUID,
    series_id     UUID,
    timestamp     DateTime64(3, 'UTC') CODEC(Delta(8), ZSTD(1)),
    value         Float64 CODEC(Gorilla, ZSTD(1)),
    counter_value UInt64 CODEC(Delta(8), ZSTD(1))
)
ENGINE = MergeTree()
PARTITION BY toYYYYMMDD(timestamp)
ORDER BY (tenant_id, series_id, timestamp)
TTL toDateTime(timestamp) + INTERVAL 30 DAY DELETE;

CREATE TABLE IF NOT EXISTS metrics_1m
(
    tenant_id    UUID,
    series_id    UUID,
    window_start DateTime('UTC') CODEC(Delta(4), ZSTD(1)),
    min_val      AggregateFunction(min, Float64),
    max_val      AggregateFunction(max, Float64),
    avg_val      AggregateFunction(avg, Float64),
    sample_count AggregateFunction(count, Float64)
)
ENGINE = AggregatingMergeTree()
PARTITION BY toYYYYMM(window_start)
ORDER BY (tenant_id, series_id, window_start)
TTL window_start + INTERVAL 90 DAY DELETE;

CREATE MATERIALIZED VIEW IF NOT EXISTS mv_metrics_samples_to_1m
TO metrics_1m AS
SELECT
    tenant_id,
    series_id,
    toStartOfInterval(timestamp, INTERVAL 1 MINUTE) AS window_start,
    minState(value) AS min_val,
    maxState(value) AS max_val,
    avgState(value) AS avg_val,
    countState(value) AS sample_count
FROM metrics_samples
GROUP BY tenant_id, series_id, window_start;
```

### PostgreSQL RLS + `pgvector` HNSW Pattern
```sql
-- Source: PostgreSQL RLS docs + pgvector docs
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE rag_documents (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    source_type TEXT NOT NULL,
    source_id   TEXT NOT NULL,
    content     TEXT NOT NULL,
    embedding   vector(768) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_rag_documents_hnsw
    ON rag_documents USING hnsw (embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);

ALTER TABLE rag_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE rag_documents FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON rag_documents
    FOR ALL
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `bufbuild/buf-setup-action` + `buf-lint-action` + `buf-breaking-action` | Unified `bufbuild/buf-action@v1` | 2024–2025 | Old individual actions are deprecated (`[CITED: buf.build/docs]`) |
| `buf.yaml` v1 + `buf.gen.yaml` v1 | `buf.yaml` v2 + `buf.gen.yaml` v2 | 2024 | Unified `managed` mode `disable`/`override` and `inputs` |
| Apache Kafka + ZooKeeper (`bitnami/kafka` or `wurstmeister`) | Official `apache/kafka:4.3.2` KRaft-only | Kafka 4.0+ (2025) | ZooKeeper classes removed entirely from Kafka 4.x |
| `tonic-build` requiring system `protoc` binary | `protox::compile` + `.compile_fds(...)` | `protox` 0.7+ | Pure-Rust compilation with zero `protoc` binary needed |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `google.golang.org/grpc` latest `v1.85.0` and `buf.build/grpc/go:v1.5.1` remote plugin tag are compatible with `buf.build/protocolbuffers/go:v1.36.11` | Standard Stack / Code Examples | `buf generate` in CI or `go mod tidy` will require bumping the remote plugin tag version |
| A2 | `podman compose` on Windows 11 WSL2 accepts `:Z` volume suffixes cleanly on named volumes without permission errors | Common Pitfalls | If WSL2 rejects `:Z` on named volumes, remove `:Z` or test during Phase 1 compose smoke run |
| A3 | `chrislusf/seaweedfs:4.56` supports `server -s3 -s3.config=/etc/seaweedfs/s3.json` and `AWS_ACCESS_KEY_ID` / `weed mini` as documented in 4.x | Standard Stack | Bucket creation step in Compose may need flag adjustment when tested live |
| A4 | `rag_documents` embedding dimension `vector(768)` (standard for `nomic-embed-text` / `bge-base-en-v1.5`) | Code Examples | Dimension can be adjusted before Phase 5 AI RAG ingestion if a different embedding model (e.g. `1024` or `384`) is chosen |

## Open Questions

1. **SeaweedFS Bucket Creation Mechanism:**
   - What we know: `chrislusf/seaweedfs:4.56` runs S3 on port `8333` via `weed server -s3 -s3.config=/etc/seaweedfs/s3.json` or `weed mini`.
   - What's unclear: Whether `weed mini` or `weed server -s3` + a lightweight `curl`/S3 PUT init container is cleaner for `podman compose`.
   - Recommendation: Use `weed server -s3 -s3.config=/etc/seaweedfs/s3.json` (explicit IAM credentials matching `init.md` security posture) plus a one-shot `seaweedfs-init` container or `weed shell` command to create the default `hummingbird-cold` bucket.

2. **Podman Machine Memory on Local Host:**
   - What we know: `podman-machine-default` currently has `2GiB` RAM (`podman machine list` verified).
   - What's unclear: Whether all 5 containers (`standard` profile) will stay healthy inside 2 GiB even with `-Xmx384m` on Kafka.
   - Recommendation: Enforce `mem_limit` on all services in `compose.yml` AND verify `podman compose up -d` health in Phase 1; document `podman machine set --memory 4096` if 2 GiB proves tight for `standard` profile.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| `rustc` / `cargo` | Rust CI / future `agent/` | ✓ | `1.94.0` | — |
| `go` | `storage/cmd/migrate`, `proto/gen/go` | ✓ | `1.26.1` | — |
| `python` | Future `api/` / `ai/` | ✓ | `3.11.9` | — |
| `node` / `npm` | Future `ui/` | ✓ | `v24.10.0` / `11.6.1` | — |
| `podman` / `podman compose` | `deploy/compose/compose.yml` | ✓ | `6.2.0` / Compose `v5.0.2` | — |
| `kubectl` | Phase 6 K8s | ✓ | `v1.34.1` | — |
| `buf` | Proto lint/breaking/codegen | ✗ | — | Run via `bufbuild/buf-action@v1` in CI or `docker run --rm -v ... bufbuild/buf` |
| `protoc` | Native proto compiler | ✗ | — | Pure-Rust `protox` (`compile_fds`) for Rust; committed `proto/gen/go/` for Go |
| `goose` / `migrate` CLI | DB schema migrations | ✗ | — | Built into `storage/cmd/migrate/` Go binary (`go run ./cmd/migrate up`) |

**Missing dependencies with no fallback:** none (all missing local CLIs have verified CI/container or Go-embedded fallbacks).

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Go `testing` (`go test -race`) + `podman compose` healthchecks + `buf` CLI (in CI/container) |
| Config file | `proto/buf.yaml`, `storage/go.mod`, `proto/gen/go/go.mod`, `.github/workflows/ci.yml` (created in Phase 1) |
| Quick run command | `cd storage; go test -race ./...` |
| Full suite command | `podman compose -f deploy/compose/compose.yml up -d --wait; cd storage; go run ./cmd/migrate up; go run ./cmd/migrate seed; go test -race ./...` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| **FOUND-01** | `ingest.proto` lints clean, passes breaking check, and Go stubs compile | lint / compile | `cd proto/gen/go; go build ./...` (plus `buf lint` in CI/container) | ❌ Wave 0 |
| **FOUND-02** | ClickHouse `00001_init_telemetry.sql` applies cleanly, codecs & MVs (`1m`/`5m`/`1h`) exist and roll up | integration | `cd storage; go run ./cmd/migrate up --target clickhouse; go test -race ./clickhouse/...` | ❌ Wave 0 |
| **FOUND-03** | Postgres `00001_init_core.sql` applies cleanly, `pgvector` HNSW index exists, and RLS blocks cross-tenant reads/writes for `hummingbird_app` while `hummingbird_migrator` bypasses | integration | `cd storage; go run ./cmd/migrate up --target postgres; go test -race ./postgres/...` | ❌ Wave 0 |
| **FOUND-04** | `compose.yml` (`standard` and `lite` profiles) reaches healthy state and idempotent `seed` succeeds twice without error | smoke / integration | `podman compose -f deploy/compose/compose.yml --profile standard up -d --wait; cd storage; go run ./cmd/migrate seed; go run ./cmd/migrate seed` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** `cd storage; go vet ./...; go test -race ./...` (or `go build ./...` in `proto/gen/go`)
- **Per wave merge:** Full Compose `up -d --wait` + `migrate up` + `migrate seed` (twice for idempotency) + `go test -race ./...` (including cross-tenant RLS isolation test)
- **Phase gate:** All 4 `FOUND-*` checks green before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `proto/gen/go/go.mod` — Go module for committed Protobuf stubs (`FOUND-01`)
- [ ] `storage/go.mod` — Go module for `goose/v3` migration runner and integration tests (`FOUND-02`, `FOUND-03`)
- [ ] `storage/postgres/rls_test.go` — Cross-tenant RLS isolation test proving `hummingbird_app` with `set_config('app.tenant_id', ...)` cannot read/write another tenant's rows and fails closed when unset (`FOUND-03`)
- [ ] `storage/clickhouse/schema_test.go` — Smoke test inserting into `metrics_samples` and verifying `metrics_1m`/`5m`/`1h` rollup MVs populate (`FOUND-02`)

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | `api_tokens` table stores **SHA-256/Argon2id token hashes** + prefix only, never plaintext tokens; dev seed prints token once or uses documented dev-only constant |
| V3 Session Management | no | Deferred to Phase 2/5 (`api/` auth) |
| V4 Access Control | yes | PostgreSQL `FORCE ROW LEVEL SECURITY` with `nullif(current_setting('app.tenant_id', true), '')::uuid`; separate `hummingbird_app` (`NOBYPASSRLS`) and `hummingbird_migrator` (`BYPASSRLS`) roles |
| V5 Input Validation | yes | Parameterized SQL only (`set_config('app.tenant_id', $1, true)`); Protobuf `schema_version`, `tenant_id`, `host_id` typed fields |
| V6 Cryptography | yes | Never hand-roll hashing; use Go `crypto/sha256` / `golang.org/x/crypto` in seed/token helpers |

### Known Threat Patterns for Phase 1 Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Cross-tenant data leak via missed `WHERE tenant_id` | Information Disclosure | `FORCE ROW LEVEL SECURITY` on all 10+ tenant-scoped Postgres tables + mandatory `rls_test.go` |
| Connection pool tenant context bleed | Elevation of Privilege | Transaction-scoped `SELECT set_config('app.tenant_id', $1, true)` inside `BEGIN ... COMMIT` |
| Committed secrets in `compose.yml` or `ci.yml` | Information Disclosure | Use `.env.example` with clearly marked dev-only credentials and `${VAR:-default}` syntax |
| Unpinned/floating container tags in CI/Compose | Tampering | Pin exact verified tags (`apache/kafka:4.3.2`, `clickhouse/clickhouse-server:26.8.55-alpine`, `pgvector/pgvector:0.8.7-pg19-trixie`, `valkey/valkey:9.2.1-alpine`, `chrislusf/seaweedfs:4.56`) |

## Sources

### Primary (HIGH confidence)
- Context7 `/websites/buf_build` — `buf.yaml` v2, `buf.gen.yaml` v2 managed mode (`go_package_prefix`, `disable`/`override`)
- Context7 `/websites/rs_tonic` — `tonic` `FileDescriptorSet` compilation patterns
- Context7 `/pressly/goose` — `goose.NewProvider`, `DialectPostgres` (`pgx/v5/stdlib`), `DialectClickHouse` (`-- +goose NO TRANSACTION`)
- Docker Hub API v2 (`hub.docker.com/v2/repositories/...`) — verified live tags for `apache/kafka:4.3.2`, `clickhouse/clickhouse-server:26.8.55-alpine`, `pgvector/pgvector:0.8.7-pg19-trixie`, `valkey/valkey:9.2.1-alpine`, `chrislusf/seaweedfs:4.56`
- `crates.io` via `gsd-tools query package-legitimacy check` — verified `tonic`, `prost`, `protox`, `tonic-build` (`OK`)
- Local CLI probes — verified `rustc 1.94.0`, `go 1.26.1`, `python 3.11.9`, `node v24.10.0`, `npm 11.6.1`, `podman 6.2.0` (`Docker Compose v5.0.2`), `podman-machine-default` (`6 CPUs`, `2GiB RAM`), missing `buf`/`protoc`/`goose`/`migrate`

### Secondary (MEDIUM confidence)
- Buf documentation (via web search) — `bufbuild/buf-action@v1` replacing deprecated `buf-setup-action` / `buf-lint-action` / `buf-breaking-action`
- PostgreSQL & pgvector documentation (via web search) — `FORCE ROW LEVEL SECURITY`, `current_setting('app.tenant_id', true)`, HNSW `vector_cosine_ops` (`m = 16`, `ef_construction = 64`)
- ClickHouse & SeaweedFS documentation (via web search) — cascading `AggregatingMergeTree` MVs (`minState`/`maxState`/`avgState`/`countState`) and `weed server -s3 -s3.config`

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all 5 OCI image tags verified directly via Docker Hub API v2; Rust crates verified via `package-legitimacy check`
- Architecture: HIGH — `buf` v2, `goose/v3`, Postgres RLS, and ClickHouse codecs/MVs verified against official docs
- Pitfalls: HIGH — local `podman-machine-default` 2 GiB RAM limit and missing `buf`/`protoc` directly observed on host

**Research date:** 2026-12-05
**Valid until:** 2027-01-04 (30 days for stable schema/infrastructure tooling)
