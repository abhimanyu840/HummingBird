"""Air-gapped LLM, PII masking, pgvector RAG, and citation-validated RCA explainer."""

from ai.llm.explainer import RcaExplainer, RcaExplanation, validate_citations
from ai.llm.pii import PiiMaskResult, mask_pii
from ai.llm.provider import (
    DeterministicTemplateProvider,
    LlmConfig,
    LLMProvider,
    OllamaProvider,
    VLLMProvider,
    build_llm_provider,
)
from ai.llm.rag import EMBEDDING_DIM, RagDocument, RagRetriever, deterministic_embed_768

__all__ = [
    "DeterministicTemplateProvider",
    "EMBEDDING_DIM",
    "LLMProvider",
    "LlmConfig",
    "OllamaProvider",
    "PiiMaskResult",
    "RagDocument",
    "RagRetriever",
    "RcaExplainer",
    "RcaExplanation",
    "VLLMProvider",
    "build_llm_provider",
    "deterministic_embed_768",
    "mask_pii",
    "validate_citations",
]
