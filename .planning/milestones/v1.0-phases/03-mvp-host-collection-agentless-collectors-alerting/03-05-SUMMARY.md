---
phase: 03-mvp-host-collection-agentless-collectors-alerting
plan: 05
subsystem: tests, ci, storage
tags: [go, load-test, mtls, grpc, clickhouse, postgres, rls, fastapi, ci, scale]
dependency_graph:
  requires:
    - 03-01-SUMMARY.md
    - 03-02-SUMMARY.md
    - 03-03-SUMMARY.md
    - 03-04-SUMMARY.md
  provides:
    - 1,000-host multi-tenant mTLS gRPC load generator (tests/load)
    - Cross-tenant isolation suite across gateway, Postgres RLS, ClickHouse, and FastAPI (tests/isolation)
    - End-to-end Phase 3 scale and isolation gate script (scripts/verify-phase3-scale.ps1)
    - CI vet and -race test jobs for collectors/ and tests/ (.github/workflows/ci.yml)
  affects:
    - tests/
    - scripts/verify-phase3-scale.ps1
    - .github/workflows/ci.yml
    - storage/cmd/writer/main.go
tech_stack:
  added: []
  patterns:
    - "Ephemeral per-host ECDSA P-256 mTLS certificates signed by dev CA with spiffe://hummingbird/tenant/<uuid>/host/<id> SANs"
    - "Two-phase load + mid-stream gateway/writer restart with ClickHouse baseline-delta zero-drop verification"
    - "Bounded exponential-backoff retry on storage/cmd/writer WriteEnvelopes so franz-go never skips failed ClickHouse batches"
key_files:
  created:
    - tests/go.mod
    - tests/go.sum
    - tests/load/main.go
    - tests/load/load_test.go
    - tests/isolation/isolation_test.go
    - scripts/verify-phase3-scale.ps1
  modified:
    - .github/workflows/ci.yml
    - storage/cmd/writer/main.go
decisions:
  - "Generated fresh per-run tenant UUIDs in tests/load/main.go so prior-run Kafka backlog cannot contaminate ClickHouse baseline-delta counts."
  - "Fixed storage/cmd/writer/main.go to retry WriteEnvelopes on the same fetched batch (maxBatchRecords=50) rather than discarding and advancing franz-go's in-memory cursor."
metrics:
  duration: "~15m"
  completed_date: "2026-12-05"
  tasks: 3
  commits: 3
  status: complete
requirements: [SCALE-01]
actuals:
  tokens: 22000
  tasks: 3
  commits: 3
  plan_head_before: 462b9ba7bb2dec5cff9a968e29f1fe345875ec32
  plan_head_after: ca6a6feb90f4396dcf2712e02bd2a7e23111cd44
---

# Phase 03 Plan 05: Scale Load Test, Graceful Restart Zero-Drop, Cross-Tenant Isolation & CI Summary

Delivered `SCALE-01`: 1,000-host multi-tenant mTLS gRPC load test sustaining `91,737.41 metrics/sec` (`>= 50,000 metrics/sec`), zero-drop mid-stream restart (`200,000 == 200,000` in ClickHouse `metrics_samples`), `6/6` cross-tenant isolation tests passing across gateway/Postgres RLS/ClickHouse/FastAPI, and Linux `-race` CI coverage for `collectors/` and `tests/`.

## Tasks Completed

1. **Task 1 (Tracer): `tests/go.mod`, 1,000-host mTLS gRPC load generator, and zero-drop check** (`d1a33f1`)
   - Created `tests/go.mod` (`go 1.26.0`, local `proto/gen/go` replace) and `tests/load/load_test.go` (`3/3` unit tests: `TestBuildHostIdentities`, `TestBuildMetricBatchEnvelope`, `TestComputeMetricsRate`).
   - Implemented `tests/load/main.go` generating 1,000 distinct `host_id`s with per-host SPIFFE SAN mTLS client certs across 2 tenants, streaming `MetricBatch` envelopes over `IngestStream`, measuring `metrics/sec`, and verifying ClickHouse `metrics_samples` delta == acknowledged count.

2. **Task 2: Cross-tenant isolation suite (`tests/isolation/`) and CI workflow updates** (`5f85c21`)
   - Created `tests/isolation/isolation_test.go` with `-short`-safe contract tests (`TestSpiffeSANMismatchContract`, `TestTenantScopedSQLContracts`) and `HUMMINGBIRD_INTEGRATION=1` live tests (`TestGatewayRejectsTenantSANMismatch`, `TestPostgresRLSCrossTenantIsolation`, `TestClickHouseCrossTenantIsolation`, `TestFastAPICrossTenantIsolation`).
   - Updated `.github/workflows/ci.yml` `go` job to cache `collectors/go.sum` and `tests/go.sum` and run `go vet ./...` + `go test -race -v ./...` for `collectors/` and `go test -short -race -v ./...` for `tests/`.

3. **Task 3: Live Podman Compose Phase 3 scale, restart, and isolation gate** (`ca6a6fe`)
   - Created `scripts/verify-phase3-scale.ps1` orchestrating Podman Compose (`--profile standard`), `storage/cmd/migrate up` + `seed`, dev PKI generation, `writer`/`gateway`/`uvicorn` startup, 1,000-host load + mid-stream `gateway`/`storage/writer` restart, and `HUMMINGBIRD_INTEGRATION=1 go test -v ./isolation/...`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed `storage/cmd/writer/main.go` batch size and retry loop on transient ClickHouse OOM**
- **Found during:** Task 3 live scale verification (`scripts/verify-phase3-scale.ps1`)
- **Issue:** `maxBatchRecords = 500` produced 125k-row `INSERT` batches that exceeded ClickHouse's `mem_limit: 512m` (`code: 241`), and `continue` after `WriteEnvelopes` error discarded `envs` in memory while `franz-go` had already advanced its internal fetch cursor, causing a 10,000-row drop when later offsets committed.
- **Fix:** Reduced `maxBatchRecords` from `500` to `50` and added bounded exponential-backoff retries on `bw.WriteEnvelopes(writeCtx, envs)` before exiting without committing offsets on persistent failure.
- **Files modified:** `storage/cmd/writer/main.go`
- **Commit:** `ca6a6fe`

## Verification Results

- `cd tests; go vet ./...; go test -short ./...`: passed (`tests/load` `0.220s`, `tests/isolation` `0.265s`).
- `cd storage; go vet ./...; go test -short ./...`: passed (`storage/writer` `0.209s`).
- `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-phase3-scale.ps1`: **PASSED** (exit 0) against live Podman Compose:
  - **1,000-host burst throughput:** `91,737.41 metrics/sec` (`100,000` samples in `1.09s`, `>= 50,000.00` SLO).
  - **Mid-stream restart zero-drop:** `gateway` + `storage/writer` restarted after midpoint; tail phase acknowledged `100,000` samples (`721ms`); ClickHouse `metrics_samples` settled delta = `200,000` (`200000 == 200000`, `0` dropped).
  - **Cross-tenant isolation (`HUMMINGBIRD_INTEGRATION=1 go test -v ./isolation/...`):** `6/6` tests passed (`1.825s`): `TestSpiffeSANMismatchContract`, `TestTenantScopedSQLContracts`, `TestGatewayRejectsTenantSANMismatch`, `TestPostgresRLSCrossTenantIsolation`, `TestClickHouseCrossTenantIsolation`, `TestFastAPICrossTenantIsolation`.

## Self-Check: PASSED
