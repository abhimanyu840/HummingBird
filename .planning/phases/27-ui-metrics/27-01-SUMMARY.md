---
phase: 27-ui-metrics
plan: 01
subsystem: api-promql
tags: [promql, clickhouse, quantile, parser, compiler, docs, tests]
requires: []
provides:
  - "quantile(q, ...) PromQL aggregation parsing with strict 0 < q < 1 finite validation"
  - "Parameterized ClickHouse quantile(%(q_param)s) SQL compilation for raw and rollup tables"
  - "Updated docs/promql-support.md support matrix"
  - "Unit and endpoint tests for quantile(0.95, ...) in api/tests/test_promql.py"
affects:
  - api/app/promql/parser.py
  - api/app/promql/compiler.py
  - docs/promql-support.md
  - api/tests/test_promql.py
tech-stack:
  added: []
  patterns:
    - "Parameterized ClickHouse quantile(%(q_param)s) aggregation with subquery per-series rollup"
key-files:
  created: []
  modified:
    - api/app/promql/parser.py
    - api/app/promql/compiler.py
    - docs/promql-support.md
    - api/tests/test_promql.py
decisions:
  - "Shared _resolve_aggr_sql helper validates finite 0 < q < 1 and binds q_param across both compile_query_range and compile_query."
  - "Rollup-table quantile queries use the per-series subquery pattern (avgMerge(r.avg_val) then quantile(%(q_param)s)(val)) while raw metrics_samples queries aggregate directly on r.value."
requirements-completed:
  - U6-04
  - U6-08
metrics:
  tasks: 3
  commits: 0
  completed: "2026-12-06"
status: complete
---

# Phase 27 Plan 01: PromQL `quantile(q, ...)` Support Summary

Parameterized `quantile(q, ...)` PromQL parsing, strict `0 < q < 1` validation, ClickHouse SQL compilation across raw and rollup tables, and updated `docs/promql-support.md` for Query Studio.

## Tasks Completed

1. **Task 1: Add `quantile(q, ...)` parsing and ClickHouse SQL compilation end-to-end**
   - `api/app/promql/parser.py`: Extended `_AGGREGATORS` with `"quantile"`, added `quantile: float | None = None` to `AggrExpr`, and updated `_Parser._parse_aggr` to parse `TokenType.NUMBER`, validate `math.isfinite(q_num) and 0.0 < q_num < 1.0`, expect `TokenType.COMMA`, and support `quantile(0.95, metric)`, `quantile by (host_id) (0.95, metric)`, and `quantile(0.95, metric) by (host_id)`.
   - `api/app/promql/compiler.py`: Added `_resolve_aggr_sql` to validate `0 < q < 1` (`math.isfinite`) and bind `params["q_param"] = float(aggr.quantile)`. Compiled raw `metrics_samples` to `quantile(%(q_param)s)(r.value) AS val`, rollup/rate range queries and instant queries to `quantile(%(q_param)s)(val) AS val` over the per-series subquery, and preserved `r.tenant_id = %(tenant_id)s` in all branches.

2. **Task 2: Update `docs/promql-support.md` with `quantile` and accurate support matrix**
   - Documented `quantile(q, ...)` (`0 < q < 1`) and `avg_over_time(...)` under `## Supported`.
   - Documented unsupported functions/operators (`count(...)`, `histogram_quantile(...)`, `increase(...)`, `irate(...)`, `holt_winters(...)`, `predict_linear(...)`, binary arithmetic `+`, `-`, `*`, `/`, `without (...)`, and subqueries `metric[5m:1m]`) under `## Unsupported`.

3. **Task 3: Add unit tests for `quantile(0.95, ...)` parsing, compilation, and validation**
   - `api/tests/test_promql.py`: Added `test_parser_quantile_aggregation`, `test_parser_rejects_invalid_quantile` (6 parametrized invalid cases), `test_compiler_quantile_parameterized_raw_and_rollup`, and `test_query_range_endpoint_quantile_passes_q_param`.

## Verification Results

- `api\.venv\Scripts\ruff.exe check api/app/promql/parser.py api/app/promql/compiler.py api/tests/test_promql.py` -> `All checks passed!` (exit code 0).
- `api\.venv\Scripts\python.exe -m pytest api/tests/test_promql.py -v` -> `36 passed, 2 warnings in 1.80s` (exit code 0; 27 existing + 9 new tests).
- `Select-String -Path docs\promql-support.md -Pattern "quantile" -Quiet` -> `True` (exit code 0).

## Deviations from Plan

None - plan executed as written. No git commits were made per caller instruction.

## Self-Check: PASSED

- `api/app/promql/parser.py` — modified and verified via `ruff` and `pytest`.
- `api/app/promql/compiler.py` — modified and verified via `ruff` and `pytest`.
- `docs/promql-support.md` — modified and verified via `Select-String`.
- `api/tests/test_promql.py` — modified and verified via `ruff` and `pytest`.
- `.planning/phases/27-ui-metrics/27-01-SUMMARY.md` — created on disk.
