---
phase: 29
plan: 01
subsystem: api-alerting
tags: [postgres, rls, fastapi, clickhouse, ssrf, audit, evaluator, u8]
requires:
  - storage/postgres/migrations/00001_init_core.sql
  - storage/postgres/migrations/00003_alerting_extensions.sql
  - storage/postgres/migrations/00010_host_maintenance_and_metadata.sql
provides:
  - storage/postgres/migrations/00011_alert_rules_u8.sql
  - U8 notification channels, 7-day preview, firing alerts, and silences APIs
  - Target-scoped, silence-aware, error-surfacing alert evaluator
affects:
  - ui/packages/mfe-alerts
tech-stack:
  added: []
  patterns:
    - Goose migration with FORCE ROW LEVEL SECURITY and hummingbird_app grants
    - SSRF validation on channel create and test-send (TOCTOU protection)
    - PostgresAuditLogger integration with safe unit-test override fallback
key-files:
  created:
    - storage/postgres/migrations/00011_alert_rules_u8.sql
  modified:
    - api/app/routers/alerts.py
    - api/app/evaluator.py
    - api/tests/test_alerts.py
decisions:
  - "Preserved /api/v1/alerts/webhooks backward compatibility while adding /api/v1/alerts/channels and /channels/{id}/test backed by webhook_targets."
  - "Computed critical-rule missing-channel warning in AlertRule.warnings without rejecting POST /api/v1/alerts/rules so existing tests stay green."
  - "Added _safe_audit_log() so PostgresAuditLogger logs all mutations in production and in AuditLogger-overridden tests without failing when only get_alert_store is mocked."
  - "Kept evaluator.py backward-compatible with legacy 8-tuple alert_rules and 1-tuple webhook_targets cursor mocks in existing tests."
metrics:
  tasks: 2
  commits: 2
  completed_date: 2026-12-06
status: complete
---

# Phase 29 Plan 01: U8 Alert Rules Backend Foundation Summary

Implemented Postgres migration `00011_alert_rules_u8.sql`, expanded `api/app/routers/alerts.py` with notification channels, 7-day ClickHouse backtest preview, firing alerts, silences, and `PostgresAuditLogger` auditing, upgraded `api/app/evaluator.py` for target scope, silences, channel routing, and evaluation error surfacing, and expanded `api/tests/test_alerts.py` to 28 passing tests.

## Tasks Completed

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | Add migration `00011_alert_rules_u8.sql` and U8 models/endpoints in `alerts.py` `[HUMAN REVIEW]` | `7a12729` | `storage/postgres/migrations/00011_alert_rules_u8.sql`, `api/app/routers/alerts.py` |
| 2 | Upgrade `evaluator.py` for target scope, `alert_silences`, `channel_ids`, and error recording + U8 tests | `80c85c6` | `api/app/evaluator.py`, `api/tests/test_alerts.py` |

## `[HUMAN REVIEW]` Security & Governance Tags

- **SSRF (`api/app/routers/alerts.py`, `api/app/evaluator.py`):** `validate_webhook_url(..., allow_private=_allow_private_webhooks())` enforced on `/api/v1/alerts/channels` create, `/api/v1/alerts/channels/{channel_id}/test` at test-send time (TOCTOU/DNS-rebinding protection), `/api/v1/alerts/webhooks` create, and `evaluator.py` outbound dispatch.
- **`secret_ref` (`api/app/routers/alerts.py`):** `NotificationChannelCreate` and `WebhookCreate` enforce `validate_secret_ref` from `api/app/routers/connections.py` so raw API keys/tokens/JWTs are rejected and never stored or returned.
- **RBAC & RLS (`storage/postgres/migrations/00011_alert_rules_u8.sql`, `api/app/routers/alerts.py`):** Channel CRUD & test-send gated on `webhooks:write` (admin); rule & silence mutations gated on `alerts:write` (operator/admin); `alert_silences` enforces `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, `tenant_isolation` policy on `app.tenant_id`, and `GRANT SELECT, INSERT, UPDATE, DELETE TO hummingbird_app`.
- **`PostgresAuditLogger` (`api/app/routers/alerts.py`):** Wired `get_audit_logger` into rule create/update/delete, channel/webhook create/delete/test, silence create/cancel, and incident acknowledge/resolve/update.

## Verification Outputs

Ran in Windows PowerShell:

```text
> api\.venv\Scripts\python.exe -m pytest api/tests/test_alerts.py -q
............................                                             [100%]
...
28 passed, 4 warnings in 4.11s

> api\.venv\Scripts\ruff.exe check api/app/routers/alerts.py api/app/evaluator.py api/tests/test_alerts.py
All checks passed!
```

All 17 existing tests in `api/tests/test_alerts.py` were preserved and passed alongside 11 new parameterized/unit test cases (28 total).

## Deviations from Plan

None - plan executed as written.

## Self-Check: PASSED

- `storage/postgres/migrations/00011_alert_rules_u8.sql`: FOUND
- `api/app/routers/alerts.py`: FOUND
- `api/app/evaluator.py`: FOUND
- `api/tests/test_alerts.py`: FOUND
- Commit `7a12729`: FOUND
- Commit `80c85c6`: FOUND
