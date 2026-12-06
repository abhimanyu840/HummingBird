"""Tenant-scoped alert rules, webhook targets, and incident lifecycle endpoints."""

from __future__ import annotations

import asyncio
import os
import sys
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any, Literal, Protocol, TypeVar
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator

from app.auth import AuthContext
from app.config import Settings, get_settings
from app.rbac import require_permission
from app.ssrf import SSRFValidationError, validate_webhook_url

router = APIRouter(prefix="/api/v1", tags=["alerts"])

AlertOperator = Literal[">", ">=", "<", "<=", "=="]
AlertAggregation = Literal["avg", "max", "min", "count"]
AlertSeverity = Literal["info", "warning", "critical"]
IncidentStatus = Literal["open", "acknowledged", "resolved"]

_T = TypeVar("_T")


class AlertRuleCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    metric_name: str = Field(min_length=1, max_length=256)
    operator: AlertOperator
    threshold: float
    window_seconds: int = Field(default=300, ge=10, le=86400)
    aggregation: AlertAggregation = "avg"
    severity: AlertSeverity = "warning"
    enabled: bool = True


class AlertRuleUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    metric_name: str | None = Field(default=None, min_length=1, max_length=256)
    operator: AlertOperator | None = None
    threshold: float | None = None
    window_seconds: int | None = Field(default=None, ge=10, le=86400)
    aggregation: AlertAggregation | None = None
    severity: AlertSeverity | None = None
    enabled: bool | None = None


class AlertRule(BaseModel):
    id: UUID
    tenant_id: UUID
    name: str
    metric_name: str
    operator: AlertOperator
    threshold: float
    window_seconds: int
    aggregation: AlertAggregation
    severity: AlertSeverity
    enabled: bool
    created_at: datetime
    updated_at: datetime


class WebhookCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    url: str = Field(min_length=1, max_length=2048)
    secret_ref: str = Field(default="", max_length=512)
    enabled: bool = True

    @field_validator("secret_ref")
    @classmethod
    def _check_secret_ref(cls, value: str) -> str:
        from app.routers.connections import validate_secret_ref

        return validate_secret_ref(value)


class WebhookTarget(BaseModel):
    id: UUID
    tenant_id: UUID
    name: str
    url: str
    secret_ref: str
    enabled: bool
    created_at: datetime


class Incident(BaseModel):
    id: UUID
    tenant_id: UUID
    title: str
    status: IncidentStatus
    severity: AlertSeverity
    host_id: str | None = None
    summary: str | None = None
    rule_id: UUID | None = None
    created_at: datetime
    resolved_at: datetime | None = None


class IncidentStatusUpdate(BaseModel):
    status: IncidentStatus


class AlertStore(Protocol):
    async def list_rules(self, tenant_id: UUID) -> list[AlertRule]: ...
    async def create_rule(self, tenant_id: UUID, body: AlertRuleCreate) -> AlertRule: ...
    async def update_rule(
        self, tenant_id: UUID, rule_id: UUID, body: AlertRuleUpdate
    ) -> AlertRule | None: ...
    async def delete_rule(self, tenant_id: UUID, rule_id: UUID) -> bool: ...
    async def list_webhooks(self, tenant_id: UUID) -> list[WebhookTarget]: ...
    async def create_webhook(self, tenant_id: UUID, body: WebhookCreate) -> WebhookTarget: ...
    async def delete_webhook(self, tenant_id: UUID, webhook_id: UUID) -> bool: ...
    async def list_incidents(
        self, tenant_id: UUID, status_filter: IncidentStatus | None = None
    ) -> list[Incident]: ...
    async def update_incident_status(
        self, tenant_id: UUID, incident_id: UUID, new_status: IncidentStatus
    ) -> Incident | None: ...


def _ensure_utc(dt: datetime | None) -> datetime | None:
    if dt is not None and dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt


def _row_to_rule(row: tuple[Any, ...]) -> AlertRule:
    return AlertRule(
        id=row[0] if isinstance(row[0], UUID) else UUID(str(row[0])),
        tenant_id=row[1] if isinstance(row[1], UUID) else UUID(str(row[1])),
        name=str(row[2]),
        metric_name=str(row[3]),
        operator=row[4],
        threshold=float(row[5]),
        window_seconds=int(row[6]),
        aggregation=row[7],
        severity=row[8],
        enabled=bool(row[9]),
        created_at=_ensure_utc(row[10]) or datetime.now(UTC),
        updated_at=_ensure_utc(row[11]) or datetime.now(UTC),
    )


def _row_to_webhook(row: tuple[Any, ...]) -> WebhookTarget:
    return WebhookTarget(
        id=row[0] if isinstance(row[0], UUID) else UUID(str(row[0])),
        tenant_id=row[1] if isinstance(row[1], UUID) else UUID(str(row[1])),
        name=str(row[2]),
        url=str(row[3]),
        secret_ref=str(row[4]),
        enabled=bool(row[5]),
        created_at=_ensure_utc(row[6]) or datetime.now(UTC),
    )


