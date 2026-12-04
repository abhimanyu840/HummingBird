---
phase: "01"
slug: "foundations-contracts-dev-stack"
status: draft
nyquist_compliant: true
wave_0_complete: false
created: "2026-12-05"
---

# Phase 1 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Go `testing` (`go test -race`) + `podman compose` healthchecks + `buf` CLI (in CI/container) |
| **Config file** | `proto/buf.yaml`, `storage/go.mod`, `proto/gen/go/go.mod`, `.github/workflows/ci.yml` (created in Phase 1) |
| **Quick run command** | `cd storage; go test -race ./...` |
| **Full suite command** | `podman compose -f deploy/compose/compose.yml up -d --wait; cd storage; go run ./cmd/migrate up; go run ./cmd/migrate seed; go test -race ./...` |
| **Estimated runtime** | ~30 seconds (Go tests + migrations after containers are up) |

---

## Sampling Rate

- **After every task commit:** `cd storage; go vet ./...; go test -race ./...` (or `cd proto/gen/go; go build ./...`)
- **After every plan wave:** Full Compose `up -d --wait` + `migrate up` + `migrate seed` (twice for idempotency) + `go test -race ./...`
- **Before `/gsd-verify-work`:** Full suite must be green
- **Max feedback latency:** 30 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---|---|---|---|---|---|---|---|---|---|
| 01-01-01 | 01 | 1 | FOUND-01 | — | Versioned `tenant_id` / `host_id` / `schema_version` envelope | compile / lint | `cd proto/gen/go; go build ./...` | ❌ W0 | ⬜ pending |
| 01-02-01 | 02 | 1 | FOUND-02 | — | ClickHouse codecs (`Gorilla`+`ZSTD` / `Delta`+`ZSTD`) & MVs (`1m`/`5m`/`1h`) | integration | `cd storage; go test -race ./clickhouse/...` | ❌ W0 | ⬜ pending |
| 01-02-02 | 02 | 1 | FOUND-03 | T-01-01 | `FORCE ROW LEVEL SECURITY` blocks cross-tenant reads/writes for `hummingbird_app` and fails closed when unset | integration | `cd storage; go test -race ./postgres/...` | ❌ W0 | ⬜ pending |
| 01-03-01 | 03 | 2 | FOUND-04 | T-01-02 | Compose `standard` & `lite` healthy + idempotent `seed` succeeds twice | smoke / integration | `podman compose -f deploy/compose/compose.yml --profile standard up -d --wait; cd storage; go run ./cmd/migrate seed; go run ./cmd/migrate seed` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `proto/gen/go/go.mod` — Go module for committed Protobuf stubs (`FOUND-01`)
- [ ] `storage/go.mod` — Go module for `goose/v3` migration runner and integration tests (`FOUND-02`, `FOUND-03`)
- [ ] `storage/postgres/rls_test.go` — Cross-tenant RLS isolation test (`FOUND-03`)
- [ ] `storage/clickhouse/schema_test.go` — ClickHouse `metrics_samples` + `1m`/`5m`/`1h` MV rollup smoke test (`FOUND-02`)

---

## Manual-Only Verifications

All phase behaviors have automated verification (CI runs `buf lint` / `buf breaking` when `buf` is absent on the local Windows host).

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 30s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
