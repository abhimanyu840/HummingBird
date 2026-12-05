---
phase: 03-mvp-host-collection-agentless-collectors-alerting
verified: 2026-12-05T12:35:00Z
status: passed
score: 5/5 must-haves verified
covered_files:
  - .github/workflows/ci.yml
  - .planning/phases/03-mvp-host-collection-agentless-collectors-alerting/03-01-PLAN.md
  - .planning/phases/03-mvp-host-collection-agentless-collectors-alerting/03-01-SUMMARY.md
  - .planning/phases/03-mvp-host-collection-agentless-collectors-alerting/03-02-PLAN.md
  - .planning/phases/03-mvp-host-collection-agentless-collectors-alerting/03-02-SUMMARY.md
  - .planning/phases/03-mvp-host-collection-agentless-collectors-alerting/03-03-PLAN.md
  - .planning/phases/03-mvp-host-collection-agentless-collectors-alerting/03-03-SUMMARY.md
  - .planning/phases/03-mvp-host-collection-agentless-collectors-alerting/03-04-PLAN.md
  - .planning/phases/03-mvp-host-collection-agentless-collectors-alerting/03-04-SUMMARY.md
  - .planning/phases/03-mvp-host-collection-agentless-collectors-alerting/03-05-PLAN.md
  - .planning/phases/03-mvp-host-collection-agentless-collectors-alerting/03-05-SUMMARY.md
  - agent/Cargo.toml
  - agent/crates/agent-buffer/src/lib.rs
  - agent/crates/agent-core/src/checks.rs
  - agent/crates/agent-core/src/main.rs
  - agent/crates/agent-core/src/updater.rs
  - agent/crates/agent-logs/src/lib.rs
  - agent/crates/agent-metrics/src/lib.rs
  - agent/crates/agent-transport/src/lib.rs
  - api/app/evaluator.py
  - api/app/main.py
  - api/app/routers/alerts.py
  - api/app/routers/hosts.py
  - api/app/routers/logs.py
  - api/app/ssrf.py
  - api/app/storage.py
  - collectors/cmd/collectors/main.go
  - collectors/go.mod
  - collectors/internal/cloud/collector.go
  - collectors/internal/k8s/collector.go
  - collectors/internal/ratelimit/limiter.go
  - collectors/internal/shard/ring.go
  - collectors/internal/snmp/collector.go
  - collectors/internal/ssh/collector.go
  - collectors/internal/vault/provider.go
  - collectors/internal/winrm/collector.go
  - gateway/cmd/gateway/main.go
  - gateway/internal/config/server.go
  - gateway/internal/sink/sink.go
  - scripts/verify-phase3-scale.ps1
  - storage/clickhouse/migrations/00002_logs_events.sql
  - storage/cmd/writer/main.go
  - storage/postgres/migrations/00003_alerting_extensions.sql
  - storage/writer/writer.go
  - tests/go.mod
  - tests/isolation/isolation_test.go
  - tests/load/main.go
  - ui/package.json
  - ui/packages/shell/src/router/AppRouter.tsx
covered_digest: "v4:sha256:d172ef98b2753969267735e975c7f142082384f0d4c0aef0587abbee83bd8fc1"
behavior_unverified: 0
overrides_applied: 0
---

# Phase 3: MVP Host Collection, Agentless Collectors & Alerting Verification Report

**Phase Goal:** Expand the vertical slice into a deployable MVP with full Rust host collection, Go agentless protocol collectors, logs/events storage, rule-based alerting, and a 1,000-host load gate.
**Verified:** 2026-12-05T12:35:00Z
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### User Flow Coverage (MVP Mode) & Observable Truths

