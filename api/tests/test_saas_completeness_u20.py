"""Phase 41 (U20-01..U20-10) SaaS-Grade Completeness backend tests."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

from fastapi.testclient import TestClient

from app.audit import get_audit_logger
from app.auth import AuthContext, get_token_verifier, hash_bearer_token
from app.config import Settings, get_settings
from app.main import create_app

TENANT_A = uuid4()
TENANT_B = uuid4()
USER_VIEWER = uuid4()
USER_OPERATOR = uuid4()
USER_ADMIN = uuid4()


class InMemoryAuditLogger:
    def __init__(self) -> None:
        self.events: list[dict[str, Any]] = []

    async def log(
        self,
        tenant_id: UUID,
        actor_id: UUID | None,
        action: str,
        resource_type: str,
        resource_id: str | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> str:
        event_id = str(uuid4())
        self.events.append(
            {
                "id": event_id,
                "tenant_id": str(tenant_id),
                "actor_id": str(actor_id) if actor_id else None,
                "action": action,
                "resource_type": resource_type,
                "resource_id": resource_id or "",
                "metadata": metadata or {},
                "created_at": datetime.now(UTC).isoformat(),
            }
        )
        return event_id


def _make_app() -> tuple[Any, InMemoryAuditLogger]:
    from app.routers.saas_completeness import SaasCompletenessStore, get_saas_store

    settings = get_settings()
    app = create_app(settings)
    audit = InMemoryAuditLogger()
    store = SaasCompletenessStore(settings, use_memory=True)
    app.state.audit_logger = audit
    app.state.saas_completeness_store = store
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_audit_logger] = lambda: audit
    app.dependency_overrides[get_saas_store] = lambda: store

    class _FakeVerifier:
        def __init__(self) -> None:
            self._tokens = {
                hash_bearer_token("viewer-a"): AuthContext(
                    tenant_id=TENANT_A,
                    actor_id=USER_VIEWER,
                    role="viewer",
                ),
                hash_bearer_token("operator-a"): AuthContext(
                    tenant_id=TENANT_A,
                    actor_id=USER_OPERATOR,
                    role="operator",
                ),
                hash_bearer_token("admin-a"): AuthContext(
                    tenant_id=TENANT_A,
                    actor_id=USER_ADMIN,
                    role="admin",
                ),
                hash_bearer_token("viewer-b"): AuthContext(
                    tenant_id=TENANT_B,
                    actor_id=USER_VIEWER,
                    role="viewer",
                ),
            }

        async def verify_token(self, token_hash: str) -> AuthContext | None:
            return self._tokens.get(token_hash)

    verifier = _FakeVerifier()
    app.dependency_overrides[get_token_verifier] = lambda: verifier
    return app, audit


def test_notifications_list_filter_and_mark_read() -> None:
    app, _ = _make_app()
    client = TestClient(app)

    # Seed notifications directly in store
    store = app.state.saas_completeness_store

    import asyncio

    n1 = asyncio.run(
        store.create_notification(
            tenant_id=TENANT_A,
            user_id=USER_VIEWER,
            category="assignment",
            title="Assigned to INC-101",
            body="You were assigned",
            resource_type="incident",
            resource_id="inc-101",
            link_path="/incidents/inc-101",
        )
    )
    asyncio.run(
        store.create_notification(
            tenant_id=TENANT_A,
            user_id=USER_VIEWER,
            category="mention",
            title="Mentioned in INC-101",
            body="@viewer please check",
            resource_type="incident",
            resource_id="inc-101",
            link_path="/incidents/inc-101",
        )
    )

    resp = client.get(
        "/api/v1/notifications",
        headers={"Authorization": "Bearer viewer-a"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["unread_count"] == 2
    assert len(data["items"]) == 2

    # Filter by category
    resp_cat = client.get(
        "/api/v1/notifications?category=mention",
        headers={"Authorization": "Bearer viewer-a"},
    )
    assert resp_cat.status_code == 200
    assert len(resp_cat.json()["items"]) == 1

    # Mark one read
    resp_read = client.post(
        f"/api/v1/notifications/{n1['id']}/read",
        headers={"Authorization": "Bearer viewer-a"},
    )
    assert resp_read.status_code == 200

    # Mark all read
    resp_all = client.post(
        "/api/v1/notifications/read-all",
        headers={"Authorization": "Bearer viewer-a"},
    )
    assert resp_all.status_code == 200
    assert resp_all.json()["marked_read"] == 1

    # Tenant B sees 0 notifications
    resp_b = client.get(
        "/api/v1/notifications",
        headers={"Authorization": "Bearer viewer-b"},
    )
    assert resp_b.status_code == 200
    assert resp_b.json()["unread_count"] == 0
    assert resp_b.json()["items"] == []


def test_user_preferences_get_and_put() -> None:
    app, _ = _make_app()
    client = TestClient(app)

    resp = client.get(
        "/api/v1/users/me/preferences",
        headers={"Authorization": "Bearer viewer-a"},
    )
    assert resp.status_code == 200
    assert resp.json()["theme"] == "system"
    assert resp.json()["default_landing_page"] == "/home"

    put_resp = client.put(
        "/api/v1/users/me/preferences",
        headers={"Authorization": "Bearer viewer-a"},
        json={
            "default_landing_page": "/incidents",
            "theme": "dark",
            "density": "compact",
            "timezone": "America/New_York",
            "language": "en",
            "notification_rules": {"mentions": True},
        },
    )
    assert put_resp.status_code == 200
    assert put_resp.json()["theme"] == "dark"
    assert put_resp.json()["density"] == "compact"
    assert put_resp.json()["timezone"] == "America/New_York"

    # Re-read persists
    resp2 = client.get(
        "/api/v1/users/me/preferences",
        headers={"Authorization": "Bearer viewer-a"},
    )
    assert resp2.status_code == 200
    assert resp2.json()["default_landing_page"] == "/incidents"


def test_activity_feed_and_workspaces() -> None:
    app, audit = _make_app()
    client = TestClient(app)

    import asyncio

    asyncio.run(
        audit.log(
            tenant_id=TENANT_A,
            actor_id=USER_ADMIN,
            action="host.tags_updated",
            resource_type="host",
            resource_id="host-01",
            metadata={"env": "prod"},
        )
    )
    asyncio.run(
        audit.log(
            tenant_id=TENANT_B,
            actor_id=USER_ADMIN,
            action="host.tags_updated",
            resource_type="host",
            resource_id="host-01",
            metadata={"env": "staging"},
        )
    )

    resp = client.get(
        "/api/v1/activity?resource_type=host&resource_id=host-01",
        headers={"Authorization": "Bearer viewer-a"},
    )
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert len(items) == 1
    assert items[0]["action"] == "host.tags_updated"
    assert items[0]["tenant_id"] == str(TENANT_A)

    ws_resp = client.get(
        "/api/v1/workspaces",
        headers={"Authorization": "Bearer viewer-a"},
    )
    assert ws_resp.status_code == 200
    ws_data = ws_resp.json()
    assert ws_data["current_tenant_id"] == str(TENANT_A)
    assert len(ws_data["items"]) >= 1
    assert ws_data["items"][0]["is_current"] is True
