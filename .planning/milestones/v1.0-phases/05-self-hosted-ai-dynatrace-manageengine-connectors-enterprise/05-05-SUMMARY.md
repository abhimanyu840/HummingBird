---
phase: 05-self-hosted-ai-dynatrace-manageengine-connectors-enterprise
plan: 05
subsystem: verification
tags: [postgres, rls, audit-logs, clickhouse, podman-compose, e2e, rca, saml, oidc, rbac]
requires:
  - phase: 05-01
    provides: Deterministic RCA engine and citation-verified LLM provider abstraction
  - phase: 05-02
    provides: Dynatrace, ManageEngine OpManager connectors and entity resolution merge/split
  - phase: 05-03
    provides: OIDC/SAML auth, RBAC, immutable audit_logs, and enterprise routers
  - phase: 05-04
    provides: AI Evidence Drawer and Admin Governance MFE
provides:
  - Live Postgres 00005 RLS and audit_logs immutability trigger integration tests
  - Offline Podman Compose E2E verification script (scripts/verify-phase5-ai-enterprise.ps1)
  - Verified multi-language CI/local gate (ruff, pytest, go vet/test, ui lint/test/build)
affects: [phase-05-verification, ci]
tech-stack:
  added: []
  patterns:
    - "Offline E2E harness with MockJWKSServer, MockDynatraceServer, MockOpManagerServer, and HUMMINGBIRD_AI_PROVIDER=disabled"
    - "SAML 2.0 XML-DSig enveloped signature inside <saml:Assertion>"
key-files:
  created:
    - scripts/verify-phase5-ai-enterprise.ps1
  modified:
    - storage/postgres/rls_test.go
    - ai/rca/engine.py
    - api/app/routers/enterprise.py
    - deploy/compose/compose.yml
decisions:
  - "Increased ClickHouse compose mem_limit from 512m to 1024m to prevent MEMORY_LIMIT_EXCEEDED (code 241) during live ClickHouse ingestion in E2E."
  - "Confirmed .github/workflows/ci.yml already covers all Phase 5 Python (api/connectors/ai), Go storage-integration, and UI checks without modification."
metrics:
  completed: 2026-12-05
status: complete
commits: 3
---

# Phase 5 Plan 05: Live Offline Podman Compose E2E & Integration Summary

**Live Podman Compose E2E verification passed end-to-end across Postgres+pgvector, ClickHouse, FastAPI, mock OIDC/SAML/Dynatrace/OpManager servers, and all Python, Go, and UI gates.**

## Performance

- **Completed:** 2026-12-05
- **Tasks:** 3 / 3

## Accomplishments

1. **Task 1 (`4797b58`) — Postgres `00005` RLS & `audit_logs` Immutability Tests:**
   - `storage/postgres/rls_test.go` verified `TestPhase5RLSBlocksCrossTenant` across `rca_results`, `entity_source_records`, `entity_merge_links`, `entity_resolution_candidates`, and `sso_providers`, plus `TestAuditLogsImmutableTrigger` rejecting both `UPDATE` and `DELETE` on `audit_logs`.
   - Observed output in `go test -v ./postgres/...`: all 6 tests passed (`TestPGVectorHNSWExists`, `TestRLSBlocksUnsetTenant`, `TestRLSCrossTenantIsolation`, `TestRLSPhase4TopologyCorrelation`, `TestPhase5RLSBlocksCrossTenant`, `TestAuditLogsImmutableTrigger`).

2. **Task 2 (`7ddb700`, `93da75f`) — Offline Podman Compose Phase 5 E2E (`scripts/verify-phase5-ai-enterprise.ps1`):**
   - Verified `go run ./cmd/migrate up` (ClickHouse v2, Postgres v5), idempotent `go run ./cmd/migrate seed`, and `go test -v ./postgres/...`.
   - Executed live `uvicorn app.main:app` with `HUMMINGBIRD_AI_PROVIDER=disabled` against live Postgres + ClickHouse:
     - `[phase5-e2e] AI-02/AI-03 OK: root_cause=p5-db-01-c6de7b2f provider=deterministic_template cited=5`
     - `[phase5-e2e] CONN-02/CONN-03 OK: dt_fetched=3 op_fetched=2 cand_conf=0.65 merge_split_link=b09b2663-3d0c-454e-b14b-a56a2777dcd2`
     - `[phase5-e2e] SEC-01 OK: RBAC 403s=4/4 SAML=verified audit_actions=6 immutability=enforced cross_tenant=isolated`
     - `[phase5] PHASE 5 AI, CONNECTORS, ENTITY RESOLUTION & ENTERPRISE SECURITY GATE PASSED`

