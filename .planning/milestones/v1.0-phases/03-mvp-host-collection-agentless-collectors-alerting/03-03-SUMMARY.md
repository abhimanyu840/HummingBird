---
phase: 03-mvp-host-collection-agentless-collectors-alerting
plan: 03
subsystem: storage, gateway, api, alerting
tags: [clickhouse, postgres, rls, kafka, grpc, mtls, fastapi, ssrf, alerting]
dependency_graph:
  requires:
    - 01-01-SUMMARY.md
    - 01-02-SUMMARY.md
    - 02-01-SUMMARY.md
    - 02-02-SUMMARY.md
    - 02-03-SUMMARY.md
  provides:
    - ClickHouse logs and events MergeTree tables (00002_logs_events.sql)
    - Postgres alerting extensions (webhook_targets RLS, dedup_key, list_active_tenant_ids)
    - Multi-topic gateway KafkaSink + ConfigService/PullConfig over mTLS
    - Multi-topic storage/writer with bounded SIGTERM drain
    - FastAPI /api/v1/logs/query, /api/v1/hosts, /api/v1/alerts/*, /api/v1/incidents
    - SSRF-safe webhook validator and stateless alert evaluator
  affects:
    - storage/
    - gateway/
    - api/
tech_stack:
  added: []
  patterns:
    - "Multi-topic Kafka routing by Protobuf Envelope oneof payload (metrics, logs, events/heartbeat)"
    - "Bounded 10s SIGTERM shutdown context in storage/cmd/writer before committing Kafka offsets"
    - "mTLS SPIFFE SAN authorization + SHA-256 ETag caching in ConfigService/PullConfig"
    - "Postgres RLS via set_config('app.tenant_id', ..., true) + SECURITY DEFINER list_active_tenant_ids()"
    - "DNS-resolving SSRF guard rejecting loopback, link-local, and RFC1918 IPs"
key_files:
  created:
    - storage/clickhouse/migrations/00002_logs_events.sql
    - storage/postgres/migrations/00003_alerting_extensions.sql
    - gateway/internal/config/server.go
    - gateway/internal/config/server_test.go
    - api/app/routers/logs.py
    - api/app/routers/hosts.py
    - api/app/routers/alerts.py
    - api/app/ssrf.py
    - api/app/evaluator.py
    - api/tests/test_alerts.py
  modified:
    - storage/writer/writer.go
    - storage/writer/writer_test.go
    - storage/cmd/writer/main.go
    - gateway/internal/sink/sink.go
    - gateway/internal/sink/sink_test.go
    - gateway/internal/ingest/server_test.go
    - gateway/cmd/gateway/main.go
    - api/app/storage.py
    - api/app/main.py
decisions:
  - "Added structured operator, threshold, window_seconds, and aggregation columns to alert_rules in 00003_alerting_extensions.sql so evaluator uses strict allowlists with zero expression parsing."
  - "Implemented both PATCH /api/v1/incidents/{id} and POST /api/v1/incidents/{id}/acknowledge|resolve to match mfe-incidents frontend and REST conventions."
  - "Kept all Postgres transactions in api/app/routers/alerts.py and api/app/evaluator.py behind set_config('app.tenant_id', ..., true) RLS."
metrics:
  duration: "7m"
  completed_date: "2026-12-05"
status: complete
actuals:
  tokens: 18500
  tasks: 3
  commits: 3
  plan_head_before: c0678166b34ebedb76c72bdcf9488cb155c5ad9f
  plan_head_after: 59567f8a71b35d82fee15cb8a53d176302d7190a
---

# Phase 03 Plan 03: Logs/Events Storage, Multi-Topic Gateway/Writer, Alerting API & Evaluator Summary

Implemented ClickHouse `logs`/`events` storage, multi-topic `gateway/` + `storage/writer/` with graceful SIGTERM drain, `ConfigService/PullConfig` over mTLS, tenant-scoped FastAPI logs/hosts/alerts/incidents endpoints, SSRF-safe webhook validation, and a stateless alert evaluator.

## What Was Built

1. **ClickHouse & Storage Writer (`c98f86b`):**
   - `storage/clickhouse/migrations/00002_logs_events.sql`: `logs` and `events` `MergeTree` tables partitioned by `toYYYYMM(timestamp)`, ordered by `(tenant_id, host_id, timestamp)`, `Delta(8)`+`ZSTD(1)` timestamps, `ZSTD(1)` bodies/summaries, and 30-day TTL.
   - `storage/writer/writer.go` & `storage/cmd/writer/main.go`: `InsertLogs` / `InsertEvents` batch inserters, `WriteEnvelopes` support for `LogBatch`, `EventBatch`, and `Heartbeat`, multi-topic Kafka consumption (`hummingbird.metrics.v1`, `hummingbird.logs.v1`, `hummingbird.events.v1`), and bounded 10s shutdown drain before committing offsets.
   - `gateway/internal/sink/sink.go`, `gateway/internal/config/server.go`, `gateway/cmd/gateway/main.go`: Payload-based topic routing, `kgo.Client.Flush` on `Close()`, and `ConfigService/PullConfig` with `auth.ParseSpiffeSAN` + SHA-256 ETag caching.

2. **Postgres Alerting Extensions & FastAPI Routers (`a37f03e`):**
   - `storage/postgres/migrations/00003_alerting_extensions.sql`: Structured `alert_rules` columns (`operator`, `threshold`, `window_seconds`, `aggregation`), `incidents` deduplication (`dedup_key` + unique partial index `WHERE status = 'open'`), `webhook_targets` with tenant RLS, and `list_active_tenant_ids()` `SECURITY DEFINER` function.
   - `api/app/storage.py`: Parameterized `query_logs` and `query_hosts` methods.
   - `api/app/routers/logs.py`, `hosts.py`, `alerts.py`, `api/app/main.py`: Tenant-enforced `/api/v1/logs/query`, `/api/v1/hosts`, `/api/v1/alerts/rules`, `/api/v1/alerts/webhooks`, `/api/v1/incidents` (`GET`, `PATCH /{id}`, `POST /{id}/acknowledge`, `POST /{id}/resolve`), and CORS methods updated to include `PUT, PATCH, DELETE`.

3. **SSRF Guard & Stateless Alert Evaluator (`59567f8`):**
   - `api/app/ssrf.py`: `validate_webhook_url` parsing scheme (`http`/`https`), resolving DNS (`socket.getaddrinfo`), and rejecting loopback, link-local, RFC1918 private, unspecified, multicast, and reserved IPs unless `allow_private=True`.
   - `api/app/evaluator.py`: `evaluate_once` / `python -m app.evaluator` polling active tenants under `set_config('app.tenant_id', ..., true)` RLS, evaluating structured rules with parameterized ClickHouse queries, deduplicating open incidents, and dispatching SSRF-validated webhooks.
   - `api/tests/test_alerts.py`: 14 unit tests covering logs/hosts tenant isolation, alert rule CRUD/validation, incident transitions, SSRF blocking, and evaluator RLS/dedup/webhook dispatch.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Updated `noopInserter` in `gateway/internal/sink/sink_test.go`**
- **Found during:** Task 1
- **Issue:** Extending `writer.BatchInserter` with `InsertLogs` and `InsertEvents` caused `noopInserter` in `gateway/internal/sink/sink_test.go` to fail compilation.
- **Fix:** Added `InsertLogs` and `InsertEvents` no-op methods to `noopInserter` and added `TestKafkaSinkTopicRouting` in `gateway/internal/sink/sink_test.go`.
- **Commit:** `c98f86b`

## Verification Results

- `cd storage; go vet ./...; go test -short -v ./...`: All unit tests passed (`storage/writer` 4/4, `storage/clickhouse` & `storage/postgres` live-DB tests skipped in `-short` mode without DSN).
- `cd gateway; go vet ./...; go test -v ./...`: All unit tests passed (`auth`, `config`, `ingest`, `sink`).
- `cd api; .venv\Scripts\ruff.exe check .; .venv\Scripts\pytest.exe -v`: `ruff check` passed with 0 errors; `pytest` passed 18/18 (`test_alerts.py` 14 passed, `test_api.py` 4 passed).

## Self-Check: PASSED
