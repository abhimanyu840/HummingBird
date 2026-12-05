"""Unit tests for PII masking, pgvector HNSW RAG, LLM providers, and citation validation."""

from __future__ import annotations

import asyncio
import json
from typing import Any

import httpx
import pytest
from ai.llm.explainer import RcaExplainer, validate_citations
from ai.llm.pii import mask_pii
from ai.llm.provider import (
    DeterministicTemplateProvider,
    LlmConfig,
    OllamaProvider,
    VLLMProvider,
    build_llm_provider,
)
from ai.llm.rag import RagRetriever, deterministic_embed_768
from ai.rca.models import EvidenceItem, RcaCandidate, RcaResult
from api.app.ssrf import SSRFValidationError


class FakePgCursor:
    """In-memory psycopg-like cursor recording executed SQL and parameters."""

    def __init__(self, rows: list[tuple[Any, ...]] | None = None) -> None:
        self.executed: list[tuple[str, Any]] = []
        self._rows = rows or []

    def __enter__(self) -> FakePgCursor:
        return self

    def __exit__(self, *args: object) -> None:
        return None

    def execute(self, sql: str, params: Any = None) -> None:
        self.executed.append((sql, params))

    def fetchall(self) -> list[tuple[Any, ...]]:
        return list(self._rows)


class FakePgConn:
    def __init__(self, rows: list[tuple[Any, ...]] | None = None) -> None:
        self.cursor_obj = FakePgCursor(rows=rows)

    def cursor(self) -> FakePgCursor:
        return self.cursor_obj


def _sample_rca_result() -> RcaResult:
    return RcaResult(
        incident_id="inc-101",
        tenant_id="11111111-1111-1111-1111-111111111111",
        root_cause_entity_id="ent-db",
        candidates=[
            RcaCandidate(
                entity_id="ent-db",
                entity_name="orders-db-10.0.1.5",
                entity_type="database",
                score=85.0,
                topology_hop=1,
                topology_path=["ent-api", "ent-db"],
                z_score=11.2,
                ewma_score=9.4,
                change_correlated=True,
                evidence_ids=["ev:topo:ent-db", "ev:metric:h-db:cpu_percent", "ev:change:chg-9"],
            )
        ],
        evidence_items=[
            EvidenceItem(
                evidence_id="ev:topo:ent-db",
                kind="topology",
                entity_id="ent-db",
                summary="Upstream hop 1 from ent-api; owner alice@corp.local",
                score_contribution=35.0,
            ),
            EvidenceItem(
                evidence_id="ev:metric:h-db:cpu_percent",
                kind="metric",
                entity_id="ent-db",
                summary="CPU spike on 10.0.1.5 with Bearer tok_secret_123",
                score_contribution=40.0,
            ),
            EvidenceItem(
                evidence_id="ev:change:chg-9",
                kind="change",
                entity_id="ent-db",
                summary="Config change password=supersecret",
                score_contribution=25.0,
            ),
        ],
        evidence_ids=["ev:topo:ent-db", "ev:metric:h-db:cpu_percent", "ev:change:chg-9"],
    )


def test_mask_pii_redacts_all_sensitive_classes() -> None:
    raw = (
        "Alert for alice@corp.local from 192.168.10.42 and 2001:db8::1 "
        "with Authorization: Bearer abcdef123456, token hb_live_999888, "
        "dt0c01.ABCD.EFGH, password=mysecret, "
        "-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAK\n-----END RSA PRIVATE KEY-----"
    )
    res = mask_pii(raw)
    assert "alice@corp.local" not in res.masked_text
    assert "192.168.10.42" not in res.masked_text
    assert "2001:db8::1" not in res.masked_text
    assert "abcdef123456" not in res.masked_text
    assert "hb_live_999888" not in res.masked_text
    assert "dt0c01.ABCD.EFGH" not in res.masked_text
    assert "mysecret" not in res.masked_text
    assert "MIIEowIBAAK" not in res.masked_text
    assert "[REDACTED_EMAIL]" in res.masked_text
    assert "[REDACTED_IP]" in res.masked_text
    assert "[REDACTED_TOKEN]" in res.masked_text
    assert "[REDACTED_SECRET]" in res.masked_text
    assert "[REDACTED_PRIVATE_KEY]" in res.masked_text
    assert res.total_redactions >= 7


def test_rag_retriever_sets_rls_and_uses_raw_hnsw_order_by() -> None:
    conn = FakePgConn(
        rows=[
            ("doc-1", "runbook", "rb-42", "Restart pool on 10.0.0.9", 0.91),
        ]
    )
    retriever = RagRetriever(pg_conn=conn, embed_provider=None)
    docs = asyncio.run(
        retriever.retrieve(
            "11111111-1111-1111-1111-111111111111",
            "cpu spike for alice@corp.local",
            top_k=3,
        )
    )
    assert len(docs) == 1
    assert docs[0].id == "doc-1"
    assert len(conn.cursor_obj.executed) == 2

    rls_sql, rls_params = conn.cursor_obj.executed[0]
    assert "set_config('app.tenant_id'" in rls_sql
    assert rls_params == ("11111111-1111-1111-1111-111111111111",)

    vec_sql, vec_params = conn.cursor_obj.executed[1]
    assert "ORDER BY embedding <=> %s::vector ASC" in vec_sql
    assert "ORDER BY 1 -" not in vec_sql
    assert vec_params[2] == 3

    vec = deterministic_embed_768("cpu spike")
    assert len(vec) == 768
    assert abs(sum(x * x for x in vec) - 1.0) < 1e-4


