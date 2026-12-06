"""Tests for SSO email-domain discovery, air-gapped user invites, RBAC, and redaction."""

from __future__ import annotations

import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient

from app.audit import get_audit_logger
from app.auth import AuthContext, get_token_verifier, hash_bearer_token
from app.config import Settings
from app.main import create_app
from app.routers import enterprise as enterprise_router

TENANT_A = uuid4()
ACTOR_ADMIN = uuid4()
ACTOR_VIEWER = uuid4()
ACTOR_OPERATOR = uuid4()
ACTOR_AUDITOR = uuid4()


class InMemoryTokenVerifier:
    def __init__(self, mapping: dict[str, AuthContext]) -> None:
        self._mapping = mapping

    async def verify_token(self, token_hash: str) -> AuthContext | None:
        return self._mapping.get(token_hash)


class InMemoryAuditLogger:
    def __init__(self) -> None:
        self.events: list[dict[str, Any]] = []

    async def log(
        self,
        tenant_id: UUID,
        actor_id: UUID | None,
        action: str,
        resource_type: str,
        resource_id: str,
        metadata: dict[str, Any] | None = None,
    ) -> None:
        self.events.append(
            {
                "tenant_id": str(tenant_id),
                "actor_id": str(actor_id) if actor_id else None,
                "action": action,
                "resource_type": resource_type,
                "resource_id": resource_id,
                "metadata": metadata or {},
            }
        )


def _build_client(audit_logger: InMemoryAuditLogger) -> TestClient:
    tokens = {
        hash_bearer_token("tok-viewer"): AuthContext(
            tenant_id=TENANT_A, role="viewer", actor_id=ACTOR_VIEWER, auth_method="api_token"
        ),
        hash_bearer_token("tok-operator"): AuthContext(
            tenant_id=TENANT_A, role="operator", actor_id=ACTOR_OPERATOR, auth_method="api_token"
        ),
        hash_bearer_token("tok-auditor"): AuthContext(
            tenant_id=TENANT_A, role="auditor", actor_id=ACTOR_AUDITOR, auth_method="api_token"
        ),
        hash_bearer_token("tok-admin"): AuthContext(
            tenant_id=TENANT_A, role="admin", actor_id=ACTOR_ADMIN, auth_method="api_token"
        ),
    }
    app = create_app(Settings.from_env())
    app.dependency_overrides[get_token_verifier] = lambda: InMemoryTokenVerifier(tokens)
    app.dependency_overrides[get_audit_logger] = lambda: audit_logger
    return TestClient(app)


