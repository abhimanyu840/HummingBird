"""Enterprise audit logs, OIDC/SAML SSO providers, and Dynatrace/ManageEngine sync routes."""

from __future__ import annotations

import asyncio
import json
from collections.abc import Awaitable, Callable
from datetime import datetime
from typing import Any, Literal, Protocol, TypeVar
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from app.audit import AuditLogger, get_audit_logger
from app.auth import (
    AuthContext,
    SamlValidationError,
    SamlVerifier,
    get_saml_verifier,
    verify_saml_assertion,
)
from app.config import Settings, get_settings
from app.rbac import require_role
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
    enabled: bool = True
    allow_private: bool = False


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

    def _list_audit_sync(self, tenant_id: UUID, limit: int, offset: int) -> dict[str, Any]:
        with psycopg.Connection.connect(self._dsn) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT set_config('app.tenant_id', %s, true)",
                    (str(tenant_id),),
                )
                cur.execute(
                    """
                    SELECT id, actor_id, action, resource_type, resource_id,
                           metadata, created_at
                    FROM audit_logs
                    WHERE tenant_id = %s
                    ORDER BY created_at DESC
                    LIMIT %s OFFSET %s
                    """,
                    (str(tenant_id), limit, offset),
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
                           role_claim, tenant_claim, enabled, created_at, updated_at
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
                "enabled": bool(r[8]),
                "created_at": r[9].isoformat() if isinstance(r[9], datetime) else str(r[9]),
                "updated_at": r[10].isoformat() if isinstance(r[10], datetime) else str(r[10]),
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
                            role_claim, tenant_claim, enabled, updated_at
                        )
                        VALUES (%s, %s, %s, %s, %s, %s, %s::jsonb, %s, %s, %s, %s, now())
                        ON CONFLICT (tenant_id, name) DO UPDATE SET
                            protocol = EXCLUDED.protocol,
                            issuer = EXCLUDED.issuer,
                            audience = EXCLUDED.audience,
                            jwks_url = EXCLUDED.jwks_url,
                            jwks_json = EXCLUDED.jwks_json,
                            saml_cert_pem = EXCLUDED.saml_cert_pem,
                            role_claim = EXCLUDED.role_claim,
                            tenant_claim = EXCLUDED.tenant_claim,
                            enabled = EXCLUDED.enabled,
                            updated_at = now()
                        RETURNING id, protocol, name, issuer, audience, jwks_url,
                                  role_claim, tenant_claim, enabled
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
                        "enabled": bool(r[8]),
                    }

    async def list_audit_logs(
        self, tenant_id: UUID, *, limit: int = 50, offset: int = 0
    ) -> dict[str, Any]:
        return await asyncio.to_thread(self._list_audit_sync, tenant_id, limit, offset)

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
    auth: AuthContext = Depends(require_role("auditor", "admin")),  # noqa: B008
    store: EnterpriseStore = Depends(get_enterprise_store),  # noqa: B008
) -> dict[str, Any]:
    return await store.list_audit_logs(auth.tenant_id, limit=limit, offset=offset)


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


@router.post("/sso/saml/exchange")
async def exchange_saml_assertion(
    body: SamlExchangeRequest,
    saml_verifier: SamlVerifier | None = Depends(get_saml_verifier),  # noqa: B008
) -> dict[str, Any]:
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
