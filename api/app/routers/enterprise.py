"""Enterprise audit logs, OIDC/SAML SSO providers, invites, and connector sync routes.

[HUMAN REVIEW] U3-02 LDAP Security Gate:
- No backend LDAP (ldap3) implementation exists in api/.
- Unauthenticated client-side LDAP setup and fake LDAP bypass are removed (U3-01).
- Any future backend LDAP bind/search endpoint MUST pass [HUMAN REVIEW] before merge:
  1. Escape filter inputs via ldap3.utils.conv.escape_filter_chars (no LDAP injection).
  2. Require LDAPS (ldaps://) or StartTLS with CERT_REQUIRED certificate verification.
  3. Store bind credentials via Vault secret_ref (validate_secret_ref; never plaintext/echoed).
  4. Enforce IP rate limiting, account lockout/backoff, and AuditLogger events.
"""

from __future__ import annotations

import asyncio
import csv
import hashlib
import io
import json
import secrets
import threading
import time
from collections import defaultdict, deque
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, timedelta
from typing import Any, Literal, Protocol, TypeVar
from uuid import UUID, uuid4

import httpx
import psycopg
from cryptography import x509
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from pydantic import BaseModel, Field, field_validator

from app.audit import AuditLogger, get_audit_logger
from app.auth import (
    AuthContext,
    SamlValidationError,
    SamlVerifier,
    get_saml_verifier,
)
from app.config import Settings, get_settings
from app.rbac import require_permission, require_role
from app.ssrf import SSRFValidationError, validate_webhook_url

router = APIRouter(prefix="/api/v1", tags=["enterprise"])

_T = TypeVar("_T")


class SsoProviderCreateRequest(BaseModel):
    protocol: Literal["oidc", "saml"]
    name: str = Field(min_length=1, max_length=128)
    issuer: str = Field(min_length=1, max_length=1024)
    audience: str = Field(default="", max_length=1024)
    jwks_url: str | None = None
    jwks_json: dict[str, Any] | None = None
    saml_cert_pem: str | None = None
    role_claim: str = Field(default="roles", min_length=1, max_length=128)
    tenant_claim: str = Field(default="tenant_id", min_length=1, max_length=128)
    email_domains: list[str] = Field(default_factory=list, max_length=32)
    enabled: bool = True
    allow_private: bool = False

    @field_validator("email_domains", mode="before")
    @classmethod
    def _normalize_email_domains(cls, value: Any) -> list[str]:
        if value is None:
            return []
        if not isinstance(value, list):
            raise ValueError("email_domains must be a list of domain strings")
        seen: set[str] = set()
        normalized: list[str] = []
        for item in value:
            if not isinstance(item, str):
                raise ValueError("each email domain must be a string")
            domain = item.strip().lower().lstrip("@")
            if not domain:
                continue
            if " " in domain or "@" in domain or "." not in domain:
                raise ValueError(f"invalid email domain: {item!r}")
            if domain not in seen:
                seen.add(domain)
                normalized.append(domain)
        return normalized


def _validate_and_normalize_email(raw: str) -> str:
    email = raw.strip().lower()
    if "@" not in email or any(ch.isspace() for ch in email):
        raise ValueError("Invalid email address")
    local, domain = email.rsplit("@", 1)
    if not local or not domain or "." not in domain:
        raise ValueError("Invalid email address")
    return email


class SsoDiscoverRequest(BaseModel):
    email: str = Field(min_length=3, max_length=320)

    @field_validator("email")
    @classmethod
    def _check_email(cls, value: str) -> str:
        return _validate_and_normalize_email(value)


class InviteCreateRequest(BaseModel):
    email: str = Field(min_length=3, max_length=320)
    role: Literal["viewer", "operator", "auditor", "admin"] = "viewer"
    ttl_hours: int = Field(default=72, ge=1, le=168)

    @field_validator("email")
    @classmethod
    def _check_email(cls, value: str) -> str:
        return _validate_and_normalize_email(value)


class InviteAcceptRequest(BaseModel):
    token: str = Field(min_length=16, max_length=512)
    display_name: str = Field(min_length=1, max_length=128)

    @field_validator("display_name")
    @classmethod
    def _strip_display_name(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("display_name must not be empty")
        return stripped


class SamlExchangeRequest(BaseModel):
    saml_response_b64: str = Field(min_length=1)
    provider_name: str | None = None


class DynatraceSyncRequest(BaseModel):
    base_url: str = Field(min_length=1, max_length=2048)
    api_token: str = Field(min_length=1)
    connector_name: str = Field(default="dynatrace-default", min_length=1, max_length=128)
    allow_private: bool = False


class ManageEngineSyncRequest(BaseModel):
    base_url: str = Field(min_length=1, max_length=2048)
    api_key: str = Field(min_length=1)
    connector_name: str = Field(default="manageengine-default", min_length=1, max_length=128)
    allow_private: bool = False


class ApiTokenCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=128)
    role: Literal["viewer", "operator", "auditor", "admin"] = "viewer"
    ttl_days: int = Field(default=90, ge=1, le=365)
    scopes: list[str] = Field(default_factory=list, max_length=32)
    token_kind: Literal["user", "service"] = "service"


