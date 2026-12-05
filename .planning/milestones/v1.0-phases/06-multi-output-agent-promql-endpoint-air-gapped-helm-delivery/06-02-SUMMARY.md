---
phase: 06-multi-output-agent-promql-endpoint-air-gapped-helm-delivery
plan: 02
subsystem: api
tags: [promql, clickhouse, rollups, grafana, fastapi, tenant-isolation]
dependency_graph:
  requires:
    - storage/clickhouse/migrations/00001_init_telemetry.sql
    - api/app/auth.py
    - api/app/main.py
  provides:
    - api/app/promql/lexer.py
    - api/app/promql/parser.py
    - api/app/promql/compiler.py
    - api/app/routers/promql.py
  affects:
    - api/app/main.py
tech-stack:
  added: []
  patterns:
    - Pure-Python stdlib PromQL lexer and recursive-descent AST parser
    - Parameterized ClickHouse SQL compiler with rollup table routing (metrics_samples, metrics_1m, metrics_5m, metrics_1h)
    - Mandatory AuthContext tenant_id binding and ReDoS/identifier allowlist guards
key-files:
  created:
    - api/app/promql/__init__.py
    - api/app/promql/lexer.py
    - api/app/promql/parser.py
    - api/app/promql/compiler.py
    - api/app/routers/promql.py
    - api/tests/test_promql.py
  modified:
    - api/app/main.py
decisions:
  - Parsed POST application/x-www-form-urlencoded bodies using Python stdlib urllib.parse.parse_qsl to avoid requiring python-multipart in air-gapped deployments.
  - Preserved unknown backslash escapes (such as \1 or \d) inside PromQL string literals so ReDoS/backreference validation inspects the intended regex pattern.
metrics:
  duration: "~5m"
  completed_date: "2026-12-05"
status: complete
actuals:
  tasks: 3
  commits: 1
  plan_head_before: 5de7290c833d2dff92876026a051e7d11fd90167
  plan_head_after: 3cb63306ef81e61cd7240c27d02e4ddbd02e99ca
---

# Phase 06 Plan 02: Grafana-Compatible PromQL Endpoint Summary

Pure-Python PromQL lexer, recursive-descent AST parser, parameterized ClickHouse rollup SQL compiler, and Prometheus HTTP API v1 FastAPI router (`API-02`, `D-02`).

## What Was Built

- **PromQL Lexer & Parser (`api/app/promql/lexer.py`, `api/app/promql/parser.py`):**
  - Tokenizes and parses metric names (including dotted names like `system.cpu.utilization`), label matchers (`=`, `!=`, `=~`, `!~`), duration literals (`30s`, `5m`, `1h`, `1d`), `rate(...)`, `avg_over_time(...)`, and `sum`/`avg`/`min`/`max` `by (...)` aggregations.
  - Enforces identifier allowlist `^[a-zA-Z_][a-zA-Z0-9_.:-]*$` (`MAX_IDENTIFIER_LENGTH = 256`), rejects `tenant_id` in matchers or `by (...)` clauses, and bounds `=~` / `!~` regexes to `<= 256` chars while rejecting nested/stacked quantifiers and backreferences (`\1`, `(?P=...)`).
- **ClickHouse Rollup Compiler (`api/app/promql/compiler.py`):**
  - Routes `step < 60s` and `rate()` to `metrics_samples`, `60s <= step < 300s` to `metrics_1m`, `300s <= step < 3600s` to `metrics_5m`, and `step >= 3600s` to `metrics_1h` using `avgMerge`/`minMerge`/`maxMerge` and `metrics_series AS m FINAL`.
  - Binds all values and label keys via `%(param)s` parameters (zero SQL interpolation) and injects `tenant_id = %(tenant_id)s` from `AuthContext`.
- **PromQL HTTP API Router (`api/app/routers/promql.py`, `api/app/main.py`):**
  - Mounted `GET`/`POST /api/v1/query`, `GET`/`POST /api/v1/query_range`, `GET`/`POST /api/v1/series`, `GET`/`POST /api/v1/labels`, and `GET /api/v1/label/{name}/values` behind `Depends(get_current_tenant)`.
  - Returns Prometheus HTTP API v1 JSON envelopes (`vector`, `matrix`, metadata arrays) and HTTP 400 `{"status": "error", "errorType": "bad_data", ...}` on syntax/validation errors.

## Verification

- `api\.venv\Scripts\ruff.exe check api connectors ai` — `All checks passed!`
- `$env:PYTHONPATH=".:api"; api\.venv\Scripts\pytest.exe api/tests/test_promql.py -q` — `27 passed`
- `$env:PYTHONPATH=".:api"; api\.venv\Scripts\pytest.exe api/tests connectors/tests ai/tests -q` — `82 passed`

## Deviations from Plan

- **Auto-fixed form parsing without `python-multipart`:** `POST /api/v1/query` with `application/x-www-form-urlencoded` initially failed under `TestClient` because `python-multipart` is not installed in `api\.venv`. Replaced `request.form()` with stdlib `urllib.parse.parse_qsl` over `request.body()` in `api/app/routers/promql.py`.

## Self-Check: PASSED

- All 7 files in `files_modified` exist on disk and are committed in `3cb6330`.
- `ruff check api connectors ai` and `pytest api/tests connectors/tests ai/tests -q` passed after the final edit.
