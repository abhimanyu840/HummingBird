"""Tests for alert evaluator correlation and topology/CMDB-diff/ServiceNow API endpoints."""

from __future__ import annotations

import socket
import sys
import types
from collections.abc import Awaitable, Callable
from contextlib import contextmanager
from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

import httpx
import pytest
from ai.tests.test_correlation import InMemoryCorrelationCursor
from fastapi.testclient import TestClient

from app.auth import AuthContext, TokenVerifier, get_token_verifier
from app.config import Settings
from app.evaluator import evaluate_once
from app.main import create_app
from app.routers.topology import (
    CmdbDiffEntity,
    CmdbDiffResponse,
    CorrelatedIncidentSummary,
    TopologyEdge,
    TopologyNode,
    TopologyResponse,
    get_topology_store,
)

TENANT_A = uuid4()
TENANT_SPOOF = uuid4()
RAW_TOKEN = "hb-test-topology-token"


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

    # 5 rules x 20 hosts = 100 firings across 2 clusters -> 2 incidents, 2 posts, 100 evidence
    assert len(cursor.incidents) == 2
    assert len(triggered) == 2
    assert len(webhook_posts) == 2
    assert len(cursor.incident_alerts) == 100


class _FakeTokenVerifier(TokenVerifier):
    async def verify_token(self, token_hash: str) -> AuthContext | None:
        return AuthContext(tenant_id=TENANT_A)


class _FakeTopologyStore:
    def __init__(self) -> None:
        self.tx_tenants: list[UUID] = []
        now = datetime(2026, 12, 5, 12, 0, 0, tzinfo=UTC)
        self.node_1 = TopologyNode(
            id=str(uuid4()),
            entity_type="host",
            external_id="host-01",
            name="web-01.prod.local",
            attributes={"cmdb_sys_id": "ci-001", "host.name": "web-01.prod.local"},
            last_seen_at=now,
            active_incident_count=1,
            max_severity="critical",
        )
        self.node_2 = TopologyNode(
            id=str(uuid4()),
            entity_type="host",
            external_id="host-02",
            name="db-01.prod.local",
            attributes={"host.name": "db-01.prod.local"},
            last_seen_at=now,
        )
        self.node_3 = TopologyNode(
            id=str(uuid4()),
            entity_type="cmdb_ci",
            external_id="servicenow:ci-999",
            name="orphan-ci.prod.local",
            attributes={"cmdb_sys_id": "ci-999"},
            last_seen_at=now,
        )
        self.edge = TopologyEdge(
            id=str(uuid4()),
            source=self.node_1.id,
            target=self.node_2.id,
            relationship_type="depends_on",
            confidence=1.0,
            source_system="servicenow",
        )
        self.incident = CorrelatedIncidentSummary(
            id=str(uuid4()),
            title="High CPU on web-01",
            status="open",
            severity="critical",
            root_cause_entity_id=self.node_1.id,
            host_id="host-01",
            summary="avg(cpu) > 0.9",
            alert_count=12,
            created_at=now,
            updated_at=now,
        )

    async def get_topology(self, tenant_id: UUID, limit: int = 500) -> TopologyResponse:
        return TopologyResponse(
            tenant_id=str(tenant_id),
            nodes=[self.node_1, self.node_2, self.node_3],
            edges=[self.edge],
            incidents=[self.incident],
        )

    async def get_cmdb_diff(self, tenant_id: UUID) -> CmdbDiffResponse:
        return CmdbDiffResponse(
            tenant_id=str(tenant_id),
            matched_count=1,
            monitored_missing_from_cmdb=[
                CmdbDiffEntity(
                    id=self.node_2.id,
                    entity_type=self.node_2.entity_type,
                    external_id=self.node_2.external_id,
                    name=self.node_2.name,
                    attributes=self.node_2.attributes,
                    last_seen_at=self.node_2.last_seen_at,
                )
            ],
            cmdb_unmonitored=[
                CmdbDiffEntity(
                    id=self.node_3.id,
                    entity_type=self.node_3.entity_type,
                    external_id=self.node_3.external_id,
                    name=self.node_3.name,
                    attributes=self.node_3.attributes,
                    last_seen_at=self.node_3.last_seen_at,
                )
            ],
        )

    async def run_in_tx(self, tenant_id: UUID, fn: Callable[[Any], Any]) -> Any:
        self.tx_tenants.append(tenant_id)
        return fn(object())

    async def run_async_in_tx(
        self, tenant_id: UUID, fn: Callable[[Any], Awaitable[Any]]
    ) -> Any:
        self.tx_tenants.append(tenant_id)
        return await fn(object())


