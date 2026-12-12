"""Phase 36 (U15-07): Workspace status endpoint auth, sanitization, and failure fallbacks."""

from __future__ import annotations

from dataclasses import replace
from typing import Any
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient

from app.auth import AuthContext, get_token_verifier, hash_bearer_token
from app.config import Settings, get_settings
from app.main import create_app
from app.routers import admin as admin_router
from app.routers import overview as overview_router
from app.services.health_probe import probe_system_health, sanitize_workspace_status

TENANT_A = uuid4()


class StubTokenVerifier:
    def __init__(self, tokens: dict[str, AuthContext]) -> None:
        self._tokens = {hash_bearer_token(k): v for k, v in tokens.items()}

    async def verify_token(self, token_hash: str) -> AuthContext | None:
        return self._tokens.get(token_hash)


class StubAdminStore:
    def __init__(self, enabled: int = 2, total: int = 3) -> None:
        self._enabled = enabled
        self._total = total

    async def get_ingest_stats(self, tenant_id: UUID) -> dict[str, int]:
        return {
            "data_sources_total": self._total,
            "data_sources_enabled": self._enabled,
        }


def _make_client() -> tuple[TestClient, dict[str, str], Settings]:
    settings = replace(
        get_settings(),
        pg_app_dsn="postgresql://hb_secret_user:hb_secret_pass@internal-pg.corp:5432/hb",
        ch_host="internal-clickhouse.corp",
        ch_port=8123,
        ai_base_url="http://internal-vllm.corp:8000",
    )
    tokens = {
        "viewer": "tok-viewer",
        "operator": "tok-operator",
        "auditor": "tok-auditor",
        "admin": "tok-admin",
    }
    verifier = StubTokenVerifier(
        {
            tokens["viewer"]: AuthContext(
                tenant_id=TENANT_A, role="viewer", actor_id=uuid4(), auth_method="api_token"
            ),
            tokens["operator"]: AuthContext(
                tenant_id=TENANT_A, role="operator", actor_id=uuid4(), auth_method="api_token"
            ),
            tokens["auditor"]: AuthContext(
                tenant_id=TENANT_A, role="auditor", actor_id=uuid4(), auth_method="api_token"
            ),
            tokens["admin"]: AuthContext(
                tenant_id=TENANT_A, role="admin", actor_id=uuid4(), auth_method="api_token"
            ),
        }
    )
    app = create_app(settings)
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_token_verifier] = lambda: verifier
    app.dependency_overrides[admin_router.get_admin_store] = lambda: StubAdminStore()
    return TestClient(app), tokens, settings


def test_workspace_status_requires_auth() -> None:
    client, _, _ = _make_client()
    resp = client.get("/api/v1/workspace-status")
    assert resp.status_code == 401


@pytest.mark.parametrize("role", ["viewer", "operator", "auditor", "admin"])
def test_workspace_status_allows_all_authenticated_roles(
    monkeypatch: pytest.MonkeyPatch, role: str
) -> None:
    async def _fake_probe(tenant_id: UUID, settings: Settings, store: Any) -> dict[str, Any]:
        return {
            "status": "healthy",
            "checked_at": "2026-12-13T00:00:00Z",
            "components": {
                "postgres": {"status": "healthy"},
                "clickhouse": {"status": "healthy"},
                "valkey": {"status": "healthy"},
            },
            "ingest": {"data_sources_total": 3, "data_sources_enabled": 2},
        }

    monkeypatch.setattr(overview_router, "probe_system_health", _fake_probe)
    client, tokens, _ = _make_client()

    resp = client.get(
        "/api/v1/workspace-status",
        headers={"Authorization": f"Bearer {tokens[role]}"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["overall_status"] == "healthy"
    assert body["checked_at"] == "2026-12-13T00:00:00Z"
    assert body["version"] == "0.1.0"
    ids = [c["id"] for c in body["components"]]
    assert ids == ["postgres", "clickhouse", "valkey", "ingestion"]


def test_workspace_status_sanitizes_failures_and_never_leaks_internals(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def _failing_probe(tenant_id: UUID, settings: Settings, store: Any) -> dict[str, Any]:
        return {
            "status": "degraded",
            "checked_at": "2026-12-13T00:00:00Z",
            "components": {
                "postgres": {"status": "healthy"},
                "clickhouse": {
                    "status": "unhealthy",
                    "error": f"ConnectionError to {settings.ch_host}:{settings.ch_port}",
                },
                "valkey": {
                    "status": "unhealthy",
                    "error": f"TimeoutError dsn={settings.pg_app_dsn} ai={settings.ai_base_url}",
                },
            },
            "ingest": {"data_sources_total": 1, "data_sources_enabled": 0},
        }

    monkeypatch.setattr(overview_router, "probe_system_health", _failing_probe)
    client, tokens, settings = _make_client()

    resp = client.get(
        "/api/v1/workspace-status",
        headers={"Authorization": f"Bearer {tokens['viewer']}"},
    )
    assert resp.status_code == 200
    raw_text = resp.text
    for secret in (
        settings.pg_app_dsn,
        settings.ch_host,
        str(settings.ch_port),
        settings.ai_base_url,
        "ConnectionError",
        "TimeoutError",
        "hb_secret_pass",
    ):
        assert secret not in raw_text

    body = resp.json()
    assert body["overall_status"] == "degraded"
    by_id = {c["id"]: c for c in body["components"]}
    assert by_id["postgres"]["status"] == "healthy"
    assert by_id["clickhouse"]["status"] == "unavailable"
    assert by_id["valkey"]["status"] == "unavailable"
    assert by_id["ingestion"]["status"] == "degraded"


def test_sanitize_workspace_status_all_unavailable() -> None:
    res = sanitize_workspace_status(
        {
            "status": "degraded",
            "checked_at": "2026-12-13T00:00:00Z",
            "components": {
                "postgres": {"status": "unhealthy", "error": "OperationalError"},
                "clickhouse": {"status": "unhealthy", "error": "TimeoutError"},
                "valkey": {"status": "unhealthy", "error": "ConnectionRefusedError"},
            },
            "ingest": {"data_sources_total": 0, "data_sources_enabled": 0},
        }
    )
    assert res["overall_status"] == "unavailable"
    assert all(c["status"] == "unavailable" for c in res["components"])


def test_admin_delegates_to_shared_health_probe() -> None:
    assert admin_router.probe_system_health is probe_system_health
    assert admin_router._probe_system_health is probe_system_health
