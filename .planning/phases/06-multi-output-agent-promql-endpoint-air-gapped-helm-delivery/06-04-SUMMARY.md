---
phase: 06-multi-output-agent-promql-endpoint-air-gapped-helm-delivery
plan: 04
subsystem: infra
tags: [airgap, sbom, cyclonedx, sha256, load-test, soak, helm, ci, powershell]
dependency_graph:
  requires:
    - 06-01
    - 06-02
    - 06-03
  provides:
    - deploy/airgap/build-bundle.ps1
    - deploy/airgap/build-bundle.sh
    - deploy/airgap/install-airgap.sh
    - deploy/airgap/generate-sbom.py
    - deploy/airgap/manifest.yaml
    - deploy/airgap/gguf-models.yaml
    - deploy/airgap/backup-restore.md
    - tests/load/soak-mode
    - scripts/verify-phase6-delivery.ps1
  affects:
    - .github/workflows/ci.yml
    - tests/load/main.go
    - tests/load/load_test.go
tech-stack:
  added:
    - CycloneDX 1.5 JSON SBOM generator (Python 3.11 stdlib tomllib/json)
  patterns:
    - SHA-256 checksums.sha256 verification gate before OCI load and Helm install
    - Bounded 10,000-sample reservoir for p50/p95/p99 latency in 24h 500k/sec soak mode
key-files:
  created:
    - deploy/airgap/build-bundle.ps1
    - deploy/airgap/build-bundle.sh
    - deploy/airgap/install-airgap.sh
    - deploy/airgap/manifest.yaml
    - deploy/airgap/gguf-models.yaml
    - deploy/airgap/backup-restore.md
    - deploy/airgap/generate-sbom.py
    - scripts/verify-phase6-delivery.ps1
  modified:
    - tests/load/main.go
    - tests/load/load_test.go
    - .github/workflows/ci.yml
decisions:
  - Aliased math/rand/v2 as randv2 in tests/load/main.go to coexist with crypto/rand for Algorithm R latency reservoir sampling.
  - Staged dry-run air-gap bundles under ai-workspace/scratch/airgap-bundle by default so local verification never pollutes tracked directories.
  - Consolidated Helm lint and template checks in scripts/verify-phase6-delivery.ps1 into a single alpine/helm container invocation after a single podman machine start fallback for Windows WSL2 socket stability.
metrics:
  duration: ~6m
  completed_date: "2026-12-06"
  status: complete
actuals:
  tokens: 18500
  tasks: 3
  commits: 3
  plan_head_before: 3f1c64a7e0e85a7a57f8eb637791e18334f5130c
  plan_head_after: 369070883dea48ee4543f5f99c6bf3d43060d0d1
---

# Phase 6 Plan 04: Air-Gap Bundle, 500k/sec Soak Harness & Delivery Verification Summary

Delivered the offline air-gap bundle builder (`deploy/airgap/`), CycloneDX 1.5 SBOM + SHA-256 supply-chain verification, `--duration` / `--target-rps 500000` soak mode with `p50`/`p95`/`p99` latency and drop-rate SLOs in `tests/load/`, multi-feature Rust + Helm/air-gap CI gates in `.github/workflows/ci.yml`, and `scripts/verify-phase6-delivery.ps1`.

## Tasks Completed

| Task | Name | Commit | Key Files |
|------|------|--------|-----------|
| 1 | Tracer slice — Air-gap bundle builder (`build-bundle.ps1/sh`), CycloneDX SBOM generator, and `install-airgap.sh` | `fe47355` | `deploy/airgap/{build-bundle.ps1,build-bundle.sh,install-airgap.sh,manifest.yaml,gguf-models.yaml,backup-restore.md,generate-sbom.py}` |
| 2 | Soak test mode (`--duration`, `--target-rps 500000`, `p50/p95/p99` latency & drop-rate) in `tests/load/` | `1336dd6` | `tests/load/main.go`, `tests/load/load_test.go` |
| 3 | CI workflow updates (`.github/workflows/ci.yml`) and Phase 6 E2E delivery verification (`scripts/verify-phase6-delivery.ps1`) | `3690708` | `.github/workflows/ci.yml`, `scripts/verify-phase6-delivery.ps1` |

## Verification Results

- `powershell -NoProfile -ExecutionPolicy Bypass -File deploy/airgap/build-bundle.ps1 -DryRun`: PASS (`443` CycloneDX 1.5 SBOM components, `20` artifacts checksummed in `checksums.sha256`).
- `cd tests; go vet ./load/...; go test -v ./load/...; cd ..`: PASS (`6/6` tests passed: `TestBuildHostIdentities`, `TestBuildMetricBatchEnvelope`, `TestComputeMetricsRate`, `TestComputeLatencyPercentiles`, `TestComputeDropRate`, `TestCheckSoakSLO`).
- `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-phase6-delivery.ps1`: PASS (exit 0):
  - `[1/5]` `scripts/check-agent-footprint.ps1`: PASS (`2.7 MB <= 7.00 MB`, `WorkingSet64 7.63 MB <= 10.00 MB`).
  - `[2/5]` `api\.venv\Scripts\pytest.exe api/tests/test_promql.py -q`: `27 passed`.
  - `[3/5]` `docker.io/alpine/helm:latest` `lint` + `template` across `standard`, `values-lite.yaml`, `values-openshift.yaml` (after `podman machine start`): PASS (`0 chart(s) failed`).
  - `[4/5]` `deploy/airgap/build-bundle.ps1 -DryRun` + `tests/load` `go vet` / `go test`: PASS.
  - `[5/5]` Live Compose soak burst (`127.0.0.1:9443`): skipped locally (`Gateway 127.0.0.1:9443 not listening (or certs absent)`).
- **Requires CI / target cluster:** Full non-dry-run `podman save` + `pip download` + `cargo vendor` bundle build, `24h` `--target-rps 500000` soak run against a live gateway/Kafka/ClickHouse cluster, and `.github/workflows/ci.yml` (`go test -race`, `cargo test --all-features`, `azure/setup-helm@v4`).

## Deviations from Plan

- **Auto-fixed Podman WSL2 socket handling in `scripts/verify-phase6-delivery.ps1`:** `podman ps` initially failed with `connectex: No connection could be made` (`podman-machine-default` stopped). Added a single `podman machine start` fallback and consolidated the 6 `helm lint`/`template` commands into one `alpine/helm` container run.

## Self-Check: PASSED

- All 11 created/modified files exist on disk and are committed in `fe47355`, `1336dd6`, and `3690708`.
- `build-bundle.ps1 -DryRun`, `go vet ./load/...`, `go test -v ./load/...`, and `scripts/verify-phase6-delivery.ps1` all exited 0 after final edits.
