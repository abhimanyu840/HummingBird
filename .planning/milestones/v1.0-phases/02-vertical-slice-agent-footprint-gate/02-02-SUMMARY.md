---
phase: 02-vertical-slice-agent-footprint-gate
plan: 02
subsystem: ingestion-gateway-writer
tags: [go, mtls, spiffe, grpc, kafka, franz-go, clickhouse, pki]
requires:
  - phase: 01-foundations-contracts-dev-stack
    provides: proto/gen/go stubs, storage/go.mod, ClickHouse metrics_series & metrics_samples tables
provides:
  - Dev PKI CLI (gateway/cmd/pki) generating CA, gateway, and SPIFFE SAN agent certs
  - Go mTLS gRPC ingestion gateway (gateway/) with SPIFFE SAN tenant verification
  - Shared Sink abstraction (KafkaSink via franz-go and LiteSink via BatchWriter)
  - Go ClickHouse BatchWriter (storage/writer/) and Kafka consumer worker (storage/cmd/writer/)
affects: [02-04-e2e-integration, agent-transport]
tech-stack:
  added: [github.com/twmb/franz-go v1.22.4]
  patterns:
    - "SPIFFE SAN URI tenant binding: spiffe://hummingbird/tenant/<uuid>/host/<host_id>"
    - "Shared Sink interface switching QUEUE_BACKEND=kafka vs QUEUE_BACKEND=none"
    - "Deterministic UUIDv5 series_id with bounded 100k-entry seenSeries cache"
key-files:
  created:
    - gateway/go.mod
    - gateway/go.sum
    - gateway/cmd/pki/main.go
    - gateway/cmd/gateway/main.go
    - gateway/internal/auth/mtls.go
    - gateway/internal/auth/mtls_test.go
    - gateway/internal/ingest/server.go
    - gateway/internal/ingest/server_test.go
    - gateway/internal/sink/sink.go
    - gateway/internal/sink/sink_test.go
    - storage/writer/writer.go
    - storage/writer/writer_test.go
    - storage/cmd/writer/main.go
  modified:
    - .gitignore
    - storage/go.mod
    - storage/go.sum
decisions:
  - "Enforced both tenant_id and host_id matching against verified mTLS SPIFFE SAN URI in AuthorizeEnvelope"
  - "Bounded BatchWriter.seenSeries to 100,000 entries and IngestBatch to 10,000 samples per request"
metrics:
  duration: 10m
  completed_date: 2026-12-05
status: complete
actuals:
  tasks: 3
  commits: 9
  plan_head_before: 71a3406258a091482c4243521e869b2885bea6a1
  plan_head_after: 604661cfaf86181de32902aa06ecda1868dfa8dc
---

# Phase 2 Plan 02: Dev PKI CLI, Go Gateway, and ClickHouse BatchWriter Summary

mTLS-authenticated Go ingestion gateway (`gateway/`), dev SPIFFE PKI CLI (`gateway/cmd/pki`), and ClickHouse `PrepareBatch` writer (`storage/writer/`, `storage/cmd/writer/`) supporting both `kafka` (`franz-go`) and `none` (`LiteSink`) modes.

## Tasks Completed

| Task | Name | Commit | Key Files |
|------|------|--------|-----------|
| 1 | Dev PKI CLI & gateway mTLS SPIFFE SAN verifier | `3d54ab1` | `.gitignore`, `gateway/go.mod`, `gateway/cmd/pki/main.go`, `gateway/internal/auth/mtls.go`, `gateway/internal/auth/mtls_test.go` |
| 2 | ClickHouse BatchWriter & Kafka consumer worker | `6418da3` | `storage/go.mod`, `storage/go.sum`, `storage/writer/writer.go`, `storage/writer/writer_test.go`, `storage/cmd/writer/main.go` |
| 3 | Gateway Sink abstraction, IngestService server, & entrypoint | `604661c` | `gateway/go.mod`, `gateway/go.sum`, `gateway/internal/sink/sink.go`, `gateway/internal/sink/sink_test.go`, `gateway/internal/ingest/server.go`, `gateway/internal/ingest/server_test.go`, `gateway/cmd/gateway/main.go` |

## Verification Results

- `cd storage; go vet ./writer/... ./cmd/writer/...; go test -short -count=1 -v ./writer/...` — **PASSED** (3/3 tests in `storage/writer`: `TestComputeSeriesIDDeterministic`, `TestBatchWriterWriteEnvelopesDeduplicatesSeries`, `TestBatchWriterInvalidTenantUUID`).
- `cd storage; go build ./cmd/writer` — **PASSED**.
- `cd gateway; go vet ./...; go test -count=1 -v ./...` — **PASSED** (all tests in `gateway/internal/auth`, `gateway/internal/ingest`, `gateway/internal/sink`).
- `cd gateway; go build ./cmd/gateway; go build ./cmd/pki` — **PASSED** (note: `go build` requires separate invocations for two `main` packages on Windows).
- `go test -race` was skipped on Windows 11 due to 32-bit MinGW `cc1.exe` (as instructed; `-race` runs in Linux CI).

## Deviations from Plan

None — plan executed as specified.

## Known Stubs

None.

## Self-Check: PASSED

- All 16 files in `files_modified` exist on disk and are tracked in git commits `3d54ab1`, `6418da3`, `604661c`.
- All unit tests and `go vet` / `go build` checks passed after final edits.