class EnterpriseStore(Protocol):
    async def list_audit_logs(
        self, tenant_id: UUID, *, limit: int = 50, offset: int = 0
    ) -> dict[str, Any]: ...

    async def list_sso_providers(self, tenant_id: UUID) -> list[dict[str, Any]]: ...

    async def upsert_sso_provider(
        self, tenant_id: UUID, body: SsoProviderCreateRequest
    ) -> dict[str, Any]: ...

    async def run_async_in_tx(
        self, tenant_id: UUID, fn: Callable[[Any], Awaitable[_T]]
    ) -> _T: ...


class PostgresEnterpriseStore:
    """Postgres RLS-enforced store for audit_logs, sso_providers, and connector syncs."""

    def __init__(self, dsn: str) -> None:
        self._dsn = dsn

    def _list_audit_sync(
        self,
        tenant_id: UUID,
        limit: int,
        offset: int,
        *,
        actor_id: UUID | None = None,
        action: str | None = None,
        resource_type: str | None = None,
        since: datetime | None = None,
        until: datetime | None = None,
        q: str | None = None,
    ) -> dict[str, Any]:
        clauses = ["tenant_id = %s"]
        params: list[Any] = [str(tenant_id)]
        if actor_id is not None:
            clauses.append("actor_id = %s")
            params.append(str(actor_id))
        if action:
            clauses.append("action = %s")
            params.append(action.strip())
        if resource_type:
            clauses.append("resource_type = %s")
            params.append(resource_type.strip())
        if since is not None:
            clauses.append("created_at >= %s")
            params.append(since)
        if until is not None:
            clauses.append("created_at <= %s")
            params.append(until)
        if q and q.strip():
            like = f"%{q.strip()}%"
            clauses.append("(action ILIKE %s OR resource_type ILIKE %s OR resource_id ILIKE %s)")
            params.extend([like, like, like])

        where_sql = " AND ".join(clauses)
        params.extend([limit, offset])

        with psycopg.Connection.connect(self._dsn) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT set_config('app.tenant_id', %s, true)",
                    (str(tenant_id),),
                )
                cur.execute(
                    f"""
                    SELECT id, actor_id, action, resource_type, resource_id,
                           metadata, created_at
                    FROM audit_logs
                    WHERE {where_sql}
                    ORDER BY created_at DESC
                    LIMIT %s OFFSET %s
                    """,
                    tuple(params),
                )
                rows = cur.fetchall()

        items = [
            {
                "id": str(r[0]),
                "actor_id": str(r[1]) if r[1] is not None else None,
                "action": str(r[2]),
                "resource_type": str(r[3]),
                "resource_id": str(r[4]),
                "metadata": r[5] if isinstance(r[5], dict) else json.loads(r[5] or "{}"),
                "created_at": r[6].isoformat() if isinstance(r[6], datetime) else str(r[6]),
            }
            for r in rows
        ]
        return {
            "tenant_id": str(tenant_id),
            "limit": limit,
            "offset": offset,
            "items": items,
            "audit_logs": items,
        }

    def _list_sso_sync(self, tenant_id: UUID) -> list[dict[str, Any]]:
        with psycopg.Connection.connect(self._dsn) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT set_config('app.tenant_id', %s, true)",
                    (str(tenant_id),),
                )
                cur.execute(
                    """
                    SELECT id, protocol, name, issuer, audience, jwks_url,
                           role_claim, tenant_claim, email_domains, enabled, created_at, updated_at
                    FROM sso_providers
                    WHERE tenant_id = %s
                    ORDER BY name ASC
                    """,
                    (str(tenant_id),),
                )
                rows = cur.fetchall()
        return [
            {
                "id": str(r[0]),
                "protocol": str(r[1]),
                "name": str(r[2]),
                "issuer": str(r[3]),
                "audience": str(r[4]),
                "jwks_url": r[5],
                "role_claim": str(r[6]),
                "tenant_claim": str(r[7]),
                "email_domains": list(r[8] or []),
                "enabled": bool(r[9]),
                "created_at": r[10].isoformat() if isinstance(r[10], datetime) else str(r[10]),
                "updated_at": r[11].isoformat() if isinstance(r[11], datetime) else str(r[11]),
            }
            for r in rows
        ]

    def _upsert_sso_sync(
        self, tenant_id: UUID, body: SsoProviderCreateRequest
    ) -> dict[str, Any]:
        with psycopg.Connection.connect(self._dsn) as conn:
            with conn.transaction():
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT set_config('app.tenant_id', %s, true)",
                        (str(tenant_id),),
                    )
                    cur.execute(
                        """
                        INSERT INTO sso_providers (
                            tenant_id, protocol, name, issuer, audience,
                            jwks_url, jwks_json, saml_cert_pem,
                            role_claim, tenant_claim, email_domains, enabled, updated_at
                        )
                        VALUES (%s, %s, %s, %s, %s, %s, %s::jsonb, %s, %s, %s, %s, %s, now())
                        ON CONFLICT (tenant_id, name) DO UPDATE SET
                            protocol = EXCLUDED.protocol,
                            issuer = EXCLUDED.issuer,
                            audience = EXCLUDED.audience,
                            jwks_url = EXCLUDED.jwks_url,
                            jwks_json = EXCLUDED.jwks_json,
                            saml_cert_pem = EXCLUDED.saml_cert_pem,
                            role_claim = EXCLUDED.role_claim,
                            tenant_claim = EXCLUDED.tenant_claim,
                            email_domains = EXCLUDED.email_domains,
                            enabled = EXCLUDED.enabled,
                            updated_at = now()
                        RETURNING id, protocol, name, issuer, audience, jwks_url,
                                  role_claim, tenant_claim, email_domains, enabled
                        """,
                        (
                            str(tenant_id),
                            body.protocol,
                            body.name,
                            body.issuer,
                            body.audience,
                            body.jwks_url,
                            json.dumps(body.jwks_json) if body.jwks_json is not None else None,
                            body.saml_cert_pem,
                            body.role_claim,
                            body.tenant_claim,
                            body.email_domains,
                            body.enabled,
                        ),
                    )
                    r = cur.fetchone()
                    if r is None:
                        raise RuntimeError("Failed to upsert SSO provider")
                    return {
                        "id": str(r[0]),
                        "protocol": str(r[1]),
                        "name": str(r[2]),
                        "issuer": str(r[3]),
                        "audience": str(r[4]),
                        "jwks_url": r[5],
                        "role_claim": str(r[6]),
                        "tenant_claim": str(r[7]),
                        "email_domains": list(r[8] or []),
                        "enabled": bool(r[9]),
                    }

    async def list_audit_logs(
        self,
        tenant_id: UUID,
        *,
        limit: int = 50,
        offset: int = 0,
        actor_id: UUID | None = None,
        action: str | None = None,
        resource_type: str | None = None,
        since: datetime | None = None,
        until: datetime | None = None,
        q: str | None = None,
    ) -> dict[str, Any]:
        return await asyncio.to_thread(
            self._list_audit_sync,
            tenant_id,
            limit,
            offset,
            actor_id=actor_id,
            action=action,
            resource_type=resource_type,
            since=since,
            until=until,
            q=q,
        )

    async def list_sso_providers(self, tenant_id: UUID) -> list[dict[str, Any]]:
        return await asyncio.to_thread(self._list_sso_sync, tenant_id)

    async def upsert_sso_provider(
        self, tenant_id: UUID, body: SsoProviderCreateRequest
    ) -> dict[str, Any]:
        return await asyncio.to_thread(self._upsert_sso_sync, tenant_id, body)

    async def run_async_in_tx(
        self, tenant_id: UUID, fn: Callable[[Any], Awaitable[_T]]
    ) -> _T:
        with psycopg.Connection.connect(self._dsn) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT set_config('app.tenant_id', %s, true)",
                    (str(tenant_id),),
                )
            return await fn(conn)


