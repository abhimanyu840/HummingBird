"""Parameterized ClickHouse SQL compiler for PromQL ASTs."""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from app.promql.lexer import PromQLError
from app.promql.parser import (
    AggrExpr,
    CallExpr,
    MatrixSelector,
    PromQLExpr,
    VectorSelector,
    validate_identifier,
    validate_regex,
)

_DEFAULT_INSTANT_LOOKBACK_S = 300
_ALLOWED_AGGR_SQL = {
    "sum": "sum",
    "avg": "avg",
    "min": "min",
    "max": "max",
}


def _resolve_aggr_sql(aggr: AggrExpr, params: dict[str, Any]) -> str:
    """Resolve aggregation operator to a safe ClickHouse SQL function and bind params."""
    if aggr.op == "quantile":
        if (
            aggr.quantile is None
            or not math.isfinite(aggr.quantile)
            or not (0.0 < aggr.quantile < 1.0)
        ):
            raise PromQLError(f"Invalid quantile parameter {aggr.quantile!r}")
        params["q_param"] = float(aggr.quantile)
        return "quantile(%(q_param)s)"
    if aggr.op not in _ALLOWED_AGGR_SQL:
        raise PromQLError(f"Unsupported aggregation operator {aggr.op!r}")
    return _ALLOWED_AGGR_SQL[aggr.op]


@dataclass(frozen=True)
class CompiledQuery:
    sql: str
    params: dict[str, Any]
    table: str
    is_aggregated: bool = False
    by_labels: tuple[str, ...] = ()


def select_rollup_table(step_seconds: int, *, force_raw: bool = False) -> str:
    """Select the ClickHouse telemetry table based on step/window and query type."""
    if force_raw or step_seconds < 60:
        return "metrics_samples"
    if step_seconds < 300:
        return "metrics_1m"
    if step_seconds < 3600:
        return "metrics_5m"
    return "metrics_1h"


def _ensure_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)


def _compile_selector_predicates(
    selector: VectorSelector,
    params: dict[str, Any],
    prefix: str = "p",
) -> list[str]:
    clauses: list[str] = []
    idx = 0

    if selector.metric_name is not None:
        validate_identifier(selector.metric_name, kind="metric name")
        pname = f"{prefix}_metric"
        params[pname] = selector.metric_name
        clauses.append(f"m.metric_name = %({pname})s")

    for matcher in selector.matchers:
        validate_identifier(matcher.name, kind="label name")
        if matcher.name == "tenant_id":
            raise PromQLError("tenant_id matcher is not permitted")

        if matcher.op in ("=~", "!~"):
            validate_regex(matcher.value)

        v_param = f"{prefix}_v_{idx}"
        params[v_param] = matcher.value

        if matcher.name == "__name__":
            col = "m.metric_name"
        elif matcher.name == "host_id":
            col = "m.host_id"
        else:
            k_param = f"{prefix}_k_{idx}"
            params[k_param] = matcher.name
            col = f"m.labels[%({k_param})s]"

        if matcher.op == "=":
            clauses.append(f"{col} = %({v_param})s")
        elif matcher.op == "!=":
            clauses.append(f"{col} != %({v_param})s")
        elif matcher.op == "=~":
            clauses.append(f"match({col}, %({v_param})s)")
        elif matcher.op == "!~":
            clauses.append(f"NOT match({col}, %({v_param})s)")
        else:
            raise PromQLError(f"Unsupported matcher operator {matcher.op!r}")

        idx += 1

    return clauses


def _compile_by_projections(
    by_labels: tuple[str, ...],
    params: dict[str, Any],
) -> tuple[list[str], list[str]]:
    """Return (select_exprs, group_aliases) for validated grouping labels."""
    select_exprs: list[str] = []
    group_aliases: list[str] = []
    for i, lbl in enumerate(by_labels):
        validate_identifier(lbl, kind="grouping label")
        if lbl == "tenant_id":
            raise PromQLError("tenant_id cannot be used in grouping clause")
        alias = f"_g{i}"
        if lbl == "__name__":
            select_exprs.append(f"m.metric_name AS {alias}")
        elif lbl == "host_id":
            select_exprs.append(f"m.host_id AS {alias}")
        else:
            p = f"by_lbl_{i}"
            params[p] = lbl
            select_exprs.append(f"m.labels[%({p})s] AS {alias}")
        group_aliases.append(alias)
    return select_exprs, group_aliases


