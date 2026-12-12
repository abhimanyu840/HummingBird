"""Async Dynatrace Environment v2 client with nextPageKey pagination, 429 backoff, and SSRF."""

from __future__ import annotations

import asyncio
import ipaddress
import logging
import random
import socket
from collections.abc import Awaitable, Callable
from typing import Any
from urllib.parse import urlparse

import httpx
from pydantic import BaseModel, Field

logger = logging.getLogger("hummingbird.connectors.dynatrace")


class DynatraceSSRFError(ValueError):
    """Raised when a Dynatrace base URL fails SSRF validation."""


class DynatraceClientError(RuntimeError):
    """Raised when Dynatrace Environment v2 API requests fail after retries."""


def _validate_base_url(url: str, *, allow_private: bool) -> str:
    try:
        from app.ssrf import (  # type: ignore[import-not-found]
            SSRFValidationError,
            validate_webhook_url,
        )
    except ImportError:
        try:
            from api.app.ssrf import (  # type: ignore[import-not-found]
                SSRFValidationError,
                validate_webhook_url,
            )
        except ImportError:
            return _fallback_validate_url(url, allow_private=allow_private)

    try:
        return validate_webhook_url(url, allow_private=allow_private)
    except SSRFValidationError as exc:
        raise DynatraceSSRFError(str(exc)) from exc


