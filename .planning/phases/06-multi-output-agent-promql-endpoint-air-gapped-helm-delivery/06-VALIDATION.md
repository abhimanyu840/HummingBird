---
phase: "06"
slug: "multi-output-agent-promql-endpoint-air-gapped-helm-delivery"
status: draft
nyquist_compliant: true
wave_0_complete: false
created: "2026-12-05"
---

# Phase 6 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Rust (`agent/`)** | `cargo test --workspace` + `cargo clippy` + `scripts/check-agent-footprint.ps1` |
| **Python (`api/`)** | `api\.venv\Scripts\pytest.exe` (`PYTHONPATH=.:api`) + `api\.venv\Scripts\ruff.exe check` |
| **Helm (`deploy/helm/`)** | `podman run --rm -v "${PWD}/deploy/helm:/charts:Z" alpine/helm lint` & `template` |
| **Go / Delivery (`tests/load/`, `deploy/airgap/`)** | `cd tests; go test ./load/...` + `deploy/airgap/build-bundle.ps1 -DryRun` + `scripts/verify-phase6-delivery.ps1` |

---

## Sampling Rate

- **After every task commit:** Module-specific `cargo test`, `pytest`, `go test`, or `alpine/helm lint`
- **After every plan wave:** Full `cargo test` + `pytest` + `go test` + `ruff check` + `alpine/helm template`
- **Before `/gsd-verify-work`:** Footprint gate (`<= 7 MB` / `<= 10 MB`), Helm lint/template across `standard`/`lite`/`openshift`, air-gap dry-run, PromQL live check, and short Compose soak burst green
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists? | Status |
|---|---|---|---|---|---|---|---|---|---|
| 06-01-01 | 01 | 1 | EDGE-01 | T-06-01 | `dest_id` SQLite isolation, `OutputSink` fan-out, feature-flag builds, `<= 7 MB` / `<= 10 MB` gate | unit + footprint | `cd agent; cargo test --workspace; cd ..; powershell -NoProfile -ExecutionPolicy Bypass -File scripts/check-agent-footprint.ps1` | ✅ / ❌ W0 | ⬜ pending |
| 06-02-01 | 02 | 1 | API-02 | T-06-02 | PromQL AST parser, ClickHouse rollup routing, `metrics_series FINAL`, `tenant_id` binding, ReDoS-safe regex | unit | `api\.venv\Scripts\pytest.exe api/tests/test_promql.py -q` | ❌ W0 | ⬜ pending |
| 06-03-01 | 03 | 1 | DELIV-01 | T-06-03 | Helm `lint` & `template` for `standard`, `lite`, `openshift` (`readOnlyRootFilesystem`, non-root) | lint/template | `podman run --rm -v "${PWD}\deploy\helm:/charts:Z" docker.io/alpine/helm:latest lint /charts/hummingbird` | ❌ W0 | ⬜ pending |
| 06-04-01 | 04 | 2 | DELIV-02 | T-06-04 | Air-gap bundle dry-run + SBOM + `tests/load/` soak latency/drop-rate + CI + live Phase 6 verify | unit + integration | `cd tests; go test ./load/...; cd ..; powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-phase6-delivery.ps1` | ✅ / ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `api/tests/test_promql.py` — covers `API-02` parser, SQL compiler, rollup selection, and tenant isolation
- [ ] `deploy/helm/hummingbird/` — chart files for `DELIV-01`
- [ ] `deploy/airgap/` — bundle scripts & manifests for `DELIV-02`

---

## Manual-Only Verifications

24-hour 500k metrics/sec soak test on target cluster hardware (local Windows 11 2 GiB Podman runs short burst verification using the exact same `--duration` / `--target-rps` soak harness).

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 60s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
