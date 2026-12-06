"""ClickHouse telemetry storage abstraction and parameterized queries."""

from __future__ import annotations

import asyncio
import threading
from datetime import UTC, datetime, timedelta
from typing import Any, Literal, Protocol
from uuid import UUID

import clickhouse_connect
from clickhouse_connect.driver.exceptions import DatabaseError as ClickHouseDatabaseError
from clickhouse_connect.driver.httputil import get_pool_manager
from fastapi import Depends, HTTPException, status
from pydantic import BaseModel, Field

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

_QUERY_HOSTS_SQL = """
SELECT
    host_id,
    max(updated_at) AS last_seen,
    countDistinct(series_id) AS series_count,
    any(labels['source']) AS raw_source
FROM metrics_series FINAL
WHERE tenant_id = %(tenant_id)s
  AND updated_at >= %(since)s
GROUP BY host_id
ORDER BY host_id ASC
"""

_QUERY_HOST_MPS_SQL = """
SELECT
    m.host_id,
    count() / 60.0 AS mps
FROM metrics_samples AS s
INNER JOIN metrics_series AS m FINAL
    ON s.tenant_id = m.tenant_id AND s.series_id = m.series_id
WHERE s.tenant_id = %(tenant_id)s
  AND m.tenant_id = %(tenant_id)s
  AND s.timestamp >= now64(3) - INTERVAL 60 SECOND
GROUP BY m.host_id
"""

_QUERY_HOST_RESOURCE_GAUGES_SQL = """
SELECT
    m.host_id,
    m.metric_name,
    argMax(s.value, s.timestamp) AS latest_value
FROM metrics_samples AS s
INNER JOIN metrics_series AS m FINAL
    ON s.tenant_id = m.tenant_id AND s.series_id = m.series_id
WHERE s.tenant_id = %(tenant_id)s
  AND m.tenant_id = %(tenant_id)s
  AND s.timestamp >= now64(3) - INTERVAL 15 MINUTE
  AND m.metric_name IN (
      'system.cpu.utilization',
      'system.memory.utilization',
      'system.filesystem.utilization'
  )
GROUP BY m.host_id, m.metric_name
"""

_GAUGE_METRIC_MAP: dict[str, str] = {
    "system.cpu.utilization": "cpu_pct",
    "system.memory.utilization": "memory_pct",
    "system.filesystem.utilization": "disk_pct",
}


class MetricPoint(BaseModel):
    timestamp: datetime
    value: float
    host_id: str
    metric_name: str
    unit: str


class LogEntry(BaseModel):
    timestamp: datetime
    host_id: str
    severity: str
    source: str
    body: str
    attributes: dict[str, str]


HostStatus = Literal["online", "stale", "offline"]


def _compute_host_status(last_seen: datetime, now: datetime | None = None) -> HostStatus:
    ref = now or datetime.now(UTC)
    if ref.tzinfo is None:
        ref = ref.replace(tzinfo=UTC)
    seen = last_seen.replace(tzinfo=UTC) if last_seen.tzinfo is None else last_seen
    age = ref - seen
    if age <= timedelta(minutes=2):
        return "online"
    if age <= timedelta(minutes=15):
        return "stale"
    return "offline"


class HostSummary(BaseModel):
    host_id: str
    last_seen: datetime
    series_count: int
    status: HostStatus = "offline"
    metrics_per_sec: float = 0.0
    source: str = "agent"
    hostname: str | None = None
    ip_address: str | None = None
    host_type: Literal["server", "network_device", "database", "container_host"] = "server"
    os: str | None = None
    cpu_pct: float | None = None
    memory_pct: float | None = None
    disk_pct: float | None = None
    agent_version: str | None = None
    tags: dict[str, str] = Field(default_factory=dict)
    group: str | None = None
    owner: str | None = None
    open_problems: int = 0
    maintenance_until: datetime | None = None
    maintenance_reason: str | None = None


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

    async def query_logs(
        self,
        tenant_id: UUID,
        host_id: str | None,
        severity: str | None,
        search: str | None,
        window_minutes: int,
        limit: int,
    ) -> list[LogEntry]: ...

    async def query_hosts(
        self,
        tenant_id: UUID,
        window_minutes: int,
        include_simulated: bool = False,
    ) -> list[HostSummary]: ...

    async def query_host_resource_gauges(
        self,
        tenant_id: UUID,
    ) -> dict[str, dict[str, float]]: ...


