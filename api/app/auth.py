"""Bearer SHA-256 authentication and tenant context resolution."""

from __future__ import annotations

import asyncio
import hashlib
import sys
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Protocol
from uuid import UUID

import psycopg
from fastapi import Depends, Header, HTTPException, status

from app.config import Settings, get_settings


@dataclass(frozen=True)
class AuthContext:
    tenant_id: UUID
    role_id: UUID | None = None


class TokenVerifier(Protocol):
    async def verify_token(self, token_hash: str) -> AuthContext | None: ...


class PostgresTokenVerifier:
    """Resolves SHA-256 Bearer tokens via Postgres SECURITY DEFINER resolve_api_token()."""

    def __init__(self, dsn: str) -> None:
        self._dsn = dsn

    async def verify_token(self, token_hash: str) -> AuthContext | None:
        if sys.platform == "win32" and isinstance(
            asyncio.get_running_loop(), asyncio.ProactorEventLoop
        ):
            return await asyncio.to_thread(self._verify_token_sync, token_hash)

        async with await psycopg.AsyncConnection.connect(self._dsn) as conn:
            async with conn.transaction():
                async with conn.cursor() as cur:
                    await cur.execute(
                        "SELECT tenant_id, role_id, expires_at FROM resolve_api_token(%s)",
                        (token_hash,),
                    )
                    row = await cur.fetchone()
                    ctx = _parse_token_row(row)
                    if ctx is None:
                        return None
                    await cur.execute(
                        "SELECT set_config('app.tenant_id', %s, true)",
                        (str(ctx.tenant_id),),
                    )
                    return ctx

    def _verify_token_sync(self, token_hash: str) -> AuthContext | None:
        with psycopg.Connection.connect(self._dsn) as conn:
            with conn.transaction():
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT tenant_id, role_id, expires_at FROM resolve_api_token(%s)",
                        (token_hash,),
                    )
                    row = cur.fetchone()
                    ctx = _parse_token_row(row)
                    if ctx is None:
                        return None
                    cur.execute(
                        "SELECT set_config('app.tenant_id', %s, true)",
                        (str(ctx.tenant_id),),
                    )
                    return ctx


def _parse_token_row(row: tuple[object, object, datetime | None] | None) -> AuthContext | None:
    if row is None:
        return None

    tenant_id_raw, role_id_raw, expires_at = row
    if expires_at is not None:
        exp = expires_at.replace(tzinfo=UTC) if expires_at.tzinfo is None else expires_at
        if exp <= datetime.now(UTC):
            return None

    tenant_id = (
        tenant_id_raw if isinstance(tenant_id_raw, UUID) else UUID(str(tenant_id_raw))
    )
    role_id = (
        None
        if role_id_raw is None
        else (role_id_raw if isinstance(role_id_raw, UUID) else UUID(str(role_id_raw)))
    )
    return AuthContext(tenant_id=tenant_id, role_id=role_id)


def hash_bearer_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def get_token_verifier(settings: Settings = Depends(get_settings)) -> TokenVerifier:  # noqa: B008
    return PostgresTokenVerifier(settings.pg_app_dsn)


async def get_current_tenant(
    authorization: str | None = Header(default=None),
    verifier: TokenVerifier = Depends(get_token_verifier),  # noqa: B008
) -> AuthContext:
    """Authenticate Bearer token and return verified AuthContext.

    Never reads X-Tenant-ID or query-param tenant overrides.
    """
    if not authorization:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Authorization header",
            headers={"WWW-Authenticate": "Bearer"},
        )

    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Authorization scheme; expected Bearer token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token_hash = hash_bearer_token(token.strip())
    ctx = await verifier.verify_token(token_hash)
    if ctx is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired API token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return ctx
