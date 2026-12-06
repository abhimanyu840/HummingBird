"""Tenant-scoped log query endpoint."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel

from app.auth import AuthContext
from app.rbac import require_permission
from app.storage import LogEntry, TelemetryStorage, get_telemetry_storage

router = APIRouter(prefix="/api/v1/logs", tags=["logs"])

_WINDOW_MINUTES: dict[Literal["15m", "1h", "6h", "24h"], int] = {
    "15m": 15,
    "1h": 60,
    "6h": 360,
    "24h": 1440,
}


class LogsQueryResponse(BaseModel):
    tenant_id: str
    window: Literal["15m", "1h", "6h", "24h"]
    logs: list[LogEntry]


@router.get("/query", response_model=LogsQueryResponse)
async def query_logs(
    host_id: str | None = None,
    severity: str | None = None,
    search: str | None = None,
    window: Literal["15m", "1h", "6h", "24h"] = "1h",
    limit: int = Query(default=200, ge=1, le=1000),
    auth: AuthContext = Depends(require_permission("logs:read")),  # noqa: B008
    storage: TelemetryStorage = Depends(get_telemetry_storage),  # noqa: B008
) -> LogsQueryResponse:
    entries = await storage.query_logs(
        tenant_id=auth.tenant_id,
        host_id=host_id,
        severity=severity,
        search=search,
        window_minutes=_WINDOW_MINUTES[window],
        limit=limit,
    )
    return LogsQueryResponse(
        tenant_id=str(auth.tenant_id),
        window=window,
        logs=entries,
    )
