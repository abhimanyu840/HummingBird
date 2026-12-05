"""Provider-agnostic LLM abstraction for air-gapped vLLM, Ollama, and offline template."""

from __future__ import annotations

import os
import re
from typing import Any, Literal, Protocol

import httpx
from api.app.ssrf import validate_webhook_url
from pydantic import BaseModel

_EVIDENCE_TOKEN_RE = re.compile(r"\[?(ev:[a-zA-Z0-9_:\-]+)\]?")


class LLMProvider(Protocol):
    """Protocol implemented by all air-gapped LLM providers."""

    provider_name: str

    async def generate(self, system_prompt: str, user_prompt: str) -> str: ...


class LlmConfig(BaseModel):
    """Configuration for selecting and connecting to an LLM provider."""

    provider: Literal["vllm", "ollama", "disabled"] = "disabled"
    base_url: str = ""
    model: str = "llama-3.1-8b-instruct"
    embedding_model: str = "nomic-embed-text"
    api_key: str | None = None
    timeout_seconds: float = 15.0
    allow_private: bool = False


class VLLMProvider:
    """OpenAI-compatible vLLM provider (/v1/chat/completions)."""

    provider_name = "vllm"

    def __init__(
        self,
        base_url: str,
        model: str = "llama-3.1-8b-instruct",
        *,
        api_key: str | None = None,
        timeout_seconds: float = 15.0,
        allow_private: bool = False,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        validated = validate_webhook_url(base_url, allow_private=allow_private)
        self.base_url = validated.rstrip("/")
        self.model = model
        self.api_key = api_key
        self.timeout_seconds = timeout_seconds
        self._transport = transport

    async def generate(self, system_prompt: str, user_prompt: str) -> str:
        headers: dict[str, str] = {"Content-Type": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": 0.1,
        }
        async with httpx.AsyncClient(
            timeout=self.timeout_seconds,
            transport=self._transport,
        ) as client:
            resp = await client.post(
                f"{self.base_url}/v1/chat/completions",
                headers=headers,
                json=payload,
            )
            resp.raise_for_status()
            data = resp.json()
        return str(data["choices"][0]["message"]["content"]).strip()


class OllamaProvider:
    """Local Ollama provider (/api/chat and /api/embeddings)."""

    provider_name = "ollama"

    def __init__(
        self,
        base_url: str,
        model: str = "llama3.1:8b",
        *,
        embedding_model: str = "nomic-embed-text",
        timeout_seconds: float = 15.0,
        allow_private: bool = False,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        validated = validate_webhook_url(base_url, allow_private=allow_private)
        self.base_url = validated.rstrip("/")
        self.model = model
        self.embedding_model = embedding_model
        self.timeout_seconds = timeout_seconds
        self._transport = transport

    async def generate(self, system_prompt: str, user_prompt: str) -> str:
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "stream": False,
        }
        async with httpx.AsyncClient(
            timeout=self.timeout_seconds,
            transport=self._transport,
        ) as client:
            resp = await client.post(f"{self.base_url}/api/chat", json=payload)
            resp.raise_for_status()
            data = resp.json()
        return str(data["message"]["content"]).strip()

    async def embed(self, text: str) -> list[float]:
        payload = {
            "model": self.embedding_model,
            "prompt": text,
        }
        async with httpx.AsyncClient(
            timeout=self.timeout_seconds,
            transport=self._transport,
        ) as client:
            resp = await client.post(f"{self.base_url}/api/embeddings", json=payload)
            resp.raise_for_status()
            data = resp.json()
        return [float(x) for x in data["embedding"]]


class DeterministicTemplateProvider:
    """Offline zero-network deterministic RCA summary provider."""

    provider_name = "deterministic_template"

    async def generate(self, system_prompt: str, user_prompt: str) -> str:
        evidence_ids = list(dict.fromkeys(_EVIDENCE_TOKEN_RE.findall(user_prompt)))
        top_line = ""
        for line in user_prompt.splitlines():
            stripped = line.strip()
            if stripped.startswith("Top candidate:"):
                top_line = stripped.removeprefix("Top candidate:").strip()
                break

        cited = " ".join(f"[{eid}]" for eid in evidence_ids[:5])
        if top_line and cited:
            return (
                f"Deterministic RCA identified {top_line} as the primary root-cause "
                f"candidate based on {cited}."
            )
        if cited:
            return f"Deterministic RCA summary grounded in observed evidence {cited}."
        return "Deterministic RCA completed with no verifiable evidence items."


def build_llm_provider(config: LlmConfig | dict[str, Any] | None = None) -> LLMProvider:
    """Instantiate configured LLMProvider, defaulting to DeterministicTemplateProvider."""
    if config is None:
        provider_env = os.environ.get("AI_PROVIDER", "disabled").strip().lower()
        if provider_env not in ("vllm", "ollama", "disabled"):
            provider_env = "disabled"
        cfg = LlmConfig(
            provider=provider_env,  # type: ignore[arg-type]
            base_url=os.environ.get("AI_LLM_BASE_URL", ""),
            model=os.environ.get("AI_LLM_MODEL", "llama-3.1-8b-instruct"),
            embedding_model=os.environ.get("AI_EMBEDDING_MODEL", "nomic-embed-text"),
            api_key=os.environ.get("AI_LLM_API_KEY") or None,
            allow_private=os.environ.get("AI_ALLOW_PRIVATE", "false").lower() == "true",
        )
    elif isinstance(config, dict):
        cfg = LlmConfig.model_validate(config)
    else:
        cfg = config

    if cfg.provider == "vllm" and cfg.base_url:
        return VLLMProvider(
            cfg.base_url,
            model=cfg.model,
            api_key=cfg.api_key,
            timeout_seconds=cfg.timeout_seconds,
            allow_private=cfg.allow_private,
        )
    if cfg.provider == "ollama" and cfg.base_url:
        return OllamaProvider(
            cfg.base_url,
            model=cfg.model,
            embedding_model=cfg.embedding_model,
            timeout_seconds=cfg.timeout_seconds,
            allow_private=cfg.allow_private,
        )
    return DeterministicTemplateProvider()
