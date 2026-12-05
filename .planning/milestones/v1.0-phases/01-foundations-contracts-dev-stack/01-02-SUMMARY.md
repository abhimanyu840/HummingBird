---
phase: 01-foundations-contracts-dev-stack
plan: 02
subsystem: database
tags: [goose, clickhouse, postgres, pgvector, rls, gorilla, delta, go]
requires: []
provides:
  - "Unified pressly/goose/v3 migration CLI and idempotent dev seed (storage/cmd/migrate)"
  - "ClickHouse 26.8 LTS telemetry schema with Gorilla/Delta codecs and 1m/5m/1h rollups"
  - "PostgreSQL 19 + pgvector 0.8.7 multi-tenant schema with FORCE ROW LEVEL SECURITY and BYPASSRLS role separation"
affects:
  - "01-03-PLAN (live Compose migration execution and integration tests)"
  - "Phase 2+ storage/writer and api services"
tech-stack:
  added:
    - "github.com/pressly/goose/v3 v3.30.2"
    - "github.com/ClickHouse/clickhouse-go/v2 v2.52.0"
    - "github.com/jackc/pgx/v5 v5.13.0"
    - "github.com/google/uuid v1.6.0"
  patterns:
    - "Embedded SQL migrations via storage/embed.go + goose.SetBaseFS/SetDialect"
    - "Transaction-scoped PostgreSQL RLS via set_config('app.tenant_id', $1, true) under NOBYPASSRLS role"
    - "ClickHouse AggregatingMergeTree cascading 1m->5m->1h Materialized Views"
key-files:
  created:
    - storage/go.mod
    - storage/go.sum
    - storage/embed.go
    - storage/cmd/migrate/main.go
    - storage/clickhouse/migrations/00001_init_telemetry.sql
    - storage/clickhouse/schema_test.go
    - storage/postgres/migrations/00001_init_core.sql
    - storage/postgres/rls_test.go
  modified: []
decisions:
  - "Used storage/embed.go with //go:embed all:clickhouse/migrations and all:postgres/migrations so package-level embed.FS works cleanly without relative parent paths."
  - "Used goose.SetDialect(\"clickhouse\") / goose.SetDialect(\"postgres\") with retry/backoff ping loop in storage/cmd/migrate/main.go."
  - "Separated hummingbird_migrator (BYPASSRLS) and hummingbird_app (NOBYPASSRLS, NOSUPERUSER) in 00001_init_core.sql with fail-closed nullif(current_setting('app.tenant_id', true), '')::uuid RLS policies."
metrics:
  duration: "6m"
  completed: "2026-12-04T20:31:00Z"
status: complete
actuals:
  tokens: 9660
  tasks: 3
  commits: 3
plan_head_before: 028424656344c0e655f0da0b6db8da907b06b6ba
plan_head_after: 8ce290b
---

# Phase 01 Plan 02: Storage Migrations & Multi-Tenant Schemas Summary

Unified `pressly/goose/v3` migration/seed CLI, ClickHouse `26.8 LTS` Gorilla/Delta telemetry DDL with cascading `1m`/`5m`/`1h` `AggregatingMergeTree` rollups, and PostgreSQL `19` + `pgvector 0.8.7` 11-table schema with `FORCE ROW LEVEL SECURITY` and `hummingbird_migrator`/`hummingbird_app` role separation.

## Tasks Completed

| Task | Name | Commit | Key Files |
|---|---|---|---|
| 1 | Create `storage/go.mod` and `goose/v3` migration + idempotent seed CLI | `6514dfd` | `storage/go.mod`, `storage/go.sum`, `storage/embed.go`, `storage/cmd/migrate/main.go` |
| 2 | Author ClickHouse telemetry migration (codecs + 1m/5m/1h rollups) and schema test | `00c2e9d` | `storage/clickhouse/migrations/00001_init_telemetry.sql`, `storage/clickhouse/schema_test.go` |
| 3 | Author PostgreSQL 19 + pgvector RLS migration and cross-tenant isolation test | `8ce290b` | `storage/postgres/migrations/00001_init_core.sql`, `storage/postgres/rls_test.go` |

## Verification Results

Executed in `storage/` after all edits:
- `go vet ./...` — exited `0` (zero warnings)
- `go build -o $env:TEMP\hb-migrate.exe ./cmd/migrate` — exited `0`
- `go test -c ./clickhouse/... -o $env:TEMP\ch_test.exe` — exited `0`
- `go test -c ./postgres/... -o $env:TEMP\pg_test.exe` — exited `0`
- `go test -short ./...` — exited `0` (`clickhouse` and `postgres` integration tests skipped cleanly in `-short` mode without live DBs; live container execution runs in Plan `01-03`)
- `go test -short -race ./...` — failed on local Windows 11 host due to 32-bit `cc1.exe` on `PATH` (`cc1.exe: sorry, unimplemented: 64-bit mode not compiled in`); `-race` is verified in Linux CI in Plan `01-03`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Added `storage/embed.go` with `all:` embed prefix for Task 1 compilation**
- **Found during:** Task 1 (`go build ./cmd/migrate`)
- **Issue:** Go `//go:embed` ignores dotfiles (`.gitkeep`) by default, failing `go build` before Tasks 2 and 3 created `.sql` files.
- **Fix:** Added `storage/embed.go` using `//go:embed all:clickhouse/migrations` and `//go:embed all:postgres/migrations` (which `goose/v3` filters to `.sql` files).
- **Files modified:** `storage/embed.go`, `storage/clickhouse/migrations/.gitkeep`, `storage/postgres/migrations/.gitkeep`
- **Commit:** `6514dfd`

## Self-Check: PASSED

- `storage/go.mod`, `storage/go.sum`, `storage/embed.go`, `storage/cmd/migrate/main.go`: FOUND
- `storage/clickhouse/migrations/00001_init_telemetry.sql`, `storage/clickhouse/schema_test.go`: FOUND
- `storage/postgres/migrations/00001_init_core.sql`, `storage/postgres/rls_test.go`: FOUND
- Commits `6514dfd`, `00c2e9d`, `8ce290b`: FOUND on `main`
