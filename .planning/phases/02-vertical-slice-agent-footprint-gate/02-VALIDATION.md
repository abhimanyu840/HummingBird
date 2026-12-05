---
phase: "02"
slug: "vertical-slice-agent-footprint-gate"
status: draft
nyquist_compliant: true
wave_0_complete: false
created: "2026-12-05"
---

# Phase 2 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Rust (`agent/`)** | `cargo test` + `cargo clippy --all-targets -- -D warnings` + `cargo fmt --check` |
| **Go (`gateway/`, `storage/`)** | `go test ./...` + `go vet ./...` (`-race` in Linux CI; Windows lacks 64-bit MinGW `gcc`) |
| **Python (`api/`)** | `pytest` + `ruff check .` |
| **Frontend (`ui/`)** | `npm run build` (`tsc && vite build`) + `vitest` |
| **E2E / Footprint Gate** | PowerShell / Go / Python verification script against running Podman Compose stack |

---

## Sampling Rate

- **After every task commit:** Module-local `cargo test` / `go test ./...` / `pytest` / `npm run build`
- **After every plan wave:** Full module checks + Podman Compose vertical slice smoke test
- **Before `/gsd-verify-work`:** Live end-to-end metric flow (`agent` -> `gateway` -> `storage/writer` -> ClickHouse -> `api` -> `ui`) + `agent` binary `<= 7 MB` and idle RSS `<= 10 MB`
- **Max feedback latency:** 45 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---|---|---|---|---|---|---|---|---|---|
| 02-01-01 | 01 | 1 | INGEST-01 | T-02-01 | Bounded SQLite WAL eviction, mTLS `rustls`/`tonic` (`tls-ring`), `<= 7 MB` binary & `<= 10 MB` RSS | unit + footprint | `cd agent; cargo test; cargo build --release` | ❌ W0 | ⬜ pending |
| 02-02-01 | 02 | 1 | INGEST-02 | T-02-02 | mTLS SAN `spiffe://` extraction & `Envelope.tenant_id` mismatch -> `PERMISSION_DENIED` | unit | `cd gateway; go test ./...` | ❌ W0 | ⬜ pending |
| 02-02-02 | 02 | 1 | INGEST-03 | — | `PrepareBatch` insert into `metrics_series` + `metrics_samples` | unit + integration | `cd storage; go test ./...` | ❌ W0 | ⬜ pending |
| 02-03-01 | 03 | 2 | API-01 | T-02-03 | SHA-256 Bearer `resolve_api_token`, `401` on invalid/spoofed, `/api/v1/metrics/query` + `/stream` SSE | unit + integration | `cd api; pytest` | ❌ W0 | ⬜ pending |
| 02-04-01 | 04 | 2 | UI-01 | — | TypeScript compile, Vite build, ECharts 6.1.0 + `@microsoft/fetch-event-source` SSE | build + unit | `cd ui; npm run build; npm test` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `agent/` Cargo workspace & unit tests
- [ ] `gateway/` Go module & unit tests
- [ ] `storage/writer/` Go package & unit tests
- [ ] `api/` `pyproject.toml`, `pytest` suite
- [ ] `ui/` `package.json`, `vitest` / `vite build` config

---

## Manual-Only Verifications

Visual rendering of live ECharts line chart in `ui/` against running `api/` + `agent/` (if not automated via headless browser).

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 45s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
