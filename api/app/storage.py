"""ClickHouse telemetry storage abstraction and parameterized queries."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta
from typing import Any, Protocol
from uuid import UUID

import clickhouse_connect
from fastapi import Depends
from pydantic import BaseModel

from app.config import Settings, get_settings

_QUERY_SERIES_SQL = """
SELECT
    s.timestamp,
    s.value,
    m.host_id,
    m.metric_name,
    m.unit
FROM metrics_samples AS s
INNER JOIN metrics_series AS m FINAL
    ON s.tenant_id = m.tenant_id AND s.series_id = m.series_id
WHERE s.tenant_id = %(tenant_id)s
  AND m.metric_name = %(metric_name)s
  AND s.timestamp >= %(since)s
ORDER BY s.timestamp ASC
"""

_QUERY_SERIES_BY_HOST_SQL = """
SELECT
    s.timestamp,
    s.value,
    m.host_id,
    m.metric_name,
    m.unit
FROM metrics_samples AS s
INNER JOIN metrics_series AS m FINAL
    ON s.tenant_id = m.tenant_id AND s.series_id = m.series_id
WHERE s.tenant_id = %(tenant_id)s
  AND m.metric_name = %(metric_name)s
  AND m.host_id = %(host_id)s
  AND s.timestamp >= %(since)s
ORDER BY s.timestamp ASC
"""

_QUERY_SAMPLES_SINCE_SQL = """
SELECT
    s.timestamp,
    s.value,
    m.host_id,
    m.metric_name,
    m.unit
FROM metrics_samples AS s
INNER JOIN metrics_series AS m FINAL
    ON s.tenant_id = m.tenant_id AND s.series_id = m.series_id
WHERE s.tenant_id = %(tenant_id)s
  AND m.metric_name = %(metric_name)s
  AND s.timestamp > %(since)s
ORDER BY s.timestamp ASC
"""

_QUERY_SAMPLES_SINCE_BY_HOST_SQL = """
SELECT
    s.timestamp,
    s.value,
    m.host_id,
    m.metric_name,
    m.unit
FROM metrics_samples AS s
INNER JOIN metrics_series AS m FINAL
    ON s.tenant_id = m.tenant_id AND s.series_id = m.series_id
WHERE s.tenant_id = %(tenant_id)s
  AND m.metric_name = %(metric_name)s
  AND m.host_id = %(host_id)s
  AND s.timestamp > %(since)s
ORDER BY s.timestamp ASC
"""


class MetricPoint(BaseModel):
    timestamp: datetime
    value: float
    host_id: str
    metric_name: str
    unit: str


class TelemetryStorage(Protocol):
    async def query_series(
        self,
        tenant_id: UUID,
        metric_name: str,
        host_id: str | None,
        window_minutes: int,
    ) -> list[MetricPoint]: ...

    async def query_samples_since(
        self,
        tenant_id: UUID,
        metric_name: str,
        host_id: str | None,
        since_ts: datetime,
    ) -> list[MetricPoint]: ...


class ClickHouseTelemetryStorage:
    """Parameterized ClickHouse storage implementation using clickhouse-connect."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    async def _execute_query(
        self, sql: str, parameters: dict[str, Any]
    ) -> list[MetricPoint]:
        return await asyncio.to_thread(self._execute_query_sync, sql, parameters)

    def _execute_query_sync(
        self, sql: str, parameters: dict[str, Any]
    ) -> list[MetricPoint]:
        client = clickhouse_connect.get_client(
            host=self._settings.ch_host,
            port=self._settings.ch_port,
            username=self._settings.ch_user,
            password=self._settings.ch_password,
            database=self._settings.ch_db,
        )
        try:
            result = client.query(sql, parameters=parameters)
            points: list[MetricPoint] = []
            for row in result.result_rows:
                ts, val, h_id, m_name, unit = row
                if isinstance(ts, datetime) and ts.tzinfo is None:
                    ts = ts.replace(tzinfo=UTC)
                points.append(
                    MetricPoint(
                        timestamp=ts,
                        value=float(val),
                        host_id=str(h_id),
                        metric_name=str(m_name),
                        unit=str(unit),
                    )
                )
            return points
        finally:
            client.close()

    async def query_series(
        self,
        tenant_id: UUID,
        metric_name: str,
        host_id: str | None,
        window_minutes: int,
    ) -> list[MetricPoint]:
        since_ts = datetime.now(UTC) - timedelta(minutes=window_minutes)
        params: dict[str, Any] = {
            "tenant_id": str(tenant_id),
            "metric_name": metric_name,
            "since": since_ts,
        }
        if host_id is not None:
            params["host_id"] = host_id
            sql = _QUERY_SERIES_BY_HOST_SQL
        else:
            sql = _QUERY_SERIES_SQL
        return await self._execute_query(sql, params)

    async def query_samples_since(
        self,
        tenant_id: UUID,
        metric_name: str,
        host_id: str | None,
        since_ts: datetime,
    ) -> list[MetricPoint]:
        params: dict[str, Any] = {
            "tenant_id": str(tenant_id),
            "metric_name": metric_name,
            "since": since_ts,
        }
        if host_id is not None:
            params["host_id"] = host_id
            sql = _QUERY_SAMPLES_SINCE_BY_HOST_SQL
        else:
            sql = _QUERY_SAMPLES_SINCE_SQL
        return await self._execute_query(sql, params)


def get_telemetry_storage(
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> TelemetryStorage:
    return ClickHouseTelemetryStorage(settings)