3. **Task 3 — Multi-Language Verification Gate & `.github/workflows/ci.yml` Inspection:**
   - Inspected `.github/workflows/ci.yml`: `python` job (`ruff check api connectors ai`, `PYTHONPATH=.:api pytest api/tests connectors/tests ai/tests`), `storage-integration` job (`go run ./cmd/migrate up`, `go run ./cmd/migrate seed` x2, `go test -race -v ./...`), and `ui` job (`npm ci`, `npm run lint`, `npm test`, `npm run build`) already cover all Phase 5 modules; no edits needed.
   - Observed local gate outputs:
     - `api\.venv\Scripts\ruff.exe check api connectors ai` -> `All checks passed!`
     - `$env:PYTHONPATH='.;api'; api\.venv\Scripts\pytest.exe api/tests connectors/tests ai/tests -q` -> `55 passed, 5 warnings in 5.31s`
     - `cd ui; npm run lint; npm test; npm run build` -> `tsc --noEmit` passed, `vitest run` `3 passed (3)` / `9 passed (9)`, `vite build` `built in 1.39s`
     - `cd storage; go vet ./...; go test -short -v ./...` -> `storage/writer` 4/4 passed; `storage/clickhouse` and `storage/postgres` integration tests skipped cleanly in `-short` mode (and passed live in `verify-phase5-ai-enterprise.ps1`).

## Task Commits

- `4797b58`: `test(05-05): add Phase 5 RLS and audit_logs immutability tests`
- `7ddb700`: `fix(05-05): align RCA persistence/timestamps, router lint, and ClickHouse compose memory`
- `93da75f`: `test(05-05): add Phase 5 offline Podman Compose E2E verification script`

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed naive ClickHouse timestamps and `rca_results` INSERT columns in `ai/rca/engine.py`**
- **Found during:** Task 2 E2E preparation
- **Issue:** Naive datetimes from ClickHouse failed comparison against timezone-aware `recent_start`, and `INSERT INTO rca_results` referenced non-existent `evidence_items`/`updated_at` columns.
- **Fix:** Normalized `recent_cmp` / `ts` to UTC and aligned `INSERT INTO rca_results` with `(tenant_id, incident_id, root_cause_entity_id, candidates, evidence_ids)` using `jsonb` serialization.
- **Files modified:** `ai/rca/engine.py`
- **Commit:** `7ddb700`

**2. [Rule 1 - Bug] Removed unused `verify_saml_assertion` import in `api/app/routers/enterprise.py`**
- **Found during:** Task 3 `ruff check`
- **Issue:** Unused import flagged by ruff.
- **Fix:** Removed unused import from `api/app/routers/enterprise.py`.
- **Files modified:** `api/app/routers/enterprise.py`
- **Commit:** `7ddb700`

**3. [Rule 1 - Bug] Placed `ds:Signature` inside `<saml:Assertion>` in `scripts/verify-phase5-ai-enterprise.ps1`**
- **Found during:** Task 2 live E2E run
- **Issue:** `build_signed_saml_b64` placed `<ds:Signature>` as a sibling of `<saml:Assertion>` inside `<samlp:Response>`, whereas `api/app/auth.py` requires `<ds:Signature>` as a direct child of `<saml:Assertion>`.
- **Fix:** Embedded `<ds:Signature>` inside `<saml:Assertion>` in `build_signed_saml_b64`.
- **Files modified:** `scripts/verify-phase5-ai-enterprise.ps1`
- **Commit:** `93da75f`

**4. [Rule 3 - Blocking] Increased ClickHouse `mem_limit` from `512m` to `1024m` in `deploy/compose/compose.yml`**
- **Found during:** Task 2 live E2E run
- **Issue:** ClickHouse 26.8 hit `Code: 241. DB::Exception: (total) memory limit exceeded: would use 462.69 MiB ... maximum: 458.63 MiB (MEMORY_LIMIT_EXCEEDED)` during `metrics_samples` insert.
- **Fix:** Updated `clickhouse.mem_limit` to `1024m` in `deploy/compose/compose.yml`.
- **Files modified:** `deploy/compose/compose.yml`
- **Commit:** `7ddb700`

## Self-Check: PASSED

- `scripts/verify-phase5-ai-enterprise.ps1` exists on disk and exited 0.
- Commits `4797b58`, `7ddb700`, `93da75f` verified in `git log`.
- All multi-language checks (`ruff`, `pytest`, `go vet`, `go test`, `ui` lint/test/build) passed after final edits.
