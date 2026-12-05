# Phase 5: Self-Hosted AI, Dynatrace/ManageEngine Connectors & Enterprise Hardening - Research

**Researched:** 2026-12-05
**Domain:** Deterministic + Classical ML RCA, Air-Gapped LLM/RAG (`pgvector`), Dynatrace & ManageEngine Connectors, Entity Resolution, OIDC/SAML SSO, RBAC, Immutable Audit Logs, and MFE Evidence/Admin UI
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** `ai/llm/` implements a provider-agnostic `LLMProvider` abstraction supporting `VLLMProvider` (OpenAI-compatible `/v1/chat/completions`), `OllamaProvider` (`/api/chat` + `/api/embeddings`), and a `DeterministicTemplateProvider` offline fallback (when `AI_PROVIDER=disabled` or model server is unreachable). RAG retrieval queries Postgres `rag_documents` (`vector(768)` HNSW) with `SET LOCAL app.tenant_id`, and strict PII masking (emails, IPs, tokens, secrets, host/user PII) runs before any prompt assembly.
- **D-02:** `ai/rca/` runs deterministic upstream topology traversal (`entity_relationships`) combined with ClickHouse z-score/EWMA metric anomaly scoring and recent change-event correlation to produce ranked root-cause candidates with mandatory `evidence_ids` and topology paths. The LLM explanation layer may ONLY cite `evidence_ids` returned by `ai/rca/` (uncited claims are stripped/rejected).
- **D-03:** `connectors/resolution/` scores candidate matches using weighted signals (`serial`/`cloud_id` = `1.0`, `fqdn` = `0.90`, `ip+hostname` = `0.85`, `hostname` = `0.65`; auto-merge `>= 0.85`, review queue `0.60–0.84`) with configurable per-field source-of-truth precedence (`servicenow > dynatrace > manageengine > agent`), plus manual merge/split API endpoints and UI controls. — **Reversibility:** costly — changing merge-link schema or precedence rules affects canonical `entities` lineage across connectors.
- **D-04:** `api/` supports BOTH OIDC (JWT/JWKS) + SAML 2.0 assertion validation AND existing SHA-256 Bearer `api_tokens`; enforces route-level RBAC (`viewer`, `operator`, `admin`, `auditor` permission dependencies); and enforces immutable `audit_logs` via a Postgres `BEFORE UPDATE OR DELETE` trigger raising an exception. Human review gate (`AGENTS.md` / `init.md:292-312`) applies to all auth/SSO/RBAC/audit code. — **Reversibility:** one-way — immutable `audit_logs` trigger and SSO/RBAC claim schemas govern all enterprise security boundaries.

### the agent's Discretion
- Exact Postgres migration numbering (`00005_rca_resolution_enterprise.sql`) for entity merge links, RCA results, SSO provider configs, and `audit_logs` immutability trigger.
- Exact UI placement of the AI Evidence drawer (inside `mfe-incidents` / `mfe-topology`) and Entity Resolution / Audit Admin views (`ui/packages/`).
- Exact local mock servers/fixtures for Dynatrace Environment v2, ManageEngine OpManager, and OIDC/SAML in E2E tests.

