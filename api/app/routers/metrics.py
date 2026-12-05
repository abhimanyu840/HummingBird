"""Tenant-scoped metric query and SSE live streaming endpoints."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterable
from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Depends, Request
from fastapi.sse import EventSourceResponse, ServerSentEvent
from pydantic import BaseModel

from app.auth import AuthContext, get_current_tenant
from app.storage import MetricPoint, TelemetryStorage, get_telemetry_storage

router = APIRouter(prefix="/api/v1/metrics", tags=["metrics"])

_WINDOW_MINUTES: dict[Literal["15m", "1h", "6h"], int] = {
    "15m": 15,
    "1h": 60,
    "6h": 360,
}


class MetricsQueryResponse(BaseModel):
    tenant_id: str
    metric_name: str
    window: Literal["15m", "1h", "6h"]
    points: list[MetricPoint]


@router.get("/query", response_model=MetricsQueryResponse)
async def query_metrics(
    metric_name: str = "system.cpu.utilization",
    host_id: str | None = None,
    window: Literal["15m", "1h", "6h"] = "15m",
    auth: AuthContext = Depends(get_current_tenant),  # noqa: B008
    storage: TelemetryStorage = Depends(get_telemetry_storage),  # noqa: B008
) -> MetricsQueryResponse:
    points = await storage.query_series(
        tenant_id=auth.tenant_id,
        metric_name=metric_name,
        host_id=host_id,
        window_minutes=_WINDOW_MINUTES[window],
    )
    return MetricsQueryResponse(
        tenant_id=str(auth.tenant_id),
        metric_name=metric_name,
        window=window,
        points=points,
    )


@router.get("/stream", response_class=EventSourceResponse)
async def stream_metrics(
    request: Request,
    metric_name: str = "system.cpu.utilization",
    host_id: str | None = None,
    since: datetime | None = None,
    auth: AuthContext = Depends(get_current_tenant),  # noqa: B008
    storage: TelemetryStorage = Depends(get_telemetry_storage),  # noqa: B008
) -> AsyncIterable[ServerSentEvent]:
    poll_interval = getattr(request.app.state, "sse_poll_interval_seconds", 1.5)
    last_ts = since if since is not None else datetime.now(UTC)
    if last_ts.tzinfo is None:
        last_ts = last_ts.replace(tzinfo=UTC)

    yield ServerSentEvent(comment="connected")

    while not await request.is_disconnected():
        samples = await storage.query_samples_since(
            tenant_id=auth.tenant_id,
            metric_name=metric_name,
            host_id=host_id,
            since_ts=last_ts,
        )
        for sample in samples:
            if sample.timestamp > last_ts:
                last_ts = sample.timestamp
            yield ServerSentEvent(
                data=sample.model_dump(mode="json"),
                event="sample",
                id=sample.timestamp.isoformat(),
            )
        await asyncio.sleep(poll_interval)
