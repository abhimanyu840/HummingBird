"""Async ManageEngine OpManager REST client with apikey header, pagination, and SSRF guard."""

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

logger = logging.getLogger("hummingbird.connectors.manageengine")


class OpManagerSSRFError(ValueError):
    """Raised when an OpManager base URL fails SSRF validation."""


class OpManagerClientError(RuntimeError):
    """Raised when OpManager REST API requests fail after retries."""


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
        raise OpManagerSSRFError(str(exc)) from exc


def _fallback_validate_url(url: str, *, allow_private: bool) -> str:
    raw = (url or "").strip()
    if not raw:
        raise OpManagerSSRFError("OpManager base URL is required")
    parsed = urlparse(raw)
    scheme = (parsed.scheme or "").lower()
    if scheme not in ("http", "https"):
        raise OpManagerSSRFError(f"Unsupported OpManager URL scheme {scheme!r}")
    hostname = parsed.hostname
    if not hostname:
        raise OpManagerSSRFError("OpManager URL must include a hostname")
    if allow_private:
        return raw
    port = parsed.port or (443 if scheme == "https" else 80)
    try:
        addr_infos = socket.getaddrinfo(hostname, port, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise OpManagerSSRFError(
            f"Unable to resolve OpManager hostname {hostname!r}: {exc}"
        ) from exc
    if not addr_infos:
        raise OpManagerSSRFError(f"No DNS records returned for {hostname!r}")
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
            raise OpManagerSSRFError(
                f"OpManager target {hostname!r} resolves to disallowed IP {ip_obj}"
            )
    return raw


class OpManagerConfig(BaseModel):
    """Configuration for read-only ManageEngine OpManager REST polling."""

    base_url: str = Field(min_length=1)
    api_key: str = Field(min_length=1, repr=False)
    allow_private: bool = False
    timeout_seconds: float = Field(default=15.0, gt=0.0, le=120.0)
    max_retries: int = Field(default=3, ge=0, le=10)
    max_retry_sleep_seconds: float = Field(default=10.0, gt=0.0, le=60.0)
    page_size: int = Field(default=200, ge=1, le=1000)
    max_pages: int = Field(default=100, ge=1, le=1000)


class OpManagerClient:
    """Async read-only client for ManageEngine OpManager REST API."""

    def __init__(
        self,
        config: OpManagerConfig,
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

    async def __aenter__(self) -> OpManagerClient:
        headers = {
            "Accept": "application/json",
            "apikey": self.config.api_key,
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
    ) -> Any:
        if self._client is None:
            raise RuntimeError("OpManagerClient must be used as an async context manager")

        for attempt in range(self.config.max_retries + 1):
            response = await self._client.get(path, params=params)
            if response.status_code == 429:
                if attempt >= self.config.max_retries:
                    raise OpManagerClientError(
                        f"OpManager rate limit exceeded after {self.config.max_retries} retries"
                    )
                delay = self._compute_retry_delay(response, attempt)
                logger.warning(
                    "OpManager HTTP 429 on %s; retrying in %.2fs (attempt %d/%d)",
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
                    "OpManager HTTP %d on %s; retrying in %.2fs",
                    response.status_code,
                    path,
                    delay,
                )
                await self._sleep(delay)
                continue

            if response.status_code >= 400:
                raise OpManagerClientError(
                    f"OpManager HTTP {response.status_code} on {path}"
                )

            return response.json()

        raise OpManagerClientError("OpManager request failed")

    async def _paginate(self, path: str) -> list[dict[str, Any]]:
        rows: list[dict[str, Any]] = []
        for page in range(1, self.config.max_pages + 1):
            payload = await self._get_with_retry(
                path,
                {"rows": self.config.page_size, "page": page},
            )
            if isinstance(payload, list):
                chunk = [item for item in payload if isinstance(item, dict)]
                rows.extend(chunk)
                if len(chunk) < self.config.page_size:
                    break
                continue

            if not isinstance(payload, dict):
                raise OpManagerClientError("Unexpected OpManager response payload")

            raw_items = payload.get("rows")
            if raw_items is None:
                raw_items = payload.get("alarms") or payload.get("interfaces") or []
            if not isinstance(raw_items, list):
                raise OpManagerClientError("Unexpected OpManager response: rows is not a list")

            chunk = [item for item in raw_items if isinstance(item, dict)]
            rows.extend(chunk)
            total = payload.get("total")
            if isinstance(total, int) and len(rows) >= total:
                break
            if len(chunk) < self.config.page_size:
                break
        return rows

    async def fetch_devices(self) -> list[dict[str, Any]]:
        """Fetch managed devices from /api/json/device/listDevices."""
        return await self._paginate("/api/json/device/listDevices")

    async def fetch_interfaces(self) -> list[dict[str, Any]]:
        """Fetch device interfaces from /api/json/device/listInterfaces."""
        return await self._paginate("/api/json/device/listInterfaces")

    async def fetch_alarms(self) -> list[dict[str, Any]]:
        """Fetch active alarms from /api/json/alarm/listAlarms."""
        return await self._paginate("/api/json/alarm/listAlarms")