def _fallback_validate_url(url: str, *, allow_private: bool) -> str:
    raw = (url or "").strip()
    if not raw:
        raise DynatraceSSRFError("Dynatrace base URL is required")
    parsed = urlparse(raw)
    scheme = (parsed.scheme or "").lower()
    if scheme not in ("http", "https"):
        raise DynatraceSSRFError(f"Unsupported Dynatrace URL scheme {scheme!r}")
    hostname = parsed.hostname
    if not hostname:
        raise DynatraceSSRFError("Dynatrace URL must include a hostname")
    if allow_private:
        return raw
    port = parsed.port or (443 if scheme == "https" else 80)
    try:
        addr_infos = socket.getaddrinfo(hostname, port, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise DynatraceSSRFError(
            f"Unable to resolve Dynatrace hostname {hostname!r}: {exc}"
        ) from exc
    if not addr_infos:
        raise DynatraceSSRFError(f"No DNS records returned for {hostname!r}")
    for info in addr_infos:
        ip_str = info[4][0].split("%", 1)[0]
        ip_obj = ipaddress.ip_address(ip_str)
        if isinstance(ip_obj, ipaddress.IPv6Address) and ip_obj.ipv4_mapped is not None:
            ip_obj = ip_obj.ipv4_mapped
        if (
            ip_obj.is_loopback
            or ip_obj.is_link_local
            or ip_obj.is_private
            or ip_obj.is_unspecified
            or ip_obj.is_multicast
            or ip_obj.is_reserved
        ):
            raise DynatraceSSRFError(
                f"Dynatrace target {hostname!r} resolves to disallowed IP {ip_obj}"
            )
    return raw


class DynatraceConfig(BaseModel):
    """Configuration for read-only Dynatrace Environment v2 / Smartscape polling."""

    base_url: str = Field(min_length=1)
    api_token: str = Field(min_length=1, repr=False)
    allow_private: bool = False
    timeout_seconds: float = Field(default=15.0, gt=0.0, le=120.0)
    max_retries: int = Field(default=3, ge=0, le=10)
    max_retry_sleep_seconds: float = Field(default=10.0, gt=0.0, le=60.0)
    page_size: int = Field(default=200, ge=1, le=500)
    max_pages: int = Field(default=100, ge=1, le=1000)


class DynatraceClient:
    """Async read-only client for Dynatrace Environment v2 API."""

    def __init__(
        self,
        config: DynatraceConfig,
        *,
        transport: httpx.AsyncBaseTransport | None = None,
        sleep_fn: Callable[[float], Awaitable[None]] | None = None,
    ) -> None:
        self.config = config
        self._base_url = _validate_base_url(
            config.base_url,
            allow_private=config.allow_private,
        ).rstrip("/")
        self._transport = transport
        self._sleep = sleep_fn or asyncio.sleep
        self._client: httpx.AsyncClient | None = None

    async def __aenter__(self) -> DynatraceClient:
        headers = {
            "Accept": "application/json",
            "Authorization": f"Api-Token {self.config.api_token}",
        }
        self._client = httpx.AsyncClient(
            base_url=self._base_url,
            headers=headers,
            timeout=self.config.timeout_seconds,
            transport=self._transport,
        )
        return self

    async def __aexit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        if self._client is not None:
            await self._client.aclose()
            self._client = None

    def _compute_retry_delay(self, response: httpx.Response, attempt: int) -> float:
        retry_after_raw = response.headers.get("Retry-After")
        base_delay: float | None = None
        if retry_after_raw is not None:
            try:
                parsed = float(retry_after_raw.strip())
                if parsed >= 0.0:
                    base_delay = parsed
            except ValueError:
                base_delay = None
        if base_delay is None:
            base_delay = 0.5 * (2**attempt)
        jitter = random.uniform(0.0, 0.25)
        return min(base_delay + jitter, self.config.max_retry_sleep_seconds)

    async def _get_with_retry(
        self,
        path: str,
        params: dict[str, str | int],
    ) -> dict[str, Any]:
        if self._client is None:
            raise RuntimeError("DynatraceClient must be used as an async context manager")

        for attempt in range(self.config.max_retries + 1):
            response = await self._client.get(path, params=params)
            if response.status_code == 429:
                if attempt >= self.config.max_retries:
                    raise DynatraceClientError(
                        f"Dynatrace rate limit exceeded after {self.config.max_retries} retries"
                    )
                delay = self._compute_retry_delay(response, attempt)
                logger.warning(
                    "Dynatrace HTTP 429 on %s; retrying in %.2fs (attempt %d/%d)",
                    path,
                    delay,
                    attempt + 1,
                    self.config.max_retries,
                )
                await self._sleep(delay)
                continue

            if response.status_code >= 500 and attempt < self.config.max_retries:
                delay = min(0.5 * (2**attempt), self.config.max_retry_sleep_seconds)
                logger.warning(
                    "Dynatrace HTTP %d on %s; retrying in %.2fs",
                    response.status_code,
                    path,
                    delay,
                )
                await self._sleep(delay)
                continue

            if response.status_code >= 400:
                raise DynatraceClientError(
                    f"Dynatrace HTTP {response.status_code} on {path}"
                )

            payload = response.json()
            if not isinstance(payload, dict):
                raise DynatraceClientError("Unexpected Dynatrace response: expected JSON object")
            return payload

        raise DynatraceClientError("Dynatrace request failed")

    async def _paginate(
        self,
        path: str,
        result_key: str,
        initial_params: dict[str, str | int],
    ) -> list[dict[str, Any]]:
        rows: list[dict[str, Any]] = []
        params: dict[str, str | int] = dict(initial_params)
        for _ in range(self.config.max_pages):
            payload = await self._get_with_retry(path, params)
            items = payload.get(result_key, [])
            if not isinstance(items, list):
                raise DynatraceClientError(
                    f"Unexpected Dynatrace response: {result_key!r} is not a list"
                )
            rows.extend(item for item in items if isinstance(item, dict))
            next_key = payload.get("nextPageKey")
            if not isinstance(next_key, str) or not next_key.strip():
                break
            params = {"nextPageKey": next_key.strip()}
        return rows

    async def fetch_entities(
        self,
        *,
        entity_selector: str = "type(HOST),type(SERVICE),type(PROCESS_GROUP)",
        fields: str = "+fromRelationships,+toRelationships,+properties",
        from_time: str | None = None,
    ) -> list[dict[str, Any]]:
        """Fetch monitored entities and Smartscape relationships from /api/v2/entities."""
        params: dict[str, str | int] = {
            "entitySelector": entity_selector,
            "fields": fields,
            "pageSize": self.config.page_size,
        }
        if from_time:
            params["from"] = from_time
        return await self._paginate("/api/v2/entities", "entities", params)

    async def fetch_metrics(
        self,
        metric_selector: str,
        *,
        from_time: str = "now-15m",
        resolution: str = "1m",
    ) -> list[dict[str, Any]]:
        """Query read-only metrics from /api/v2/metrics/query."""
        params: dict[str, str | int] = {
            "metricSelector": metric_selector,
            "from": from_time,
            "resolution": resolution,
        }
        return await self._paginate("/api/v2/metrics/query", "result", params)

    async def fetch_problems(
        self,
        *,
        from_time: str | None = None,
    ) -> list[dict[str, Any]]:
        """Fetch active/recent problems from /api/v2/problems."""
        params: dict[str, str | int] = {"pageSize": self.config.page_size}
        if from_time:
            params["from"] = from_time
        return await self._paginate("/api/v2/problems", "problems", params)