### Deferred Ideas (OUT OF SCOPE)
- Single Helm chart (`deploy/helm/`), Lite profile packaging, PromQL endpoint, multi-output Rust agent feature flags, and offline `deploy/airgap/` bundle remain in Phase 6.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| **AI-02** | Deterministic topology + classical ML RCA engine (`ai/rca/`) produces ranked root-cause candidates with mandatory evidence paths | Upstream BFS over `entity_relationships`, ClickHouse `metrics_samples` z-score/EWMA (`statistics`/`math` stdlib) + `events` change correlation, persisted `rca_results` with `evidence_ids` |
| **AI-03** | Air-gapped LLM & RAG service (`ai/llm/`) supports vLLM (`v0.34.0` GPU) and Ollama (`v0.40.x` GGUF CPU fallback), `pgvector` retrieval, strict PII masking, and read-only validated queries | `LLMProvider` (`VLLMProvider`, `OllamaProvider`, `DeterministicTemplateProvider`) via `httpx`, `pgvector` `<=>` HNSW query under `SET LOCAL app.tenant_id`, deterministic 768-d offline embedding fallback, regex/structured PII masker, strict `evidence_ids` citation filter |
| **CONN-02** | Read-only Dynatrace Environment v2 / Smartscape and ManageEngine OpManager REST connectors (`connectors/dynatrace/`, `connectors/manageengine/`) sync into the canonical model | Async `httpx` clients + `SSRFValidationError` guard + `429`/`5xx` backoff + `MockDynatraceServer` / `MockOpManagerServer` mapping into `CanonicalEntity`, `CanonicalRelationship`, `CanonicalAlert` |
| **CONN-03** | Entity resolution engine (`connectors/resolution/`) merges entities by hostname/FQDN/IP/serial/cloud ID with confidence scores, source-of-truth rules, and manual merge/split UI | Weighted matcher (`1.0`/`0.90`/`0.85`/`0.65`), auto-merge `>= 0.85`, review queue `0.60–0.84`, precedence (`servicenow > dynatrace > manageengine > agent`), `entity_merge_links` + `entity_resolution_candidates` in `00005_rca_resolution_enterprise.sql`, API + UI controls |
| **SEC-01** | `api/` and `ui/` enforce OIDC/SAML SSO, granular RBAC, immutable admin/write-back audit logs, and an AI evidence drawer | `PyJWT[crypto]` (`PyJWKClient`) + `defusedxml` + `cryptography` SAML RSA-SHA256 XML-DSig (no native `libxml2`/`xmlsec1`), `require_role`/`require_permission` deps, `audit_logs` `BEFORE UPDATE OR DELETE` trigger, AI Evidence drawer + Resolution/Audit Admin UI |
</phase_requirements>

## Summary

Phase 5 completes Hummingbird's core enterprise intelligence, tier-1 monitoring integrations, and security hardening on top of the Phase 1–4 foundations. All existing backend services (`api/`, `ai/correlation/`, `connectors/canonical/`, `connectors/servicenow/`) run in Python 3.11.9 (`api/.venv`) with `fastapi==0.165.1`, `pydantic==2.14.4`, `httpx==0.29.0`, `psycopg==3.3.9`, and `clickhouse-connect==1.14.0` `[VERIFIED: api/requirements.txt:1-9]`. The frontend (`ui/`) is an npm-workspaces React 19.3.1 + TypeScript + Vite 8.4.1 + StyleX 0.19.2 + Redux Toolkit 2.16.0 MFE shell (`@hummingbird/shell`, `@hummingbird/design-system`, and six `mfe-*` packages) `[VERIFIED: ui/package.json:1-38]`.

Two key architectural findings shape Phase 5 planning:
1. **Zero heavy ML/C-extension bloat:** `ai/rca/` and `ai/llm/` need **no** `numpy`, `scikit-learn`, `torch`, or `langchain` dependencies. Pure Python 3.11 stdlib (`statistics.fmean`, `statistics.pstdev`, `math`, `hashlib`, `re`, `collections.deque`) plus ClickHouse SQL aggregations (`avg()`, `stddevPop()`) and existing `httpx` handle z-score/EWMA anomaly detection, upstream topology BFS, deterministic 768-d hash-projection fallback embeddings, and vLLM/Ollama HTTP calls cleanly in air-gapped environments.
2. **Windows-safe OIDC + SAML 2.0:** On Windows 11 (and minimal Linux containers), `python3-saml` / `xmlsec` requires native `libxml2`/`xmlsec1` C libraries. Using **`PyJWT[crypto]` (`2.15.1`)** for OIDC JWKS/JWT validation and **`defusedxml` (`0.7.1`) + `cryptography` (`51.0.1`)** for SAML 2.0 X.509 XML-DSig verification provides full cryptographic assertion validation with pure-wheel installs and zero native build toolchains.