def _make_topology_client() -> tuple[TestClient, _FakeTopologyStore]:
    cfg = Settings(
        pg_app_dsn="postgresql://unused",
        ch_host="127.0.0.1",
        ch_port=8123,
        ch_user="default",
        ch_password="",
        ch_db="hummingbird",
        cors_origins=["http://localhost:5173"],
    )
    app = create_app(cfg)
    store = _FakeTopologyStore()
    app.dependency_overrides[get_token_verifier] = lambda: _FakeTokenVerifier()
    app.dependency_overrides[get_topology_store] = lambda: store
    return TestClient(app), store


def _auth_headers() -> dict[str, str]:
    return {
        "Authorization": f"Bearer {RAW_TOKEN}",
        "X-Tenant-ID": str(TENANT_SPOOF),
    }


def test_get_topology_returns_nodes_edges_and_incidents() -> None:
    client, _ = _make_topology_client()
    resp = client.get("/api/v1/topology", headers=_auth_headers())
    assert resp.status_code == 200
    body = resp.json()
    assert body["tenant_id"] == str(TENANT_A)
    assert len(body["nodes"]) == 3
    assert body["nodes"][0]["active_incident_count"] == 1
    assert body["nodes"][0]["max_severity"] == "critical"
    assert len(body["edges"]) == 1
    assert body["incidents"][0]["alert_count"] == 12


def test_get_cmdb_diff_returns_matched_and_unmatched_counts() -> None:
    client, _ = _make_topology_client()
    resp = client.get("/api/v1/topology/cmdb-diff", headers=_auth_headers())
    assert resp.status_code == 200
    body = resp.json()
    assert body["tenant_id"] == str(TENANT_A)
    assert body["matched_count"] == 1
    assert len(body["monitored_missing_from_cmdb"]) == 1
    assert body["monitored_missing_from_cmdb"][0]["external_id"] == "host-02"
    assert len(body["cmdb_unmonitored"]) == 1
    assert body["cmdb_unmonitored"][0]["external_id"] == "servicenow:ci-999"


