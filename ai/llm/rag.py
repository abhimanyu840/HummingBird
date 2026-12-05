"""pgvector HNSW cosine-distance RAG retriever with 768-d offline fallback."""

from __future__ import annotations

import asyncio
import hashlib
import math
import re
from typing import Any

import httpx
from ai.llm.pii import mask_pii
from ai.llm.provider import OllamaProvider
from pydantic import BaseModel

EMBEDDING_DIM = 768
_TOKEN_RE = re.compile(r"[a-z0-9_:\-]+")


def deterministic_embed_768(text: str) -> list[float]:
    """Produce a deterministic L2-normalized 768-d embedding using SHA-256 hashing."""
    vec = [0.0] * EMBEDDING_DIM
    cleaned = (text or "").strip().lower()
    if not cleaned:
        return vec

    tokens = _TOKEN_RE.findall(cleaned) or [cleaned]
    features: list[str] = list(tokens)
    for tok in tokens:
        if len(tok) >= 3:
            for i in range(len(tok) - 2):
                features.append(tok[i : i + 3])

    for feat in features:
        digest = hashlib.sha256(feat.encode("utf-8")).digest()
        idx = int.from_bytes(digest[:4], "big") % EMBEDDING_DIM
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vec[idx] += sign

    norm = math.sqrt(sum(v * v for v in vec))
    if norm <= 0.0:
        return vec
    return [round(v / norm, 8) for v in vec]


class RagDocument(BaseModel):
    """Retrieved RAG document with cosine similarity score."""

    id: str
    source_type: str
    source_id: str
    content: str
    similarity: float


class RagRetriever:
    """Tenant-scoped pgvector HNSW retriever with PII masking and offline fallback."""

    def __init__(
        self,
        pg_conn: Any | None = None,
        embed_provider: OllamaProvider | None = None,
    ) -> None:
        self._pg_conn = pg_conn
        self._embed_provider = embed_provider

    async def embed_query(self, query_text: str) -> list[float]:
        masked = mask_pii(query_text).masked_text
        if self._embed_provider is not None:
            try:
                vec = await self._embed_provider.embed(masked)
                if len(vec) == EMBEDDING_DIM:
                    return vec
            except (httpx.HTTPError, KeyError, ValueError, TypeError):
                pass
        return deterministic_embed_768(masked)

    def _query_sync(
        self,
        tenant_id: str,
        vector_literal: str,
        top_k: int,
    ) -> list[RagDocument]:
        with self._pg_conn.cursor() as cur:
            cur.execute("SELECT set_config('app.tenant_id', %s, true)", (tenant_id,))
            cur.execute(
                """
                SELECT id, source_type, source_id, content,
                       1 - (embedding <=> %s::vector) AS similarity
                FROM rag_documents
                ORDER BY embedding <=> %s::vector ASC
                LIMIT %s
                """,
                (vector_literal, vector_literal, top_k),
            )
            rows = cur.fetchall()
        return [
            RagDocument(
                id=str(row[0]),
                source_type=str(row[1]),
                source_id=str(row[2]),
                content=str(row[3]),
                similarity=float(row[4]),
            )
            for row in rows
        ]

    async def retrieve(
        self,
        tenant_id: str,
        query_text: str,
        *,
        top_k: int = 5,
    ) -> list[RagDocument]:
        if self._pg_conn is None:
            return []
        vec = await self.embed_query(query_text)
        vector_literal = f"[{','.join(f'{v:.6f}' for v in vec)}]"
        return await asyncio.to_thread(self._query_sync, tenant_id, vector_literal, top_k)
