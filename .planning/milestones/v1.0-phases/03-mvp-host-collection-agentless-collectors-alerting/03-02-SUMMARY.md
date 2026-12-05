---
phase: 03-mvp-host-collection-agentless-collectors-alerting
plan: 02
subsystem: collectors
tags: [go, snmp, winrm, ssh, k8s, cloud, vault, ratelimit, sharding]
dependency-graph:
  requires: [proto/gen/go/hummingbird/ingest/v1]
  provides: [collectors-module, vault-credential-provider, fnv1a-shard-ring, agentless-collectors]
  affects: [gateway/internal/ingest]
tech-stack:
  added:
    - github.com/gosnmp/gosnmp v1.47.0
    - github.com/hashicorp/vault/api v1.23.0
    - golang.org/x/time v0.16.0
    - github.com/masterzen/winrm v0.0.0-20261203182748-da935e8e1142
    - golang.org/x/crypto v0.60.0
  patterns:
    - CredentialProvider interface with strict tenants/<tenant_id>/<secret_ref> path validation and String() redaction
    - FNV-1a 64-bit deterministic target sharding by (tenant_id, site_id, target_id)
    - Per-target token-bucket rate limiting and bounded exponential backoff
key-files:
  created:
    - collectors/go.mod
    - collectors/go.sum
    - collectors/cmd/collectors/main.go
    - collectors/internal/vault/provider.go
    - collectors/internal/vault/provider_test.go
    - collectors/internal/ratelimit/limiter.go
    - collectors/internal/ratelimit/limiter_test.go
    - collectors/internal/shard/ring.go
    - collectors/internal/shard/ring_test.go
    - collectors/internal/snmp/collector.go
    - collectors/internal/snmp/collector_test.go
    - collectors/internal/winrm/collector.go
    - collectors/internal/winrm/collector_test.go
    - collectors/internal/ssh/collector.go
    - collectors/internal/ssh/collector_test.go
    - collectors/internal/k8s/collector.go
    - collectors/internal/k8s/collector_test.go
    - collectors/internal/cloud/collector.go
    - collectors/internal/cloud/collector_test.go
  modified: []
decisions:
  - "Used Go stdlib net/http + crypto/tls for K8s /api/v1/nodes and /api/v1/pods polling instead of k8s.io/client-go to avoid dependency bloat"
  - "Enforced fail-closed SSH host-key verification requiring known_host_key unless AllowInsecureHostKey is explicitly enabled"
metrics:
  duration: 5m
  completed_date: "2026-12-05"
  tasks: 3
  commits: 3
status: complete
requirements: [COLL-02]
actuals:
  tasks: 3
  commits: 3
---

# Phase 3 Plan 02: Go Agentless Collectors Summary

Go 1.26 `collectors/` module implementing SNMP v2c/v3, WinRM/WMI, SSH, Kubernetes, and Cloud API collectors backed by Vault KV v2 per-tenant credentials, token-bucket rate limiting, and FNV-1a target sharding.

## Tasks Completed

| Task | Name | Commit | Key Files |
|------|------|--------|-----------|
| 1 | Tracer slice: `go.mod`, `vault`, `ratelimit`, `shard`, `snmp` | `7eacad1` | `collectors/go.mod`, `collectors/internal/vault/provider.go`, `collectors/internal/shard/ring.go`, `collectors/internal/ratelimit/limiter.go`, `collectors/internal/snmp/collector.go` |
| 2 | WinRM/WMI and SSH agentless collectors | `8a9a2ba` | `collectors/internal/winrm/collector.go`, `collectors/internal/ssh/collector.go` |
| 3 | Kubernetes & Cloud collectors and sharded `cmd/collectors` runner | `a1d627f` | `collectors/internal/k8s/collector.go`, `collectors/internal/cloud/collector.go`, `collectors/cmd/collectors/main.go` |

## Verification

- `cd collectors; go vet ./...`: passed (exit code 0).
- `cd collectors; go test -v ./...`: passed across all 8 internal test packages (`cloud`, `k8s`, `ratelimit`, `shard`, `snmp`, `ssh`, `vault`, `winrm`). Note: `go test -race` was not run on Windows 11 due to 32-bit MinGW `cc1.exe` constraint.
- `cd collectors; go build ./cmd/collectors`: passed (exit code 0).

## Deviations from Plan

None - plan executed as written.

## Known Stubs

- `collectors/internal/cloud/collector.go` includes credential-validating default `awsAdapter`, `azureAdapter`, and `gcpAdapter` implementations behind the `CloudAdapter` interface for MVP; live cloud SDK API calls can be plugged into these adapters without changing `Collector` or `Envelope` mapping.

## Self-Check: PASSED

- All 19 files in `files_modified` exist on disk and are committed across `7eacad1`, `8a9a2ba`, and `a1d627f`.