def _row_to_incident(row: tuple[Any, ...]) -> Incident:
    rule_raw = row[7]
    return Incident(
        id=row[0] if isinstance(row[0], UUID) else UUID(str(row[0])),
        tenant_id=row[1] if isinstance(row[1], UUID) else UUID(str(row[1])),
        title=str(row[2]),
        status=row[3],
        severity=row[4],
        host_id=str(row[5]) if row[5] is not None else None,
        summary=str(row[6]) if row[6] is not None else None,
        rule_id=None
        if rule_raw is None
        else (rule_raw if isinstance(rule_raw, UUID) else UUID(str(rule_raw))),
        created_at=_ensure_utc(row[8]) or datetime.now(UTC),
        resolved_at=_ensure_utc(row[9]),
    )


class PostgresAlertStore:
    """Postgres RLS-enforced store for alert_rules, webhook_targets, and incidents."""

    def __init__(self, dsn: str) -> None:
        self._dsn = dsn

    async def _run_tx(self, tenant_id: UUID, fn: Callable[[psycopg.Cursor[Any]], _T]) -> _T:
        if sys.platform == "win32" and isinstance(
            asyncio.get_running_loop(), asyncio.ProactorEventLoop
        ):
            return await asyncio.to_thread(self._run_tx_sync, tenant_id, fn)

        async with await psycopg.AsyncConnection.connect(self._dsn) as conn:
            async with conn.transaction():
                async with conn.cursor() as cur:
                    await cur.execute(
                        "SELECT set_config('app.tenant_id', %s, true)",
                        (str(tenant_id),),
                    )
                    # Run synchronous cursor logic via sync connection if needed;
                    # for async, execute directly below.
                    raise AssertionError("unreachable")

    def _run_tx_sync(self, tenant_id: UUID, fn: Callable[[psycopg.Cursor[Any]], _T]) -> _T:
        with psycopg.Connection.connect(self._dsn) as conn:
            with conn.transaction():
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT set_config('app.tenant_id', %s, true)",
                        (str(tenant_id),),
                    )
                    return fn(cur)

    async def _exec(self, tenant_id: UUID, fn: Callable[[psycopg.Cursor[Any]], _T]) -> _T:
        return await asyncio.to_thread(self._run_tx_sync, tenant_id, fn)

    async def list_rules(self, tenant_id: UUID) -> list[AlertRule]:
        def _q(cur: psycopg.Cursor[Any]) -> list[AlertRule]:
            cur.execute(
                """
                SELECT id, tenant_id, name, metric_name, operator, threshold,
                       window_seconds, aggregation, severity, enabled, created_at, updated_at
                FROM alert_rules
                ORDER BY created_at DESC
                """
            )
            return [_row_to_rule(r) for r in cur.fetchall()]

        return await self._exec(tenant_id, _q)

    async def create_rule(self, tenant_id: UUID, body: AlertRuleCreate) -> AlertRule:
        def _q(cur: psycopg.Cursor[Any]) -> AlertRule:
            cond = f"{body.aggregation}({body.metric_name}) {body.operator} {body.threshold}"
            cur.execute(
                """
                INSERT INTO alert_rules (
                    tenant_id, name, metric_name, condition_expr, operator,
                    threshold, window_seconds, aggregation, severity, enabled
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING id, tenant_id, name, metric_name, operator, threshold,
                          window_seconds, aggregation, severity, enabled, created_at, updated_at
                """,
                (
                    str(tenant_id),
                    body.name,
                    body.metric_name,
                    cond,
                    body.operator,
                    body.threshold,
                    body.window_seconds,
                    body.aggregation,
                    body.severity,
                    body.enabled,
                ),
            )
            row = cur.fetchone()
            assert row is not None
            return _row_to_rule(row)

        return await self._exec(tenant_id, _q)

    async def update_rule(
        self, tenant_id: UUID, rule_id: UUID, body: AlertRuleUpdate
    ) -> AlertRule | None:
        updates = body.model_dump(exclude_unset=True)
        if not updates:
            def _fetch(cur: psycopg.Cursor[Any]) -> AlertRule | None:
                cur.execute(
                    """
                    SELECT id, tenant_id, name, metric_name, operator, threshold,
                           window_seconds, aggregation, severity, enabled, created_at, updated_at
                    FROM alert_rules WHERE id = %s
                    """,
                    (str(rule_id),),
                )
                row = cur.fetchone()
                return _row_to_rule(row) if row else None

            return await self._exec(tenant_id, _fetch)

        allowed_cols = (
            "name",
            "metric_name",
            "operator",
            "threshold",
            "window_seconds",
            "aggregation",
            "severity",
            "enabled",
        )
        set_parts: list[str] = []
        values: list[Any] = []
        for col in allowed_cols:
            if col in updates:
                set_parts.append(f"{col} = %s")
                values.append(updates[col])
        set_parts.append("updated_at = now()")
        values.append(str(rule_id))

        sql = (
            "UPDATE alert_rules SET "
            + ", ".join(set_parts)
            + " WHERE id = %s "
            + "RETURNING id, tenant_id, name, metric_name, operator, threshold, "
            + "window_seconds, aggregation, severity, enabled, created_at, updated_at"
        )

        def _q(cur: psycopg.Cursor[Any]) -> AlertRule | None:
            cur.execute(sql, tuple(values))
            row = cur.fetchone()
            return _row_to_rule(row) if row else None

        return await self._exec(tenant_id, _q)

    async def delete_rule(self, tenant_id: UUID, rule_id: UUID) -> bool:
        def _q(cur: psycopg.Cursor[Any]) -> bool:
            cur.execute("DELETE FROM alert_rules WHERE id = %s", (str(rule_id),))
            return cur.rowcount > 0

        return await self._exec(tenant_id, _q)

    async def list_webhooks(self, tenant_id: UUID) -> list[WebhookTarget]:
        def _q(cur: psycopg.Cursor[Any]) -> list[WebhookTarget]:
            cur.execute(
                """
                SELECT id, tenant_id, name, url, secret_ref, enabled, created_at
                FROM webhook_targets
                ORDER BY created_at DESC
                """
            )
            return [_row_to_webhook(r) for r in cur.fetchall()]

        return await self._exec(tenant_id, _q)

    async def create_webhook(self, tenant_id: UUID, body: WebhookCreate) -> WebhookTarget:
        def _q(cur: psycopg.Cursor[Any]) -> WebhookTarget:
            cur.execute(
                """
                INSERT INTO webhook_targets (tenant_id, name, url, secret_ref, enabled)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING id, tenant_id, name, url, secret_ref, enabled, created_at
                """,
                (str(tenant_id), body.name, body.url, body.secret_ref, body.enabled),
            )
            row = cur.fetchone()
            assert row is not None
            return _row_to_webhook(row)

        return await self._exec(tenant_id, _q)

    async def delete_webhook(self, tenant_id: UUID, webhook_id: UUID) -> bool:
        def _q(cur: psycopg.Cursor[Any]) -> bool:
            cur.execute("DELETE FROM webhook_targets WHERE id = %s", (str(webhook_id),))
            return cur.rowcount > 0

        return await self._exec(tenant_id, _q)

    async def list_incidents(
        self, tenant_id: UUID, status_filter: IncidentStatus | None = None
    ) -> list[Incident]:
        def _q(cur: psycopg.Cursor[Any]) -> list[Incident]:
            if status_filter is not None:
                cur.execute(
                    """
                    SELECT id, tenant_id, title, status, severity, host_id,
                           summary, rule_id, created_at, resolved_at
                    FROM incidents
                    WHERE status = %s
                    ORDER BY created_at DESC
                    """,
                    (status_filter,),
                )
            else:
                cur.execute(
                    """
                    SELECT id, tenant_id, title, status, severity, host_id,
                           summary, rule_id, created_at, resolved_at
                    FROM incidents
                    ORDER BY created_at DESC
                    """
                )
            return [_row_to_incident(r) for r in cur.fetchall()]

        return await self._exec(tenant_id, _q)

    async def update_incident_status(
        self, tenant_id: UUID, incident_id: UUID, new_status: IncidentStatus
    ) -> Incident | None:
        def _q(cur: psycopg.Cursor[Any]) -> Incident | None:
            cur.execute(
                """
                UPDATE incidents
                SET status = %s,
                    acknowledged_at = CASE
                        WHEN %s = 'acknowledged' THEN now()
                        ELSE acknowledged_at
                    END,
                    resolved_at = CASE
                        WHEN %s = 'resolved' THEN now()
                        WHEN %s = 'open' THEN NULL
                        ELSE resolved_at
                    END,
                    updated_at = now()
                WHERE id = %s
                RETURNING id, tenant_id, title, status, severity, host_id,
                          summary, rule_id, created_at, resolved_at
                """,
                (new_status, new_status, new_status, new_status, str(incident_id)),
            )
            row = cur.fetchone()
            return _row_to_incident(row) if row else None

        return await self._exec(tenant_id, _q)