def _unwrap_expr(
    expr: PromQLExpr,
) -> tuple[VectorSelector, str | None, int | None, AggrExpr | None]:
    """Extract (selector, func_name, range_seconds, aggr_expr) from AST."""
    aggr: AggrExpr | None = None
    inner: PromQLExpr = expr
    if isinstance(inner, AggrExpr):
        aggr = inner
        inner = inner.expr

    if isinstance(inner, CallExpr):
        return inner.arg.selector, inner.func, inner.arg.range_seconds, aggr
    if isinstance(inner, MatrixSelector):
        return inner.selector, None, inner.range_seconds, aggr
    if isinstance(inner, VectorSelector):
        return inner, None, None, aggr
    raise PromQLError(f"Unsupported PromQL AST node: {type(expr).__name__}")


def compile_query_range(
    expr: PromQLExpr,
    tenant_id: UUID,
    start: datetime,
    end: datetime,
    step_seconds: int,
) -> CompiledQuery:
    """Compile a PromQL AST into a parameterized ClickHouse range query."""
    if step_seconds <= 0:
        raise PromQLError("step must be > 0")

    selector, func_name, range_s, aggr = _unwrap_expr(expr)
    is_rate = func_name == "rate"
    table = select_rollup_table(step_seconds, force_raw=is_rate)
    ts_col = "r.timestamp" if table == "metrics_samples" else "r.window_start"

    params: dict[str, Any] = {
        "tenant_id": str(tenant_id),
        "start": _ensure_utc(start),
        "end": _ensure_utc(end),
        "step_s": int(step_seconds),
    }
    if range_s is not None:
        params["range_s"] = float(range_s)

    where_clauses = [
        "r.tenant_id = %(tenant_id)s",
        f"{ts_col} >= %(start)s",
        f"{ts_col} <= %(end)s",
    ]
    where_clauses.extend(_compile_selector_predicates(selector, params))
    where_sql = " AND ".join(where_clauses)
    ts_bucket = f"toUnixTimestamp(toStartOfInterval({ts_col}, INTERVAL %(step_s)s SECOND)) AS ts"

    if is_rate:
        raw_val_expr = (
            "greatest(0.0, if(max(r.counter_value) > 0, "
            "(max(r.counter_value) - min(r.counter_value)) / %(range_s)s, "
            "(max(r.value) - min(r.value)) / %(range_s)s)) AS val"
        )
    elif table == "metrics_samples":
        raw_val_expr = "avg(r.value) AS val"
    else:
        raw_val_expr = "avgMerge(r.avg_val) AS val"

    if aggr is None:
        sql = (
            f"SELECT m.metric_name, m.host_id, m.labels, {ts_bucket}, {raw_val_expr} "
            f"FROM {table} AS r "
            "INNER JOIN metrics_series AS m FINAL "
            "ON r.tenant_id = m.tenant_id AND r.series_id = m.series_id "
            f"WHERE {where_sql} "
            "GROUP BY m.metric_name, m.host_id, m.labels, ts "
            "ORDER BY ts ASC"
        )
        return CompiledQuery(sql=sql, params=params, table=table, is_aggregated=False)

    agg_sql = _resolve_aggr_sql(aggr, params)
    by_selects, by_aliases = _compile_by_projections(aggr.grouping, params)
    outer_cols = ", ".join(by_aliases + ["ts"]) if by_aliases else "ts"
    inner_cols = ", ".join(by_selects + [ts_bucket]) if by_selects else ts_bucket

    if is_rate or (table != "metrics_samples" and aggr.op in ("sum", "quantile")):
        # Compute per-series rate or per-series avgMerge first, then aggregate across series
        sub_group_cols = ", ".join(["r.series_id"] + by_aliases + ["ts"])
        sql = (
            f"SELECT {outer_cols}, {agg_sql}(val) AS val FROM ("
            f"SELECT r.series_id, {inner_cols}, {raw_val_expr} "
            f"FROM {table} AS r "
            "INNER JOIN metrics_series AS m FINAL "
            "ON r.tenant_id = m.tenant_id AND r.series_id = m.series_id "
            f"WHERE {where_sql} "
            f"GROUP BY {sub_group_cols}"
            ") AS sub "
            f"GROUP BY {outer_cols} "
            "ORDER BY ts ASC"
        )
        return CompiledQuery(
            sql=sql,
            params=params,
            table=table,
            is_aggregated=True,
            by_labels=aggr.grouping,
        )

    if table == "metrics_samples":
        direct_val_expr = f"{agg_sql}(r.value) AS val"
    else:
        # avg / min / max on rollup tables map directly to *Merge()
        merge_fn = f"{agg_sql}Merge"
        col_name = {"avg": "avg_val", "min": "min_val", "max": "max_val"}[aggr.op]
        direct_val_expr = f"{merge_fn}(r.{col_name}) AS val"

    sql = (
        f"SELECT {inner_cols}, {direct_val_expr} "
        f"FROM {table} AS r "
        "INNER JOIN metrics_series AS m FINAL "
        "ON r.tenant_id = m.tenant_id AND r.series_id = m.series_id "
        f"WHERE {where_sql} "
        f"GROUP BY {outer_cols} "
        "ORDER BY ts ASC"
    )
    return CompiledQuery(
        sql=sql,
        params=params,
        table=table,
        is_aggregated=True,
        by_labels=aggr.grouping,
    )


