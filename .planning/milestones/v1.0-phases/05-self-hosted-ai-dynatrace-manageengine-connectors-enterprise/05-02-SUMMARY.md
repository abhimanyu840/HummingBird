---
phase: 05-self-hosted-ai-dynatrace-manageengine-connectors-enterprise
plan: 02
subsystem: ai
tags: [rca, bfs, zscore, ewma, llm, rag, pgvector, pii, vllm, ollama]
dependency_graph:
  requires:
    - phase: 04-unified-topology-alert-correlation-servicenow-cmdb
      provides: incident_alerts, entity_relationships, ai/correlation/engine.py
    - phase: 01-foundations-contracts-dev-stack
      provides: rag_documents pgvector HNSW schema, ClickHouse metrics_samples & events
  provides:
    - ai/rca/ DeterministicRcaEngine (upstream BFS + ClickHouse z-score/EWMA + change correlation)
    - ai/llm/ PII masker, pgvector HNSW RagRetriever, LLMProvider (vLLM/Ollama/DeterministicTemplateProvider), citation-validated RcaExplainer
  affects:
    - api/app/routers/rca.py (Plan 05-03)
    - ui/packages/mfe-incidents (Plan 05-04)
tech_stack:
  added: []
  patterns:
    - Pure Python 3.11 stdlib statistics.fmean/pstdev + EWMA (zero numpy/scipy/torch)
    - Deterministic 768-d L2-normalized SHA-256 n-gram fallback embeddings
    - Strict evidence_ids citation whitelist guardrail + PII redaction before prompt assembly
key_files:
  created:
    - ai/rca/__init__.py
    - ai/rca/models.py
    - ai/rca/engine.py
    - ai/llm/__init__.py
    - ai/llm/pii.py
    - ai/llm/provider.py
    - ai/llm/rag.py
    - ai/llm/explainer.py
    - ai/tests/test_rca.py
    - ai/tests/test_llm.py
  modified: []
decisions:
  - "Used ipaddress.IPv6Address validation inside a regex candidate callback in ai/llm/pii.py so compressed IPv6 (e.g. 2001:db8::1) is redacted without false positives on ev: evidence IDs."
  - "Defaulted allow_private=False on VLLMProvider/OllamaProvider so SSRF protection via validate_webhook_url is secure-by-default unless explicitly enabled for air-gapped private hosts."
metrics:
  duration: 6m
  completed: 2026-12-05
status: complete
actuals:
  tokens: 14928
  tasks: 3
  commits: 5
  plan_head_before: 40704ec9d5c338029ab2681a5975d30ceeb68bbb
  plan_head_after: f2a4d5c5436135cec04a8483ef7cae9e9ca54fd3
---

# Phase 5 Plan 02: Deterministic RCA & Air-Gapped LLM/RAG Summary

**Deterministic upstream BFS + ClickHouse z-score/EWMA + change-event RCA engine (`ai/rca/`) and PII-masked, pgvector-HNSW-backed, citation-validated LLM explainer (`ai/llm/`) with offline template fallback.**

## Performance

- **Duration:** ~6 min
- **Tasks:** 3 / 3 completed
- **Files created:** 10 (`ai/rca/`, `ai/llm/`, `ai/tests/test_rca.py`, `ai/tests/test_llm.py`)
- **Commits:** 3 plan commits (`86ecf9d`, `3b997db`, `f2a4d5c`); `git rev-list --count` across execution window is 5 due to concurrent Wave 1 commits from Plan 05-01 on `main`.

## Accomplishments

1. **Deterministic RCA Engine (`AI-02`, commit `86ecf9d`):**
   - Implemented `ai/rca/models.py` (`EvidenceItem`, `RcaCandidate`, `RcaResult`) and `ai/rca/engine.py` (`traverse_upstream_bfs` up to 4 hops over `depends_on`/`runs_on`/`hosted_by`/`connects_to`, `compute_zscore_ewma` using pure stdlib `statistics.fmean`/`pstdev` with `alpha=0.3`, `PostgresClickHouseRcaFetcher`, and `DeterministicRcaEngine`).
   - Correlated ClickHouse `events` (`deployment`, `config_change`, `restart` in `[fired_at - 30m, fired_at + 5m]`), guaranteeing non-empty `evidence_ids` and `topology_path` on every candidate.
2. **PII Masking, pgvector RAG & LLM Providers (`AI-03`, commit `3b997db`):**
   - Implemented `mask_pii` in `ai/llm/pii.py` redacting PEM private keys, Bearer/API tokens (`hb_...`, `dt0c01...`), secret key-value pairs, emails, IPv4, and IPv6 addresses.
   - Implemented `VLLMProvider`, `OllamaProvider`, `DeterministicTemplateProvider`, and `build_llm_provider` in `ai/llm/provider.py` with `validate_webhook_url` SSRF checks.
   - Implemented `RagRetriever` and `deterministic_embed_768` in `ai/llm/rag.py` executing `SELECT set_config('app.tenant_id', %s, true)` and `ORDER BY embedding <=> %s::vector ASC LIMIT %s`.
3. **Citation-Validated Explainer & Test Suites (`AI-03`, commit `f2a4d5c`):**
   - Implemented `validate_citations` and `RcaExplainer` in `ai/llm/explainer.py`, stripping uncited/fabricated `ev:` sentences and falling back to `DeterministicTemplateProvider` on HTTP errors or zero valid citations.
   - Verified with `api\.venv\Scripts\ruff.exe check ai` (0 errors) and `api\.venv\Scripts\python.exe -m pytest ai/tests/test_rca.py ai/tests/test_llm.py ai/tests/test_correlation.py -q` (11 passed in 0.25s).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed compressed IPv6 PII masking & async test runner**
- **Found during:** Task 3 (`ai/tests/test_llm.py`)
- **Issue:** Initial `_IPV6_RE` missed compressed IPv6 addresses such as `2001:db8::1`, and `pytest-asyncio` is not installed in `api\.venv`.
- **Fix:** Replaced `_IPV6_RE` with `_IPV6_CANDIDATE_RE` + `ipaddress.IPv6Address` validation in `ai/llm/pii.py`, and used stdlib `asyncio.run(...)` in `ai/tests/test_llm.py`.
- **Files modified:** `ai/llm/pii.py`, `ai/tests/test_llm.py`
- **Commit:** `f2a4d5c`

## Self-Check: PASSED

- All 10 created files verified on disk.
- All 3 plan commits (`86ecf9d`, `3b997db`, `f2a4d5c`) verified in `git log` as ancestors of `HEAD`.
- `ruff check ai` exited 0; `pytest ai/tests/test_rca.py ai/tests/test_llm.py ai/tests/test_correlation.py -q` exited 0 (11 passed).
