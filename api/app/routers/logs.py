"""Tenant-scoped log query, streaming, context, and audited PII-reveal endpoints."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from ai.llm.pii import mask_pii
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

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