**Primary recommendation:** Implement `00005_rca_resolution_enterprise.sql` first, build `ai/rca/` + `ai/llm/` and `connectors/dynatrace/` + `connectors/manageengine/` + `connectors/resolution/` in parallel, then wire `SEC-01` (OIDC/SAML + RBAC + immutable `audit_logs` + API routers) and the `ui/` AI Evidence drawer & Resolution/Admin views.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Deterministic + ML RCA (`ai/rca/`) | AI / Backend (`ai/rca/`, `api/`) | Database / Storage (Postgres + ClickHouse) | Graph traversal over `entity_relationships` and metric z-score/EWMA over ClickHouse `metrics_samples`/`events` belong in Python backend, never in browser or agent. |
| Air-gapped LLM, RAG & PII Masking (`ai/llm/`) | AI / Backend (`ai/llm/`) | Database / Storage (`rag_documents` `pgvector`) | PII masking and `evidence_ids` citation validation MUST execute server-side before/after LLM calls; browser only renders verified output. |
| Dynatrace & ManageEngine Sync (`connectors/`) | Connectors (`connectors/dynatrace/`, `connectors/manageengine/`) | API / Backend (`api/app/routers/`) | Follows `connectors/servicenow/` async `httpx` + SSRF guard + watermark persistence pattern. |
| Entity Resolution & Merge/Split (`connectors/resolution/`) | Connectors (`connectors/resolution/`) | API + Browser UI (`ui/` review queue) | Automated weighted scoring runs on ingest/sync; `0.60–0.84` candidates surface in UI for human merge/split. |
| OIDC/SAML SSO, RBAC & Immutable Audit (`SEC-01`) | API / Backend (`api/app/auth.py`, `middleware`) | Database (`audit_logs` trigger) + Browser UI | Token/assertion signature verification, `app.tenant_id` RLS binding, RBAC enforcement, and audit writes are server-authoritative; Postgres trigger enforces append-only immutability. |
| AI Evidence Drawer & Admin Views (`ui/`) | Browser / Client (`ui/packages/`) | API / Backend (`api/`) | Pure presentation & Redux Toolkit RTK/fetch state over `/api/v1/rca/*`, `/api/v1/resolution/*`, `/api/v1/audit-logs`, `/api/v1/sso/*`. |

## Standard Stack

### Core (Existing — Verified in Repo)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `fastapi` | `0.165.1` | Control-plane REST API & RBAC dependencies | Already installed `[VERIFIED: api/requirements.txt:1]` |
| `pydantic` | `2.14.4` | Request/response, canonical, and RCA schemas | Already installed `[VERIFIED: api/requirements.txt:3]` |
| `httpx` | `0.29.0` | Async vLLM/Ollama, Dynatrace, OpManager, JWKS HTTP client | Already installed `[VERIFIED: api/requirements.txt:7]` |
| `psycopg[binary]` | `3.3.9` | Postgres RLS + `pgvector` HNSW queries | Already installed `[VERIFIED: api/requirements.txt:5]` |
| `clickhouse-connect` | `1.14.0` | ClickHouse metric z-score/EWMA & `events` queries | Already installed `[VERIFIED: api/requirements.txt:4]` |
| `react` / `@reduxjs/toolkit` / `@stylexjs/stylex` | `19.3.1` / `2.16.0` / `0.19.2` | MFE AI Evidence drawer & Admin UI | Already installed `[VERIFIED: ui/package.json:17-22]` |

### Supporting (New — For `SEC-01` OIDC/SAML)
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `PyJWT[crypto]` | `2.15.1` | OIDC JWT decoding & `PyJWKClient` JWKS RS256/ES256 verification | Required for OIDC SSO (`SEC-01`) `[VERIFIED: PyPI pip index + Context7 /jpadilla/pyjwt]` |
| `cryptography` | `51.0.1` | X.509 cert loading & RSA/ECDSA signature verification (also pulled by `PyJWT[crypto]`) | Required for OIDC & SAML XML-DSig verification `[VERIFIED: PyPI pip index]` |
| `defusedxml` | `0.7.1` | Safe XML parsing for SAML 2.0 assertions (blocks XXE/DTD/entity expansion) | Required for SAML 2.0 SSO (`SEC-01`) `[VERIFIED: PyPI pip index]` |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `defusedxml` + `cryptography` | `python3-saml` / `xmlsec` | `python3-saml` requires native `libxml2-dev` + `libxmlsec1-dev` C headers that frequently fail to compile on Windows 11 and bloat air-gap images. |
| Pure Python `statistics` + ClickHouse SQL | `scikit-learn` / `numpy` / `sentence-transformers` | Heavy native wheels (500+ MB) unnecessary for z-score, EWMA, and Ollama/fallback 768-d embeddings. |

**Installation:**
```bash
# Inside api/.venv (requires human approval before install per repo safety rules)
pip install "PyJWT[crypto]==2.15.1" "defusedxml==0.7.1"
```

## Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| `PyJWT` (`2.15.1`) | PyPI | >10 yrs | N/A in seam | `https://github.com/jpadilla/pyjwt` | `[SUS]` (`unknown-downloads`) | Flagged — planner must add `checkpoint:human-verify` before install |
| `cryptography` (`51.0.1`) | PyPI | >10 yrs | N/A in seam | `pyca/cryptography` (no repoUrl in PyPI JSON) | `[SUS]` (`too-new`, `unknown-downloads`, `no-repository`) | Flagged — pulled by `PyJWT[crypto]`; planner must add `checkpoint:human-verify` |
| `defusedxml` (`0.7.1`) | PyPI | >5 yrs | N/A in seam | `https://github.com/tiran/defusedxml` | `[SUS]` (`unknown-downloads`) | Flagged — planner must add `checkpoint:human-verify` before install |

**Packages removed due to `[SLOP]` verdict:** none
**Packages flagged as suspicious `[SUS]`:** `PyJWT`, `cryptography`, `defusedxml` — PyPI JSON API does not expose weekly download counts to the legitimacy seam (`unknown-downloads`), and `cryptography 51.0.1` was published 2026-12-04 (`too-new`). All three are standard Python security libraries verified via `pip index versions` and Context7 (`/jpadilla/pyjwt`). Planner must gate `pip install` behind a `checkpoint:human-verify` task.

## Architecture Patterns

### System Architecture Diagram

```
[Dynatrace v2] ──┐
[OpManager REST]─┼─► connectors/{dynatrace,manageengine} (SSRF guard + canonical map)
[ServiceNow/Ag] ─┘         │
                           ▼
                 connectors/resolution (weighted score: 1.0/0.90/0.85/0.65)
                  ├── >= 0.85 ──► Auto-merge + entity_merge_links (Postgres RLS)
                  └── 0.60-0.84 ► entity_resolution_candidates (UI Review Queue)
                           │
                           ▼
[Incident + Alerts] ──► ai/rca/ (Upstream BFS on entity_relationships
                                 + ClickHouse z-score/EWMA + events change corr.)
                           │
                           ▼ (Ranked candidates + mandatory evidence_ids)
                        ai/llm/ (PII Masker -> pgvector HNSW RAG -> vLLM/Ollama/Template)
                           │
                           ▼ (Citation-validated summary: uncited claims stripped)
[OIDC JWKS / SAML XML / API Token] ──► api/ (RBAC + immutable audit_logs) ──► ui/ (Evidence Drawer & Admin)
```

### Recommended Project Structure
```
storage/postgres/migrations/
└── 00005_rca_resolution_enterprise.sql  # rca_results, entity_merge_links, entity_resolution_candidates, sso_providers, audit_logs immutability trigger
ai/
├── rca/                                 # engine.py (upstream BFS + ClickHouse z-score/EWMA + change correlation)
└── llm/                                 # provider.py (vLLM/Ollama/Template), pii.py, rag.py, explainer.py (citation guardrail)
connectors/
├── dynatrace/                           # client.py, mapper.py, sync.py, mock_server.py
├── manageengine/                        # client.py, mapper.py, sync.py, mock_server.py
└── resolution/                          # matcher.py, precedence.py, service.py
api/app/
├── auth.py                              # Extended AuthContext (OIDC PyJWT + SAML defusedxml/cryptography + API token)
├── rbac.py                              # require_role / require_permission dependencies
├── audit.py                             # append_audit_log helper
└── routers/
    ├── rca.py                           # POST /api/v1/incidents/{id}/rca, GET /api/v1/incidents/{id}/rca
    ├── resolution.py                    # GET /api/v1/resolution/candidates, POST /merge, POST /{id}/split
    └── enterprise.py                    # /api/v1/audit-logs, /api/v1/sso/providers, /api/v1/connectors/{dynatrace,manageengine}/sync
ui/packages/
├── mfe-incidents/                       # AI Evidence Drawer component + slice/API hooks
├── mfe-topology/                        # Trigger/open AI Evidence Drawer on incident node
└── mfe-admin/                           # Entity Resolution Review Queue + Audit Logs + SSO Config
```