def get_alert_store(
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> AlertStore:
    return PostgresAlertStore(settings.pg_app_dsn)


def _allow_private_webhooks() -> bool:
    return os.environ.get("HUMMINGBIRD_ALLOW_PRIVATE_WEBHOOKS", "").lower() in (
        "1",
        "true",
        "yes",
    )


@router.get("/alerts/rules")
async def list_alert_rules(
    auth: AuthContext = Depends(require_permission("alerts:read")),  # noqa: B008
    store: AlertStore = Depends(get_alert_store),  # noqa: B008
) -> dict[str, list[AlertRule]]:
    rules = await store.list_rules(auth.tenant_id)
    return {"rules": rules}


@router.post("/alerts/rules", status_code=status.HTTP_201_CREATED)
async def create_alert_rule(
    body: AlertRuleCreate,
    auth: AuthContext = Depends(require_permission("alerts:write")),  # noqa: B008
    store: AlertStore = Depends(get_alert_store),  # noqa: B008
) -> AlertRule:
    return await store.create_rule(auth.tenant_id, body)


@router.patch("/alerts/rules/{rule_id}")
async def update_alert_rule(
    rule_id: UUID,
    body: AlertRuleUpdate,
    auth: AuthContext = Depends(require_permission("alerts:write")),  # noqa: B008
    store: AlertStore = Depends(get_alert_store),  # noqa: B008
) -> AlertRule:
    rule = await store.update_rule(auth.tenant_id, rule_id, body)
    if rule is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert rule not found")
    return rule


@router.delete("/alerts/rules/{rule_id}")
async def delete_alert_rule(
    rule_id: UUID,
    auth: AuthContext = Depends(require_permission("alerts:write")),  # noqa: B008
    store: AlertStore = Depends(get_alert_store),  # noqa: B008
) -> dict[str, Any]:
    deleted = await store.delete_rule(auth.tenant_id, rule_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert rule not found")
    return {"deleted": True, "id": str(rule_id)}


@router.get("/alerts/webhooks")
async def list_webhooks(
    auth: AuthContext = Depends(require_permission("alerts:read")),  # noqa: B008
    store: AlertStore = Depends(get_alert_store),  # noqa: B008
) -> dict[str, list[WebhookTarget]]:
    webhooks = await store.list_webhooks(auth.tenant_id)
    return {"webhooks": webhooks}


@router.post("/alerts/webhooks", status_code=status.HTTP_201_CREATED)
async def create_webhook(
    body: WebhookCreate,
    auth: AuthContext = Depends(require_permission("webhooks:write")),  # noqa: B008
    store: AlertStore = Depends(get_alert_store),  # noqa: B008
) -> WebhookTarget:
    try:
        validated_url = validate_webhook_url(
            body.url, allow_private=_allow_private_webhooks()
        )
    except SSRFValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc

    clean_body = WebhookCreate(
        name=body.name,
        url=validated_url,
        secret_ref=body.secret_ref,
        enabled=body.enabled,
    )
    return await store.create_webhook(auth.tenant_id, clean_body)


@router.delete("/alerts/webhooks/{webhook_id}")
async def delete_webhook(
    webhook_id: UUID,
    auth: AuthContext = Depends(require_permission("webhooks:write")),  # noqa: B008
    store: AlertStore = Depends(get_alert_store),  # noqa: B008
) -> dict[str, Any]:
    deleted = await store.delete_webhook(auth.tenant_id, webhook_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webhook not found")
    return {"deleted": True, "id": str(webhook_id)}


@router.get("/incidents")
async def list_incidents(
    status_filter: IncidentStatus | None = None,
    auth: AuthContext = Depends(require_permission("incidents:read")),  # noqa: B008
    store: AlertStore = Depends(get_alert_store),  # noqa: B008
) -> dict[str, list[Incident]]:
    incidents = await store.list_incidents(auth.tenant_id, status_filter=status_filter)
    return {"incidents": incidents}


@router.patch("/incidents/{incident_id}")
async def patch_incident(
    incident_id: UUID,
    body: IncidentStatusUpdate,
    auth: AuthContext = Depends(require_permission("incidents:write")),  # noqa: B008
    store: AlertStore = Depends(get_alert_store),  # noqa: B008
) -> Incident:
    incident = await store.update_incident_status(auth.tenant_id, incident_id, body.status)
    if incident is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found")
    return incident


@router.post("/incidents/{incident_id}/acknowledge")
async def acknowledge_incident(
    incident_id: UUID,
    auth: AuthContext = Depends(require_permission("incidents:write")),  # noqa: B008
    store: AlertStore = Depends(get_alert_store),  # noqa: B008
) -> Incident:
    incident = await store.update_incident_status(auth.tenant_id, incident_id, "acknowledged")
    if incident is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found")
    return incident


@router.post("/incidents/{incident_id}/resolve")
async def resolve_incident(
    incident_id: UUID,
    auth: AuthContext = Depends(require_permission("incidents:write")),  # noqa: B008
    store: AlertStore = Depends(get_alert_store),  # noqa: B008
) -> Incident:
    incident = await store.update_incident_status(auth.tenant_id, incident_id, "resolved")
    if incident is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found")
    return incident
