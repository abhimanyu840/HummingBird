---
phase: 28
plan: 01
subsystem: api-logs
tags: [fastapi, clickhouse, pii-masking, rbac, sse, audit]
dependency_graph:
  requires: []
  provides:
    - "GET /api/v1/logs/query (extended summary, histogram, facets, has_any_logs, mask_pii)"
    - "GET /api/v1/logs/stream (SSE live tail with mask_pii)"
    - "GET /api/v1/logs/context (bounded before/after surrounding logs with mask_pii)"
    - "POST /api/v1/logs/reveal (RBAC logs:reveal_pii + fail-closed Postgres audit_logs)"
  affects:
    - "ui/packages/mfe-logs (consumes /query, /stream, /context, /reveal)"
tech_stack:
  added: []
  patterns:
    - "Backward-compatible hasattr(storage, 'query_logs_extended') fallback preserving legacy FakeStorage mocks"
    - "Server-side mask_pii() redaction on log body and attribute values"
    - "Fail-closed PostgresAuditLogger.log() before returning unmasked PII"
key_files:
  created:
    - api/tests/test_logs_u7.py
  modified:
    - api/app/rbac.py
    - api/app/storage.py
    - api/app/routers/logs.py
decisions:
  - "Kept TelemetryStorage.query_logs signature intact and added query_logs_extended, query_logs_since, query_logs_context, and reveal_log_pii on ClickHouseTelemetryStorage with hasattr fallback in router."
  - "Used AuthContext.actor_id when writing logs.pii.reveal audit records in PostgresAuditLogger.log()."
metrics:
  duration: "~5m"
  completed: "2026-12-06"
status: complete
actuals:
  tasks: 3
  commits: 3
---

# Phase 28 Plan 01: Backend Logs API, PII Masking & Audited Reveal Summary

Implemented the tenant-scoped, PII-masked ClickHouse Logs API (`GET /api/v1/logs/query`, `GET /api/v1/logs/stream`, `GET /api/v1/logs/context`, and `[HUMAN REVIEW]` `POST /api/v1/logs/reveal`) while preserving 100% backward compatibility with legacy `FakeStorage` mocks in `api/tests/test_alerts.py` and `api/tests/test_hosts_u5.py`.

## Tasks Completed

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | Extended `GET /api/v1/logs/query` with ClickHouse summary/histogram/facets, `mask_pii()`, and `FakeStorage` fallback | `5d1523a` | `api/app/storage.py`, `api/app/routers/logs.py`, `api/tests/test_logs_u7.py` |
| 2 | `GET /api/v1/logs/stream` (SSE live tail) and `GET /api/v1/logs/context` (surrounding logs) | `5600e66` | `api/app/storage.py`, `api/app/routers/logs.py`, `api/tests/test_logs_u7.py` |
| 3 | `[HUMAN REVIEW]` `logs:reveal_pii` RBAC permission and fail-closed audited `POST /api/v1/logs/reveal` | `15436c8` | `api/app/rbac.py`, `api/app/storage.py`, `api/app/routers/logs.py`, `api/tests/test_logs_u7.py` |

## `[HUMAN REVIEW]` Notes

- **RBAC (`api/app/rbac.py`):** Added `"logs:reveal_pii"` to `_AUDITOR_PERMISSIONS` (and `_ADMIN_PERMISSIONS` via union); excluded from `_VIEWER_PERMISSIONS` and `_OPERATOR_PERMISSIONS`.
- **Fail-Closed Audit (`api/app/routers/logs.py`):** `POST /api/v1/logs/reveal` enforces `require_permission("logs:reveal_pii")`, looks up the target log scoped by `auth.tenant_id` (`404` if absent), writes an immutable `audit_logs` entry (`action="logs.pii.reveal"`, `actor_id=auth.actor_id`, `resource_type="log"`, `metadata={"source": ..., "reason": ...}`), and raises `503 Service Unavailable` without returning unmasked PII if `audit.log(...)` raises.
- **Default PII Masking:** `_mask_log_entry()` applies `ai.llm.pii.mask_pii()` to `body` and all `attributes` values across `/query`, `/stream`, and `/context`.

## Verification Results

- `api\.venv\Scripts\python.exe -m pytest api\tests\test_alerts.py api\tests\test_hosts_u5.py api\tests\test_logs_u7.py -x`: **37 passed** (9 in `test_logs_u7.py`, 17 in `test_alerts.py`, 11 in `test_hosts_u5.py`) in `4.69s`.
- `api\.venv\Scripts\ruff.exe check api\app\rbac.py api\app\storage.py api\app\routers\logs.py api\tests\test_logs_u7.py`: **All checks passed!** (0 errors).

## Deviations from Plan

- Used `auth.actor_id` (the actual field on `AuthContext` in `api/app/auth.py:47`) instead of `auth.user_id` when calling `audit.log(...)`.
- Omitted `Query(...)` on required `timestamp: datetime` in `get_log_context` to satisfy Ruff `B008`.

## Self-Check: PASSED

- Verified `api/app/rbac.py`, `api/app/storage.py`, `api/app/routers/logs.py`, `api/tests/test_logs_u7.py` exist and commits `5d1523a`, `5600e66`, `15436c8` are in `HEAD`.