### Pattern 1: Deterministic + ML RCA (`ai/rca/`)
**What:** Given an `incident_id`, load its affected `entity_id`s from `incident_alerts` (`00004_topology_correlation.sql:2-18`), traverse **upstream** edges in `entity_relationships` (e.g., `depends_on`, `runs_on`, `hosted_by`, `connects_to`) up to 4 hops via recursive CTE or Python BFS, score each candidate entity using:
1. **Topology distance & centrality** (upstream root score higher when multiple downstream alerts converge on it).
2. **ClickHouse metric anomaly score:** Query `metrics_samples` / `metrics_1m` for the entity's `host_id` over `[fired_at - 60m, fired_at]` vs baseline `[fired_at - 24h, fired_at - 60m]` using z-score (`|x - mu| / max(sigma, 1e-6)`) and EWMA (`alpha = 0.3`).
3. **Change-event correlation:** Query ClickHouse `events` (`00002_logs_events.sql:18-33`) for `event_type IN ('deployment', 'config_change', 'restart')` in `[fired_at - 30m, fired_at + 5m]`.
Every candidate emits deterministic `evidence_ids` (e.g. `ev:topo:<uuid>`, `ev:metric:<host_id>:<metric_name>`, `ev:change:<event_id>`, `ev:alert:<alert_id>`).

### Pattern 2: Air-Gapped LLM, `pgvector` HNSW RAG & Citation Guardrail (`ai/llm/`)
**What:**
1. **PII Masking (`ai/llm/pii.py`):** Strip emails, IPv4/IPv6, Bearer/API tokens, private keys, and `user`/`password`/`secret` key-value pairs *before* RAG query or LLM prompt assembly.
2. **RAG Retrieval (`ai/llm/rag.py`):** Embed query via `OllamaProvider.embed()` (`/api/embeddings`, 768-d) or deterministic SHA-256 n-gram projection (`list[float]` length 768, L2-normalized) when offline. Query Postgres `rag_documents` (`00001_init_core.sql:131-143`):
```sql
-- Source: Context7 /pgvector/pgvector (ORDER BY distance operator + LIMIT uses HNSW index)
SELECT id, source_type, source_id, content,
       1 - (embedding <=> %s::vector) AS similarity
FROM rag_documents
ORDER BY embedding <=> %s::vector
LIMIT %s;
```
3. **Citation Guardrail:** Instruct the LLM to cite `[ev:...]` IDs from the RCA output. Post-process the response with regex `re.findall(r"\[?(ev:[a-zA-Z0-9_:\-]+)\]?", text)`: any cited ID not in `allowed_evidence_ids` is stripped, and sentences containing fabricated citations or zero valid citations are rejected/replaced by `DeterministicTemplateProvider` output.

### Pattern 3: Dynatrace v2 & ManageEngine OpManager Connectors (`connectors/`)
**What:** Mirror `connectors/servicenow/` (`client.py` + `mapper.py` + `sync.py` + `mock_server.py`):
- **Dynatrace (`connectors/dynatrace/`):** `Authorization: Api-Token <token>`. Paginate `GET /api/v2/entities` (`nextPageKey`, `fields=+fromRelationships,+toRelationships,+properties`), `GET /api/v2/metrics/query`, `GET /api/v2/problems` `[CITED: docs.dynatrace.com]`. Map Smartscape `fromRelationships`/`toRelationships` into `CanonicalRelationship`.
- **ManageEngine OpManager (`connectors/manageengine/`):** `apikey: <key>` header. Poll `GET /api/json/device/listDevices` (with `row`/`page`), `GET /api/json/device/listInterfaces`, `GET /api/json/alarm/listAlarms` `[CITED: manageengine.com/network-monitoring/help/rest-api]`.
- **SSRF Guard:** Both clients MUST call `validate_webhook_url(..., allow_private=config.allow_private)` from `api/app/ssrf.py:27-75` before any outbound `httpx` call.

### Pattern 4: Weighted Entity Resolution & Merge/Split (`connectors/resolution/`)
**What:** Score candidate entity pairs using the highest matching signal (or weighted combination capped at `1.0`):
- `serial` or `cloud_id` match: `1.0`
- `fqdn` match (`normalize_fqdn`): `0.90`
- `ip` + short `hostname` match: `0.85`
- short `hostname` only match: `0.65`
- **Decision:** `>= 0.85` auto-merges into canonical `entities` row and records an active row in `entity_merge_links` + `entity_source_records`; `0.60–0.84` inserts into `entity_resolution_candidates (status='pending')` for UI review; `< 0.60` remains separate.
- **Per-field precedence:** `servicenow > dynatrace > manageengine > agent` (configurable dict). When merging `attributes`, higher-precedence source values win per key, while `entity_source_records` retains each source's raw snapshot so `split` cleanly restores the unmerged entity.

