---
phase: "04"
slug: "unified-topology-alert-correlation-servicenow-cmdb"
status: draft
nyquist_compliant: true
wave_0_complete: false
created: "2026-12-05"
---

# Phase 4 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Go (`gateway/`, `storage/`)** | `go test ./...` + `go vet ./...` (`-race` in Linux CI) |
| **Python (`api/`, `connectors/`, `ai/`)** | `api\.venv\Scripts\pytest.exe` + `api\.venv\Scripts\ruff.exe check` |
| **Frontend (`ui/`)** | `npm run lint` (`tsc --noEmit`), `npm test` (`vitest run`), `npm run build` (`vite build`) |
| **E2E Verification** | `scripts/verify-phase4-topology.ps1` against live Podman Compose + mock ServiceNow server |

---

## Sampling Rate

- **After every task commit:** Run the targeted module suite (`go test`, `pytest`, or `npm test`)
- **After every plan wave:** Full `go vet ./...; go test ./...`, `ruff check`, `pytest`, `npm run lint; npm test; npm run build`
- **Before `/gsd-verify-work`:** All unit/integration suites green + live E2E verification (mock ServiceNow sync, OTLP/Prom ingest, 100 -> <= 5 storm collapse, `/browser` topology + CMDB diff inspection)
- **Max feedback latency:** 45 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists? | Status |
|---|---|---|---|---|---|---|---|---|---|
| 04-01-01 | 01 | 1 | TOPO-01, CONN-01 | T-04-01 | Canonical OTel entity/relationship normalization, ServiceNow watermark + SSRF-safe URL validation | unit + mock | `api\.venv\Scripts\pytest.exe connectors/tests/ -v` | ❌ W0 | ⬜ pending |
| 04-02-01 | 02 | 1 | INGEST-04 | T-04-02 | OTLP gRPC/HTTP + Prom Snappy remote-write + dual-auth (`mTLS` SPIFFE SAN or SHA-256 `Bearer`) | unit | `cd gateway; go vet ./...; go test -v ./internal/auth/... ./internal/otlp/... ./internal/promwrite/...` | ❌ W0 | ⬜ pending |
| 04-03-01 | 03 | 1 | AI-01 | T-04-03 | `00004_topology_correlation.sql` RLS, 5m + 2-hop correlation collapsing 100 alerts -> <= 5 incidents | unit + RLS | `api\.venv\Scripts\pytest.exe ai/tests/ api/tests/ -v` | ❌ W0 | ⬜ pending |
| 04-04-01 | 04 | 1 | UI-03 | T-04-04 | `mfe-topology` Cytoscape 3.35.0 canvas, XSS-safe labels, Dark/Light theme, CMDB Diff tab | unit + build | `cd ui; npm run lint; npm test; npm run build` | ❌ W0 | ⬜ pending |
| 04-05-01 | 05 | 2 | TOPO-01..UI-03 | T-04-01..04 | Live Compose E2E: mock ServiceNow merge, OTLP/Prom ingest, 100 -> <= 5 collapse, RLS checks | integration | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-phase4-topology.ps1` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `connectors/pyproject.toml` + `connectors/tests/`
- [ ] `ai/pyproject.toml` + `ai/tests/`
- [ ] `storage/postgres/migrations/00004_topology_correlation.sql` + RLS test cases in `storage/postgres/rls_test.go`

---

## Manual-Only Verifications

Visual verification of Cytoscape.js topology graph + CMDB Accuracy Diff tab in Dark/Light modes via `/browser` subagent.

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 45s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