class ClickHouseTelemetryStorage:
    """Parameterized ClickHouse storage implementation using a pooled clickhouse-connect client."""

    _QUERY_SLOTS = asyncio.Semaphore(8)
    _BUSY_CODES = (241, 159, 202)  # memory limit, timeout, too many simultaneous queries

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._client_lock = threading.Lock()
        self._client: Any = None

    def _get_client(self) -> Any:
        if self._client is None:
            with self._client_lock:
                if self._client is None:
                    self._client = clickhouse_connect.get_client(
                        host=self._settings.ch_host,
                        port=self._settings.ch_port,
                        username=self._settings.ch_user,
                        password=self._settings.ch_password,
                        database=self._settings.ch_db,
                        autogenerate_session_id=False,
                        pool_mgr=get_pool_manager(maxsize=16, num_pools=1),
                        settings={
                            "max_memory_usage": 512 * 1024 * 1024,
                            "max_execution_time": 20,
                            "max_threads": 4,
                            "max_result_rows": 1_000_000,
                            "result_overflow_mode": "throw",
                        },
                    )
        return self._client

    async def _run_bounded(self, fn: Any, *args: Any) -> Any:
        try:
            await asyncio.wait_for(self._QUERY_SLOTS.acquire(), timeout=2.0)
        except TimeoutError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Telemetry query engine busy; retry shortly",
                headers={"Retry-After": "2"},
            ) from exc
        try:
            return await asyncio.to_thread(fn, *args)
        except ClickHouseDatabaseError as exc:
            msg = str(exc)
            if any(f"Code: {code}" in msg or f"code: {code}" in msg for code in self._BUSY_CODES):
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="Telemetry query engine overloaded; retry shortly",
                    headers={"Retry-After": "2"},
                ) from exc
            raise
        finally:
            self._QUERY_SLOTS.release()

    async def _execute_query(
        self, sql: str, parameters: dict[str, Any]
    ) -> list[MetricPoint]:
        return await self._run_bounded(self._execute_query_sync, sql, parameters)

    def _execute_query_sync(
        self, sql: str, parameters: dict[str, Any]
    ) -> list[MetricPoint]:
        client = self._get_client()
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

    def _execute_raw_sync(
        self, sql: str, parameters: dict[str, Any]
    ) -> list[tuple[Any, ...]]:
        client = clickhouse_connect.get_client(
            host=self._settings.ch_host,
            port=self._settings.ch_port,
            username=self._settings.ch_user,
            password=self._settings.ch_password,
            database=self._settings.ch_db,
        )
        try:
            result = client.query(sql, parameters=parameters)
            return list(result.result_rows)
        finally:
            client.close()

    async def query_logs(
        self,
        tenant_id: UUID,
        host_id: str | None,
        severity: str | None,
        search: str | None,
        window_minutes: int,
        limit: int,
    ) -> list[LogEntry]:
        since_ts = datetime.now(UTC) - timedelta(minutes=window_minutes)
        clauses = ["tenant_id = %(tenant_id)s", "timestamp >= %(since)s"]
        params: dict[str, Any] = {
            "tenant_id": str(tenant_id),
            "since": since_ts,
            "limit": limit,
        }
        if host_id is not None:
            clauses.append("host_id = %(host_id)s")
            params["host_id"] = host_id
        if severity is not None:
            clauses.append("severity = %(severity)s")
            params["severity"] = severity
        if search is not None:
            clauses.append("positionCaseInsensitive(body, %(search)s) > 0")
            params["search"] = search

        sql = (
            "SELECT timestamp, host_id, severity, source, body, attributes "
            "FROM logs WHERE "
            + " AND ".join(clauses)
            + " ORDER BY timestamp DESC LIMIT %(limit)s"
        )
        rows = await asyncio.to_thread(self._execute_raw_sync, sql, params)
        entries: list[LogEntry] = []
        for ts, h_id, sev, src, body, attrs in rows:
            if isinstance(ts, datetime) and ts.tzinfo is None:
                ts = ts.replace(tzinfo=UTC)
            entries.append(
                LogEntry(
                    timestamp=ts,
                    host_id=str(h_id),
                    severity=str(sev),
                    source=str(src),
                    body=str(body),
                    attributes=dict(attrs) if isinstance(attrs, dict) else {},
                )
            )
        return entries

    async def query_host_resource_gauges(
        self,
        tenant_id: UUID,
    ) -> dict[str, dict[str, float]]:
        try:
            rows = await asyncio.to_thread(
                self._execute_raw_sync,
                _QUERY_HOST_RESOURCE_GAUGES_SQL,
                {"tenant_id": str(tenant_id)},
            )
        except Exception:
            return {}

        gauges: dict[str, dict[str, float]] = {}
        for h_id, metric_name, raw_val in rows:
            field_name = _GAUGE_METRIC_MAP.get(str(metric_name))
            if field_name is None or raw_val is None:
                continue
            val = float(raw_val)
            pct = val * 100.0 if 0.0 <= val <= 1.0 else val
            gauges.setdefault(str(h_id), {})[field_name] = round(pct, 1)
        return gauges

    async def query_hosts(
        self,
        tenant_id: UUID,
        window_minutes: int,
        include_simulated: bool = False,
    ) -> list[HostSummary]:
        since_ts = datetime.now(UTC) - timedelta(minutes=window_minutes)
        params: dict[str, Any] = {
            "tenant_id": str(tenant_id),
            "since": since_ts,
        }
        rows = await asyncio.to_thread(self._execute_raw_sync, _QUERY_HOSTS_SQL, params)
        mps_rows = await asyncio.to_thread(
            self._execute_raw_sync, _QUERY_HOST_MPS_SQL, {"tenant_id": str(tenant_id)}
        )
        mps_by_host: dict[str, float] = {
            str(h_id): float(mps or 0.0) for h_id, mps in mps_rows
        }
        gauges_by_host = await self.query_host_resource_gauges(tenant_id)
        now = datetime.now(UTC)
        hosts: list[HostSummary] = []
        for h_id, last_seen, series_count, raw_source in rows:
            host_id_str = str(h_id)
            src = str(raw_source or "").strip()
            if not src:
                src = "load-test" if host_id_str.startswith("load-host-") else "agent"
            if not include_simulated and src in ("load-test", "simulated"):
                continue
            if isinstance(last_seen, datetime) and last_seen.tzinfo is None:
                last_seen = last_seen.replace(tzinfo=UTC)
            host_gauges = gauges_by_host.get(host_id_str, {})
            hosts.append(
                HostSummary(
                    host_id=host_id_str,
                    last_seen=last_seen,
                    series_count=int(series_count),
                    status=_compute_host_status(last_seen, now=now),
                    metrics_per_sec=round(mps_by_host.get(host_id_str, 0.0), 2),
                    source=src,
                    cpu_pct=host_gauges.get("cpu_pct"),
                    memory_pct=host_gauges.get("memory_pct"),
                    disk_pct=host_gauges.get("disk_pct"),
                )
            )
        return hosts


def get_telemetry_storage(
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> TelemetryStorage:
    return ClickHouseTelemetryStorage(settings)