| # | Truth / Success Criterion | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Rust agent supports process/service monitoring, log tailing with SQLite offset persistence, remote config pull, signed self-update with rollback, and external/WASM checks | ✓ VERIFIED | `agent/crates/agent-metrics/src/lib.rs`, `agent/crates/agent-logs/src/lib.rs`, `agent/crates/agent-buffer/src/lib.rs` (`log_offsets`), `agent/crates/agent-transport/src/lib.rs` (`ConfigClient::pull_config`), `agent/crates/agent-core/src/updater.rs` (`ring::signature::ED25519` + rollback), `agent/crates/agent-core/src/checks.rs` (`wasmi` fuel-limited + timeout-bounded external checks), wired in `agent/crates/agent-core/src/main.rs`. `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test --workspace` (14/14), and `cargo test -p agent-core --features wasm-checks` (6/6) all pass; `agent-core.exe` release binary is `2,674,688` bytes (`2.55 MB` <= `7.00 MB`). |
| 2 | Go agentless collectors (`snmp`, `wmi`, `ssh`, `k8s`, `cloud`) collect metrics using Vault-backed per-tenant credentials with rate-limiting and sharding | ✓ VERIFIED | `collectors/internal/{snmp,winrm,ssh,k8s,cloud}/collector.go`, `collectors/internal/vault/provider.go` (strict `tenants/<tenant_id>/<secret_ref>`), `collectors/internal/ratelimit/limiter.go`, `collectors/internal/shard/ring.go` (FNV-1a), wired in `collectors/cmd/collectors/main.go`. `go vet ./...` and `go test ./...` pass across all 8 internal packages. |
| 3 | Stateless alert evaluator evaluates rules over ClickHouse/streams, persists incidents in Postgres, and fires webhook/ITSM notifications | ✓ VERIFIED | `storage/clickhouse/migrations/00002_logs_events.sql`, `storage/postgres/migrations/00003_alerting_extensions.sql` (`alert_rules` structured columns, `incidents` `idx_incidents_open_dedup`, `webhook_targets` RLS, `list_active_tenant_ids()`), `api/app/routers/{logs,hosts,alerts}.py`, `api/app/ssrf.py`, `api/app/evaluator.py`. `ruff check .` (0 errors) and `pytest -v` (18/18 passed) pass. |
| 4 | `ui/` displays host inventory, log explorer, alert rule builder, and incident list views | ✓ VERIFIED | `ui/packages/shell/src/router/AppRouter.tsx` lazy-loads `@hummingbird/mfe-metrics`, `@hummingbird/mfe-hosts`, `@hummingbird/mfe-logs`, `@hummingbird/mfe-alerts`, and `@hummingbird/mfe-incidents` with `@hummingbird/design-system` StyleX tokens/themes. `npm run lint`, `npm test` (3/3 in `AppShell.test.tsx`), and `npm run build` pass; `03-04-SUMMARY.md` records live browser verification (`0` console errors, all 5 routes + Dark/Light theme persistence). |
| 5 | 1,000-host simulated load test sustains >= 50k metrics/sec with zero dropped batches on graceful restart and 100% cross-tenant isolation tests passing | ✓ VERIFIED | `tests/load/main.go`, `tests/load/load_test.go`, `tests/isolation/isolation_test.go`, `scripts/verify-phase3-scale.ps1`, `storage/cmd/writer/main.go` (retry + `maxBatchRecords=50`), `.github/workflows/ci.yml` (`-race` jobs for `collectors/` and `tests/`). `go vet ./...` and `go test -short ./...` pass in `tests/`, `storage/`, and `gateway/`; `03-05-SUMMARY.md` records live Podman Compose verification sustaining `91,737.41 metrics/sec` (`>= 50,000`), `200,000 == 200,000` zero-drop mid-stream restart, and `6/6` cross-tenant isolation tests passing. |

**Score:** 5/5 truths verified (0 present, behavior-unverified)

### Required Artifacts