def test_vllm_and_ollama_providers_and_ssrf_guard() -> None:
    with pytest.raises(SSRFValidationError):
        VLLMProvider("http://127.0.0.1:8000", allow_private=False)

    captured_vllm: dict[str, Any] = {}

    def vllm_handler(request: httpx.Request) -> httpx.Response:
        captured_vllm["url"] = str(request.url)
        captured_vllm["body"] = json.loads(request.content.decode("utf-8"))
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": "Root cause [ev:topo:ent-db]."}}]},
        )

    vllm = VLLMProvider(
        "http://127.0.0.1:8000",
        model="qwen-2.5",
        api_key="test-key",
        allow_private=True,
        transport=httpx.MockTransport(vllm_handler),
    )
    out = asyncio.run(vllm.generate("sys", "user"))
    assert out == "Root cause [ev:topo:ent-db]."
    assert captured_vllm["url"] == "http://127.0.0.1:8000/v1/chat/completions"
    assert captured_vllm["body"]["model"] == "qwen-2.5"

    captured_ollama: list[tuple[str, dict[str, Any]]] = []

    def ollama_handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        captured_ollama.append((str(request.url), body))
        if request.url.path == "/api/embeddings":
            return httpx.Response(200, json={"embedding": [0.1] * 768})
        return httpx.Response(200, json={"message": {"content": "Ollama [ev:topo:ent-db]."}})

    ollama = OllamaProvider(
        "http://127.0.0.1:11434",
        model="llama3.1:8b",
        allow_private=True,
        transport=httpx.MockTransport(ollama_handler),
    )
    chat_out = asyncio.run(ollama.generate("sys", "user"))
    emb_out = asyncio.run(ollama.embed("hello"))
    assert chat_out == "Ollama [ev:topo:ent-db]."
    assert len(emb_out) == 768
    assert captured_ollama[0][0] == "http://127.0.0.1:11434/api/chat"
    assert captured_ollama[1][0] == "http://127.0.0.1:11434/api/embeddings"

    offline = build_llm_provider(LlmConfig(provider="disabled"))
    assert isinstance(offline, DeterministicTemplateProvider)


def test_validate_citations_strips_fabricated_claims() -> None:
    allowed = {"ev:topo:ent-db", "ev:metric:h-db:cpu_percent"}
    raw = (
        "Primary root cause is orders-db [ev:topo:ent-db]. "
        "Fabricated disk failure occurred [ev:fake:999]. "
        "CPU spiked sharply [ev:metric:h-db:cpu_percent]."
    )
    cleaned, cited = validate_citations(raw, allowed)
    assert "ev:fake:999" not in cleaned
    assert "Fabricated disk failure" not in cleaned
    assert "Primary root cause" in cleaned
    assert cited == ["ev:metric:h-db:cpu_percent", "ev:topo:ent-db"]

    empty_text, empty_cited = validate_citations("All fake [ev:fake:1].", allowed)
    assert empty_text == ""
    assert empty_cited == []


def test_explainer_masks_pii_and_falls_back_on_http_error() -> None:
    seen_prompts: list[str] = []

    def failing_handler(request: httpx.Request) -> httpx.Response:
        seen_prompts.append(request.content.decode("utf-8"))
        raise httpx.ConnectError("vllm offline")

    vllm = VLLMProvider(
        "http://127.0.0.1:8000",
        allow_private=True,
        transport=httpx.MockTransport(failing_handler),
    )
    conn = FakePgConn(
        rows=[
            ("doc-1", "runbook", "rb-1", "Contact bob@corp.local on 10.20.30.40", 0.88),
        ]
    )
    retriever = RagRetriever(pg_conn=conn)
    explainer = RcaExplainer(provider=vllm, retriever=retriever)

    result = _sample_rca_result()
    explanation = asyncio.run(explainer.explain(result))

    assert explanation.provider == "deterministic_template"
    assert len(explanation.cited_evidence_ids) >= 1
    assert set(explanation.cited_evidence_ids).issubset(set(result.evidence_ids))
    assert explanation.pii_redactions > 0
    assert explanation.rag_doc_ids == ["doc-1"]
    assert len(seen_prompts) == 1
    assert "alice@corp.local" not in seen_prompts[0]
    assert "bob@corp.local" not in seen_prompts[0]
    assert "10.0.1.5" not in seen_prompts[0]
    assert "10.20.30.40" not in seen_prompts[0]
    assert "tok_secret_123" not in seen_prompts[0]
    assert "supersecret" not in seen_prompts[0]