def compile_query(
    expr: PromQLExpr,
    tenant_id: UUID,
    eval_time: datetime,
) -> CompiledQuery:
    """Compile a PromQL AST into a parameterized ClickHouse instant query."""
    selector, func_name, range_s, aggr = _unwrap_expr(expr)
    lookback = range_s if range_s is not None else _DEFAULT_INSTANT_LOOKBACK_S
    is_rate = func_name == "rate"
    table = select_rollup_table(lookback, force_raw=is_rate or range_s is None)
    ts_col = "r.timestamp" if table == "metrics_samples" else "r.window_start"

    end_utc = _ensure_utc(eval_time)
    start_utc = end_utc - timedelta(seconds=lookback)
    params: dict[str, Any] = {
        "tenant_id": str(tenant_id),
        "start": start_utc,
        "end": end_utc,
        "eval_ts": int(end_utc.timestamp()),
    }
    if range_s is not None:
        params["range_s"] = float(range_s)

    where_clauses = [
        "r.tenant_id = %(tenant_id)s",
        f"{ts_col} >= %(start)s",
        f"{ts_col} <= %(end)s",
    ]
    where_clauses.extend(_compile_selector_predicates(selector, params))
    where_sql = " AND ".join(where_clauses)

    if is_rate:
        val_expr = (
            "greatest(0.0, if(max(r.counter_value) > 0, "
            "(max(r.counter_value) - min(r.counter_value)) / %(range_s)s, "
            "(max(r.value) - min(r.value)) / %(range_s)s)) AS val"
        )
    elif func_name == "avg_over_time":
        val_expr = (
            "avg(r.value) AS val" if table == "metrics_samples" else "avgMerge(r.avg_val) AS val"
        )
    elif table == "metrics_samples":
        val_expr = "argMax(r.value, r.timestamp) AS val"
    else:
        val_expr = "avgMerge(r.avg_val) AS val"

    if aggr is None:
        sql = (
            f"SELECT m.metric_name, m.host_id, m.labels, %(eval_ts)s AS ts, {val_expr} "
            f"FROM {table} AS r "
            "INNER JOIN metrics_series AS m FINAL "
            "ON r.tenant_id = m.tenant_id AND r.series_id = m.series_id "
            f"WHERE {where_sql} "
            "GROUP BY m.metric_name, m.host_id, m.labels"
        )
        return CompiledQuery(sql=sql, params=params, table=table, is_aggregated=False)

    agg_sql = _resolve_aggr_sql(aggr, params)
    by_selects, by_aliases = _compile_by_projections(aggr.grouping, params)
    outer_group = ", ".join(by_aliases)
    inner_cols = ", ".join(by_selects) if by_selects else ""
    sub_select_prefix = f"r.series_id, {inner_cols}, " if inner_cols else "r.series_id, "
    sub_group = ", ".join(["r.series_id"] + by_aliases)
    outer_select_prefix = f"{outer_group}, " if outer_group else ""
    outer_group_clause = f"GROUP BY {outer_group}" if outer_group else ""

    sql = (
        f"SELECT {outer_select_prefix}%(eval_ts)s AS ts, {agg_sql}(val) AS val FROM ("
        f"SELECT {sub_select_prefix}{val_expr} "
        f"FROM {table} AS r "
        "INNER JOIN metrics_series AS m FINAL "
        "ON r.tenant_id = m.tenant_id AND r.series_id = m.series_id "
        f"WHERE {where_sql} "
        f"GROUP BY {sub_group}"
        ") AS sub "
        f"{outer_group_clause}"
    ).strip()

    return CompiledQuery(
        sql=sql,
        params=params,
        table=table,
        is_aggregated=True,
        by_labels=aggr.grouping,
    )


