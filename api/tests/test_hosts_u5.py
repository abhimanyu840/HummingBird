"""Unit, RBAC, truthfulness, RLS, and audit tests for Phase 26 (U5) host APIs."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import MagicMock, patch
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient

from app.audit import get_audit_logger
from app.auth import AuthContext, get_token_verifier, hash_bearer_token
from app.config import Settings
from app.main import create_app
from app.routers.connections import get_connections_store
from app.routers.hosts import (
    BulkTagsRequest,
    HostMetadataUpdate,
    MaintenanceWindowCreate,
    MaintenanceWindowItem,
    PostgresHostsMetadataStore,
    get_hosts_metadata_store,
)
from app.storage import (
    ClickHouseTelemetryStorage,
    HostSummary,
    LogEntry,
    get_telemetry_storage,
)

TENANT_A = uuid4()
TENANT_B = uuid4()
ACTOR_A = uuid4()


class _FakeTokenVerifier:
    def __init__(self, role: str, tenant_id: UUID = TENANT_A) -> None:
        self._role = role
        self._tenant_id = tenant_id

    async def verify_token(self, token_hash: str) -> AuthContext | None:
        if token_hash == hash_bearer_token("valid-token"):
            return AuthContext(
                tenant_id=self._tenant_id,
                actor_id=ACTOR_A,
                role=self._role,
            )
        return None


class _FakeAuditLogger:
    def __init__(self) -> None:
        self.events: list[tuple[Any, ...]] = []

    async def log(
        self,
        tenant_id: UUID,
        actor_id: UUID | None,
        action: str,
        resource_type: str,
        resource_id: str,
        metadata: dict[str, Any] | None = None,
    ) -> str:
        self.events.append(
            (tenant_id, actor_id, action, resource_type, resource_id, metadata or {})
        )
        return str(uuid4())


class _FakeTelemetryStorage:
    def __init__(self, hosts: list[HostSummary] | None = None) -> None:
        self.hosts = hosts or []
        self.logs: list[LogEntry] = []
        self.queried_tenants: list[UUID] = []

    async def query_hosts(
        self,
        tenant_id: UUID,
        window_minutes: int,
        include_simulated: bool = False,
    ) -> list[HostSummary]:
        self.queried_tenants.append(tenant_id)
        return list(self.hosts)

    async def query_host_resource_gauges(
        self,
        tenant_id: UUID,
    ) -> dict[str, dict[str, float]]:
        return {}

    async def query_logs(
        self,
        tenant_id: UUID,
        host_id: str | None,
        severity: str | None,
        search: str | None,
        window_minutes: int,
        limit: int,
    ) -> list[LogEntry]:
        return [log for log in self.logs if host_id is None or log.host_id == host_id][:limit]


class _FakeHostsMetadataStore:
    def __init__(self) -> None:
        self.metadata: dict[str, dict[str, Any]] = {}
        self.decommissioned: set[str] = set()
        self.entities: dict[str, dict[str, Any]] = {}
        self.open_problems: dict[str, int] = {}
        self.windows: dict[str, MaintenanceWindowItem] = {}
        self.detail_problems: list[dict[str, Any]] = []
        self.recent_changes: list[dict[str, Any]] = []
        self.topology_neighbors: list[dict[str, Any]] = []
        self.agent_info: dict[str, Any] | None = None

    async def get_fleet_enrichment(self, tenant_id: UUID) -> dict[str, Any]:
        now = datetime.now(UTC)
        active = [
            w
            for w in self.windows.values()
            if w.cancelled_at is None and w.starts_at <= now < w.ends_at
        ]
        return {
            "metadata": self.metadata,
            "decommissioned": self.decommissioned,
            "entities": self.entities,
            "open_problems": self.open_problems,
            "maintenance": active,
            "agents": {},
        }

    async def get_host_detail_context(self, tenant_id: UUID, host_id: str) -> dict[str, Any]:
        return {
            "open_problems": self.detail_problems,
            "recent_changes": self.recent_changes,
            "topology_neighbors": self.topology_neighbors,
            "agent_info": self.agent_info,
        }

    async def upsert_host_metadata(
        self, tenant_id: UUID, host_id: str, body: HostMetadataUpdate
    ) -> dict[str, Any]:
        cur = self.metadata.setdefault(
            host_id,
            {
                "hostname": None,
                "host_type": "server",
                "os": None,
                "ip_address": None,
                "tags": {},
                "group": None,
                "owner": None,
            },
        )
        for field in ("hostname", "host_type", "os", "ip_address", "tags", "group", "owner"):
            val = getattr(body, field)
            if val is not None:
                cur[field] = val
        return {"host_id": host_id, **cur}

    async def bulk_update_tags(self, tenant_id: UUID, body: BulkTagsRequest) -> int:
        for h_id in body.host_ids:
            cur = self.metadata.setdefault(
                h_id,
                {
                    "hostname": None,
                    "host_type": "server",
                    "os": None,
                    "ip_address": None,
                    "tags": {},
                    "group": None,
                    "owner": None,
                },
            )
            cur["tags"] = {**cur["tags"], **body.tags}
            if body.group is not None:
                cur["group"] = body.group
            if body.owner is not None:
                cur["owner"] = body.owner
        return len(body.host_ids)

    async def decommission_host(self, tenant_id: UUID, host_id: str) -> bool:
        self.decommissioned.add(host_id)
        return True

    async def list_maintenance_windows(self, tenant_id: UUID) -> list[MaintenanceWindowItem]:
        return list(self.windows.values())

    async def create_maintenance_window(
        self, tenant_id: UUID, actor_id: UUID | None, body: MaintenanceWindowCreate
    ) -> MaintenanceWindowItem:
        win_id = str(uuid4())
        item = MaintenanceWindowItem(
            id=win_id,
            target_type=body.target_type,
            target_value=body.target_value,
            reason=body.reason,
            starts_at=body.starts_at or datetime.now(UTC),
            ends_at=body.ends_at,
            created_by=str(actor_id) if actor_id else None,
            created_at=datetime.now(UTC),
        )
        self.windows[win_id] = item
        return item

    async def cancel_maintenance_window(self, tenant_id: UUID, window_id: UUID) -> bool:
        w = self.windows.get(str(window_id))
        if w is None or w.cancelled_at is not None:
            return False
        self.windows[str(window_id)] = w.model_copy(update={"cancelled_at": datetime.now(UTC)})
        return True


class _FakeConnectionsStore:
    def __init__(self) -> None:
        self.agents: dict[str, dict[str, Any]] = {
            "host-01": {
                "host_id": "host-01",
                "hostname": "prod-api-01",
                "os_target": "linux_amd64",
                "agent_version": "2.1.0",
                "token_id": str(uuid4()),
                "enrolled_at": datetime.now(UTC).isoformat(),
                "last_seen_at": datetime.now(UTC).isoformat(),
                "desired_agent_version": None,
                "update_status": "up_to_date",
                "update_requested_at": None,
                "config_state": "synced",
            }
        }

    async def list_enrolled_agents(self, tenant_id: UUID) -> list[dict[str, Any]]:
        return list(self.agents.values())

    async def request_agent_update(
        self,
        tenant_id: UUID,
        host_id: str,
        target_version: str,
        actor_id: UUID | None,
    ) -> dict[str, Any] | None:
        agent = self.agents.get(host_id)
        if agent is None:
            return None
        now_iso = datetime.now(UTC).isoformat()
        agent["desired_agent_version"] = target_version
        agent["update_status"] = "pending"
        agent["update_requested_at"] = now_iso
        return {
            "token_id": agent["token_id"],
            "host_id": host_id,
            "desired_agent_version": target_version,
            "update_status": "pending",
            "update_requested_at": now_iso,
        }


def _auth_headers() -> dict[str, str]:
    return {"Authorization": "Bearer valid-token"}


def _make_client(
    *,
    role: str = "operator",
    tenant_id: UUID = TENANT_A,
    hosts: list[HostSummary] | None = None,
) -> tuple[
    TestClient,
    _FakeTelemetryStorage,
    _FakeHostsMetadataStore,
    _FakeAuditLogger,
    _FakeConnectionsStore,
]:
    app = create_app()
    storage = _FakeTelemetryStorage(hosts=hosts)
    meta_store = _FakeHostsMetadataStore()
    audit = _FakeAuditLogger()
    conn_store = _FakeConnectionsStore()

    app.dependency_overrides[get_token_verifier] = lambda: _FakeTokenVerifier(role, tenant_id)
    app.dependency_overrides[get_telemetry_storage] = lambda: storage
    app.dependency_overrides[get_hosts_metadata_store] = lambda: meta_store
    app.dependency_overrides[get_audit_logger] = lambda: audit
    app.dependency_overrides[get_connections_store] = lambda: conn_store
    return TestClient(app), storage, meta_store, audit, conn_store


@pytest.mark.anyio
async def test_clickhouse_query_hosts_populates_gauges_and_leaves_unreported_none() -> None:
    now = datetime.now(UTC)
    storage = ClickHouseTelemetryStorage(Settings.from_env())

    def _fake_raw(sql: str, params: dict[str, Any]) -> list[tuple[Any, ...]]:
        if "GROUP BY m.host_id, m.metric_name" in sql:
            return [
                ("host-01", "system.cpu.utilization", 0.425),
                ("host-01", "system.memory.utilization", 68.4),
            ]
        if "count() / 60.0" in sql:
            return [("host-01", 10.0), ("host-02", 2.0)]
        return [
            ("host-01", now, 12, "agent"),
            ("host-02", now, 4, "agent"),
        ]

    storage._execute_raw_sync = _fake_raw  # type: ignore[method-assign]
    hosts = await storage.query_hosts(TENANT_A, window_minutes=60)
    by_id = {h.host_id: h for h in hosts}

    assert by_id["host-01"].cpu_pct == 42.5
    assert by_id["host-01"].memory_pct == 68.4
    assert by_id["host-01"].disk_pct is None

    assert by_id["host-02"].cpu_pct is None
    assert by_id["host-02"].memory_pct is None
    assert by_id["host-02"].disk_pct is None


def test_hosts_enrichment_merges_metadata_and_maintenance() -> None:
    now = datetime.now(UTC)
    hosts = [
        HostSummary(
            host_id="host-01",
            last_seen=now,
            series_count=10,
            status="online",
            cpu_pct=31.2,
            memory_pct=55.0,
        ),
        HostSummary(
            host_id="host-decomm",
            last_seen=now,
            series_count=2,
            status="offline",
        ),
    ]
    client, _, meta_store, _, _ = _make_client(role="viewer", hosts=hosts)
    meta_store.metadata["host-01"] = {
        "hostname": "prod-api-01",
        "host_type": "database",
        "os": "Ubuntu 24.04",
        "ip_address": "10.10.1.5",
        "tags": {"env": "prod", "tier": "db"},
        "group": "core-db",
        "owner": "platform-sre",
    }
    meta_store.entities["host-01"] = {
        "name": "prod-api-01",
        "attributes": {"agent_version": "2.1.0"},
    }
    meta_store.open_problems["host-01"] = 2
    meta_store.decommissioned.add("host-decomm")
    meta_store.windows["w1"] = MaintenanceWindowItem(
        id=str(uuid4()),
        target_type="group",
        target_value="core-db",
        reason="Kernel patching",
        starts_at=now - timedelta(minutes=5),
        ends_at=now + timedelta(hours=1),
        created_at=now,
    )

    resp = client.get("/api/v1/hosts", headers=_auth_headers())
    assert resp.status_code == 200
    items = resp.json()["hosts"]
    assert len(items) == 1
    h = items[0]
    assert h["host_id"] == "host-01"
    assert h["hostname"] == "prod-api-01"
    assert h["host_type"] == "database"
    assert h["os"] == "Ubuntu 24.04"
    assert h["ip_address"] == "10.10.1.5"
    assert h["cpu_pct"] == 31.2
    assert h["memory_pct"] == 55.0
    assert h["disk_pct"] is None
    assert h["agent_version"] == "2.1.0"
    assert h["tags"] == {"env": "prod", "tier": "db"}
    assert h["group"] == "core-db"
    assert h["owner"] == "platform-sre"
    assert h["open_problems"] == 2
    assert h["maintenance_reason"] == "Kernel patching"
    assert h["maintenance_until"] is not None


def test_hosts_truthful_none_defaults_when_unreported() -> None:
    now = datetime.now(UTC)
    client, _, _, _, _ = _make_client(
        role="viewer",
        hosts=[HostSummary(host_id="host-bare", last_seen=now, series_count=1, status="online")],
    )
    resp = client.get("/api/v1/hosts", headers=_auth_headers())
    assert resp.status_code == 200
    h = resp.json()["hosts"][0]
    assert h["cpu_pct"] is None
    assert h["memory_pct"] is None
    assert h["disk_pct"] is None
    assert h["os"] is None
    assert h["ip_address"] is None
    assert h["agent_version"] is None
    assert h["group"] is None
    assert h["owner"] is None
    assert h["maintenance_until"] is None
    assert h["maintenance_reason"] is None
    assert h["tags"] == {}
    assert h["open_problems"] == 0


def test_hosts_enforces_permission_and_tenant_isolation() -> None:
    now = datetime.now(UTC)
    client, storage, _, _, _ = _make_client(
        role="viewer",
        tenant_id=TENANT_B,
        hosts=[HostSummary(host_id="host-b", last_seen=now, series_count=1, status="online")],
    )
    assert client.get("/api/v1/hosts").status_code == 401

    resp = client.get(
        "/api/v1/hosts",
        headers={**_auth_headers(), "X-Tenant-Id": str(TENANT_A)},
    )
    assert resp.status_code == 200
    assert resp.json()["tenant_id"] == str(TENANT_B)
    assert storage.queried_tenants == [TENANT_B]


def test_host_detail_returns_enriched_context_and_404_for_unknown() -> None:
    now = datetime.now(UTC)
    client, storage, meta_store, _, _ = _make_client(
        role="viewer",
        hosts=[HostSummary(host_id="host-01", last_seen=now, series_count=5, status="online")],
    )
    storage.logs.append(
        LogEntry(
            timestamp=now,
            host_id="host-01",
            severity="error",
            source="systemd",
            body="unit failed",
            attributes={},
        )
    )
    meta_store.detail_problems = [{"id": "inc-1", "title": "High CPU", "severity": "critical"}]
    meta_store.recent_changes = [{"action": "host.metadata.update", "resource_id": "host-01"}]
    meta_store.topology_neighbors = [{"external_id": "db-01", "relationship_type": "calls"}]
    meta_store.agent_info = {"agent_version": "2.1.0", "update_status": "up_to_date"}

    resp = client.get("/api/v1/hosts/host-01", headers=_auth_headers())
    assert resp.status_code == 200
    body = resp.json()
    assert body["host"]["host_id"] == "host-01"
    assert len(body["open_problems"]) == 1
    assert len(body["recent_logs"]) == 1
    assert len(body["recent_changes"]) == 1
    assert len(body["topology_neighbors"]) == 1
    assert body["agent_info"]["agent_version"] == "2.1.0"

    missing = client.get("/api/v1/hosts/does-not-exist", headers=_auth_headers())
    assert missing.status_code == 404


def test_host_metadata_and_bulk_tags_rbac_and_audit() -> None:
    viewer_client, _, _, _, _ = _make_client(role="viewer")
    assert (
        viewer_client.patch(
            "/api/v1/hosts/host-01/metadata",
            json={"group": "payments"},
            headers=_auth_headers(),
        ).status_code
        == 403
    )
    assert (
        viewer_client.post(
            "/api/v1/hosts/bulk-tags",
            json={"host_ids": ["host-01"], "tags": {"env": "prod"}},
            headers=_auth_headers(),
        ).status_code
        == 403
    )

    op_client, _, _, audit, _ = _make_client(role="operator")
    patch_resp = op_client.patch(
        "/api/v1/hosts/host-01/metadata",
        json={"group": "payments", "owner": "sre", "tags": {"env": "prod"}},
        headers=_auth_headers(),
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["group"] == "payments"

    bulk_resp = op_client.post(
        "/api/v1/hosts/bulk-tags",
        json={"host_ids": ["host-01", "host-02"], "tags": {"team": "core"}},
        headers=_auth_headers(),
    )
    assert bulk_resp.status_code == 200
    assert bulk_resp.json()["updated"] == 2
    assert [e[2] for e in audit.events] == ["host.metadata.update", "host.bulk_tags"]


def test_maintenance_windows_crud_rbac_validation_and_audit() -> None:
    now = datetime.now(UTC)
    viewer_client, _, _, _, _ = _make_client(role="viewer")
    assert (
        viewer_client.get("/api/v1/hosts/maintenance", headers=_auth_headers()).status_code
        == 200
    )
    assert (
        viewer_client.post(
            "/api/v1/hosts/maintenance",
            json={
                "target_type": "host",
                "target_value": "host-01",
                "reason": "Patch",
                "ends_at": (now + timedelta(hours=1)).isoformat(),
            },
            headers=_auth_headers(),
        ).status_code
        == 403
    )

    op_client, _, _, audit, _ = _make_client(role="operator")
    bad_resp = op_client.post(
        "/api/v1/hosts/maintenance",
        json={
            "target_type": "host",
            "target_value": "host-01",
            "reason": "Invalid range",
            "starts_at": (now + timedelta(hours=2)).isoformat(),
            "ends_at": (now + timedelta(hours=1)).isoformat(),
        },
        headers=_auth_headers(),
    )
    assert bad_resp.status_code == 422

    create_resp = op_client.post(
        "/api/v1/hosts/maintenance",
        json={
            "target_type": "host",
            "target_value": "host-01",
            "reason": "Disk swap",
            "ends_at": (now + timedelta(hours=2)).isoformat(),
        },
        headers=_auth_headers(),
    )
    assert create_resp.status_code == 201
    win_id = create_resp.json()["id"]

    del_resp = op_client.delete(f"/api/v1/hosts/maintenance/{win_id}", headers=_auth_headers())
    assert del_resp.status_code == 200
    assert del_resp.json()["cancelled"] is True
    assert (
        op_client.delete(
            f"/api/v1/hosts/maintenance/{win_id}", headers=_auth_headers()
        ).status_code
        == 404
    )
    assert [e[2] for e in audit.events] == [
        "host.maintenance.create",
        "host.maintenance.cancel",
    ]


def test_decommission_host_rbac_and_audit() -> None:
    now = datetime.now(UTC)
    viewer_client, _, _, _, _ = _make_client(role="viewer")
    assert viewer_client.delete("/api/v1/hosts/host-01", headers=_auth_headers()).status_code == 403

    op_client, _, _, audit, _ = _make_client(
        role="operator",
        hosts=[HostSummary(host_id="host-01", last_seen=now, series_count=1, status="online")],
    )
    del_resp = op_client.delete("/api/v1/hosts/host-01", headers=_auth_headers())
    assert del_resp.status_code == 200
    assert del_resp.json() == {"decommissioned": True, "host_id": "host-01"}
    assert op_client.get("/api/v1/hosts", headers=_auth_headers()).json()["hosts"] == []
    assert audit.events[-1][2] == "host.decommission"


@pytest.mark.anyio
async def test_postgres_hosts_metadata_store_sets_rls_tenant() -> None:
    cur = MagicMock()
    cur.fetchall.return_value = []
    cur.rowcount = 1
    conn = MagicMock()
    conn.__enter__.return_value = conn
    conn.transaction.return_value.__enter__.return_value = None
    conn.cursor.return_value.__enter__.return_value = cur

    with patch("app.routers.hosts.psycopg.Connection.connect", return_value=conn):
        store = PostgresHostsMetadataStore("postgresql://unused")
        await store.list_maintenance_windows(TENANT_A)

    first_sql, first_params = cur.execute.call_args_list[0][0]
    assert "set_config('app.tenant_id'" in first_sql
    assert first_params == (str(TENANT_A),)


def test_list_enrolled_agents_includes_update_and_config_fields() -> None:
    client, _, _, _, _ = _make_client(role="viewer")
    resp = client.get("/api/v1/connections/agents", headers=_auth_headers())
    assert resp.status_code == 200
    agents = resp.json()["agents"]
    assert len(agents) == 1
    assert agents[0]["desired_agent_version"] is None
    assert agents[0]["update_status"] == "up_to_date"
    assert agents[0]["config_state"] == "synced"


def test_agent_update_requires_admin_and_audits() -> None:
    for non_admin in ("viewer", "operator"):
        c, _, _, _, _ = _make_client(role=non_admin)
        r = c.post(
            "/api/v1/connections/agents/host-01/update",
            json={"target_version": "2.2.0"},
            headers=_auth_headers(),
        )
        assert r.status_code == 403

    admin_client, _, _, audit, _ = _make_client(role="admin")
    missing = admin_client.post(
        "/api/v1/connections/agents/unknown-host/update",
        json={"target_version": "2.2.0"},
        headers=_auth_headers(),
    )
    assert missing.status_code == 404

    ok = admin_client.post(
        "/api/v1/connections/agents/host-01/update",
        json={"target_version": "2.2.0"},
        headers=_auth_headers(),
    )
    assert ok.status_code == 200
    body = ok.json()
    assert body["desired_agent_version"] == "2.2.0"
    assert body["update_status"] == "pending"
    assert audit.events[-1][2] == "agent.update.request"
    assert audit.events[-1][5] == {"target_version": "2.2.0"}
