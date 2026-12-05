"""Tenant-scoped append-only audit logger."""

from __future__ import annotations

import asyncio
import json
import sys
from typing import Any, Protocol
from uuid import UUID

import psycopg
from fastapi import Depends

from app.config import Settings, get_settings


class AuditLogger(Protocol):
    async def log(
        self,
        tenant_id: UUID,
        actor_id: UUID | None,
        action: str,
        resource_type: str,
        resource_id: str,
        metadata: dict[str, Any] | None = None,
    ) -> str: ...


def _append_audit_log_sync(
    dsn: str,
    tenant_id: UUID,
    actor_id: UUID | None,
    action: str,
    resource_type: str,
    resource_id: str,
    metadata: dict[str, Any] | None = None,
) -> str:
    payload = json.dumps(metadata or {})
    with psycopg.Connection.connect(dsn) as conn:
        with conn.transaction():
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT set_config('app.tenant_id', %s, true)",
                    (str(tenant_id),),
                )
                cur.execute(
                    """
                    INSERT INTO audit_logs (
                        tenant_id, actor_id, action, resource_type, resource_id, metadata
                    )
                    VALUES (%s, %s, %s, %s, %s, %s::jsonb)
                    RETURNING id
                    """,
                    (
                        str(tenant_id),
                        str(actor_id) if actor_id is not None else None,
                        action,
                        resource_type,
                        resource_id,
                        payload,
                    ),
                )
                row = cur.fetchone()
                return str(row[0]) if row else ""


async def append_audit_log(
    dsn: str,
    tenant_id: UUID,
    actor_id: UUID | None,
    action: str,
    resource_type: str,
    resource_id: str,
    metadata: dict[str, Any] | None = None,
) -> str:
    """Append an immutable audit log entry under tenant RLS."""
    if sys.platform == "win32" and isinstance(
        asyncio.get_running_loop(), asyncio.ProactorEventLoop
    ):
        return await asyncio.to_thread(
            _append_audit_log_sync,
            dsn,
            tenant_id,
            actor_id,
            action,
            resource_type,
            resource_id,
            metadata,
        )

    payload = json.dumps(metadata or {})
    async with await psycopg.AsyncConnection.connect(dsn) as conn:
        async with conn.transaction():
            async with conn.cursor() as cur:
                await cur.execute(
                    "SELECT set_config('app.tenant_id', %s, true)",
                    (str(tenant_id),),
                )
                await cur.execute(
                    """
                    INSERT INTO audit_logs (
                        tenant_id, actor_id, action, resource_type, resource_id, metadata
                    )
                    VALUES (%s, %s, %s, %s, %s, %s::jsonb)
                    RETURNING id
                    """,
                    (
                        str(tenant_id),
                        str(actor_id) if actor_id is not None else None,
                        action,
                        resource_type,
                        resource_id,
                        payload,
                    ),
                )
                row = await cur.fetchone()
                return str(row[0]) if row else ""


class PostgresAuditLogger:
    """Postgres-backed AuditLogger using settings.pg_app_dsn."""

    def __init__(self, dsn: str) -> None:
        self._dsn = dsn

    async def log(
        self,
        tenant_id: UUID,
        actor_id: UUID | None,
        action: str,
        resource_type: str,
        resource_id: str,
        metadata: dict[str, Any] | None = None,
    ) -> str:
        return await append_audit_log(
            self._dsn,
            tenant_id,
            actor_id,
            action,
            resource_type,
            resource_id,
            metadata,
        )


def get_audit_logger(settings: Settings = Depends(get_settings)) -> AuditLogger:  # noqa: B008
    return PostgresAuditLogger(settings.pg_app_dsn)
