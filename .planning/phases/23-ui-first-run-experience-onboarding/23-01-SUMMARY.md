---
phase: 23-ui-first-run-experience-onboarding
plan: 01
subsystem: api
tags: [fastapi, ssrf, rbac, connector-probe, pytest]
dependency-graph:
  requires: []
  provides:
    - "POST /api/v1/connections/connectors/test"
    - "ConnectorTestRequest"
    - "probe_connector_endpoint"
  affects:
    - "ui/mfe-admin (Monitor without installing anything wizard)"
tech-stack:
  added: []
  patterns:
    - "DNS-pinned TCP/TLS probe via resolve_and_pin_url + asyncio.open_connection"
    - "Plain-language network error mapping with scrub_url_userinfo"
key-files:
  created: []
  modified:
    - "api/app/routers/connections.py"
    - "api/tests/test_connections.py"
decisions:
  - "Map socket.gaierror (wrapped by resolve_and_pin_url) to status='unreachable' with plain-language DNS guidance while keeping all SSRF/scheme/IP policy rejections as HTTP 422."
  - "Apply scheme default ports for snmp (161), ssh (22), winrm (5985), http (80), and https (443) when base_url omits an explicit port, and enable TLS for https or winrm:5986."
metrics:
  duration: "~2m"
  completed: "2026-12-06"
status: complete
---

# Phase 23 Plan 01: SSRF-Pinned Connector Test Probe Summary

Added `POST /api/v1/connections/connectors/test` with DNS-pinned SSRF protection, `operator`/`admin` RBAC enforcement, `secret_ref` pointer validation, audit logging, and plain-language reachability diagnostics.

## What Was Built

- **Task 1 (`api/app/routers/connections.py`):**
  - Added `ConnectorTestRequest` (`kind`, `base_url` validated via `ensure_no_url_userinfo`, `secret_ref` validated via `validate_secret_ref`, `allow_private`).
  - Added `probe_connector_endpoint` using `resolve_and_pin_url(..., allowed_schemes=("http", "https", "snmp", "ssh", "winrm"))` with scheme default ports (`http`: 80, `https`: 443, `snmp`: 161, `ssh`: 22, `winrm`: 5985), TLS context for `https` and `winrm:5986`, and a 3.0s `asyncio.wait_for(asyncio.open_connection(...), timeout=3.0)` check.
  - Mapped `TimeoutError`, `ssl.SSLError`, `ConnectionRefusedError`, `OSError`, and DNS `socket.gaierror` to `status: "unreachable"` with plain-language `scrub_url_userinfo`-sanitized messages; kept SSRF policy blocks at HTTP 422.
  - Added `@router.post("/connectors/test")` guarded by `require_role("operator", "admin")` and recording `connection.connector.test` audit events without logging `secret_ref` values.
- **Task 2 (`api/tests/test_connections.py`):**
  - Added `test_connector_test_probe_rbac_ssrf_and_results` covering 401/403 RBAC enforcement, 422 inline-secret rejection, 422 SSRF blocking (`169.254.169.254` always blocked, `10.0.0.5` blocked when `allow_private=False`), mocked healthy probe response + audit redaction, and plain-language `unreachable` responses for `TimeoutError`, `ConnectionRefusedError`, `ssl.SSLError`, and `socket.gaierror`.

## Deviations from Plan

- Wrapped one pre-existing >100-char line in `validate_secret_ref` (`api/app/routers/connections.py`) so `ruff check` passes cleanly across the entire modified file.

## Verification

- `api\.venv\Scripts\ruff.exe check api/app/routers/connections.py api/tests/test_connections.py` → `All checks passed!`
- `api\.venv\Scripts\python.exe -m pytest api/tests/test_connections.py -v` → `11 passed, 2 warnings in 7.94s` (zero skipped tests).

## Self-Check: PASSED

- `api/app/routers/connections.py` — FOUND
- `api/tests/test_connections.py` — FOUND
- `.planning/phases/23-ui-first-run-experience-onboarding/23-01-SUMMARY.md` — FOUND