def _compile_multi_selector_where(
    selectors: list[VectorSelector],
    tenant_id: UUID,
    params: dict[str, Any],
) -> str:
    params["tenant_id"] = str(tenant_id)
    base = "m.tenant_id = %(tenant_id)s"
    if not selectors:
        return base

    or_groups: list[str] = []
    for idx, sel in enumerate(selectors):
        preds = _compile_selector_predicates(sel, params, prefix=f"s{idx}")
        if preds:
            or_groups.append("(" + " AND ".join(preds) + ")")

    if not or_groups:
        return base
    return f"{base} AND (" + " OR ".join(or_groups) + ")"


def compile_series_query(
    selectors: list[VectorSelector],
    tenant_id: UUID,
) -> CompiledQuery:
    """Compile /api/v1/series query against metrics_series FINAL."""
    params: dict[str, Any] = {}
    where_sql = _compile_multi_selector_where(selectors, tenant_id, params)
    sql = (
        "SELECT DISTINCT m.metric_name, m.host_id, m.labels "
        "FROM metrics_series AS m FINAL "
        f"WHERE {where_sql} "
        "ORDER BY m.metric_name ASC, m.host_id ASC"
    )
    return CompiledQuery(sql=sql, params=params, table="metrics_series")


def compile_labels_query(
    selectors: list[VectorSelector],
    tenant_id: UUID,
) -> CompiledQuery:
    """Compile /api/v1/labels query against metrics_series FINAL."""
    params: dict[str, Any] = {}
    where_sql = _compile_multi_selector_where(selectors, tenant_id, params)
    sql = (
        "SELECT DISTINCT arrayJoin(mapKeys(m.labels)) AS label_name "
        "FROM metrics_series AS m FINAL "
        f"WHERE {where_sql} "
        "ORDER BY label_name ASC"
    )
    return CompiledQuery(sql=sql, params=params, table="metrics_series")


def compile_label_values_query(
    label_name: str,
    selectors: list[VectorSelector],
    tenant_id: UUID,
) -> CompiledQuery:
    """Compile /api/v1/label/{name}/values query against metrics_series FINAL."""
    validate_identifier(label_name, kind="label name")
    if label_name == "tenant_id":
        raise PromQLError("tenant_id label values cannot be queried")

    params: dict[str, Any] = {}
    where_sql = _compile_multi_selector_where(selectors, tenant_id, params)

    if label_name == "__name__":
        sql = (
            "SELECT DISTINCT m.metric_name AS val "
            "FROM metrics_series AS m FINAL "
            f"WHERE {where_sql} "
            "ORDER BY val ASC"
        )
    elif label_name == "host_id":
        sql = (
            "SELECT DISTINCT m.host_id AS val "
            "FROM metrics_series AS m FINAL "
            f"WHERE {where_sql} "
            "ORDER BY val ASC"
        )
    else:
        params["target_label"] = label_name
        sql = (
            "SELECT DISTINCT m.labels[%(target_label)s] AS val "
            "FROM metrics_series AS m FINAL "
            f"WHERE {where_sql} AND mapContains(m.labels, %(target_label)s) "
            "ORDER BY val ASC"
        )

    return CompiledQuery(sql=sql, params=params, table="metrics_series")