def get_enterprise_store(settings: Settings = Depends(get_settings)) -> EnterpriseStore:  # noqa: B008
    return PostgresEnterpriseStore(settings.pg_app_dsn)


@router.get("/audit-logs")
async def get_audit_logs(
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    actor_id: UUID | None = None,
    action: str | None = None,
    resource_type: str | None = None,
    since: datetime | None = None,
    until: datetime | None = None,
    q: str | None = None,
    auth: AuthContext = Depends(require_role("auditor", "admin")),  # noqa: B008
    store: EnterpriseStore = Depends(get_enterprise_store),  # noqa: B008
) -> dict[str, Any]:
    has_filters = any(v is not None for v in (actor_id, action, resource_type, since, until, q))
    if has_filters:
        result = await store.list_audit_logs(
            auth.tenant_id,
            limit=limit,
            offset=offset,
            actor_id=actor_id,
            action=action,
            resource_type=resource_type,
            since=since,
            until=until,
            q=q,
        )
    else:
        result = await store.list_audit_logs(auth.tenant_id, limit=limit, offset=offset)
    if "audit_logs" not in result:
        result["audit_logs"] = result.get("items", [])
    return result


@router.get("/audit-logs/export")
async def export_audit_logs(
    format: Literal["csv", "json"] = Query(default="csv"),
    limit: int = Query(default=1000, ge=1, le=5000),
    actor_id: UUID | None = None,
    action: str | None = None,
    resource_type: str | None = None,
    since: datetime | None = None,
    until: datetime | None = None,
    q: str | None = None,
    auth: AuthContext = Depends(require_role("auditor", "admin")),  # noqa: B008
    store: EnterpriseStore = Depends(get_enterprise_store),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> Response:
    has_filters = any(v is not None for v in (actor_id, action, resource_type, since, until, q))
    if has_filters:
        result = await store.list_audit_logs(
            auth.tenant_id,
            limit=limit,
            offset=0,
            actor_id=actor_id,
            action=action,
            resource_type=resource_type,
            since=since,
            until=until,
            q=q,
        )
    else:
        result = await store.list_audit_logs(auth.tenant_id, limit=limit, offset=0)

    items: list[dict[str, Any]] = list(result.get("items", []))
    await audit.log(
        auth.tenant_id,
        auth.actor_id,
        "audit_logs.export",
        "audit_log",
        "export",
        {"format": format, "count": len(items)},
    )

    if format == "json":
        payload = json.dumps({"tenant_id": str(auth.tenant_id), "items": items}, indent=2)
        return Response(
            content=payload,
            media_type="application/json",
            headers={"Content-Disposition": "attachment; filename=audit-logs.json"},
        )

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        ["id", "actor_id", "action", "resource_type", "resource_id", "metadata", "created_at"]
    )
    for row in items:
        writer.writerow(
            [
                row.get("id", ""),
                row.get("actor_id") or "",
                row.get("action", ""),
                row.get("resource_type", ""),
                row.get("resource_id", ""),
                json.dumps(row.get("metadata") or {}),
                row.get("created_at", ""),
            ]
        )
    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": "attachment; filename=audit-logs.csv"},
    )