### Pattern 5: OIDC + SAML 2.0 + RBAC + Immutable Audit (`api/`)
**What:**
- **OIDC:** `PyJWT` + `PyJWKClient` verifying `RS256`/`ES256`, `iss`, `aud`, `exp` `[VERIFIED: Context7 /jpadilla/pyjwt]`. Supports inline/static JWKS JSON in `sso_providers` for offline/air-gapped IdPs and E2E tests.
- **SAML 2.0:** Parse assertion with `defusedxml.ElementTree.fromstring()`, verify `<ds:Signature>` (`rsa-sha256` / `sha256` digest over `<Assertion>` or `<Response>` canonicalized XML) using `cryptography.x509.load_pem_x509_certificate()`, check `NotBefore`/`NotOnOrAfter` and `AudienceRestriction`, and map `tenant_id` + `role` attributes.
- **RBAC:** Map roles (`viewer`, `operator`, `admin`, `auditor`) to explicit permission sets; enforce via `Depends(require_role(...))` on every mutating, RCA, resolution, and audit route.
- **Immutable `audit_logs`:** Postgres trigger in `00005_rca_resolution_enterprise.sql`:
```sql
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'audit_logs is append-only; UPDATE and DELETE are forbidden'
        USING ERRCODE = '42501';
END;
$$;

CREATE TRIGGER trg_audit_logs_immutable
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();
```

### Anti-Patterns to Avoid
- **Never** import `numpy`, `scipy`, `torch`, or `python3-saml` — unnecessary bloat/native build failures on Windows 11 and air-gap targets.
- **Never** wrap `<=>` in `1 - (embedding <=> ...)` inside `ORDER BY` — pgvector's HNSW index is only used when `ORDER BY embedding <=> %s::vector LIMIT k` is ascending on the raw distance operator `[VERIFIED: Context7 /pgvector/pgvector]`.
- **Never** skip `SET LOCAL app.tenant_id` in `rag_documents`, `rca_results`, `entity_merge_links`, or `audit_logs` queries.
- **Never** allow `Mock*Server` in Windows tests without overriding `BaseHTTPRequestHandler.address_string()` to return `self.client_address[0]` (prevents 2-3s reverse-DNS latency spikes on `127.0.0.1`, per `connectors/servicenow/mock_server.py:109-111`).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| JWT / JWKS RS256 verification | Custom base64/ASN.1 RSA verifier | `PyJWT[crypto]` (`PyJWKClient`) | Handles `kid` rotation, key caching, `exp`/`nbf`/`aud`/`iss` edge cases |
| Safe XML parsing (XXE protection) | `xml.etree.ElementTree` directly on untrusted SAML | `defusedxml.ElementTree` | Blocks XXE, DTD retrieval, and Billion Laughs DoS |
| SSRF IP/DNS validation | Custom `urlparse` check | `api/app/ssrf.py:validate_webhook_url` | Already handles IPv4-mapped IPv6, loopback, link-local, RFC1918 |
| Hostname/IP normalization | Custom string `.lower()` | `connectors/canonical/models.py` (`normalize_fqdn`, `normalize_ip`, `normalize_short_hostname`) | Already handles trailing dots, IPv6-mapped IPv4, loopback filtering |

## Common Pitfalls

### Pitfall 1: `pgvector` HNSW Index Bypassed by `ORDER BY` Expression
**What goes wrong:** Writing `ORDER BY 1 - (embedding <=> $1) DESC LIMIT 5` forces a sequential scan instead of using `idx_rag_documents_hnsw`.
**How to avoid:** Always `ORDER BY embedding <=> %s::vector ASC LIMIT %s` and compute `1 - (embedding <=> %s::vector)` only in the `SELECT` projection `[VERIFIED: Context7 /pgvector/pgvector]`.

### Pitfall 2: Windows `ProactorEventLoop` + `psycopg.AsyncConnection`
**What goes wrong:** On Windows, `psycopg` async connections fail under `ProactorEventLoop`.
**How to avoid:** Follow `api/app/auth.py:36-39` and `api/app/routers/topology.py:124-135`: use `asyncio.to_thread(...)` with sync `psycopg.Connection` on `win32` `ProactorEventLoop`.

