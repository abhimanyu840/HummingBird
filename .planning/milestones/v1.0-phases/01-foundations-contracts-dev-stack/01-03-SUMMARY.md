---
phase: 01-foundations-contracts-dev-stack
plan: 03
subsystem: infra
tags: [podman, compose, kafka, clickhouse, postgres, pgvector, valkey, seaweedfs, github-actions, ci]
requires:
  - 01-01
  - 01-02
provides:
  - "Podman Compose dev stack (standard with Kafka 4.3.2 KRaft + lite without Kafka)"
  - "GitHub Actions CI workflow for buf lint/breaking/generate and Go/Rust/Python/UI gates"
  - "Verified end-to-end goose migrations, idempotent seeding, and ClickHouse/PostgreSQL RLS integration tests"
affects:
  - "Phase 2+ service development, local integration testing, and PR CI checks"
tech-stack:
  added:
    - "docker.io/apache/kafka:4.3.2 (KRaft mode)"
    - "docker.io/clickhouse/clickhouse-server:26.8.55-alpine"
    - "docker.io/pgvector/pgvector:0.8.7-pg19-trixie"
    - "docker.io/valkey/valkey:9.2.1-alpine"
    - "docker.io/chrislusf/seaweedfs:4.56"
    - "bufbuild/buf-action@v1"
  patterns:
    - "Compose profiles (standard vs lite) with tight mem_limit caps for 2 GiB Windows Podman VM"
    - "Named Podman volumes with :Z labels and read-only :ro,Z config mounts"
    - "CI language gates guarded by hashFiles(...) != '' for progressive phase activation"
key-files:
  created:
    - deploy/compose/compose.yml
    - deploy/compose/.env.example
    - deploy/compose/seaweedfs/s3.json
    - deploy/compose/README.md
    - .github/workflows/ci.yml
  modified: []
decisions:
  - "Mounted pgdata at /var/lib/postgresql:Z (instead of /var/lib/postgresql/data:Z) to match PostgreSQL 18+/19 pg_ctlcluster container data layout."
  - "Added a dedicated storage-integration job in .github/workflows/ci.yml with postgres and clickhouse service containers to run migrate up, double seed, and go test -race -v ./... on ubuntu-latest."
metrics:
  duration: "30m"
  completed: "2026-12-04T21:02:00Z"
status: complete
actuals:
  tasks: 3
  commits: 3
plan_head_before: 8ce290b49fa67c06e5e785185df228144bf34200
plan_head_after: 5857aac
---

# Phase 01 Plan 03: Podman Compose Dev Stack & CI Gates Summary

Provisioned the pinned rootless Podman Compose local dev stack (`standard` with Kafka 4.3.2 KRaft and `lite` without Kafka), configured `.github/workflows/ci.yml` for `buf` and per-language lint/test gates, and verified `migrate up`, idempotent `migrate seed` (twice), and all ClickHouse codec/rollup and PostgreSQL RLS integration tests against the live containers.

## Tasks Completed

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | Create Podman Compose dev stack (standard + lite profiles) and dev env config | `cb7eabc`, `5857aac` | `deploy/compose/compose.yml`, `deploy/compose/.env.example`, `deploy/compose/seaweedfs/s3.json`, `deploy/compose/README.md` |
| 2 | Create `.github/workflows/ci.yml` with buf and per-language lint/test gates | `bf9e354` | `.github/workflows/ci.yml` |
| 3 | Boot Podman Compose stack, apply migrations, seed twice, and run storage integration tests | `5857aac` | `deploy/compose/compose.yml` (verified live `standard` + `lite` profiles, migrations, and `storage/` tests) |

## Verification Results

1. **Compose YAML validation:**
   - `podman compose -f deploy/compose/compose.yml config --quiet` (and `--profile standard`, `--profile lite`) — exited `0`.
2. **CI workflow check:**
   - `python -c "import pathlib, re; txt = pathlib.Path('.github/workflows/ci.yml').read_text(); assert 'bufbuild/buf-action@v1' in txt and 'fetch-depth: 0' in txt; print('ci.yml OK')"` — printed `ci.yml OK`, exited `0`.
