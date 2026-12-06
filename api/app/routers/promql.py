"""Grafana-compatible Prometheus HTTP API v1 endpoints backed by ClickHouse."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime
from typing import Any, Protocol
from urllib.parse import parse_qsl

import clickhouse_connect
from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import JSONResponse

from app.auth import AuthContext
from app.rbac import require_permission
from app.config import Settings, get_settings
from app.promql import (
    CompiledQuery,
    PromQLError,
    compile_label_values_query,
    compile_labels_query,
    compile_query,
    compile_query_range,
    compile_series_query,
    parse_duration_seconds,
    parse_matchers,
    parse_promql,
)

router = APIRouter(prefix="/api/v1", tags=["promql"])


class PromQLClient(Protocol):
    """Minimal ClickHouse client interface for PromQL queries."""

    def query(self, sql: str, parameters: dict[str, Any] | None = None) -> Any: ...

    def close(self) -> None: ...


def get_promql_client(
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> PromQLClient:
    return clickhouse_connect.get_client(
        host=settings.ch_host,
        port=settings.ch_port,
        username=settings.ch_user,
        password=settings.ch_password,
        database=settings.ch_db,
    )


def _bad_data(exc: PromQLError) -> JSONResponse:
    return JSONResponse(
        status_code=400,
        content={"status": "error", "errorType": "bad_data", "error": str(exc)},
    )


def _parse_prom_time(raw: str | None, *, default: datetime) -> datetime:
    if raw is None or not raw.strip():
        return default
    cleaned = raw.strip()
    try:
        return datetime.fromtimestamp(float(cleaned), tz=UTC)
    except ValueError:
        pass
    try:
        iso = cleaned[:-1] + "+00:00" if cleaned.endswith("Z") else cleaned
        dt = datetime.fromisoformat(iso)
        return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)
    except ValueError as exc:
        raise PromQLError(f"Invalid timestamp {raw!r}") from exc


def _run_compiled_sync(client: PromQLClient, compiled: CompiledQuery) -> list[tuple[Any, ...]]:
    try:
        res = client.query(compiled.sql, parameters=compiled.params)
        return list(res.result_rows)
    finally:
        client.close()


async def _execute_compiled(
    client: PromQLClient, compiled: CompiledQuery
) -> list[tuple[Any, ...]]:
    return await asyncio.to_thread(_run_compiled_sync, client, compiled)


def _format_series_metric(metric_name: Any, host_id: Any, labels: Any) -> dict[str, str]:
    metric: dict[str, str] = {
        "__name__": str(metric_name),
        "host_id": str(host_id),
    }
    if isinstance(labels, dict):
        for k, v in labels.items():
            metric[str(k)] = str(v)
    return metric


def _build_matrix_result(
    rows: list[tuple[Any, ...]],
    compiled: CompiledQuery,
) -> list[dict[str, Any]]:
    grouped: dict[tuple[tuple[str, str], ...], list[list[Any]]] = {}
    if compiled.is_aggregated:
        n_by = len(compiled.by_labels)
        for row in rows:
            lbl_vals = row[:n_by]
            ts_val = row[n_by]
            val = row[n_by + 1]
            metric_dict = {
                lbl: str(v) for lbl, v in zip(compiled.by_labels, lbl_vals, strict=True)
            }
            key = tuple(sorted(metric_dict.items()))
            grouped.setdefault(key, []).append([float(ts_val), str(float(val))])
    else:
        for row in rows:
            m_name, h_id, labels, ts_val, val = row
            metric_dict = _format_series_metric(m_name, h_id, labels)
            key = tuple(sorted(metric_dict.items()))
            grouped.setdefault(key, []).append([float(ts_val), str(float(val))])

    return [{"metric": dict(key), "values": values} for key, values in grouped.items()]


def _build_vector_result(
    rows: list[tuple[Any, ...]],
    compiled: CompiledQuery,
) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    if compiled.is_aggregated:
        n_by = len(compiled.by_labels)
        for row in rows:
            lbl_vals = row[:n_by]
            ts_val = row[n_by]
            val = row[n_by + 1]
            metric_dict = {
                lbl: str(v) for lbl, v in zip(compiled.by_labels, lbl_vals, strict=True)
            }
            results.append({"metric": metric_dict, "value": [float(ts_val), str(float(val))]})
    else:
        for row in rows:
            m_name, h_id, labels, ts_val, val = row
            metric_dict = _format_series_metric(m_name, h_id, labels)
            results.append({"metric": metric_dict, "value": [float(ts_val), str(float(val))]})
    return results


async def _extract_params(
    request: Request,
    query_params: dict[str, Any],
) -> dict[str, Any]:
    merged = dict(query_params)
    if request.method == "POST":
        content_type = request.headers.get("content-type", "")
        if "application/x-www-form-urlencoded" in content_type:
            raw_body = (await request.body()).decode("utf-8", errors="replace")
            for k, v in parse_qsl(raw_body, keep_blank_values=True):
                if k in ("match[]", "match"):
                    merged.setdefault("match[]", []).append(v)
                else:
                    merged[k] = v
    return merged


@router.get("/query")
@router.post("/query")
async def promql_query(
    request: Request,
    query: str | None = Query(default=None),
    time: str | None = Query(default=None),
    auth: AuthContext = Depends(require_permission("metrics:read")),  # noqa: B008
    client: PromQLClient = Depends(get_promql_client),  # noqa: B008
) -> JSONResponse:
    params = await _extract_params(request, {"query": query, "time": time})
    raw_query = params.get("query")
    if not raw_query:
        return _bad_data(PromQLError("Missing required 'query' parameter"))

    try:
        ast = parse_promql(str(raw_query))
        eval_dt = _parse_prom_time(params.get("time"), default=datetime.now(UTC))
        compiled = compile_query(ast, auth.tenant_id, eval_dt)
    except PromQLError as exc:
        return _bad_data(exc)

    rows = await _execute_compiled(client, compiled)
    return JSONResponse(
        content={
            "status": "success",
            "data": {
                "resultType": "vector",
                "result": _build_vector_result(rows, compiled),
            },
        }
    )


@router.get("/query_range")
@router.post("/query_range")
async def promql_query_range(
    request: Request,
    query: str | None = Query(default=None),
    start: str | None = Query(default=None),
    end: str | None = Query(default=None),
    step: str | None = Query(default=None),
    auth: AuthContext = Depends(require_permission("metrics:read")),  # noqa: B008
    client: PromQLClient = Depends(get_promql_client),  # noqa: B008
) -> JSONResponse:
    params = await _extract_params(
        request,
        {"query": query, "start": start, "end": end, "step": step},
    )
    raw_query = params.get("query")
    if not raw_query:
        return _bad_data(PromQLError("Missing required 'query' parameter"))
    raw_step = params.get("step")
    if not raw_step:
        return _bad_data(PromQLError("Missing required 'step' parameter"))

    try:
        now = datetime.now(UTC)
        start_dt = _parse_prom_time(params.get("start"), default=now)
        end_dt = _parse_prom_time(params.get("end"), default=now)
        if end_dt < start_dt:
            raise PromQLError("'end' timestamp must be >= 'start' timestamp")
        step_s = parse_duration_seconds(str(raw_step))
        ast = parse_promql(str(raw_query))
        compiled = compile_query_range(ast, auth.tenant_id, start_dt, end_dt, step_s)
    except PromQLError as exc:
        return _bad_data(exc)

    rows = await _execute_compiled(client, compiled)
    return JSONResponse(
        content={
            "status": "success",
            "data": {
                "resultType": "matrix",
                "result": _build_matrix_result(rows, compiled),
            },
        }
    )


@router.get("/series")
@router.post("/series")
async def promql_series(
    request: Request,
    match: list[str] | None = Query(default=None, alias="match[]"),  # noqa: B008
    auth: AuthContext = Depends(require_permission("metrics:read")),  # noqa: B008
    client: PromQLClient = Depends(get_promql_client),  # noqa: B008
) -> JSONResponse:
    params = await _extract_params(request, {"match[]": list(match or [])})
    raw_matches = params.get("match[]") or []

    try:
        selectors = [parse_matchers(m) for m in raw_matches]
        compiled = compile_series_query(selectors, auth.tenant_id)
    except PromQLError as exc:
        return _bad_data(exc)

    rows = await _execute_compiled(client, compiled)
    data = [_format_series_metric(m_name, h_id, labels) for m_name, h_id, labels in rows]
    return JSONResponse(content={"status": "success", "data": data})


@router.get("/labels")
@router.post("/labels")
async def promql_labels(
    request: Request,
    match: list[str] | None = Query(default=None, alias="match[]"),  # noqa: B008
    auth: AuthContext = Depends(require_permission("metrics:read")),  # noqa: B008
    client: PromQLClient = Depends(get_promql_client),  # noqa: B008
) -> JSONResponse:
    params = await _extract_params(request, {"match[]": list(match or [])})
    raw_matches = params.get("match[]") or []

    try:
        selectors = [parse_matchers(m) for m in raw_matches]
        compiled = compile_labels_query(selectors, auth.tenant_id)
    except PromQLError as exc:
        return _bad_data(exc)

    rows = await _execute_compiled(client, compiled)
    label_names = {"__name__", "host_id"}
    for row in rows:
        if row and row[0]:
            label_names.add(str(row[0]))
    return JSONResponse(content={"status": "success", "data": sorted(label_names)})


@router.get("/label/{name}/values")
async def promql_label_values(
    name: str,
    match: list[str] | None = Query(default=None, alias="match[]"),  # noqa: B008
    auth: AuthContext = Depends(require_permission("metrics:read")),  # noqa: B008
    client: PromQLClient = Depends(get_promql_client),  # noqa: B008
) -> JSONResponse:
    try:
        selectors = [parse_matchers(m) for m in (match or [])]
        compiled = compile_label_values_query(name, selectors, auth.tenant_id)
    except PromQLError as exc:
        return _bad_data(exc)

    rows = await _execute_compiled(client, compiled)
    values = [str(row[0]) for row in rows if row and row[0] is not None]
    return JSONResponse(content={"status": "success", "data": values})