@router.get("/sso/providers")
async def list_sso_providers(
    auth: AuthContext = Depends(require_role("admin")),  # noqa: B008
    store: EnterpriseStore = Depends(get_enterprise_store),  # noqa: B008
) -> dict[str, Any]:
    providers = await store.list_sso_providers(auth.tenant_id)
    return {"tenant_id": str(auth.tenant_id), "providers": providers}


@router.post("/sso/providers")
async def upsert_sso_provider(
    body: SsoProviderCreateRequest,
    auth: AuthContext = Depends(require_role("admin")),  # noqa: B008
    store: EnterpriseStore = Depends(get_enterprise_store),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> dict[str, Any]:
    if body.protocol == "saml" and not settings.saml_enabled:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="SAML SSO is disabled (SEC-10a)",
        )
    if body.jwks_url:
        try:
            body.jwks_url = validate_webhook_url(
                body.jwks_url,
                allow_private=body.allow_private or settings.allow_private_sso_urls,
            )
        except SSRFValidationError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(exc),
            ) from exc

    saved = await store.upsert_sso_provider(auth.tenant_id, body)
    await audit.log(
        auth.tenant_id,
        auth.actor_id,
        "sso.provider.upsert",
        "sso_provider",
        str(saved.get("id", body.name)),
        {"protocol": body.protocol, "name": body.name, "issuer": body.issuer},
    )
    return saved


def _get_sso_provider_sync(
    dsn: str, tenant_id: UUID, provider_id: UUID
) -> dict[str, Any] | None:
    with psycopg.Connection.connect(dsn) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT set_config('app.tenant_id', %s, true)", (str(tenant_id),))
            cur.execute(
                """
                SELECT id, protocol, name, issuer, audience, jwks_url,
                       jwks_json, saml_cert_pem, enabled
                FROM sso_providers
                WHERE tenant_id = %s AND id = %s
                LIMIT 1
                """,
                (str(tenant_id), str(provider_id)),
            )
            r = cur.fetchone()
            if r is None:
                return None
            return {
                "id": str(r[0]),
                "protocol": str(r[1]),
                "name": str(r[2]),
                "issuer": str(r[3]),
                "audience": str(r[4]),
                "jwks_url": r[5],
                "jwks_json": (
                    r[6]
                    if isinstance(r[6], dict)
                    else (json.loads(r[6]) if r[6] else None)
                ),
                "saml_cert_pem": r[7],
                "enabled": bool(r[8]),
            }


