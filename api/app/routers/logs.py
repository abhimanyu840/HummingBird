"""Tenant-scoped log query, streaming, context, and audited PII-reveal endpoints."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterable
from datetime import UTC, datetime
from typing import Literal

from ai.llm.pii import mask_pii
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.sse import EventSourceResponse, ServerSentEvent
from pydantic import BaseModel, Field

from app.audit import AuditLogger, get_audit_logger
from app.auth import AuthContext
from app.rbac import require_permission
from app.storage import (
    LogEntry,
    LogFacets,
    LogHistogramBucket,
    LogSummary,
    TelemetryStorage,
    get_telemetry_storage,
)

router = APIRouter(prefix="/api/v1/logs", tags=["logs"])

_WINDOW_MINUTES: dict[Literal["15m", "1h", "6h", "24h"], int] = {
    "15m": 15,
    "1h": 60,
    "6h": 360,
    "24h": 1440,
}


def _mask_log_entry(entry: LogEntry) -> LogEntry:
    """Apply server-side PII masking to log body and attribute values."""
    body_res = mask_pii(entry.body)
    counts: dict[str, int] = dict(body_res.redaction_counts)
    masked_attrs: dict[str, str] = {}
    attrs_redacted = False

    for key, val in entry.attributes.items():
        attr_res = mask_pii(str(val))
        masked_attrs[key] = attr_res.masked_text
        if attr_res.total_redactions > 0:
            attrs_redacted = True
            for kind, n in attr_res.redaction_counts.items():
                counts[kind] = counts.get(kind, 0) + n

    pii_redacted = body_res.total_redactions > 0 or attrs_redacted
    return entry.model_copy(
        update={
            "body": body_res.masked_text,
            "attributes": masked_attrs,
            "pii_redacted": pii_redacted,
            "attributes_redacted": attrs_redacted,
            "redaction_counts": counts,
        }
    )


class LogsQueryResponse(BaseModel):
    tenant_id: str
    window: Literal["15m", "1h", "6h", "24h"]
    logs: list[LogEntry]
    summary: LogSummary = Field(default_factory=LogSummary)
    has_any_logs: bool = False
    facets: LogFacets = Field(default_factory=LogFacets)
    histogram: list[LogHistogramBucket] = Field(default_factory=list)
    truncated: bool = False


@router.get("/query", response_model=LogsQueryResponse)
async def query_logs(
    host_id: str | None = None,
    severity: str | None = None,
    search: str | None = None,
    source: str | None = None,
    service: str | None = None,
    window: Literal["15m", "1h", "6h", "24h"] = "1h",
    start: datetime | None = None,
    end: datetime | None = None,
    limit: int = Query(default=200, ge=1, le=1000),
    auth: AuthContext = Depends(require_permission("logs:read")),  # noqa: B008
    storage: TelemetryStorage = Depends(get_telemetry_storage),  # noqa: B008
) -> LogsQueryResponse:
    if hasattr(storage, "query_logs_extended"):
        severities = (
            [s.strip() for s in severity.split(",") if s.strip()]
            if severity is not None
            else None
        )
        result = await storage.query_logs_extended(
            tenant_id=auth.tenant_id,
            host_id=host_id,
            severities=severities,
            search=search,
            source=source,
            service=service,
            start=start,
            end=end,
            window_minutes=_WINDOW_MINUTES[window],
            limit=limit,
        )
        masked_logs = [_mask_log_entry(entry) for entry in result.logs]
        return LogsQueryResponse(
            tenant_id=str(auth.tenant_id),
            window=window,
            logs=masked_logs,
            summary=result.summary,
            has_any_logs=result.has_any_logs,
            facets=result.facets,
            histogram=result.histogram,
            truncated=result.truncated,
        )

    entries = await storage.query_logs(
        tenant_id=auth.tenant_id,
        host_id=host_id,
        severity=severity,
        search=search,
        window_minutes=_WINDOW_MINUTES[window],
        limit=limit,
    )
    masked_logs = [_mask_log_entry(entry) for entry in entries]
    summary = LogSummary(
        total=len(masked_logs),
        errors=sum(
            1 for entry in masked_logs if entry.severity.upper() in ("ERROR", "FATAL")
        ),
        warns=sum(1 for entry in masked_logs if entry.severity.upper() == "WARN"),
        distinct_hosts=len({entry.host_id for entry in masked_logs}),
        distinct_sources=len({entry.source for entry in masked_logs}),
    )
    return LogsQueryResponse(
        tenant_id=str(auth.tenant_id),
        window=window,
        logs=masked_logs,
        summary=summary,
        has_any_logs=len(masked_logs) > 0,
    )


def _parse_severities(severity: str | None) -> list[str] | None:
    if severity is None:
        return None
    parts = [s.strip() for s in severity.split(",") if s.strip()]
    return parts or None


@router.get("/stream", response_class=EventSourceResponse)
async def stream_logs(
    request: Request,
    host_id: str | None = None,
    severity: str | None = None,
    search: str | None = None,
    source: str | None = None,
    service: str | None = None,
    since: datetime | None = None,
    auth: AuthContext = Depends(require_permission("logs:read")),  # noqa: B008
    storage: TelemetryStorage = Depends(get_telemetry_storage),  # noqa: B008
) -> AsyncIterable[ServerSentEvent]:
    poll_interval = getattr(request.app.state, "sse_poll_interval_seconds", 1.5)
    last_ts = since if since is not None else datetime.now(UTC)
    if last_ts.tzinfo is None:
        last_ts = last_ts.replace(tzinfo=UTC)
    severities = _parse_severities(severity)

    yield ServerSentEvent(comment="connected")

    while not await request.is_disconnected():
        if hasattr(storage, "query_logs_since"):
            entries = await storage.query_logs_since(
                tenant_id=auth.tenant_id,
                since_ts=last_ts,
                host_id=host_id,
                severities=severities,
                search=search,
                source=source,
                service=service,
                limit=200,
            )
        else:
            entries = []

        for entry in entries[:200]:
            if entry.timestamp > last_ts:
                last_ts = entry.timestamp
            masked = _mask_log_entry(entry)
            yield ServerSentEvent(
                data=masked.model_dump(mode="json"),
                event="log",
                id=masked.timestamp.isoformat(),
            )
        await asyncio.sleep(poll_interval)


class LogsContextResponse(BaseModel):
    tenant_id: str
    host_id: str
    before: list[LogEntry] = Field(default_factory=list)
    after: list[LogEntry] = Field(default_factory=list)


@router.get("/context", response_model=LogsContextResponse)
async def get_log_context(
    timestamp: datetime,
    host_id: str = Query(min_length=1),
    source: str | None = None,
    before: int = Query(default=10, ge=0, le=50),
    after: int = Query(default=10, ge=0, le=50),
    window_seconds: int = Query(default=300, ge=10, le=3600),
    auth: AuthContext = Depends(require_permission("logs:read")),  # noqa: B008
    storage: TelemetryStorage = Depends(get_telemetry_storage),  # noqa: B008
) -> LogsContextResponse:
    if hasattr(storage, "query_logs_context"):
        before_entries, after_entries = await storage.query_logs_context(
            tenant_id=auth.tenant_id,
            host_id=host_id,
            target_ts=timestamp,
            source=source,
            before=before,
            after=after,
            window_seconds=window_seconds,
        )
    else:
        before_entries, after_entries = [], []

    return LogsContextResponse(
        tenant_id=str(auth.tenant_id),
        host_id=host_id,
        before=[_mask_log_entry(e) for e in before_entries],
        after=[_mask_log_entry(e) for e in after_entries],
    )


class LogRevealRequest(BaseModel):
    host_id: str = Field(min_length=1)
    timestamp: datetime
    source: str | None = None
    reason: str = Field(min_length=5, max_length=256)


class LogRevealResponse(BaseModel):
    tenant_id: str
    host_id: str
    timestamp: datetime
    source: str
    body: str
    attributes: dict[str, str]
    audit_id: str


@router.post("/reveal", response_model=LogRevealResponse)
async def reveal_log_pii(
    payload: LogRevealRequest,
    auth: AuthContext = Depends(require_permission("logs:reveal_pii")),  # noqa: B008
    storage: TelemetryStorage = Depends(get_telemetry_storage),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> LogRevealResponse:
    entry: LogEntry | None = None
    if hasattr(storage, "reveal_log_pii"):
        entry = await storage.reveal_log_pii(
            tenant_id=auth.tenant_id,
            host_id=payload.host_id,
            timestamp=payload.timestamp,
            source=payload.source,
        )
    if entry is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Log entry not found",
        )

    try:
        audit_id = await audit.log(
            tenant_id=auth.tenant_id,
            actor_id=auth.actor_id,
            action="logs.pii.reveal",
            resource_type="log",
            resource_id=f"{payload.host_id}:{payload.timestamp.isoformat()}",
            metadata={"source": payload.source, "reason": payload.reason},
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Audit logging unavailable; PII reveal aborted",
        ) from exc

    return LogRevealResponse(
        tenant_id=str(auth.tenant_id),
        host_id=entry.host_id,
        timestamp=entry.timestamp,
        source=entry.source,
        body=entry.body,
        attributes=entry.attributes,
        audit_id=audit_id,
    )