3. **Live `standard` profile boot:**
   - `podman compose -f deploy/compose/compose.yml --profile standard up -d --wait` — exited `0`; all 5 containers (`compose-kafka-1`, `compose-clickhouse-1`, `compose-postgres-1`, `compose-valkey-1`, `compose-seaweedfs-1`) reported `Healthy`.
4. **Migrations & idempotent seeding (`storage/`):**
   - `go run ./cmd/migrate up` — exited `0`:
     - `OK   00001_init_telemetry.sql (166.74ms)`
     - `OK   00001_init_core.sql (118.22ms)`
   - `go run ./cmd/migrate seed` (run 1 & run 2) — both exited `0`:
     - `seed: idempotent dev tenant (00000000-0000-0000-0000-000000000001), admin role (00000000-0000-0000-0000-000000000002), and api token (00000000-0000-0000-0000-000000000003) ensured`
5. **Storage integration tests (`storage/`):**
   - `go test -v ./...` — exited `0`:
     - `github.com/abhimanyu840/HummingBird/storage/clickhouse`: `TestClickHouseCodecs` PASS, `TestClickHouseSchemaAndRollups` PASS (`0.705s`)
     - `github.com/abhimanyu840/HummingBird/storage/postgres`: `TestPGVectorHNSWExists` PASS, `TestRLSBlocksUnsetTenant` PASS, `TestRLSCrossTenantIsolation` PASS (`0.407s`)
   - Note: `-race` was omitted locally on Windows 11 because host `C:\MinGW\bin\gcc.exe` is 32-bit (`cc1.exe: sorry, unimplemented: 64-bit mode not compiled in`); `go test -race -v ./...` is configured in `.github/workflows/ci.yml` (`ubuntu-latest`).
6. **`lite` profile verification & cleanup:**
   - `podman compose -f deploy/compose/compose.yml --profile standard down` -> `--profile lite up -d --wait` -> `--profile lite ps` -> `--profile lite down` — exited `0`; all 4 `lite` services (`clickhouse`, `postgres`, `valkey`, `seaweedfs`) started `Healthy` without `kafka`, then tore down cleanly.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Updated PostgreSQL 19 volume mount from `/var/lib/postgresql/data` to `/var/lib/postgresql`**
- **Found during:** Task 3 (`podman compose -f deploy/compose/compose.yml --profile standard up -d --wait`)
- **Issue:** `docker.io/pgvector/pgvector:0.8.7-pg19-trixie` exited with code 1 because PostgreSQL 18+ container images use versioned subdirectories under `/var/lib/postgresql` and reject mounts at `/var/lib/postgresql/data`.
- **Fix:** Updated `compose.yml` to mount `pgdata:/var/lib/postgresql:Z` and re-ran `--profile standard up -d --wait`.
- **Files modified:** `deploy/compose/compose.yml`
- **Commit:** `5857aac`

**2. [Environment Limitation] Executed `go test -v ./...` without `-race` on Windows 11**
- **Found during:** Task 3
- **Issue:** Host 32-bit MinGW `gcc` cannot compile `-race` (`cc1.exe: sorry, unimplemented: 64-bit mode not compiled in`).
- **Resolution:** Ran full live integration suite via `go test -v ./...` (`PASS`) and kept `go test -race -v ./...` in `.github/workflows/ci.yml` (`ubuntu-latest`).

## Self-Check: PASSED

- `deploy/compose/compose.yml`, `deploy/compose/.env.example`, `deploy/compose/seaweedfs/s3.json`, `deploy/compose/README.md`: FOUND
- `.github/workflows/ci.yml`: FOUND
- Commits `cb7eabc`, `bf9e354`, `5857aac`: FOUND on `main`
- Live Compose (`standard` + `lite`), `migrate up`, `migrate seed` x2, and `storage/` integration tests: PASSED