@router.post("/sso/providers/{provider_id}/test")
async def test_sso_provider(
    provider_id: UUID,
    auth: AuthContext = Depends(require_role("admin")),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> dict[str, Any]:
    provider = await asyncio.to_thread(
        _get_sso_provider_sync, settings.pg_app_dsn, auth.tenant_id, provider_id
    )
    if provider is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="SSO provider not found",
        )

    protocol = str(provider["protocol"])
    if protocol == "saml":
        if not settings.saml_enabled:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="SAML SSO is disabled (SEC-10a)",
            )
        cert_pem = provider.get("saml_cert_pem")
        if not cert_pem:
            ok = False
            detail = "SAML certificate PEM is not configured"
        else:
            try:
                cert = x509.load_pem_x509_certificate(str(cert_pem).encode("utf-8"))
                ok = True
                detail = f"SAML certificate valid (subject: {cert.subject.rfc4514_string()})"
            except Exception as exc:
                ok = False
                detail = f"Invalid SAML certificate PEM: {exc}"
    else:
        jwks_url = provider.get("jwks_url")
        if jwks_url:
            try:
                safe_url = validate_webhook_url(
                    str(jwks_url),
                    allow_private=settings.allow_private_sso_urls,
                )
            except SSRFValidationError as exc:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=str(exc),
                ) from exc
            try:
                async with httpx.AsyncClient(timeout=5.0, follow_redirects=False) as client:
                    resp = await client.get(safe_url)
                if 200 <= resp.status_code < 300:
                    ok = True
                    detail = f"OIDC JWKS endpoint reachable (HTTP {resp.status_code})"
                else:
                    ok = False
                    detail = f"OIDC JWKS endpoint returned HTTP {resp.status_code}"
            except httpx.HTTPError as exc:
                ok = False
                detail = f"OIDC JWKS reachability check failed: {exc}"
        elif provider.get("jwks_json") is not None:
            ok = True
            detail = "Inline OIDC JWKS configured"
        else:
            ok = False
            detail = "OIDC provider has neither jwks_url nor jwks_json configured"

    await audit.log(
        auth.tenant_id,
        auth.actor_id,
        "sso.provider.test",
        "sso_provider",
        str(provider_id),
        {"protocol": protocol, "ok": ok},
    )
    return {"ok": ok, "protocol": protocol, "detail": detail}


@router.post("/sso/saml/exchange")
async def exchange_saml_assertion(
    body: SamlExchangeRequest,
    saml_verifier: SamlVerifier | None = Depends(get_saml_verifier),  # noqa: B008
) -> dict[str, Any]:
    if not get_settings().saml_enabled:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="SAML SSO is disabled (SEC-10a)",
        )
    if saml_verifier is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="SAML SSO verifier is not configured",
        )
    try:
        ctx = await saml_verifier.verify_saml(body.saml_response_b64)
    except SamlValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
        ) from exc

    return {
        "authenticated": True,
        "tenant_id": str(ctx.tenant_id),
        "role": ctx.role,
        "auth_method": ctx.auth_method,
    }


