"""Tenant-scoped unified topology, CMDB accuracy diff, and ServiceNow connector endpoints."""

from __future__ import annotations

import asyncio
import json
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from typing import Any, Protocol, TypeVar
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from app.auth import AuthContext
from app.config import Settings, get_settings
from app.rbac import require_permission
from app.ssrf import SSRFValidationError, validate_webhook_url

router = APIRouter(prefix="/api/v1", tags=["topology"])

_T = TypeVar("_T")
_SEVERITY_RANK: dict[str, int] = {"info": 0, "warning": 1, "critical": 2}


class TopologyNode(BaseModel):
    id: str
    entity_type: str
    external_id: str
    name: str
    attributes: dict[str, Any] = Field(default_factory=dict)
    last_seen_at: datetime
    active_incident_count: int = 0
    max_severity: str | None = None


class TopologyEdge(BaseModel):
    id: str
    source: str
    target: str
    relationship_type: str
    confidence: float = 1.0
    source_system: str = "discovered"


class CorrelatedIncidentSummary(BaseModel):
    id: str
    title: str
    status: str
    severity: str
    root_cause_entity_id: str | None = None
    host_id: str | None = None
    summary: str | None = None
    alert_count: int = 0
    created_at: datetime
    updated_at: datetime


class TopologyResponse(BaseModel):
    tenant_id: str
    nodes: list[TopologyNode]
    edges: list[TopologyEdge]
    incidents: list[CorrelatedIncidentSummary]


class CmdbDiffEntity(BaseModel):
    id: str
    entity_type: str
    external_id: str
    name: str
    attributes: dict[str, Any] = Field(default_factory=dict)
    last_seen_at: datetime


class CmdbDiffResponse(BaseModel):
    tenant_id: str
    matched_count: int
    monitored_missing_from_cmdb: list[CmdbDiffEntity]
    cmdb_unmonitored: list[CmdbDiffEntity]


class ServiceNowSyncRequest(BaseModel):
    instance_url: str = Field(min_length=1, max_length=2048)
    username: str | None = None
    password: str | None = None
    bearer_token: str | None = None
    connector_name: str = Field(default="servicenow-default", min_length=1, max_length=128)
    allow_private: bool = False


class TopologyStore(Protocol):
    async def get_topology(self, tenant_id: UUID, limit: int = 500) -> TopologyResponse: ...
    async def get_cmdb_diff(self, tenant_id: UUID) -> CmdbDiffResponse: ...
    async def run_in_tx(self, tenant_id: UUID, fn: Callable[[Any], _T]) -> _T: ...
    async def run_async_in_tx(
        self, tenant_id: UUID, fn: Callable[[Any], Awaitable[_T]]
    ) -> _T: ...


def _ensure_utc(dt: datetime | None) -> datetime:
    if dt is None:
        return datetime.now(UTC)
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt


def _parse_attrs(raw: Any) -> dict[str, Any]:
    if isinstance(raw, dict):
        return raw
    if isinstance(raw, str):
        try:
            loaded = json.loads(raw)
            return loaded if isinstance(loaded, dict) else {}
        except ValueError:
            return {}
    return {}


