"""Citation-validated RCA explanation service with PII masking and offline fallback."""

from __future__ import annotations

import re

import httpx
from ai.llm.pii import mask_pii
from ai.llm.provider import DeterministicTemplateProvider, LLMProvider
from ai.llm.rag import RagRetriever
from ai.rca.models import RcaResult
from pydantic import BaseModel, Field

_EVIDENCE_TOKEN_RE = re.compile(r"\[?(ev:[a-zA-Z0-9_:\-]+)\]?")
_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")

_SYSTEM_PROMPT = (
    "You are a read-only SRE root-cause explainer. "
    "Summarize the root cause using ONLY the provided [ev:...] evidence IDs. "
    "Do NOT invent evidence IDs and do NOT propose or output remediation commands."
)


class RcaExplanation(BaseModel):
    """Citation-verified RCA explanation returned to API/UI."""

    summary: str
    provider: str
    cited_evidence_ids: list[str] = Field(default_factory=list)
    pii_redactions: int = 0
    rag_doc_ids: list[str] = Field(default_factory=list)


def validate_citations(
    raw_text: str,
    allowed_evidence_ids: set[str],
) -> tuple[str, list[str]]:
    """Strip sentences with unknown/uncited claims and return (validated_text, sorted_cited_ids)."""
    if not raw_text or not allowed_evidence_ids:
        return "", []

    kept: list[str] = []
    cited: set[str] = set()
    for sentence in _SENTENCE_SPLIT_RE.split(raw_text.strip()):
        s = sentence.strip()
        if not s:
            continue
        tokens = _EVIDENCE_TOKEN_RE.findall(s)
        if not tokens:
            continue
        if any(tok not in allowed_evidence_ids for tok in tokens):
            continue
        kept.append(s)
        cited.update(tokens)

    return " ".join(kept).strip(), sorted(cited)


class RcaExplainer:
    """Orchestrates PII masking, pgvector RAG retrieval, LLM generation, and citation validation."""

    def __init__(
        self,
        provider: LLMProvider | None = None,
        retriever: RagRetriever | None = None,
    ) -> None:
        self._provider: LLMProvider = provider or DeterministicTemplateProvider()
        self._fallback = DeterministicTemplateProvider()
        self._retriever = retriever or RagRetriever()

    async def explain(self, rca_result: RcaResult, *, top_k_rag: int = 3) -> RcaExplanation:
        allowed = set(rca_result.evidence_ids)
        top_cand = rca_result.candidates[0] if rca_result.candidates else None
        query_raw = (
            f"{top_cand.entity_name} {top_cand.entity_type}"
            if top_cand is not None
            else rca_result.incident_id
        )
        rag_docs = await self._retriever.retrieve(
            rca_result.tenant_id,
            query_raw,
            top_k=top_k_rag,
        )

        lines: list[str] = []
        if top_cand is not None:
            lines.append(
                f"Top candidate: {top_cand.entity_name} ({top_cand.entity_type}, "
                f"score={top_cand.score:.2f}, hop={top_cand.topology_hop})"
            )
        for item in rca_result.evidence_items:
            lines.append(f"[{item.evidence_id}] {item.summary}")
        for doc in rag_docs:
            lines.append(f"Runbook ({doc.source_id}): {doc.content}")

        raw_prompt = "\n".join(lines)
        masked = mask_pii(raw_prompt)
        total_redactions = masked.total_redactions

        provider_used = self._provider.provider_name
        try:
            raw_output = await self._provider.generate(_SYSTEM_PROMPT, masked.masked_text)
        except (httpx.HTTPError, KeyError, IndexError, ValueError, TypeError):
            provider_used = self._fallback.provider_name
            raw_output = await self._fallback.generate(_SYSTEM_PROMPT, masked.masked_text)

        validated_text, cited_ids = validate_citations(raw_output, allowed)
        if not cited_ids and allowed:
            provider_used = self._fallback.provider_name
            fallback_raw = await self._fallback.generate(_SYSTEM_PROMPT, masked.masked_text)
            validated_text, cited_ids = validate_citations(fallback_raw, allowed)

        return RcaExplanation(
            summary=validated_text,
            provider=provider_used,
            cited_evidence_ids=cited_ids,
            pii_redactions=total_redactions,
            rag_doc_ids=[doc.id for doc in rag_docs],
        )
