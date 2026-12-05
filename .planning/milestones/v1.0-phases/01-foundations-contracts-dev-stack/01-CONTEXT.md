# Phase 1: Foundations, Contracts & Dev Stack - Context

**Gathered:** 2026-12-05
**Status:** Ready for planning

<domain>
## Phase Boundary

Establish shared Protobuf/gRPC ingestion contracts (`proto/`), multi-tenant ClickHouse and PostgreSQL+pgvector schemas (`storage/`), Podman Compose local dev environment (`deploy/compose/compose.yml`), and per-language CI checks (`.github/workflows/ci.yml`) before building application services.

</domain>

<decisions>
## Implementation Decisions

### Protobuf Tooling & Codegen
- **D-01:** Standardize on `buf` CLI (`buf.yaml` + `buf.gen.yaml`) for proto linting and breaking-change checks in CI (note: neither `buf` nor `protoc` is installed on the local Windows host, so CI/container runs `buf`).
- **D-02:** Commit generated Go stubs in `proto/gen/go/` so Go builds/tests require zero local `buf`/`protoc` installation; Rust uses `tonic-build` at build time (preferring `protox` or container-backed `protoc` if local `protoc` is absent). — **Reversibility:** costly — changing stub layout touches `go.mod` imports and `agent/` build scripts across services.
- **D-03:** `IngestService` uses client-streaming/unary `IngestBatch` RPCs for telemetry (`metrics`, `logs`, `events`, `heartbeats`), paired with a separate `ConfigService/PullConfig` unary RPC for agent config pull. Every envelope carries `tenant_id`, `host_id`, and `schema_version`. — **Reversibility:** one-way — changing published `hummingbird.ingest.v1` RPC signatures or envelope fields breaks wire compatibility with deployed agents.

### Migration Runner & Dev Seeding
- **D-04:** Use a dedicated SQL migration runner (`goose` or `golang-migrate`) for ClickHouse and PostgreSQL schemas rather than container-only entrypoint scripts, paired with an idempotent dev seed script creating a default dev tenant and API token.

### Podman Compose Layout
- **D-05:** `deploy/compose/compose.yml` exposes standard host ports (`9092` Kafka, `8123`/`9000` ClickHouse, `5432` Postgres, `6379` Valkey, `8333` SeaweedFS) and supports Compose profiles (`standard` with Kafka 4.3.x KRaft vs `lite` without Kafka). Use rootless OCI images and `:Z` volume labels compatible with `podman compose` (`Podman 6.2.0` -> `Docker Compose v5.0.2`).

### PostgreSQL RLS & Multi-Tenancy
- **D-06:** Enforce `tenant_id` in PostgreSQL via transaction-scoped `SET LOCAL app.tenant_id = '<uuid>'` with `FORCE ROW LEVEL SECURITY` on all tenant-scoped tables, plus a dedicated migrator/worker role with `BYPASSRLS` for schema migrations and cross-tenant background workers. — **Reversibility:** one-way — altering RLS session variable contracts requires migrating all database policies and connection-pool middleware.

### ClickHouse Telemetry Schema (from Project Context)
- **D-07:** Encode `CODEC(Gorilla, ZSTD(1))` on floating-point gauge `value` columns and `CODEC(Delta, ZSTD(1))` on `timestamp` and monotonic counter columns; do NOT use `LowCardinality` on high-cardinality IDs (`series_id`, `host_id`). — **Reversibility:** one-way — changing MergeTree sorting keys or column codecs on `metrics_samples` requires table recreation/migration.

### Agent's Discretion
- Exact `goose` vs `golang-migrate` selection (whichever has cleaner ClickHouse + Postgres driver support in Go).
- Exact SeaweedFS S3 bucket initialization mechanism in `compose.yml` and CI runner image tags.
- Exact `buf.yaml` lint rule exclusions (if any) beyond `STANDARD`.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Architecture & E2E Plan
- `init.md` — Primary project specification (468 lines; stack, prohibitions, codecs, multi-tenancy, security gates)
- `AGENTS.md` — Repository rules, verified local toolchain versions, conventions, and first-slice definition
- `ai-workspace/plans/hummingbird-e2e-plan.md` — Phased E2E implementation plan and ship gates
- `ai-workspace/plans/hummingbird-architecture-research.md` — Architecture research, pinned versions, and codec/KRaft/RSS guardrails

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- None yet — greenfield repository (0 application source files; only `init.md`, `AGENTS.md`, `.gitignore`, `ai-workspace/plans/`, and `.planning/` exist).

### Established Patterns
- Windows 11 host with PowerShell; `rustc 1.94.0`, `go 1.26.1`, `python 3.11.9`, `node v24.10.0`, `npm 11.6.1`, `podman 6.2.0` (`podman compose` -> `Docker Compose v5.0.2`), `kubectl v1.34.1` verified; `helm`, `pnpm`, `buf`, `protoc` absent locally.
- Multi-tenancy (`tenant_id`) enforced across all schemas, topics, and APIs.

### Integration Points
- `proto/` contracts will be consumed by `agent/` (Rust) and `gateway/` (Go) in Phase 2.
- `storage/` migrations and `deploy/compose/compose.yml` will be consumed by `storage/writer/`, `api/`, and `tests/` in Phase 2+.

</code_context>

<specifics>
## Specific Ideas

- `deploy/compose/compose.yml` should work cleanly with `podman compose -f deploy/compose/compose.yml up -d` on Windows 11.
- Dev seed script should be idempotent so re-running migrations + seed in CI or local dev never fails on duplicate tenant/token rows.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within Phase 1 scope.

</deferred>

---

*Phase: 01-foundations-contracts-dev-stack*
*Context gathered: 2026-12-05*
