---
phase: "03"
slug: "mvp-host-collection-agentless-collectors-alerting"
status: draft
nyquist_compliant: true
wave_0_complete: false
created: "2026-12-05"
---

# Phase 3 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Rust (`agent/`)** | `cargo test --workspace` + `cargo clippy --all-targets -- -D warnings` + `cargo fmt --check` |
| **Go (`storage/`, `gateway/`, `collectors/`, `tests/`)** | `go test ./...` + `go vet ./...` (`-race` in Linux CI) |
| **Python (`api/`)** | `pytest -v` + `ruff check .` |
| **Frontend (`ui/`)** | `npm run lint` + `npm test` (`vitest run`) + `npm run build` |
| **Load & Isolation Gate** | `tests/load/` (`>= 50k metrics/sec`, graceful restart zero-drop) + `tests/isolation/` (100% cross-tenant isolation) |

---

## Sampling Rate

- **After every task commit:** Module-local `cargo test`, `go test ./...`, `pytest`, or `npm test`
- **After every plan wave:** Full lint + test suite across `agent/`, `gateway/`, `collectors/`, `storage/`, `api/`, `ui/`
- **Before `/gsd-verify-work`:** All unit/integration suites green + live Podman Compose `SCALE-01` load & graceful restart gate + `agent-core` footprint gate (`<= 7 MB` / `<= 10 MB`)
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists? | Status |
|---|---|---|---|---|---|---|---|---|---|
| 03-01-01 | 01 | 1 | COLL-01 | T-03-01 | Ed25519 signature verification (`ring`) before self-update, bounded SQLite log offsets, `<= 7 MB` / `<= 10 MB` gate | unit + footprint | `cd agent; cargo test --workspace; powershell -NoProfile -ExecutionPolicy Bypass -File ../scripts/check-agent-footprint.ps1` | ✅ / ❌ W0 | ⬜ pending |
| 03-02-01 | 02 | 1 | COLL-02 | T-03-02 | Vault KVv2 `CredentialProvider` never logs/emits secrets; rate-limiter + FNV-1a sharding | unit | `cd collectors; go test -v ./...` | ❌ W0 | ⬜ pending |
| 03-03-01 | 03 | 1 | ALERT-01 | T-03-03 | ClickHouse `logs`/`events`, Postgres RLS `alert_rules`/`incidents`, SSRF-blocked webhook targets | unit + integration | `cd storage; go test -short ./...; cd ../api; pytest -v` | ✅ / ❌ W0 | ⬜ pending |
| 03-04-01 | 04 | 1 | UI-02 | T-03-06 | npm workspaces MFEs (`design-system`, `shell`, `mfe-metrics/hosts/logs/alerts/incidents`), StyleX Dark/Light, RTK `combineSlices`, Skeletons, XSS-safe logs | unit + build + browser | `cd ui; npm run lint; npm test; npm run build` | ✅ / ✅ | ⬜ pending |
| 03-05-01 | 05 | 2 | SCALE-01 | T-03-04 | >= 50k metrics/sec load test, zero dropped batches on graceful restart, 100% cross-tenant isolation | load + integration | `cd tests; go test -v ./isolation/...; go run ./load` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `collectors/go.mod` — new Go module for agentless collectors
- [ ] `storage/clickhouse/migrations/00002_logs_events.sql` — `logs` and `events` ClickHouse tables
- [ ] `tests/load/` & `tests/isolation/` — Phase 3 load & cross-tenant isolation test suites

---

## Manual-Only Verifications

All phase behaviors have automated unit, integration, footprint, or load verification.

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 60s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
