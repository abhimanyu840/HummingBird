"""Tests for ServiceNow Table API client, mock server, and Postgres RLS sync."""

from __future__ import annotations

import logging
from urllib.parse import parse_qs, urlparse

import httpx
import pytest
from connectors.servicenow.client import (
    ServiceNowClient,
    ServiceNowConfig,
    ServiceNowSSRFError,
)
from connectors.servicenow.mock_server import MockServiceNowServer


@pytest.mark.anyio
async def test_client_pagination_and_watermark() -> None:
    seen_queries: list[dict[str, list[str]]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        parsed = urlparse(str(request.url))
        qs = parse_qs(parsed.query)
        seen_queries.append(qs)
        offset = int(qs.get("sysparm_offset", ["0"])[0])
        if offset == 0:
            rows = [
                {"sys_id": "ci-1", "name": "web-01", "sys_updated_on": "2026-12-05 10:00:00"},
                {"sys_id": "ci-2", "name": "web-02", "sys_updated_on": "2026-12-05 10:05:00"},
            ]
        else:
            rows = [
                {"sys_id": "ci-3", "name": "db-01", "sys_updated_on": "2026-12-05 10:10:00"},
            ]
        return httpx.Response(200, json={"result": rows})

    transport = httpx.MockTransport(handler)
    cfg = ServiceNowConfig(
        instance_url="http://127.0.0.1:9999",
        bearer_token="secret-token",
        allow_private=True,
        page_limit=2,
    )
    async with ServiceNowClient(cfg, transport=transport) as client:
        cis = await client.fetch_cis(watermark="2026-12-05 09:00:00")

    assert [row["sys_id"] for row in cis] == ["ci-1", "ci-2", "ci-3"]
    assert len(seen_queries) == 2
    assert seen_queries[0]["sysparm_limit"] == ["2"]
    assert seen_queries[0]["sysparm_offset"] == ["0"]
    assert seen_queries[0]["sysparm_query"] == [
        "sys_updated_on>=2026-12-05 09:00:00^ORDERBYsys_updated_on"
    ]
    assert seen_queries[1]["sysparm_offset"] == ["2"]


@pytest.mark.anyio
async def test_client_429_retry_after() -> None:
    attempts = 0
    sleep_calls: list[float] = []

    async def fake_sleep(delay: float) -> None:
        sleep_calls.append(delay)

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            return httpx.Response(429, headers={"Retry-After": "2"}, json={"error": "rate limit"})
        return httpx.Response(
            200,
            json={
                "result": [
                    {
                        "sys_id": "ci-1",
                        "name": "web-01",
                        "sys_updated_on": "2026-12-05 10:00:00",
                    }
                ]
            },
        )

    transport = httpx.MockTransport(handler)
    cfg = ServiceNowConfig(
        instance_url="http://127.0.0.1:9999",
        allow_private=True,
        max_retries=3,
        max_retry_sleep_seconds=5.0,
    )
    async with ServiceNowClient(cfg, transport=transport, sleep_fn=fake_sleep) as client:
        cis = await client.fetch_cis()

    assert attempts == 2
    assert len(cis) == 1
    assert len(sleep_calls) == 1
    assert 2.0 <= sleep_calls[0] <= 5.0


@pytest.mark.anyio
async def test_client_ssrf_and_no_secret_logging(caplog: pytest.LogCaptureFixture) -> None:
    cfg_blocked = ServiceNowConfig(
        instance_url="http://127.0.0.1:8080",
        bearer_token="super-secret-bearer-value",
        allow_private=False,
    )
    with pytest.raises(ServiceNowSSRFError):
        async with ServiceNowClient(cfg_blocked) as client:
            await client.fetch_cis()

    with caplog.at_level(logging.DEBUG, logger="hummingbird.connectors.servicenow"):
        cfg_ok = ServiceNowConfig(
            instance_url="http://127.0.0.1:8080",
            bearer_token="super-secret-bearer-value",
            password="super-secret-password",
            allow_private=True,
        )
        transport = httpx.MockTransport(lambda req: httpx.Response(200, json={"result": []}))
        async with ServiceNowClient(cfg_ok, transport=transport) as client:
            await client.fetch_cis()

    assert "super-secret-bearer-value" not in caplog.text
    assert "super-secret-password" not in caplog.text
    assert "super-secret-bearer-value" not in repr(cfg_ok)
    assert "super-secret-password" not in repr(cfg_ok)


@pytest.mark.anyio
async def test_mock_servicenow_server_end_to_end() -> None:
    with MockServiceNowServer() as server:
        cfg = ServiceNowConfig(
            instance_url=server.base_url,
            bearer_token="mock-token",
            allow_private=True,
            page_limit=2,
        )
        async with ServiceNowClient(cfg) as client:
            all_cis = await client.fetch_cis()
            all_rels = await client.fetch_relationships()
            inc_cis = await client.fetch_cis(watermark="2026-12-05 11:00:00")

    assert len(all_cis) >= 3
    assert len(all_rels) >= 2
    assert len(inc_cis) >= 1
    assert all(row["sys_updated_on"] >= "2026-12-05 11:00:00" for row in inc_cis)