def test_servicenow_sync_ssrf_and_webhook_ingest(monkeypatch: pytest.MonkeyPatch) -> None:
    client, store = _make_topology_client()

    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda host, port, type=0: (
            [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("127.0.0.1", 80))]
            if host == "127.0.0.1"
            else [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))]
        ),
    )

    blocked = client.post(
        "/api/v1/connectors/servicenow/sync",
        json={"instance_url": "http://127.0.0.1/now", "allow_private": False},
        headers=_auth_headers(),
    )
    assert blocked.status_code == 422

    # Provide stub connectors.servicenow modules so 04-03 tests run independently of 04-01
    connectors_mod = types.ModuleType("connectors")
    snow_mod = types.ModuleType("connectors.servicenow")
    client_mod = types.ModuleType("connectors.servicenow.client")
    sync_mod = types.ModuleType("connectors.servicenow.sync")

    class _StubConfig:
        def __init__(self, **kwargs: Any) -> None:
            self.kwargs = kwargs

    class _StubClient:
        def __init__(self, config: _StubConfig) -> None:
            self.config = config

        async def __aenter__(self) -> _StubClient:
            return self

        async def __aexit__(self, *args: Any) -> None:
            return None

    async def _stub_sync(
        conn: Any, tenant_id: str, snow_client: Any, *, connector_name: str = "servicenow-default"
    ) -> dict[str, Any]:
        return {"cis_synced": 4, "rels_synced": 2, "connector_name": connector_name}

    def _stub_webhook(conn: Any, tenant_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        return {"ingested": 1, "sys_id": payload.get("sys_id")}

    client_mod.ServiceNowConfig = _StubConfig  # type: ignore[attr-defined]
    client_mod.ServiceNowClient = _StubClient  # type: ignore[attr-defined]
    sync_mod.sync_servicenow_cmdb = _stub_sync  # type: ignore[attr-defined]
    sync_mod.ingest_servicenow_webhook = _stub_webhook  # type: ignore[attr-defined]

    monkeypatch.setitem(sys.modules, "connectors", connectors_mod)
    monkeypatch.setitem(sys.modules, "connectors.servicenow", snow_mod)
    monkeypatch.setitem(sys.modules, "connectors.servicenow.client", client_mod)
    monkeypatch.setitem(sys.modules, "connectors.servicenow.sync", sync_mod)

    synced = client.post(
        "/api/v1/connectors/servicenow/sync",
        json={"instance_url": "https://example.service-now.com", "connector_name": "snow-prod"},
        headers=_auth_headers(),
    )
    assert synced.status_code == 200
    assert synced.json()["tenant_id"] == str(TENANT_A)
    assert synced.json()["result"]["cis_synced"] == 4

    hook = client.post(
        "/api/v1/connectors/servicenow/webhook",
        json={"sys_id": "ci-555", "name": "api-01"},
        headers=_auth_headers(),
    )
    assert hook.status_code == 200
    assert hook.json()["result"]["sys_id"] == "ci-555"
    assert store.tx_tenants == [TENANT_A, TENANT_A]


@pytest.mark.anyio
async def test_servicenow_create_ci_posts_and_returns_sys_id(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from connectors.servicenow.client import ServiceNowClient, ServiceNowConfig

    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda host, port, type=0: [
            (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))
        ],
    )

    attempts = 0
    seen_requests: list[tuple[str, str]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        seen_requests.append((request.method, request.url.path))
        if attempts == 1:
            return httpx.Response(503, json={"error": "temporary"})
        return httpx.Response(
            201,
            json={"result": {"sys_id": "snow-sys-123", "name": "web-02.prod.local"}},
        )

    async def _no_sleep(_seconds: float) -> None:
        return None

    cfg = ServiceNowConfig(
        instance_url="https://example.service-now.com",
        bearer_token="test-token",
        max_retries=2,
    )
    async with ServiceNowClient(
        cfg,
        transport=httpx.MockTransport(handler),
        sleep_fn=_no_sleep,
    ) as snow:
        created = await snow.create_ci(
            {"name": "web-02.prod.local", "host_name": "web-02"},
            table="cmdb_ci_linux_server",
        )

    assert created["sys_id"] == "snow-sys-123"
    assert seen_requests == [
        ("POST", "/api/now/table/cmdb_ci_linux_server"),
        ("POST", "/api/now/table/cmdb_ci_linux_server"),
    ]


@pytest.mark.anyio
async def test_servicenow_create_ci_rejects_invalid_table(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from connectors.servicenow.client import ServiceNowClient, ServiceNowConfig

    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda host, port, type=0: [
            (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))
        ],
    )

    cfg = ServiceNowConfig(instance_url="https://example.service-now.com")
    async with ServiceNowClient(
        cfg,
        transport=httpx.MockTransport(lambda _req: httpx.Response(200, json={"result": {}})),
    ) as snow:
        for bad_table in ("", "../cmdb_ci", "cmdb_ci;drop", "CMDB_CI"):
            with pytest.raises(ValueError, match="Invalid ServiceNow table name"):
                await snow.create_ci({"name": "x"}, table=bad_table)