class PostgresTopologyStore:
    """Postgres RLS-enforced store for unified topology and CMDB diff queries."""

    def __init__(self, dsn: str) -> None:
        self._dsn = dsn

    def _run_tx_sync(self, tenant_id: UUID, fn: Callable[[Any], _T]) -> _T:
        with psycopg.Connection.connect(self._dsn) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT set_config('app.tenant_id', %s, true)",
                    (str(tenant_id),),
                )
            return fn(conn)

    async def run_in_tx(self, tenant_id: UUID, fn: Callable[[Any], _T]) -> _T:
        return await asyncio.to_thread(self._run_tx_sync, tenant_id, fn)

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

    async def get_topology(self, tenant_id: UUID, limit: int = 500) -> TopologyResponse:
        def _q(conn: Any) -> TopologyResponse:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id, entity_type, external_id, name, attributes, last_seen_at
                    FROM entities
                    ORDER BY last_seen_at DESC
                    LIMIT %s
                    """,
                    (limit,),
                )
                entity_rows = cur.fetchall()

                cur.execute(
                    """
                    SELECT id, source_entity_id, target_entity_id,
                           relationship_type, confidence, source
                    FROM entity_relationships
                    ORDER BY created_at DESC
                    LIMIT %s
                    """,
                    (limit * 4,),
                )
                edge_rows = cur.fetchall()

                cur.execute(
                    """
                    SELECT i.id, i.title, i.status, i.severity, i.root_cause_entity_id,
                           i.host_id, i.summary, i.created_at, i.updated_at,
                           COUNT(ia.id) AS alert_count
                    FROM incidents AS i
                    LEFT JOIN incident_alerts AS ia ON ia.incident_id = i.id
                    WHERE i.status = 'open'
                    GROUP BY i.id
                    ORDER BY i.updated_at DESC
                    LIMIT 100
                    """
                )
                incident_rows = cur.fetchall()

            inc_counts: dict[str, int] = {}
            inc_sev: dict[str, str] = {}
            incidents: list[CorrelatedIncidentSummary] = []
            for r in incident_rows:
                root_eid = str(r[4]) if r[4] is not None else None
                sev = str(r[3])
                if root_eid is not None:
                    inc_counts[root_eid] = inc_counts.get(root_eid, 0) + 1
                    prev = inc_sev.get(root_eid)
                    if prev is None or _SEVERITY_RANK.get(sev, 0) > _SEVERITY_RANK.get(prev, 0):
                        inc_sev[root_eid] = sev
                incidents.append(
                    CorrelatedIncidentSummary(
                        id=str(r[0]),
                        title=str(r[1]),
                        status=str(r[2]),
                        severity=sev,
                        root_cause_entity_id=root_eid,
                        host_id=str(r[5]) if r[5] is not None else None,
                        summary=str(r[6]) if r[6] is not None else None,
                        created_at=_ensure_utc(r[7]),
                        updated_at=_ensure_utc(r[8]),
                        alert_count=int(r[9] or 0),
                    )
                )

            nodes = [
                TopologyNode(
                    id=str(r[0]),
                    entity_type=str(r[1]),
                    external_id=str(r[2]),
                    name=str(r[3]),
                    attributes=_parse_attrs(r[4]),
                    last_seen_at=_ensure_utc(r[5]),
                    active_incident_count=inc_counts.get(str(r[0]), 0),
                    max_severity=inc_sev.get(str(r[0])),
                )
                for r in entity_rows
            ]
            node_ids = {n.id for n in nodes}
            edges = [
                TopologyEdge(
                    id=str(r[0]),
                    source=str(r[1]),
                    target=str(r[2]),
                    relationship_type=str(r[3]),
                    confidence=float(r[4]),
                    source_system=str(r[5]),
                )
                for r in edge_rows
                if str(r[1]) in node_ids and str(r[2]) in node_ids
            ]
            return TopologyResponse(
                tenant_id=str(tenant_id),
                nodes=nodes,
                edges=edges,
                incidents=incidents,
            )

        return await self.run_in_tx(tenant_id, _q)

    async def get_cmdb_diff(self, tenant_id: UUID) -> CmdbDiffResponse:
        def _q(conn: Any) -> CmdbDiffResponse:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id, entity_type, external_id, name, attributes, last_seen_at
                    FROM entities
                    WHERE entity_type IN ('host', 'cmdb_ci')
                    ORDER BY last_seen_at DESC
                    LIMIT 2000
                    """
                )
                rows = cur.fetchall()

            matched_count = 0
            missing_from_cmdb: list[CmdbDiffEntity] = []
            cmdb_unmonitored: list[CmdbDiffEntity] = []

            for r in rows:
                etype = str(r[1])
                attrs = _parse_attrs(r[4])
                entity = CmdbDiffEntity(
                    id=str(r[0]),
                    entity_type=etype,
                    external_id=str(r[2]),
                    name=str(r[3]),
                    attributes=attrs,
                    last_seen_at=_ensure_utc(r[5]),
                )
                if etype == "host":
                    if attrs.get("cmdb_sys_id"):
                        matched_count += 1
                    else:
                        missing_from_cmdb.append(entity)
                elif etype == "cmdb_ci":
                    cmdb_unmonitored.append(entity)

            return CmdbDiffResponse(
                tenant_id=str(tenant_id),
                matched_count=matched_count,
                monitored_missing_from_cmdb=missing_from_cmdb,
                cmdb_unmonitored=cmdb_unmonitored,
            )

        return await self.run_in_tx(tenant_id, _q)


def get_topology_store(settings: Settings = Depends(get_settings)) -> TopologyStore:  # noqa: B008
    return PostgresTopologyStore(settings.pg_app_dsn)


@router.get("/topology", response_model=TopologyResponse)
async def get_topology(
    limit: int = Query(default=500, ge=1, le=2000),
    auth: AuthContext = Depends(require_permission("topology:read")),  # noqa: B008
    store: TopologyStore = Depends(get_topology_store),  # noqa: B008
) -> TopologyResponse:
    return await store.get_topology(auth.tenant_id, limit=limit)


@router.get("/topology/cmdb-diff", response_model=CmdbDiffResponse)
async def get_cmdb_diff(
    auth: AuthContext = Depends(require_permission("topology:read")),  # noqa: B008
    store: TopologyStore = Depends(get_topology_store),  # noqa: B008
) -> CmdbDiffResponse:
    return await store.get_cmdb_diff(auth.tenant_id)


@router.post("/connectors/servicenow/sync")
async def trigger_servicenow_sync(
    body: ServiceNowSyncRequest,
    auth: AuthContext = Depends(require_permission("connectors:sync")),  # noqa: B008
    store: TopologyStore = Depends(get_topology_store),  # noqa: B008
) -> dict[str, Any]:
    try:
        safe_url = validate_webhook_url(body.instance_url, allow_private=body.allow_private)
    except SSRFValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc

    from connectors.servicenow.client import ServiceNowClient, ServiceNowConfig
    from connectors.servicenow.sync import sync_servicenow_cmdb

    config = ServiceNowConfig(
        instance_url=safe_url,
        username=body.username,
        password=body.password,
        bearer_token=body.bearer_token,
        allow_private=body.allow_private,
    )
    async with ServiceNowClient(config) as client:
        result = await store.run_async_in_tx(
            auth.tenant_id,
            lambda conn: sync_servicenow_cmdb(
                conn,
                auth.tenant_id,
                client,
                connector_name=body.connector_name,
            ),
        )
    return {
        "tenant_id": str(auth.tenant_id),
        "connector_name": body.connector_name,
        "result": result,
    }


@router.post("/connectors/servicenow/webhook")
async def receive_servicenow_webhook(
    payload: dict[str, Any],
    auth: AuthContext = Depends(require_permission("connectors:sync")),  # noqa: B008
    store: TopologyStore = Depends(get_topology_store),  # noqa: B008
) -> dict[str, Any]:
    from connectors.servicenow.sync import ingest_servicenow_webhook

    result = await store.run_in_tx(
        auth.tenant_id,
        lambda conn: ingest_servicenow_webhook(conn, auth.tenant_id, payload),
    )
    return {
        "tenant_id": str(auth.tenant_id),
        "result": result,
    }
