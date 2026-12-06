"""Tenant-scoped host inventory endpoint."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.auth import AuthContext
from app.rbac import require_permission
from app.storage import HostSummary, TelemetryStorage, get_telemetry_storage

router = APIRouter(prefix="/api/v1/hosts", tags=["hosts"])

_WINDOW_MINUTES: dict[Literal["15m", "1h", "6h", "24h"], int] = {
    "15m": 15,
    "1h": 60,
    "6h": 360,
    "24h": 1440,
}


class HostsListResponse(BaseModel):
    tenant_id: str
    window: Literal["15m", "1h", "6h", "24h"]
    hosts: list[HostSummary]


@router.get("", response_model=HostsListResponse)
async def list_hosts(
    window: Literal["15m", "1h", "6h", "24h"] = "1h",
    include_simulated: bool = False,
    auth: AuthContext = Depends(require_permission("hosts:read")),  # noqa: B008
    storage: TelemetryStorage = Depends(get_telemetry_storage),  # noqa: B008
) -> HostsListResponse:
    hosts = await storage.query_hosts(
        tenant_id=auth.tenant_id,
        window_minutes=_WINDOW_MINUTES[window],
        include_simulated=include_simulated,
    )
    return HostsListResponse(
        tenant_id=str(auth.tenant_id),
        window=window,
        hosts=hosts,
    )
