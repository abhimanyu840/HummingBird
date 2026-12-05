"""Tests for alert evaluator correlation and topology/CMDB-diff/ServiceNow API endpoints."""

from __future__ import annotations

import socket
from contextlib import contextmanager
from datetime import UTC, datetime
from typing import Any
from uuid import uuid4

import httpx
import pytest

from ai.tests.test_correlation import InMemoryCorrelationCursor
from app.config import Settings
from app.evaluator import evaluate_once

TENANT_A = uuid4()


@pytest.mark.anyio
async def test_evaluator_collapses_100_correlated_firings_into_at_most_5_incidents(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    cursor = InMemoryCorrelationCursor()
    # Build 2 connected topology clusters (each 10 hosts within 2 hops)
    host_ids: list[str] = []
    for c_idx in range(2):
        root_id = str(uuid4())
        root_host = f"eval-cluster-{c_idx}-root"
        cursor.add_entity(root_id, root_host)
        host_ids.append(root_host)
        for n_idx in range(1, 10):
            node_id = str(uuid4())
            node_host = f"eval-cluster-{c_idx}-node-{n_idx}"
            cursor.add_entity(node_id, node_host)
            cursor.add_edge(root_id, node_id)
            host_ids.append(node_host)

    rules = [
        (uuid4(), f"Rule {i}", f"metric.{i}", ">", 0.8, 300, "avg", "critical")
        for i in range(5)
    ]
    webhook_posts: list[str] = []

    class EvalCursor(InMemoryCorrelationCursor):
        def __init__(self) -> None:
            super().__init__()
            self.entities = cursor.entities
            self.relationships = cursor.relationships
            self.incidents = cursor.incidents
            self.incident_alerts = cursor.incident_alerts

        def __enter__(self) -> EvalCursor:
            return self

        def __exit__(self, *args: Any) -> None:
            return None

        def execute(self, sql: str, params: Any = None) -> None:
            if "list_active_tenant_ids" in sql:
                self._rows = [(TENANT_A,)]
            elif "FROM alert_rules" in sql:
                self._rows = rules
            elif "FROM webhook_targets" in sql:
                self._rows = [("https://hooks.example.com/notify",)]
            else:
                super().execute(sql, params)

    @contextmanager
    def fake_pg_connect(_dsn: str) -> Any:
        class _Conn:
            def cursor(self) -> EvalCursor:
                return EvalCursor()

            @contextmanager
            def transaction(self) -> Any:
                yield self

        yield _Conn()

    class FakeCHResult:
        def __init__(self, rows: list[tuple[str, float]]) -> None:
            self.result_rows = rows

    class FakeCHClient:
        def query(self, sql: str, parameters: dict[str, Any]) -> FakeCHResult:
            # Return all 20 hosts exceeding threshold for each of the 5 rules = 100 firings
            return FakeCHResult([(h, 0.95) for h in host_ids])

        def close(self) -> None:
            return None

    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda host, port, type=0: [
            (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))
        ],
    )

    def handler(request: httpx.Request) -> httpx.Response:
        webhook_posts.append(str(request.url))
        return httpx.Response(200, json={"ok": True})

    cfg = Settings(
        pg_app_dsn="postgresql://unused",
        ch_host="127.0.0.1",
        ch_port=8123,
        ch_user="default",
        ch_password="",
        ch_db="hummingbird",
        cors_origins=["http://localhost:5173"],
    )

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http_client:
        triggered = await evaluate_once(
            cfg,
            pg_connect=fake_pg_connect,
            ch_connect=lambda _cfg: FakeCHClient(),
            http_client=http_client,
            allow_private_webhooks=False,
            now=datetime(2026, 12, 5, 12, 0, 0, tzinfo=UTC),
        )

    # 5 rules x 20 hosts = 100 firings across 2 clusters -> 2 incidents, 2 webhook posts, 100 evidence
    assert len(cursor.incidents) == 2
    assert len(triggered) == 2
    assert len(webhook_posts) == 2
    assert len(cursor.incident_alerts) == 100