### Pitfall 3: SAML Signature Wrapping (XSW)
**What goes wrong:** Verifying `<ds:Signature>` on one `<Assertion>` element while reading claims from a second unsigned `<Assertion>` in the same `<Response>`.
**How to avoid:** Verify the signature directly over the exact `<Assertion>` (or `<Response>`) element whose `ID` matches `ds:Reference/@URI`, and reject responses with multiple `<Assertion>` elements or missing `Reference` match.

### Pitfall 4: `audit_logs` RLS vs Admin Writes
**What goes wrong:** Writing an `audit_logs` row with `hummingbird_app` fails if `app.tenant_id` is not set in the same transaction.
**How to avoid:** Always call `SELECT set_config('app.tenant_id', %s, true)` before `INSERT INTO audit_logs`, and grant `SELECT, INSERT` (not `UPDATE, DELETE`) on `audit_logs` in `00005` alongside the `BEFORE UPDATE OR DELETE` trigger.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Target air-gapped vLLM/Ollama endpoints expose OpenAI `/v1/chat/completions` or Ollama `/api/chat` + `/api/embeddings` without custom auth headers beyond Bearer token | Architecture Patterns (Pattern 2) | Low — `LLMProvider` abstraction isolates header/payload adaptation |
| A2 | SAML 2.0 deployments use HTTP-POST binding with RSA-SHA256 XML-DSig signed `<Assertion>` or `<Response>` | Architecture Patterns (Pattern 5) | Medium — if IdP uses enveloped SHA-1 or encrypted assertions, additional decrypt/algo support would be needed |

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Python (`api/.venv`) | `ai/`, `connectors/`, `api/` | ✓ | `3.11.9` | — |
| Node / npm | `ui/` MFE build & Vitest | ✓ | `v24.10.0` / `11.6.1` | — |
| Podman Compose | Postgres+pgvector, ClickHouse, Kafka | ✓ | `6.2.0` / `v5.0.2` | — |
| `PyJWT[crypto]`, `defusedxml` | OIDC / SAML SSO (`SEC-01`) | ✗ (not in `api/.venv` yet) | `2.15.1` / `0.7.1` on PyPI | Install in Wave 0 after human-verify checkpoint |
| vLLM / Ollama local server | Live LLM inference (`AI-03`) | ✗ (optional) | — | `DeterministicTemplateProvider` + 768-d hash embedding fallback |

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Python (API / AI / Connectors) | `pytest 9.2.0` + `ruff 0.17.6` (`api/.venv/Scripts/python.exe -m pytest`) `[VERIFIED: api/.venv]` |
| UI (Frontend MFEs) | `vitest 5.1.2` + `tsc --noEmit` (`npm test`, `npm run lint`, `npm run build` in `ui/`) `[VERIFIED: ui/package.json:11-13]` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| AI-02 | Upstream BFS + ClickHouse z-score/EWMA + change correlation ranks root cause with `evidence_ids` | unit | `.\api\.venv\Scripts\python.exe -m pytest ai/tests/test_rca.py -q` | ❌ Wave 0 |
| AI-03 | PII masking, `pgvector` HNSW RAG, `DeterministicTemplateProvider` fallback, citation stripping | unit | `.\api\.venv\Scripts\python.exe -m pytest ai/tests/test_llm.py -q` | ❌ Wave 0 |
| CONN-02 | Dynatrace v2 + OpManager REST sync via `MockDynatraceServer` / `MockOpManagerServer` | unit/int | `.\api\.venv\Scripts\python.exe -m pytest connectors/tests/test_dynatrace.py connectors/tests/test_manageengine.py -q` | ❌ Wave 0 |
| CONN-03 | Weighted matching (`1.0`/`0.90`/`0.85`/`0.65`), precedence, manual merge/split | unit/int | `.\api\.venv\Scripts\python.exe -m pytest connectors/tests/test_resolution.py -q` | ❌ Wave 0 |
| SEC-01 | OIDC JWKS, SAML XML-DSig, RBAC 403s, `audit_logs` immutability trigger, cross-tenant isolation, UI drawer/admin | unit/int | `.\api\.venv\Scripts\python.exe -m pytest api/tests/test_enterprise_security.py -q` & `npm test` in `ui/` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** `.\api\.venv\Scripts\python.exe -m ruff check api ai connectors` + targeted `pytest` file
- **Per wave merge:** Full `pytest` across `ai/tests`, `connectors/tests`, `api/tests` + `npm run lint && npm test && npm run build` in `ui/`
- **Phase gate:** Full suite green + live `podman compose` E2E (injected downstream fault -> RCA + cited LLM summary offline + cross-tenant & audit immutability proof)

