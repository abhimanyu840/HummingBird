---
phase: 05-self-hosted-ai-dynatrace-manageengine-connectors-enterprise
plan: 03
subsystem: api-security
tags: [oidc, saml, rbac, audit-logs, rca, entity-resolution, fastapi]
dependency-graph:
  requires:
    - "00005_rca_resolution_enterprise.sql (audit_logs immutability trigger, sso_providers, rca_results)"
    - "ai/rca & ai/llm (lazy-imported in rca router)"
    - "connectors/resolution, connectors/dynatrace, connectors/manageengine (lazy-imported in resolution/enterprise routers)"
  provides:
    - "OIDC RS256/ES256 JWT/JWKS + SAML 2.0 XML-DSig + SHA-256 Bearer auth in api/app/auth.py"
    - "Route-level RBAC (viewer, operator, admin, auditor) in api/app/rbac.py"
    - "Tenant-scoped append_audit_log in api/app/audit.py"
    - "RCA, Resolution, and Enterprise REST routers mounted in api/app/main.py"
  affects:
    - "api/app/main.py"
    - "ui/packages/mfe-incidents & mfe-admin (consumers of /api/v1/incidents/{id}/rca, /api/v1/resolution/*, /api/v1/audit-logs, /api/v1/sso/providers)"
tech-stack:
  added:
    - "PyJWT[crypto]==2.15.1"
    - "defusedxml==0.7.1"
    - "cryptography==51.0.1"
  patterns:
    - "Unified AuthContext across OIDC JWT, SAML 2.0 X.509 XML-DSig, and SHA-256 api_tokens"
    - "Default-deny require_role / require_permission FastAPI dependencies"
    - "Windows ProactorEventLoop asyncio.to_thread Postgres RLS wrapper"
key-files:
  created:
    - api/app/rbac.py
    - api/app/audit.py
    - api/app/routers/rca.py
    - api/app/routers/resolution.py
    - api/app/routers/enterprise.py
    - api/tests/test_enterprise_security.py
  modified:
    - api/requirements.txt
    - api/app/config.py
    - api/app/auth.py
    - api/app/main.py
decisions:
  - "Use PyJWT[crypto]==2.15.1 and defusedxml==0.7.1 + cryptography==51.0.1 with stdlib ET.canonicalize for Windows-safe SAML 2.0 XML-DSig verification (zero native libxml2/xmlsec1)."
  - "Default AuthContext.role to 'admin' for legacy SHA-256 api_tokens without a role_id row while resolving roles.name when role_id is set."
  - "Lazy-import ai.* and connectors.* inside route/store handlers so api/ tests remain decoupled and fast."
metrics:
  duration: "~5 minutes"
  completed: "2026-12-05"
status: complete
commits: 3
plan_head_before: ce3b6c4
plan_head_after: 4a79f6b84c1737bb91c37a31d76fce553c4fbfae
actuals:
  tasks: 4
  commits: 3
---

# Phase 05 Plan 03: Enterprise OIDC/SAML SSO, RBAC, Audit Logs & Routers Summary

Unified OIDC RS256/ES256 JWT/JWKS, SAML 2.0 X.509 XML-DSig (`defusedxml` + `cryptography`), and SHA-256 Bearer API token authentication with route-level RBAC (`viewer`, `operator`, `admin`, `auditor`), tenant-scoped `audit_logs` writes, and mounted RCA, Resolution, and Enterprise FastAPI routers.

## Tasks Completed

1. **Task 1 (Human-approved):** Verified and installed `PyJWT[crypto]==2.15.1`, `defusedxml==0.7.1`, and `cryptography==51.0.1` into `api/.venv` and pinned them in `api/requirements.txt`.
2. **Task 2 (`467f8e8`):** Extended `api/app/config.py` with AI and OIDC/SSO settings; extended `api/app/auth.py` with `OidcTokenVerifier`, `verify_saml_assertion` (XXE-safe via `defusedxml`, XSW-safe single-`<Assertion>` + `ds:Reference/@URI` + C14N SHA-256 digest + RSA-SHA256 verification), `StaticSamlVerifier`, and `X-SAML-Assertion` support in `get_current_tenant`; created `api/app/rbac.py` (`ROLE_PERMISSIONS`, `require_role`, `require_permission`) and `api/app/audit.py` (`append_audit_log`, `PostgresAuditLogger`).
3. **Task 3 (`3149490`):** Created `api/app/routers/rca.py` (`POST/GET /api/v1/incidents/{incident_id}/rca`), `api/app/routers/resolution.py` (`GET /api/v1/resolution/candidates`, `POST /api/v1/resolution/merge`, `POST /api/v1/resolution/{link_id}/split`), and `api/app/routers/enterprise.py` (`GET /api/v1/audit-logs`, `GET/POST /api/v1/sso/providers`, `POST /api/v1/sso/saml/exchange`, `POST /api/v1/connectors/{dynatrace,manageengine}/sync`), and mounted all three routers in `api/app/main.py`.
4. **Task 4 (`4a79f6b`):** Created `api/tests/test_enterprise_security.py` testing OIDC RS256 validation/rejections, SAML 2.0 XML-DSig/XXE/XSW/tamper/expiry rejections, RBAC across all 4 roles, SSRF protection on `jwks_url`, and audit log emission.

## Verification Results

- `api\.venv\Scripts\ruff.exe check api` — `All checks passed!` (exit 0)
- `$env:PYTHONPATH='api'; api\.venv\Scripts\pytest.exe api/tests/test_enterprise_security.py -q` — `3 passed` (exit 0)
- `$env:PYTHONPATH='.;api'; api\.venv\Scripts\pytest.exe api/tests -q` — `25 passed` (exit 0)

## Deviations from Plan

None — plan executed as written.

## Self-Check: PASSED

- All 10 files in `files_modified` exist on disk and are committed (`467f8e8`, `3149490`, `4a79f6b`).
- `ruff check api` and `pytest api/tests` pass with exit code 0.