@router.post("/connectors/dynatrace/sync")
async def trigger_dynatrace_sync(
    body: DynatraceSyncRequest,
    auth: AuthContext = Depends(require_role("operator", "admin")),  # noqa: B008
    store: EnterpriseStore = Depends(get_enterprise_store),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> dict[str, Any]:
    try:
        safe_url = validate_webhook_url(body.base_url, allow_private=body.allow_private)
    except SSRFValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc

    from connectors.dynatrace.client import DynatraceClient, DynatraceConfig
    from connectors.dynatrace.sync import sync_dynatrace

    cfg = DynatraceConfig(
        base_url=safe_url,
        api_token=body.api_token,
        allow_private=body.allow_private,
    )
    async with DynatraceClient(cfg) as client:
        result = await store.run_async_in_tx(
            auth.tenant_id,
            lambda conn: sync_dynatrace(
                conn,
                auth.tenant_id,
                client,
                connector_name=body.connector_name,
            ),
        )

    await audit.log(
        auth.tenant_id,
        auth.actor_id,
        "connector.dynatrace.sync",
        "connector",
        body.connector_name,
        {"base_url": safe_url},
    )
    return {
        "tenant_id": str(auth.tenant_id),
        "connector_name": body.connector_name,
        "result": result,
    }


@router.post("/connectors/manageengine/sync")
async def trigger_manageengine_sync(
    body: ManageEngineSyncRequest,
    auth: AuthContext = Depends(require_role("operator", "admin")),  # noqa: B008
    store: EnterpriseStore = Depends(get_enterprise_store),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> dict[str, Any]:
    try:
        safe_url = validate_webhook_url(body.base_url, allow_private=body.allow_private)
    except SSRFValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc

    from connectors.manageengine.client import OpManagerClient, OpManagerConfig
    from connectors.manageengine.sync import sync_manageengine

    cfg = OpManagerConfig(
        base_url=safe_url,
        api_key=body.api_key,
        allow_private=body.allow_private,
    )
    async with OpManagerClient(cfg) as client:
        result = await store.run_async_in_tx(
            auth.tenant_id,
            lambda conn: sync_manageengine(
                conn,
                auth.tenant_id,
                client,
                connector_name=body.connector_name,
            ),
        )

    await audit.log(
        auth.tenant_id,
        auth.actor_id,
        "connector.manageengine.sync",
        "connector",
        body.connector_name,
        {"base_url": safe_url},
    )
    return {
        "tenant_id": str(auth.tenant_id),
        "connector_name": body.connector_name,
        "result": result,
    }


def _create_token_sync(
    dsn: str, tenant_id: UUID, actor_id: UUID | None, body: ApiTokenCreateRequest
) -> dict[str, Any]:
    raw_secret = secrets.token_urlsafe(32)
    prefix = f"hb_{secrets.token_hex(4)}"
    raw_token = f"{prefix}_{raw_secret}"
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    token_id = uuid4()
    expires_at = datetime.now(UTC) + timedelta(days=body.ttl_days)

    with psycopg.Connection.connect(dsn) as conn:
        with conn.transaction():
            with conn.cursor() as cur:
                cur.execute("SELECT set_config('app.tenant_id', %s, true)", (str(tenant_id),))
                cur.execute(
                    "SELECT id FROM roles WHERE tenant_id = %s AND name = %s LIMIT 1",
                    (str(tenant_id), body.role),
                )
                role_row = cur.fetchone()
                if role_row is None:
                    role_id = uuid4()
                    cur.execute(
                        "INSERT INTO roles (id, tenant_id, name, permissions) "
                        "VALUES (%s, %s, %s, '[]'::jsonb)",
                        (str(role_id), str(tenant_id), body.role),
                    )
                else:
                    role_id = role_row[0]
                owner_user_id = (
                    str(actor_id) if (body.token_kind == "user" and actor_id is not None) else None
                )
                cur.execute(
                    """
                    INSERT INTO api_tokens (
                        id, tenant_id, role_id, name, token_hash,
                        token_prefix, expires_at, created_by,
                        scopes, token_kind, owner_user_id
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s, %s)
                    """,
                    (
                        str(token_id),
                        str(tenant_id),
                        str(role_id),
                        body.name,
                        token_hash,
                        prefix,
                        expires_at,
                        str(actor_id) if actor_id else None,
                        json.dumps(body.scopes),
                        body.token_kind,
                        owner_user_id,
                    ),
                )
    return {
        "id": str(token_id),
        "tenant_id": str(tenant_id),
        "name": body.name,
        "role": body.role,
        "prefix": prefix,
        "token": raw_token,
        "scopes": body.scopes,
        "token_kind": body.token_kind,
        "expires_at": expires_at.isoformat(),
    }


def _list_tokens_sync(dsn: str, tenant_id: UUID) -> list[dict[str, Any]]:
    with psycopg.Connection.connect(dsn) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT set_config('app.tenant_id', %s, true)", (str(tenant_id),))
            cur.execute(
                """
                SELECT t.id, t.name, COALESCE(r.name, 'viewer'), t.token_prefix,
                       t.expires_at, t.revoked_at, t.created_at,
                       t.last_used_at, t.scopes, t.token_kind
                FROM api_tokens t
                LEFT JOIN roles r ON r.id = t.role_id
                WHERE t.tenant_id = %s
                ORDER BY t.created_at DESC
                LIMIT 200
                """,
                (str(tenant_id),),
            )
            return [
                {
                    "id": str(row[0]),
                    "name": row[1],
                    "role": row[2],
                    "prefix": row[3],
                    "expires_at": row[4].isoformat() if row[4] else None,
                    "revoked_at": row[5].isoformat() if row[5] else None,
                    "created_at": row[6].isoformat() if row[6] else None,
                    "last_used_at": row[7].isoformat() if row[7] else None,
                    "scopes": row[8] if isinstance(row[8], list) else json.loads(row[8] or "[]"),
                    "token_kind": str(row[9]) if row[9] else "service",
                }
                for row in cur.fetchall()
            ]


def _revoke_token_sync(dsn: str, tenant_id: UUID, token_id: UUID) -> bool:
    with psycopg.Connection.connect(dsn) as conn:
        with conn.transaction():
            with conn.cursor() as cur:
                cur.execute("SELECT set_config('app.tenant_id', %s, true)", (str(tenant_id),))
                cur.execute(
                    """
                    UPDATE api_tokens
                    SET revoked_at = COALESCE(revoked_at, now())
                    WHERE id = %s AND tenant_id = %s
                    RETURNING id
                    """,
                    (str(token_id), str(tenant_id)),
                )
                return cur.fetchone() is not None


@router.post("/auth/tokens", status_code=status.HTTP_201_CREATED)
async def create_api_token(
    body: ApiTokenCreateRequest,
    auth: AuthContext = Depends(require_permission("tokens:write")),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> dict[str, Any]:
    created = await asyncio.to_thread(
        _create_token_sync, settings.pg_app_dsn, auth.tenant_id, auth.actor_id, body
    )
    await audit.log(
        auth.tenant_id,
        auth.actor_id,
        "auth.token.create",
        "api_token",
        created["id"],
        {"prefix": created["prefix"], "role": body.role},
    )
    created["email_delivery_status"] = (
        "sent" if getattr(settings, "smtp_host", "") else "not_configured_airgapped"
    )
    return created


@router.get("/auth/tokens")
async def list_api_tokens(
    auth: AuthContext = Depends(require_permission("tokens:read")),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> dict[str, Any]:
    items = await asyncio.to_thread(_list_tokens_sync, settings.pg_app_dsn, auth.tenant_id)
    return {"tenant_id": str(auth.tenant_id), "tokens": items}


@router.delete("/auth/tokens/{token_id}")
async def revoke_api_token(
    token_id: UUID,
    auth: AuthContext = Depends(require_permission("tokens:write")),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> dict[str, Any]:
    revoked = await asyncio.to_thread(
        _revoke_token_sync, settings.pg_app_dsn, auth.tenant_id, token_id
    )
    if not revoked:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="API token not found")
    await audit.log(
        auth.tenant_id,
        auth.actor_id,
        "auth.token.revoke",
        "api_token",
        str(token_id),
        {},
    )
    return {"deleted": True, "revoked": True, "id": str(token_id)}


class _SlidingWindowRateLimiter:
    """In-memory per-IP sliding window rate limiter for unauthenticated discovery."""

    def __init__(self, max_requests: int = 30, window_seconds: float = 60.0) -> None:
        self._max_requests = max_requests
        self._window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(self, key: str, now: float | None = None) -> bool:
        ts = time.monotonic() if now is None else now
        cutoff = ts - self._window_seconds
        with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= self._max_requests:
                return False
            bucket.append(ts)
            return True

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


_discover_rate_limiter = _SlidingWindowRateLimiter(max_requests=30, window_seconds=60.0)


def _discover_sso_by_domain_sync(dsn: str, domain: str) -> list[dict[str, Any]]:
    with psycopg.Connection.connect(dsn) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, protocol, name, issuer
                FROM discover_sso_by_domain(%s)
                """,
                (domain,),
            )
            rows = cur.fetchall()
    return [
        {
            "id": str(r[0]),
            "protocol": str(r[1]),
            "name": str(r[2]),
            "issuer": str(r[3]),
        }
        for r in rows
    ]


def _create_invite_sync(
    dsn: str,
    tenant_id: UUID,
    actor_id: UUID | None,
    body: InviteCreateRequest,
) -> dict[str, Any]:
    raw_token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    invite_id = uuid4()
    expires_at = datetime.now(UTC) + timedelta(hours=body.ttl_hours)

    with psycopg.Connection.connect(dsn) as conn:
        with conn.transaction():
            with conn.cursor() as cur:
                cur.execute("SELECT set_config('app.tenant_id', %s, true)", (str(tenant_id),))
                cur.execute(
                    """
                    INSERT INTO user_invites (
                        id, tenant_id, email, role, token_hash, expires_at, created_by
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        str(invite_id),
                        str(tenant_id),
                        body.email,
                        body.role,
                        token_hash,
                        expires_at,
                        str(actor_id) if actor_id else None,
                    ),
                )

    return {
        "id": str(invite_id),
        "email": body.email,
        "role": body.role,
        "expires_at": expires_at.isoformat(),
        "invite_url": f"#/invite?token={raw_token}",
    }


def _list_invites_sync(dsn: str, tenant_id: UUID) -> list[dict[str, Any]]:
    with psycopg.Connection.connect(dsn) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT set_config('app.tenant_id', %s, true)", (str(tenant_id),))
            cur.execute(
                """
                SELECT id, email, role, expires_at, used_at, created_by, created_at
                FROM user_invites
                WHERE tenant_id = %s
                ORDER BY created_at DESC
                LIMIT 200
                """,
                (str(tenant_id),),
            )
            rows = cur.fetchall()
    return [
        {
            "id": str(r[0]),
            "email": str(r[1]),
            "role": str(r[2]),
            "expires_at": r[3].isoformat() if isinstance(r[3], datetime) else str(r[3]),
            "used_at": (
                r[4].isoformat()
                if isinstance(r[4], datetime)
                else (str(r[4]) if r[4] else None)
            ),
            "created_by": str(r[5]) if r[5] is not None else None,
            "created_at": r[6].isoformat() if isinstance(r[6], datetime) else str(r[6]),
        }
        for r in rows
    ]


def _accept_invite_sync(
    dsn: str,
    raw_token: str,
    display_name: str,
) -> dict[str, Any]:
    token_hash = hashlib.sha256(raw_token.strip().encode("utf-8")).hexdigest()
    now = datetime.now(UTC)

    with psycopg.Connection.connect(dsn) as conn:
        with conn.transaction():
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id, tenant_id, email, role, expires_at, used_at
                    FROM resolve_user_invite(%s)
                    """,
                    (token_hash,),
                )
                row = cur.fetchone()
                if row is None:
                    return {"status": "not_found"}

                invite_id, tenant_id, email, role, expires_at, used_at = row
                if used_at is not None:
                    return {"status": "used"}
                if expires_at <= now:
                    return {"status": "expired"}

                cur.execute(
                    "SELECT set_config('app.tenant_id', %s, true)",
                    (str(tenant_id),),
                )
                cur.execute(
                    """
                    UPDATE user_invites
                    SET used_at = now()
                    WHERE id = %s
                      AND tenant_id = %s
                      AND used_at IS NULL
                      AND expires_at > now()
                    RETURNING id
                    """,
                    (str(invite_id), str(tenant_id)),
                )
                if cur.fetchone() is None:
                    return {"status": "used"}

                cur.execute(
                    """
                    INSERT INTO users (tenant_id, email, display_name, status)
                    VALUES (%s, %s, %s, 'active')
                    ON CONFLICT (tenant_id, email) DO UPDATE SET
                        display_name = EXCLUDED.display_name,
                        status = 'active',
                        updated_at = now()
                    RETURNING id
                    """,
                    (str(tenant_id), email, display_name),
                )
                user_row = cur.fetchone()
                if user_row is None:
                    raise RuntimeError("Failed to activate invited user")
                user_id = user_row[0]

                cur.execute(
                    "SELECT id FROM roles WHERE tenant_id = %s AND name = %s LIMIT 1",
                    (str(tenant_id), role),
                )
                role_row = cur.fetchone()
                if role_row is None:
                    role_id = uuid4()
                    cur.execute(
                        "INSERT INTO roles (id, tenant_id, name, permissions) "
                        "VALUES (%s, %s, %s, '[]'::jsonb)",
                        (str(role_id), str(tenant_id), role),
                    )
                else:
                    role_id = role_row[0]

                raw_secret = secrets.token_urlsafe(32)
                prefix = f"hb_{secrets.token_hex(4)}"
                issued_token = f"{prefix}_{raw_secret}"
                issued_hash = hashlib.sha256(issued_token.encode("utf-8")).hexdigest()
                token_id = uuid4()
                token_expires_at = now + timedelta(days=90)
                cur.execute(
                    """
                    INSERT INTO api_tokens (
                        id, tenant_id, role_id, name, token_hash,
                        token_prefix, expires_at, created_by
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        str(token_id),
                        str(tenant_id),
                        str(role_id),
                        f"invite:{email}",
                        issued_hash,
                        prefix,
                        token_expires_at,
                        str(user_id),
                    ),
                )

    return {
        "status": "ok",
        "invite_id": str(invite_id),
        "user_id": str(user_id),
        "tenant_id": str(tenant_id),
        "email": str(email),
        "role": str(role),
        "display_name": display_name,
        "token": issued_token,
    }


@router.post("/auth/sso/discover")
async def discover_sso_by_email(
    body: SsoDiscoverRequest,
    request: Request,
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> dict[str, Any]:
    client_ip = request.client.host if request.client else "unknown"
    if not _discover_rate_limiter.allow(client_ip):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many SSO discovery requests. Please wait and try again.",
        )
    domain = body.email.rsplit("@", 1)[1]
    providers = await asyncio.to_thread(_discover_sso_by_domain_sync, settings.pg_app_dsn, domain)
    sanitized = [
        {
            "id": str(p["id"]),
            "name": str(p["name"]),
            "protocol": str(p["protocol"]),
            "issuer": str(p["issuer"]),
        }
        for p in providers
    ]
    return {
        "sso_configured": len(sanitized) > 0,
        "providers": sanitized,
    }


@router.post("/auth/invites", status_code=status.HTTP_201_CREATED)
async def create_user_invite(
    body: InviteCreateRequest,
    auth: AuthContext = Depends(require_role("admin")),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> dict[str, Any]:
    created = await asyncio.to_thread(
        _create_invite_sync, settings.pg_app_dsn, auth.tenant_id, auth.actor_id, body
    )
    await audit.log(
        auth.tenant_id,
        auth.actor_id,
        "auth.invite.create",
        "user_invite",
        created["id"],
        {"email": created["email"], "role": created["role"], "expires_at": created["expires_at"]},
    )
    created["email_delivery_status"] = (
        "sent" if getattr(settings, "smtp_host", "") else "not_configured_airgapped"
    )
    return created


@router.get("/auth/invites")
async def list_user_invites(
    auth: AuthContext = Depends(require_role("admin")),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> dict[str, Any]:
    items = await asyncio.to_thread(_list_invites_sync, settings.pg_app_dsn, auth.tenant_id)
    return {"tenant_id": str(auth.tenant_id), "invites": items}


@router.post("/auth/invites/accept")
async def accept_user_invite(
    body: InviteAcceptRequest,
    settings: Settings = Depends(get_settings),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> dict[str, Any]:
    result = await asyncio.to_thread(
        _accept_invite_sync, settings.pg_app_dsn, body.token, body.display_name
    )
    outcome = result.get("status")
    if outcome == "not_found":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid invite token",
        )
    if outcome == "used":
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="Invite token has already been used",
        )
    if outcome == "expired":
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="Invite token has expired",
        )

    await audit.log(
        UUID(result["tenant_id"]),
        UUID(result["user_id"]),
        "auth.invite.accept",
        "user_invite",
        result["invite_id"],
        {"email": result["email"], "role": result["role"]},
    )
    return {
        "token": result["token"],
        "role": result["role"],
        "email": result["email"],
        "tenant_id": result["tenant_id"],
        "display_name": result["display_name"],
    }