### Wave 0 Gaps
- [ ] `api/.venv` install of `PyJWT[crypto]==2.15.1` and `defusedxml==0.7.1` (gated by `checkpoint:human-verify`)
- [ ] `ai/tests/test_rca.py`, `ai/tests/test_llm.py`
- [ ] `connectors/tests/test_dynatrace.py`, `connectors/tests/test_manageengine.py`, `connectors/tests/test_resolution.py`
- [ ] `api/tests/test_enterprise_security.py`

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | OIDC `PyJWT` (`RS256`/`ES256`, `iss`/`aud`/`exp`) + SAML `defusedxml` + `cryptography` X.509 XML-DSig + SHA-256 `api_tokens` |
| V3 Session Management | yes | Stateless Bearer JWT / API token per request; no `X-Tenant-ID` header override (`api/app/auth.py:112`) |
| V4 Access Control | yes | Route-level RBAC (`viewer`, `operator`, `admin`, `auditor`) + Postgres `FORCE ROW LEVEL SECURITY` (`app.tenant_id`) |
| V5 Input Validation | yes | Pydantic v2 models, parameterized SQL only, `api/app/ssrf.py` on all connector/LLM URLs, `defusedxml` against XXE |
| V6 Cryptography | yes | `PyJWT[crypto]` + `cryptography` + `hashlib.sha256` (zero hand-rolled crypto) |

### Known Threat Patterns for Phase 5 Stack
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| SAML XML Signature Wrapping / XXE | Spoofing / Tampering | Parse with `defusedxml`, enforce single `<Assertion>` matching `ds:Reference/@URI`, verify X.509 signature |
| RBAC Privilege Escalation | Elevation of Privilege | Default-deny `require_role`/`require_permission` FastAPI `Depends` on all admin/mutating endpoints |
| Audit Log Tampering | Repudiation | Postgres `BEFORE UPDATE OR DELETE` trigger raising `42501` exception on `audit_logs` |
| PII Leakage to LLM | Information Disclosure | Mandatory regex + structured PII masker in `ai/llm/pii.py` before prompt assembly |
| LLM Hallucinated Root Cause | Integrity | Strict `evidence_ids` whitelist validator stripping uncited claims |
| Connector / LLM SSRF | Tampering / Info Disclosure | `validate_webhook_url(..., allow_private=...)` on Dynatrace, OpManager, vLLM, Ollama, JWKS URLs |

## Sources

### Primary (HIGH confidence)
- Context7 `/jpadilla/pyjwt` — `PyJWKClient`, `jwt.decode` RS256/audience/issuer validation
- Context7 `/pgvector/pgvector` — `<=>` cosine distance operator & HNSW `ORDER BY ... LIMIT` index usage
- Repo files read in session: `00001_init_core.sql`, `00002_auth_token_lookup.sql`, `00004_topology_correlation.sql`, `connectors/canonical/models.py`, `connectors/servicenow/{client,sync,mock_server}.py`, `ai/correlation/engine.py`, `api/app/{auth,config,main,ssrf}.py`, `api/app/routers/{topology,alerts}.py`, `ui/package.json`

### Secondary (MEDIUM confidence)
- Dynatrace Environment API v2 documentation (`docs.dynatrace.com`) — `/api/v2/entities`, `/api/v2/metrics/query`, `fromRelationships`/`toRelationships`
- ManageEngine OpManager REST API documentation (`manageengine.com`) — `/api/json/device/listDevices`, `/api/json/alarm/listAlarms`, `/api/json/device/listInterfaces`, `apikey` header

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — existing `api/.venv` and `ui/package.json` verified on disk; `PyJWT`/`cryptography`/`defusedxml` verified on PyPI
- Architecture: HIGH — directly extends Phase 3–4 patterns (`connectors/servicenow/`, `ai/correlation/`, `api/app/auth.py`, `ui/packages/`)
- Pitfalls: HIGH — pgvector HNSW `ORDER BY`, Windows `ProactorEventLoop`, and SAML XSW mitigations verified

**Research date:** 2026-12-05
**Valid until:** 2027-01-04 (30 days)
