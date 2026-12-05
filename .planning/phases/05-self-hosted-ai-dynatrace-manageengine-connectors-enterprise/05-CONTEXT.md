# Phase 5: Self-Hosted AI, Dynatrace/ManageEngine Connectors & Enterprise Hardening - Context

**Gathered:** 2026-12-05
**Status:** Ready for planning

<domain>
## Phase Boundary

Deliver deterministic + classical ML root-cause analysis (`ai/rca/`), air-gapped vLLM/Ollama RAG explanations with strict PII masking (`ai/llm/`), read-only Dynatrace Environment v2 / Smartscape and ManageEngine OpManager connectors (`connectors/dynatrace/`, `connectors/manageengine/`), confidence-scored entity resolution with manual merge/split (`connectors/resolution/`), and enterprise OIDC/SAML SSO, granular RBAC, immutable audit logs, and AI Evidence / Resolution / Admin UI (`api/`, `ui/`).

</domain>

<decisions>
## Implementation Decisions

### Air-Gapped LLM, Embeddings & PII Masking
- **D-01:** `ai/llm/` implements a provider-agnostic `LLMProvider` abstraction supporting `VLLMProvider` (OpenAI-compatible `/v1/chat/completions`), `OllamaProvider` (`/api/chat` + `/api/embeddings`), and a `DeterministicTemplateProvider` offline fallback (when `AI_PROVIDER=disabled` or model server is unreachable). RAG retrieval queries Postgres `rag_documents` (`vector(768)` HNSW) with `SET LOCAL app.tenant_id`, and strict PII masking (emails, IPs, tokens, secrets, host/user PII) runs before any prompt assembly.

### Deterministic + ML RCA & Evidence Guardrails
- **D-02:** `ai/rca/` runs deterministic upstream topology traversal (`entity_relationships`) combined with ClickHouse z-score/EWMA metric anomaly scoring and recent change-event correlation to produce ranked root-cause candidates with mandatory `evidence_ids` and topology paths. The LLM explanation layer may ONLY cite `evidence_ids` returned by `ai/rca/` (uncited claims are stripped/rejected).

### Entity Resolution & Source-of-Truth Precedence
- **D-03:** `connectors/resolution/` scores candidate matches using weighted signals (`serial`/`cloud_id` = `1.0`, `fqdn` = `0.90`, `ip+hostname` = `0.85`, `hostname` = `0.65`; auto-merge `>= 0.85`, review queue `0.60–0.84`) with configurable per-field source-of-truth precedence (`servicenow > dynatrace > manageengine > agent`), plus manual merge/split API endpoints and UI controls. — **Reversibility:** costly — changing merge-link schema or precedence rules affects canonical `entities` lineage across connectors.

### Enterprise SSO, RBAC & Immutable Audit Logs
- **D-04:** `api/` supports BOTH OIDC (JWT/JWKS) + SAML 2.0 assertion validation AND existing SHA-256 Bearer `api_tokens`; enforces route-level RBAC (`viewer`, `operator`, `admin`, `auditor` permission dependencies); and enforces immutable `audit_logs` via a Postgres `BEFORE UPDATE OR DELETE` trigger raising an exception. Human review gate (`AGENTS.md` / `init.md:292-312`) applies to all auth/SSO/RBAC/audit code. — **Reversibility:** one-way — immutable `audit_logs` trigger and SSO/RBAC claim schemas govern all enterprise security boundaries.

### Agent's Discretion
- Exact Postgres migration numbering (`00005_rca_resolution_enterprise.sql`) for entity merge links, RCA results, SSO provider configs, and `audit_logs` immutability trigger.
- Exact UI placement of the AI Evidence drawer (inside `mfe-incidents` / `mfe-topology`) and Entity Resolution / Audit Admin views (`ui/packages/`).
- Exact local mock servers/fixtures for Dynatrace Environment v2, ManageEngine OpManager, and OIDC/SAML in E2E tests.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase 1–4 Schemas & Services
- `storage/postgres/migrations/00001_init_core.sql` — `users`, `roles`, `api_tokens`, `audit_logs`, `entities`, `entity_relationships`, `rag_documents` (`vector(768)` HNSW)
- `storage/postgres/migrations/00002_auth_token_lookup.sql` — `resolve_api_token(TEXT)`
- `storage/postgres/migrations/00004_topology_correlation.sql` — `incident_alerts`, `connector_watermarks`
- `connectors/canonical/models.py` — Canonical OTel `Entity`, `Relationship`, `Alert`, `Ticket`
- `connectors/servicenow/` — Reference async connector + mock server pattern
- `ai/correlation/engine.py` — Phase 4 correlation engine
- `api/app/auth.py` & `api/app/routers/topology.py` — FastAPI auth and topology router
- `ai-workspace/plans/hummingbird-frontend-mfe-plan.md` — MFE + StyleX + Redux Toolkit `combineSlices` + Skeleton architecture

### Project Specs & Rules
- `init.md` — RCA/LLM/RAG (`init.md:240-259`), connectors/resolution (`init.md:212-220`), security/RBAC/audit (`init.md:292-312`)
- `AGENTS.md` — AI discipline (deterministic first, cited evidence, PII masking, no auto-remediation), security human-review gate

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `connectors/canonical/models.py` — Shared canonical models ready for Dynatrace and ManageEngine mappers.
- `ui/packages/design-system/` & `ui/packages/shell/` — StyleX Dark/Light tokens, Skeletons, and `combineSlices` store ready for AI Evidence drawer and Resolution/Admin views.

### Integration Points
- `connectors/dynatrace/` & `connectors/manageengine/` -> `connectors/resolution/` -> Postgres `entities` & `entity_relationships`.
- `ai/rca/` -> ClickHouse `metrics_samples` + Postgres `entity_relationships` -> `ai/llm/` (PII-masked RAG) -> `api/` -> `ui/`.
- `api/app/auth.py` -> OIDC/SAML + RBAC + `audit_logs` middleware.

</code_context>

<specifics>
## Specific Ideas

- Prove an injected downstream fault produces a deterministic RCA root cause + plain-English LLM summary with cited evidence offline (no internet).
- Prove cross-tenant isolation and RBAC/audit immutability in automated tests.

</specifics>

<deferred>
## Deferred Ideas

- Single Helm chart (`deploy/helm/`), Lite profile packaging, PromQL endpoint, multi-output Rust agent feature flags, and offline `deploy/airgap/` bundle remain in Phase 6.

</deferred>

---

*Phase: 05-self-hosted-ai-dynatrace-manageengine-connectors-enterprise*
*Context gathered: 2026-12-05*