| Artifact | Expected | Status | Details |
| --- | --- | --- | --- |
| `agent/crates/agent-core/src/main.rs` | Integrated Rust agent (`COLL-01`) | ✓ VERIFIED | Wires `SysinfoSource`, `BoundedSqliteBuffer`, `LogTailer`, `ConfigClient::pull_config`, `updater::cleanup_old_binary` |
| `collectors/cmd/collectors/main.go` | Sharded Go agentless collector runner (`COLL-02`) | ✓ VERIFIED | Wires `vault`, `ratelimit`, `shard`, `snmp`, `winrm`, `ssh`, `k8s`, `cloud` to mTLS `IngestServiceClient` |
| `storage/clickhouse/migrations/00002_logs_events.sql` | ClickHouse `logs` & `events` tables | ✓ VERIFIED | `MergeTree()`, `Delta(8)`+`ZSTD(1)` timestamps, `ZSTD(1)` bodies, 30-day TTL |
| `storage/postgres/migrations/00003_alerting_extensions.sql` | Postgres alerting & webhook RLS schema | ✓ VERIFIED | `alert_rules`, `incidents` `idx_incidents_open_dedup`, `webhook_targets` RLS, `list_active_tenant_ids()` |
| `api/app/evaluator.py` & `api/app/ssrf.py` | Stateless alert evaluator & SSRF guard | ✓ VERIFIED | Parameterized ClickHouse rule evaluation, `set_config('app.tenant_id', ..., true)` RLS, DNS-resolving SSRF guard |
| `ui/packages/shell/src/router/AppRouter.tsx` | 5 lazy-loaded MFE routes (`UI-02`) | ✓ VERIFIED | Lazy loads `mfe-metrics`, `mfe-hosts`, `mfe-logs`, `mfe-alerts`, `mfe-incidents` |
| `tests/load/main.go` & `tests/isolation/isolation_test.go` | 1,000-host load & isolation suite (`SCALE-01`) | ✓ VERIFIED | 1,000-host mTLS gRPC load generator + 6-test cross-tenant isolation suite |
| `.github/workflows/ci.yml` | CI `-race` jobs for `collectors/` & `tests/` | ✓ VERIFIED | Caches `collectors/go.sum` & `tests/go.sum`; runs `go vet` + `go test -race` |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| --- | --- | --- | --- |
| Rust agent fmt, clippy, workspace & WASM tests | `cd agent; cargo fmt --check; cargo clippy --all-targets -- -D warnings; cargo test --workspace; cargo test -p agent-core --features wasm-checks` | 14/14 workspace + 6/6 wasm-checks passed, 0 warnings | ✓ PASS |
| Rust agent release binary size | `Get-Item agent\target\release\agent-core.exe` | `2,674,688` bytes (`2.55 MB` <= `7.00 MB`) | ✓ PASS |
| Go collectors vet & unit tests | `cd collectors; go vet ./...; go test ./...` | 8/8 internal packages passed | ✓ PASS |
| Go storage, gateway, tests vet & unit tests | `cd storage; go vet ./...; go test -short ./...; cd ..\gateway; go vet ./...; go test ./...; cd ..\tests; go vet ./...; go test -short ./...` | All unit tests passed (`storage/writer`, `gateway/*`, `tests/load`, `tests/isolation`) | ✓ PASS |
| FastAPI ruff & pytest | `cd api; .venv\Scripts\ruff.exe check .; .venv\Scripts\pytest.exe -v` | `ruff` 0 errors; `pytest` 18/18 passed | ✓ PASS |
| UI lint, Vitest & Vite build | `cd ui; npm run lint; npm test; npm run build` | `tsc --noEmit` 0 errors; Vitest 3/3 passed; `vite build` succeeded (`1.33s`) | ✓ PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
| --- | --- | --- | --- | --- |
| COLL-01 | 03-01 | Rust agent processes/services, SQLite log tailing, config pull, signed self-update, external/WASM checks | ✓ SATISFIED | `agent/` workspace tests (14+6) & `2.55 MB` release binary |
| COLL-02 | 03-02 | Go agentless collectors (`snmp`, `winrm`, `ssh`, `k8s`, `cloud`) with Vault, rate-limiting, sharding | ✓ SATISFIED | `collectors/` 8/8 internal test packages & `cmd/collectors` build |
| ALERT-01 | 03-03 | ClickHouse `logs`/`events`, alert rule CRUD, stateless evaluator, Postgres incidents & webhooks | ✓ SATISFIED | `storage/`, `gateway/`, `api/` migrations, routers, evaluator & 18/18 `pytest` |
| UI-02 | 03-04 | `ui/` host inventory, log explorer, alert rule builder, incident list | ✓ SATISFIED | `ui/packages/*` 5 MFEs + `design-system` + `shell` (`lint`, `test` 3/3, `build`) |
| SCALE-01 | 03-05 | 1,000-host >= 50k metrics/sec, zero-drop restart, 100% cross-tenant isolation | ✓ SATISFIED | `tests/` unit checks + `03-05-SUMMARY.md` live gate (`91,737.41 metrics/sec`, `200k==200k`, `6/6` isolation) |

### Anti-Patterns Found

- `0` unresolved `TBD`/`FIXME`/`XXX` debt markers found across Phase 3 Rust, Go, and Python source files.
- Informational: `collectors/internal/cloud/collector.go:37-68` implements credential-validating MVP `awsAdapter`, `azureAdapter`, and `gcpAdapter` behind `CloudAdapter` (documented in `03-02-SUMMARY.md`, no blocker).

---

_Verified: 2026-12-05T12:35:00Z_
_Verifier: the agent (gsd-verifier)_