def test_sso_discover_matching_unknown_redaction_and_rate_limit(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    enterprise_router._discover_rate_limiter.reset()
    audit_logger = InMemoryAuditLogger()
    client = _build_client(audit_logger)

    provider_id = str(uuid4())

    def fake_discover(_dsn: str, domain: str) -> list[dict[str, Any]]:
        if domain == "acme.example":
            return [
                {
                    "id": provider_id,
                    "protocol": "oidc",
                    "name": "Okta Corp",
                    "issuer": "https://acme.okta.example/oauth2/default",
                    "jwks_json": {"keys": ["secret-key-material"]},
                    "saml_cert_pem": "-----BEGIN CERTIFICATE-----SECRET",
                    "tenant_id": str(TENANT_A),
                }
            ]
        return []

    monkeypatch.setattr(enterprise_router, "_discover_sso_by_domain_sync", fake_discover)

    # Matching domain returns sanitized provider list without secrets or tenant_id
    resp = client.post("/api/v1/auth/sso/discover", json={"email": "Alice@ACME.Example "})
    assert resp.status_code == 200
    body = resp.json()
    assert body["sso_configured"] is True
    assert body["providers"] == [
        {
            "id": provider_id,
            "name": "Okta Corp",
            "protocol": "oidc",
            "issuer": "https://acme.okta.example/oauth2/default",
        }
    ]
    assert "jwks_json" not in body["providers"][0]
    assert "saml_cert_pem" not in body["providers"][0]
    assert "tenant_id" not in body["providers"][0]

    # Unknown domain returns identical non-enumerating shape
    unknown = client.post("/api/v1/auth/sso/discover", json={"email": "user@unknown.invalid"})
    assert unknown.status_code == 200
    assert unknown.json() == {"sso_configured": False, "providers": []}

    # Invalid email returns 422
    bad = client.post("/api/v1/auth/sso/discover", json={"email": "not-an-email"})
    assert bad.status_code == 422

    # Rate limiter blocks after 30 requests per IP
    enterprise_router._discover_rate_limiter.reset()
    for _ in range(30):
        ok = client.post("/api/v1/auth/sso/discover", json={"email": "user@unknown.invalid"})
        assert ok.status_code == 200
    limited = client.post("/api/v1/auth/sso/discover", json={"email": "user@unknown.invalid"})
    assert limited.status_code == 429
    enterprise_router._discover_rate_limiter.reset()


def test_sso_provider_request_normalizes_email_domains() -> None:
    req = enterprise_router.SsoProviderCreateRequest(
        protocol="oidc",
        name="corp-sso",
        issuer="https://idp.acme.example",
        email_domains=[" ACME.Example ", "@corp.acme.example", "acme.example", ""],
    )
    assert req.email_domains == ["acme.example", "corp.acme.example"]


def test_invites_rbac_create_list_and_accept_lifecycle(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    audit_logger = InMemoryAuditLogger()
    client = _build_client(audit_logger)

    invites_by_hash: dict[str, dict[str, Any]] = {}
    invites_by_tenant: dict[str, list[dict[str, Any]]] = {}

    def fake_create_invite(
        _dsn: str,
        tenant_id: UUID,
        actor_id: UUID | None,
        body: enterprise_router.InviteCreateRequest,
    ) -> dict[str, Any]:
        raw_token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        invite_id = str(uuid4())
        now = datetime.now(UTC)
        expires_at = now + timedelta(hours=body.ttl_hours)
        record = {
            "id": invite_id,
            "tenant_id": str(tenant_id),
            "email": body.email,
            "role": body.role,
            "token_hash": token_hash,
            "expires_at": expires_at,
            "used_at": None,
            "created_by": str(actor_id) if actor_id else None,
            "created_at": now.isoformat(),
        }
        invites_by_hash[token_hash] = record
        invites_by_tenant.setdefault(str(tenant_id), []).append(record)
        return {
            "id": invite_id,
            "email": body.email,
            "role": body.role,
            "expires_at": expires_at.isoformat(),
            "invite_url": f"#/invite?token={raw_token}",
        }

    def fake_list_invites(_dsn: str, tenant_id: UUID) -> list[dict[str, Any]]:
        return [
            {
                "id": item["id"],
                "email": item["email"],
                "role": item["role"],
                "expires_at": item["expires_at"].isoformat(),
                "used_at": item["used_at"].isoformat() if item["used_at"] else None,
                "created_by": item["created_by"],
                "created_at": item["created_at"],
            }
            for item in invites_by_tenant.get(str(tenant_id), [])
        ]

    def fake_accept_invite(
        _dsn: str,
        raw_token: str,
        display_name: str,
    ) -> dict[str, Any]:
        token_hash = hashlib.sha256(raw_token.strip().encode("utf-8")).hexdigest()
        record = invites_by_hash.get(token_hash)
        if record is None:
            return {"status": "not_found"}
        if record["used_at"] is not None:
            return {"status": "used"}
        if record["expires_at"] <= datetime.now(UTC):
            return {"status": "expired"}

        record["used_at"] = datetime.now(UTC)
        return {
            "status": "ok",
            "invite_id": record["id"],
            "user_id": str(uuid4()),
            "tenant_id": record["tenant_id"],
            "email": record["email"],
            "role": record["role"],
            "display_name": display_name,
            "token": f"hb_test_{secrets.token_urlsafe(16)}",
        }

    monkeypatch.setattr(enterprise_router, "_create_invite_sync", fake_create_invite)
    monkeypatch.setattr(enterprise_router, "_list_invites_sync", fake_list_invites)
    monkeypatch.setattr(enterprise_router, "_accept_invite_sync", fake_accept_invite)

    # Unauthenticated -> 401
    assert (
        client.post(
            "/api/v1/auth/invites",
            json={"email": "new@acme.example", "role": "operator"},
        ).status_code
        == 401
    )

    # Non-admin roles -> 403
    for tok in ("tok-viewer", "tok-operator", "tok-auditor"):
        headers = {"Authorization": f"Bearer {tok}"}
        assert (
            client.post(
                "/api/v1/auth/invites",
                headers=headers,
                json={"email": "new@acme.example", "role": "operator"},
            ).status_code
            == 403
        )
        assert client.get("/api/v1/auth/invites", headers=headers).status_code == 403

    # Admin creates invite -> 201 with #/invite?token=... URL and no token_hash
    adm_headers = {"Authorization": "Bearer tok-admin"}
    created = client.post(
        "/api/v1/auth/invites",
        headers=adm_headers,
        json={"email": "NewUser@Acme.Example", "role": "operator", "ttl_hours": 48},
    )
    assert created.status_code == 201
    created_body = created.json()
    assert created_body["email"] == "newuser@acme.example"
    assert created_body["role"] == "operator"
    assert created_body["invite_url"].startswith("#/invite?token=")
    assert "token_hash" not in created_body

    # Admin lists invites without token_hash
    listed = client.get("/api/v1/auth/invites", headers=adm_headers)
    assert listed.status_code == 200
    items = listed.json()["invites"]
    assert len(items) == 1
    assert "token_hash" not in items[0]

    raw_token = created_body["invite_url"].split("token=", 1)[1]

    # Accept succeeds once
    accepted = client.post(
        "/api/v1/auth/invites/accept",
        json={"token": raw_token, "display_name": "New User"},
    )
    assert accepted.status_code == 200
    acc_body = accepted.json()
    assert acc_body["role"] == "operator"
    assert acc_body["email"] == "newuser@acme.example"
    assert acc_body["tenant_id"] == str(TENANT_A)
    assert acc_body["display_name"] == "New User"
    assert acc_body["token"].startswith("hb_")

    # Replay fails with 410 Gone
    replay = client.post(
        "/api/v1/auth/invites/accept",
        json={"token": raw_token, "display_name": "New User"},
    )
    assert replay.status_code == 410

    # Expired token fails with 410 Gone
    expired_raw = secrets.token_urlsafe(32)
    expired_hash = hashlib.sha256(expired_raw.encode("utf-8")).hexdigest()
    invites_by_hash[expired_hash] = {
        "id": str(uuid4()),
        "tenant_id": str(TENANT_A),
        "email": "expired@acme.example",
        "role": "viewer",
        "token_hash": expired_hash,
        "expires_at": datetime.now(UTC) - timedelta(minutes=5),
        "used_at": None,
        "created_by": str(ACTOR_ADMIN),
        "created_at": datetime.now(UTC).isoformat(),
    }
    expired_resp = client.post(
        "/api/v1/auth/invites/accept",
        json={"token": expired_raw, "display_name": "Expired User"},
    )
    assert expired_resp.status_code == 410

    # Unknown token fails with 400 Bad Request
    unknown_resp = client.post(
        "/api/v1/auth/invites/accept",
        json={"token": "unknown-token-that-does-not-exist-1234", "display_name": "Nobody"},
    )
    assert unknown_resp.status_code == 400

    # Audit events recorded for create + accept
    actions = [ev["action"] for ev in audit_logger.events]
    assert actions == ["auth.invite.create", "auth.invite.accept"]
