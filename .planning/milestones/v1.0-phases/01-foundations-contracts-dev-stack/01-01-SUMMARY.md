---
phase: 01-foundations-contracts-dev-stack
plan: 01
subsystem: contracts
tags: [protobuf, grpc, buf, golang, multi-tenancy]
status: complete
requirements:
  - FOUND-01
dependency_graph:
  requires: []
  provides:
    - "hummingbird.ingest.v1 Protobuf/gRPC contracts (IngestService, ConfigService, Envelope)"
    - "Committed Go stubs module github.com/abhimanyu840/HummingBird/proto/gen/go"
  affects:
    - "gateway/ (Phase 2)"
    - "agent/ (Phase 2)"
    - "storage/writer/ (Phase 2)"
tech_stack:
  added:
    - "buf v2 (STANDARD lint, FILE breaking)"
    - "google.golang.org/protobuf v1.36.12"
    - "google.golang.org/grpc v1.85.0"
  patterns:
    - "Versioned Envelope with mandatory tenant_id, host_id, schema_version"
    - "Committed Go stubs in proto/gen/go/ for zero-buf/zero-protoc local Go builds"
key_files:
  created:
    - proto/buf.yaml
    - proto/buf.gen.yaml
    - proto/hummingbird/ingest/v1/ingest.proto
    - proto/hummingbird/ingest/v1/metrics.proto
    - proto/hummingbird/ingest/v1/logs.proto
    - proto/hummingbird/ingest/v1/events.proto
    - proto/gen/go/go.mod
    - proto/gen/go/go.sum
    - proto/gen/go/hummingbird/ingest/v1/ingest.pb.go
    - proto/gen/go/hummingbird/ingest/v1/ingest_grpc.pb.go
    - proto/gen/go/hummingbird/ingest/v1/metrics.pb.go
    - proto/gen/go/hummingbird/ingest/v1/logs.pb.go
    - proto/gen/go/hummingbird/ingest/v1/events.pb.go
    - proto/gen/go/hummingbird/ingest/v1/contract_test.go
decisions:
  - "Excluded RPC_REQUEST_RESPONSE_UNIQUE, RPC_REQUEST_STANDARD_NAME, and RPC_RESPONSE_STANDARD_NAME in proto/buf.yaml so IngestBatch and IngestStream share IngestBatchRequest/IngestBatchResponse per D-03."
  - "Prefixed LogSeverity enum values with LOG_SEVERITY_ (e.g. LOG_SEVERITY_TRACE) to satisfy buf STANDARD ENUM_VALUE_PREFIX lint."
actuals:
  tasks: 2
  commits: 2
plan_head_before: 0284246
plan_head_after: d6f45c9
---

# Phase 01 Plan 01: Protobuf Contracts & Go Stubs Summary

Canonical `hummingbird.ingest.v1` Protobuf/gRPC ingestion and config-pull contracts (`Envelope` with `tenant_id`, `host_id`, `schema_version`; `IngestService`; `ConfigService`) defined with `buf` v2, linted via container-backed `bufbuild/buf`, and compiled into committed Go stubs with contract tests.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Define buf v2 config and canonical hummingbird.ingest.v1 Protobuf contracts | `9bcdce6` | `proto/buf.yaml`, `proto/buf.gen.yaml`, `proto/hummingbird/ingest/v1/{ingest,metrics,logs,events}.proto` |
| 2 | Generate and commit Go Protobuf/gRPC stubs and contract test | `d6f45c9` | `proto/gen/go/go.{mod,sum}`, `proto/gen/go/hummingbird/ingest/v1/*.pb.go`, `proto/gen/go/hummingbird/ingest/v1/contract_test.go` |

## Verification Results

1. **Buf lint (`proto/`):**
   ```powershell
   podman run --rm -v "${PWD}\proto:/workspace:Z" -w /workspace docker.io/bufbuild/buf:latest lint
   ```
   - **Result:** `Command exited with code 0.` (zero lint errors).

2. **Buf generate (`proto/`):**
   ```powershell
   podman run --rm -v "${PWD}\proto:/workspace:Z" -w /workspace docker.io/bufbuild/buf:latest generate
   ```
   - **Result:** `Command exited with code 0.` Generated `events.pb.go`, `ingest.pb.go`, `ingest_grpc.pb.go`, `logs.pb.go`, `metrics.pb.go`.

3. **Go contract tests (`proto/gen/go/`):**
   - `cd proto/gen/go; go test -race -v ./...`
     - **Result:** Failed at `runtime/cgo` on the Windows 11 host (`cc1.exe: sorry, unimplemented: 64-bit mode not compiled in`) because the host `gcc` on `PATH` is 32-bit MinGW.
   - `cd proto/gen/go; go test -v ./...`
     - **Result:** `PASS` (`0.166s`):
       ```
       === RUN   TestEnvelopeContract
       --- PASS: TestEnvelopeContract (0.00s)
       === RUN   TestServiceInterfacesCompile
       --- PASS: TestServiceInterfacesCompile (0.00s)
       PASS
       ok  	github.com/abhimanyu840/HummingBird/proto/gen/go/hummingbird/ingest/v1	0.166s
       ```

## Deviations from Plan

1. **[Rule 1 - Lint Compliance] Added `buf.yaml` RPC naming/reuse exclusions and `LOG_SEVERITY_` enum value prefix**
   - **Found during:** Task 1 (`buf lint`)
   - **Issue:** `STANDARD` lint flagged `IngestStream(stream IngestBatchRequest) returns (IngestBatchResponse)` for reusing `IngestBatchRequest`/`IngestBatchResponse` across multiple RPCs (`RPC_REQUEST_RESPONSE_UNIQUE`, `RPC_REQUEST_STANDARD_NAME`, `RPC_RESPONSE_STANDARD_NAME`).
   - **Fix:** Added `except: [RPC_REQUEST_RESPONSE_UNIQUE, RPC_REQUEST_STANDARD_NAME, RPC_RESPONSE_STANDARD_NAME]` in `proto/buf.yaml` (within `01-CONTEXT.md` agent discretion) and prefixed `LogSeverity` enum values with `LOG_SEVERITY_` in `proto/hummingbird/ingest/v1/logs.proto`.
   - **Commit:** `9bcdce6`

2. **[Environment Limitation] Windows 32-bit `cc1.exe` blocked `-race` locally**
   - **Found during:** Task 2 (`go test -race -v ./...`)
   - **Issue:** Host `cc1.exe` lacks 64-bit mode (`sorry, unimplemented: 64-bit mode not compiled in`), preventing `CGO_ENABLED=1` `-race` builds locally.
   - **Verification:** Ran `go test -v ./...` without `-race` (`PASS`, `0.166s`). Linux CI (`ubuntu-latest` in Plan `01-03`) will execute `go test -race -v ./...`.

## Self-Check: PASSED
- All 14 files in `files_modified` exist on disk.
- Both commits (`9bcdce6`, `d6f45c9`) are ancestors of `HEAD`.
- `buf lint`, `buf generate`, and `go test -v ./...` all exited 0.
