---
phase: "05"
slug: "self-hosted-ai-dynatrace-manageengine-connectors-enterprise"
status: draft
nyquist_compliant: true
wave_0_complete: false
created: "2026-12-05"
---

# Phase 5 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Python (`api/`, `ai/`, `connectors/`)** | `api\.venv\Scripts\pytest.exe` (`pytest 9.2.0`) + `api\.venv\Scripts\ruff.exe check` |
| **Go (`storage/`)** | `go test ./...` + `go vet ./...` (`-race` in Linux CI) |
| **Frontend (`ui/`)** | `npm run lint` (`tsc --noEmit`), `npm test` (`vitest run`), `npm run build` (`vite build`) |
| **E2E Verification** | `scripts/verify-phase5-ai-enterprise.ps1` against live Podman Compose (offline AI/RCA + mock Dynatrace/OpManager + OIDC/SAML/RBAC/audit) |

---

## Sampling Rate

- **After every task commit:** `api\.venv\Scripts\ruff.exe check api ai connectors` + targeted `pytest` file
- **After every plan wave:** Full `pytest` across `ai/tests`, `connectors/tests`, `api/tests` + `npm run lint; npm test; npm run build` in `ui/`
- **Before `/gsd-verify-work`:** Full suite green + live `podman compose` E2E (injected downstream fault -> RCA + cited LLM summary offline + cross-tenant & audit immutability proof)
- **Max feedback latency:** 45 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists? | Status |
|---|---|---|---|---|---|---|---|---|---|
| 05-01-01 | 01 | 1 | CONN-02, CONN-03 | T-05-01 | Dynatrace v2 + OpManager REST sync, SSRF check, weighted resolution (`1.0`/`0.90`/`0.85`/`0.65`), merge/split | unit + mock | `api\.venv\Scripts\pytest.exe connectors/tests/test_dynatrace.py connectors/tests/test_manageengine.py connectors/tests/test_resolution.py -q` | ❌ W0 | ⬜ pending |
| 05-02-01 | 02 | 1 | AI-02, AI-03 | T-05-02 | Upstream BFS + z-score/EWMA RCA, PII masking before prompt, `pgvector` HNSW `ORDER BY <=>`, citation stripping | unit | `api\.venv\Scripts\pytest.exe ai/tests/test_rca.py ai/tests/test_llm.py -q` | ❌ W0 | ⬜ pending |
| 05-03-01 | 03 | 1 | SEC-01 | T-05-03 | OIDC JWKS + SAML XML-DSig (`defusedxml`), RBAC 403s, `audit_logs` immutability, RCA/resolution routers | unit + int | `api\.venv\Scripts\pytest.exe api/tests/test_enterprise_security.py -q` | ❌ W0 | ⬜ pending |
| 05-04-01 | 04 | 1 | SEC-01, CONN-03, AI-02 | T-05-04 | AI Evidence drawer, Entity Resolution merge/split & Audit Admin UI, XSS-safe rendering | unit + build | `cd ui; npm run lint; npm test; npm run build` | ❌ W0 | ⬜ pending |
| 05-05-01 | 05 | 2 | AI-02..SEC-01 | T-05-01..04 | Live Compose E2E: offline fault RCA+LLM, Dynatrace/OpManager sync, resolution, OIDC/SAML + RBAC + audit trigger | integration | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-phase5-ai-enterprise.ps1` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `api/.venv` install of `PyJWT[crypto]==2.15.1`, `defusedxml==0.7.1`, `cryptography==51.0.1` (gated by `checkpoint:human-verify`)
- [ ] `ai/tests/test_rca.py`, `ai/tests/test_llm.py`
- [ ] `connectors/tests/test_dynatrace.py`, `connectors/tests/test_manageengine.py`, `connectors/tests/test_resolution.py`
- [ ] `api/tests/test_enterprise_security.py`

---

## Manual-Only Verifications

Human security review gate (`AGENTS.md` / `init.md:292-312`) on OIDC/SAML SSO, RBAC, and immutable audit log implementation before final merge.

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 45s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
