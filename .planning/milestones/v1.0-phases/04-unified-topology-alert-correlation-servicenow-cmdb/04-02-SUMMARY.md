---
phase: 04-unified-topology-alert-correlation-servicenow-cmdb
plan: 02
subsystem: ingestion-gateway
tags: [go, otlp, prometheus, snappy, protowire, mtls, bearer-auth, pgx]
requires:
  - phase: 01-vertical-slice
    provides: gateway mTLS ingest/config server and sink.Sink abstraction
  - phase: 01-vertical-slice
    provides: Postgres resolve_api_token($1) SHA-256 token lookup function (migration 00002)
provides:
  - DualAuthenticator supporting mTLS SPIFFE SAN and SHA-256 Bearer token verification with bounded 10,000-entry / 60s TTL cache
  - OTLP gRPC (:4317) and OTLP HTTP (:4318 /v1/metrics, /v1/logs) normalization to ingestv1.Envelope
  - Prometheus remote-write (POST /api/v1/write) Snappy block decompression and protowire WriteRequest decoder
  - Gateway main wiring for mTLS gRPC (:9443), OTLP gRPC (:4317), and OTLP HTTP + Prometheus remote-write (:4318)
affects: [gateway, ingestion, prometheus-remote-write, otlp]
tech-stack:
  added:
    - go.opentelemetry.io/proto/otlp@v1.11.1
    - github.com/golang/snappy@v1.0.0
    - github.com/jackc/pgx/v5@v5.13.0
  patterns:
    - DualAuthenticator enforcing verified mTLS SPIFFE SAN or SHA-256 Bearer token while ignoring X-Tenant-ID and untrusted tenant.id attributes
    - Bounded http.MaxBytesReader (64 MiB OTLP, 32 MiB compressed / 64 MiB decompressed Prometheus) and raw block snappy.Decode
    - Hand-rolled protowire WriteRequest decoder avoiding heavy Prometheus/Gogo protobuf dependencies
key-files:
  created:
    - gateway/internal/auth/bearer.go
    - gateway/internal/auth/bearer_test.go
    - gateway/internal/otlp/server.go
    - gateway/internal/otlp/server_test.go
    - gateway/internal/promwrite/handler.go
    - gateway/internal/promwrite/handler_test.go
  modified:
    - gateway/go.mod
    - gateway/go.sum
    - gateway/cmd/gateway/main.go
decisions:
  - Used google.golang.org/protobuf/encoding/protowire for Prometheus WriteRequest decoding instead of importing prometheus/prometheus/prompb, avoiding Gogo protobuf dependency conflicts.
  - Configured optional OTLP TLS (HUMMINGBIRD_OTLP_TLS_ENABLED=true) with tls.VerifyClientCertIfGiven so both mTLS SPIFFE SAN clients and TLS + Bearer token clients can connect.
metrics:
  tasks: 3
  commits: 3
  completed: 2026-12-05
status: complete
actuals:
  tasks: 3
  commits: 3
---

# Phase 04 Plan 02: OTLP gRPC/HTTP + Prometheus Remote-Write + Dual Auth Summary

Extended `gateway/` with OTLP gRPC (`:4317`), OTLP HTTP (`:4318`), Prometheus remote-write (`POST /api/v1/write`), and `DualAuthenticator` (mTLS SPIFFE SAN or SHA-256 Bearer token via Postgres `resolve_api_token`).

## Tasks Completed

1. **Task 1 (`618bb79`) — Dual-auth and OTLP HTTP/gRPC tracer:** Implemented `DualAuthenticator` (`gateway/internal/auth/bearer.go`) with `PostgresTokenVerifier` (`resolve_api_token($1)`) and bounded 60s TTL / 10,000-entry LRU cache, plus OTLP gRPC `MetricsService`/`LogsService` and HTTP `/v1/metrics`, `/v1/logs` handlers (`gateway/internal/otlp/server.go`).
2. **Task 2 (`5c20752`) — Prometheus remote-write handler:** Added `github.com/golang/snappy@v1.0.0` to `gateway/go.mod` and implemented `promwrite.Handler` (`gateway/internal/promwrite/handler.go`) for `POST /api/v1/write` with `DualAuthenticator`, 32 MiB `MaxBytesReader`, 64 MiB Snappy decompressed cap, and `protowire` `WriteRequest` decoding into `ingestv1.Envelope_Metrics`.
3. **Task 3 (`a978c87`) — Gateway main wiring:** Updated `gateway/cmd/gateway/main.go` to run the mTLS gRPC server (`:9443`), OTLP gRPC server (`:4317`, optional TLS via `HUMMINGBIRD_OTLP_TLS_ENABLED`), and combined HTTP server (`:4318` serving `/v1/metrics`, `/v1/logs`, `/api/v1/write`, and `/healthz`) backed by `PostgresTokenVerifier` (`HUMMINGBIRD_PG_APP_DSN`) with coordinated graceful shutdown.

## Verification

- `cd gateway; go vet ./...` — exited 0.
- `cd gateway; go test -v ./internal/auth/... ./internal/otlp/... ./internal/promwrite/... ./internal/ingest/... ./internal/sink/...` — all tests passed (`internal/auth`, `internal/otlp`, `internal/promwrite`, `internal/ingest`, `internal/sink`).
- `cd gateway; go build ./cmd/gateway` — exited 0.

## Deviations from Plan

- **Added missing `github.com/golang/snappy@v1.0.0` dependency during Task 2:** Task 1 commit `618bb79` had not yet added `github.com/golang/snappy` to `gateway/go.mod`; ran `go get github.com/golang/snappy@v1.0.0; go mod tidy` before committing Task 2 (`5c20752`).

## Self-Check: PASSED

- `gateway/internal/auth/bearer.go`, `gateway/internal/otlp/server.go`, `gateway/internal/promwrite/handler.go`, `gateway/cmd/gateway/main.go` present and committed.
- Commits `618bb79`, `5c20752`, and `a978c87` verified in git log.
