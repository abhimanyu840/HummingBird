"""Tests for universal telemetry mapping profiles, SSRF target checks, RBAC, and sandbox."""

from __future__ import annotations

from typing import Any
from uuid import UUID, uuid4

from fastapi.testclient import TestClient

from app.audit import get_audit_logger
from app.auth import AuthContext, get_token_verifier, hash_bearer_token
from app.main import create_app
from app.routers.telemetry_profiles import (
    JsonIngestEndpointCreate,
    PollTargetCreate,
    get_telemetry_profile_store,
)
from app.telemetry_presets import MappingProfileCreate

TENANT_A = uuid4()
ACTOR_A = uuid4()


class _FakeTokenVerifier:
    def __init__(self, role: str) -> None:
        self._role = role

    async def verify_token(self, token_hash: str) -> AuthContext | None:
        if token_hash == hash_bearer_token("valid-token"):
            return AuthContext(tenant_id=TENANT_A, actor_id=ACTOR_A, role=self._role)
        return None


class _FakeAuditLogger:
    def __init__(self) -> None:
        self.events: list[tuple[Any, ...]] = []

    async def log(self, *args: Any, **kwargs: Any) -> None:
        self.events.append((args, kwargs))


class _FakeTelemetryStore:
    def __init__(self) -> None:
        self.profiles: dict[str, dict[str, Any]] = {}
        self.targets: dict[str, dict[str, Any]] = {}
        self.endpoints: dict[str, dict[str, Any]] = {}

    async def list_profiles(self, tenant_id: UUID) -> list[dict[str, Any]]:
        _ = tenant_id
        return list(self.profiles.values())

    async def upsert_profile(
        self, tenant_id: UUID, body: MappingProfileCreate, *, is_builtin: bool = False
    ) -> dict[str, Any]:
        _ = tenant_id
        pid = str(uuid4())
        row = {
            "id": pid,
            "name": body.name,
            "vendor_family": body.vendor_family,
            "description": body.description,
            "version": 1,
            "is_builtin": is_builtin,
        }
        self.profiles[body.name] = row
        return row

    async def delete_profile(self, tenant_id: UUID, profile_id: UUID) -> bool:
        _ = tenant_id
        for name, row in list(self.profiles.items()):
            if row["id"] == str(profile_id):
                del self.profiles[name]
                return True
        return False

    async def list_targets(self, tenant_id: UUID) -> list[dict[str, Any]]:
        _ = tenant_id
        return list(self.targets.values())

    async def upsert_target(self, tenant_id: UUID, body: PollTargetCreate) -> dict[str, Any]:
        _ = tenant_id
        tid = str(uuid4())
        row = {"id": tid, **body.model_dump(mode="json")}
        self.targets[tid] = row
        return row

    async def delete_target(self, tenant_id: UUID, target_id: UUID) -> bool:
        _ = tenant_id
        return self.targets.pop(str(target_id), None) is not None

    async def list_json_endpoints(self, tenant_id: UUID) -> list[dict[str, Any]]:
        _ = tenant_id
        return list(self.endpoints.values())

    async def upsert_json_endpoint(
        self, tenant_id: UUID, body: JsonIngestEndpointCreate
    ) -> dict[str, Any]:
        _ = tenant_id
        eid = str(uuid4())
        row = {"id": eid, **body.model_dump(mode="json")}
        self.endpoints[body.slug] = row
        return row


def _make_client(role: str) -> tuple[TestClient, _FakeTelemetryStore, _FakeAuditLogger]:
    app = create_app()
    store = _FakeTelemetryStore()
    audit = _FakeAuditLogger()
    app.dependency_overrides[get_token_verifier] = lambda: _FakeTokenVerifier(role)
    app.dependency_overrides[get_telemetry_profile_store] = lambda: store
    app.dependency_overrides[get_audit_logger] = lambda: audit
    return TestClient(app), store, audit


def test_rbac_viewer_cannot_write_profiles() -> None:
    client, _, _ = _make_client("viewer")
    headers = {"Authorization": "Bearer valid-token"}

    assert client.get("/api/v1/telemetry/profiles", headers=headers).status_code == 200
    resp = client.post("/api/v1/telemetry/profiles/seed-presets", headers=headers)
    assert resp.status_code == 403


def test_seed_presets_and_json_endpoint_operator() -> None:
    client, store, audit = _make_client("operator")
    headers = {"Authorization": "Bearer valid-token"}

    resp = client.post("/api/v1/telemetry/profiles/seed-presets", headers=headers)
    assert resp.status_code == 200
    body = resp.json()
    assert body["seeded"] == 5
    assert "hitachi-ops-center-analyzer" in store.profiles
    assert "netapp-ontap-rest" in store.profiles

    profile_id = store.profiles["hitachi-ops-center-analyzer"]["id"]
    ep_resp = client.post(
        "/api/v1/telemetry/json-endpoints",
        headers=headers,
        json={"slug": "hitachi-ops-push", "profile_id": profile_id, "enabled": True},
    )
    assert ep_resp.status_code == 201
    assert ep_resp.json()["slug"] == "hitachi-ops-push"
    assert len(audit.events) == 2


def test_target_ssrf_blocks_metadata_ip() -> None:
    client, _, _ = _make_client("operator")
    headers = {"Authorization": "Bearer valid-token"}
    resp = client.post(
        "/api/v1/telemetry/targets",
        headers=headers,
        json={
            "site_id": "dc1",
            "target_id": "bad-target",
            "profile_id": str(uuid4()),
            "base_url": "http://169.254.169.254/latest/meta-data",
            "allow_private": False,
        },
    )
    assert resp.status_code == 422


def test_dry_run_sandbox_normalizes_ontap_and_enforces_label_budget() -> None:
    client, _, _ = _make_client("operator")
    headers = {"Authorization": "Bearer valid-token"}
    resp = client.post(
        "/api/v1/telemetry/profiles/test",
        headers=headers,
        json={
            "mapping_rules": [
                {
                    "array_path": "records",
                    "metric_name": "storage.ontap.iops.total",
                    "unit": "iops",
                    "kind": "gauge",
                    "value_expr": "iops.total",
                    "timestamp_path": "timestamp",
                    "labels": {"volume_uuid": "uuid", "volume_name": "name"},
                }
            ],
            "label_budget": {"max_labels": 1, "max_value_bytes": 16},
            "sample_payload": {
                "records": [
                    {
                        "uuid": "651d2cb4-81d2-11e9-bf30",
                        "name": "vol_prod_01",
                        "timestamp": "2026-12-06T00:00:00Z",
                        "iops": {"total": 1692},
                    }
                ]
            },
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["samples"]) == 1
    sample = data["samples"][0]
    assert sample["value"] == 1692.0
    assert len(sample["labels"]) == 1
    assert len(sample["labels"]["volume_uuid"]) <= 16
    assert any("max_labels=1" in w for w in data["warnings"])
