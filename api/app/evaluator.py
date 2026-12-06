"""Stateless alert rule evaluator polling ClickHouse and dispatching SSRF-safe webhooks."""

from __future__ import annotations

import asyncio
import logging
import operator as py_op
import os
import signal
from collections.abc import Callable
from contextlib import AbstractContextManager
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

import clickhouse_connect
import httpx
import psycopg
from ai.correlation.engine import AlertFiring, correlate_alert_firing

from app.config import Settings, get_settings
from app.ssrf import SSRFValidationError, validate_webhook_url

logger = logging.getLogger("hummingbird.evaluator")

_AGG_SQL: dict[str, str] = {
    "avg": "avg(s.value)",
    "max": "max(s.value)",
    "min": "min(s.value)",
    "count": "toFloat64(count(s.value))",
}

_OP_FUNCS: dict[str, Callable[[float, float], bool]] = {
    ">": py_op.gt,
    ">=": py_op.ge,
    "<": py_op.lt,
    "<=": py_op.le,
    "==": py_op.eq,
}


@dataclass(frozen=True)
class EvaluatedIncident:
    incident_id: str
    tenant_id: str
    rule_id: str
    host_id: str
    value: float
    threshold: float
    webhooks_dispatched: int


def _allow_private_webhooks() -> bool:
    return os.environ.get("HUMMINGBIRD_ALLOW_PRIVATE_WEBHOOKS", "").lower() in (
        "1",
        "true",
        "yes",
    )


def _default_pg_connect(dsn: str) -> AbstractContextManager[Any]:
    return psycopg.Connection.connect(dsn)


def _default_ch_connect(settings: Settings) -> Any:
    return clickhouse_connect.get_client(
        host=settings.ch_host,
        port=settings.ch_port,
        username=settings.ch_user,
        password=settings.ch_password,
        database=settings.ch_db,
    )


def _evaluate_rule_ch(
    ch_client: Any,
    tenant_id: str,
    metric_name: str,
    aggregation: str,
    window_seconds: int,
    now: datetime,
) -> list[tuple[str, float]]:
    agg_expr = _AGG_SQL.get(aggregation)
    if agg_expr is None:
        logger.warning("Skipping rule with unsupported aggregation %r", aggregation)
        return []

    since_ts = now - timedelta(seconds=window_seconds)
    sql = (
        f"SELECT m.host_id, {agg_expr} AS metric_value "
        "FROM metrics_samples AS s "
        "INNER JOIN metrics_series AS m FINAL "
        "ON s.tenant_id = m.tenant_id AND s.series_id = m.series_id "
        "WHERE s.tenant_id = %(tenant_id)s "
        "AND m.metric_name = %(metric_name)s "
        "AND s.timestamp >= %(since)s "
        "GROUP BY m.host_id"
    )
    result = ch_client.query(
        sql,
        parameters={
            "tenant_id": tenant_id,
            "metric_name": metric_name,
            "since": since_ts,
        },
    )
    return [(str(row[0]), float(row[1])) for row in result.result_rows]


def _load_suppressed_hosts(cur: Any, eval_now: datetime) -> set[str]:
    """Return host_ids suppressed by active maintenance windows for the current RLS tenant."""
    cur.execute(
        """
        SELECT target_type, target_value
        FROM maintenance_windows
        WHERE cancelled_at IS NULL AND starts_at <= %s AND ends_at > %s
        """,
        (eval_now, eval_now),
    )
    windows = cur.fetchall()
    if not windows:
        return set()

    suppressed: set[str] = set()
    group_targets: set[str] = set()
    tag_targets: list[str] = []
    for row in windows:
        if not isinstance(row, (tuple, list)) or len(row) != 2:
            continue
        target_type, target_value = row
        t_type = str(target_type)
        t_val = str(target_value)
        if t_type == "host":
            suppressed.add(t_val)
        elif t_type == "group":
            group_targets.add(t_val)
        elif t_type == "tag":
            tag_targets.append(t_val)

    if group_targets or tag_targets:
        cur.execute(
            """
            SELECT host_id, group_name, tags
            FROM host_metadata
            WHERE decommissioned_at IS NULL
            """
        )
        for host_id_raw, group_name, tags_raw in cur.fetchall():
            host_id = str(host_id_raw)
            if group_name is not None and str(group_name) in group_targets:
                suppressed.add(host_id)
                continue
            tags = tags_raw if isinstance(tags_raw, dict) else {}
            for tag_expr in tag_targets:
                if "=" in tag_expr:
                    k, v = tag_expr.split("=", 1)
                    if str(tags.get(k, "")) == v:
                        suppressed.add(host_id)
                        break
                elif tag_expr in tags:
                    suppressed.add(host_id)
                    break

    return suppressed


async def evaluate_once(
    settings: Settings | None = None,
    *,
    pg_connect: Callable[[str], AbstractContextManager[Any]] = _default_pg_connect,
    ch_connect: Callable[[Settings], Any] = _default_ch_connect,
    http_client: httpx.AsyncClient | None = None,
    allow_private_webhooks: bool | None = None,
    now: datetime | None = None,
) -> list[EvaluatedIncident]:
    """Evaluate all enabled alert_rules for all active tenants once."""
    cfg = settings or get_settings()
    eval_now = now or datetime.now(UTC)
    allow_private = (
        _allow_private_webhooks() if allow_private_webhooks is None else allow_private_webhooks
    )

    with pg_connect(cfg.pg_app_dsn) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT tenant_id FROM list_active_tenant_ids()")
            tenant_ids = [str(r[0]) for r in cur.fetchall()]

    if not tenant_ids:
        return []

    ch_client = ch_connect(cfg)
    close_http = http_client is None
    client = http_client or httpx.AsyncClient(timeout=5.0)
    triggered: list[EvaluatedIncident] = []

    try:
        for tenant_id in tenant_ids:
            pending_notifications: list[tuple[EvaluatedIncident, dict[str, Any], list[str]]] = []

            with pg_connect(cfg.pg_app_dsn) as conn:
                with conn.transaction():
                    with conn.cursor() as cur:
                        cur.execute(
                            "SELECT set_config('app.tenant_id', %s, true)",
                            (tenant_id,),
                        )
                        cur.execute(
                            """
                            SELECT id, name, metric_name, operator, threshold,
                                   window_seconds, aggregation, severity
                            FROM alert_rules
                            WHERE enabled = true
                            """
                        )
                        rules = cur.fetchall()
                        if not rules:
                            continue

                        cur.execute(
                            """
                            SELECT url
                            FROM webhook_targets
                            WHERE enabled = true
                            """
                        )
                        webhook_urls = [str(r[0]) for r in cur.fetchall()]
                        suppressed_hosts = _load_suppressed_hosts(cur, eval_now)

                        for rule_row in rules:
                            (
                                rule_id_raw,
                                rule_name,
                                metric_name,
                                op_str,
                                threshold,
                                win_s,
                                agg,
                                sev,
                            ) = rule_row
                            rule_id = str(rule_id_raw)
                            op_fn = _OP_FUNCS.get(str(op_str))
                            if op_fn is None:
                                logger.warning(
                                    "Skipping rule %s with unsupported operator %r",
                                    rule_id,
                                    op_str,
                                )
                                continue

                            host_values = _evaluate_rule_ch(
                                ch_client,
                                tenant_id=tenant_id,
                                metric_name=str(metric_name),
                                aggregation=str(agg),
                                window_seconds=int(win_s),
                                now=eval_now,
                            )
                            for host_id, val in host_values:
                                if host_id in suppressed_hosts:
                                    logger.info(
                                        "Suppressing alert for host %s (maintenance window)",
                                        host_id,
                                    )
                                    continue
                                if not op_fn(val, float(threshold)):
                                    continue

                                title = f"{rule_name} on {host_id}"
                                summary = (
                                    f"{agg}({metric_name})={val:.4g} {op_str} "
                                    f"{float(threshold):.4g} over {int(win_s)}s"
                                )
                                firing = AlertFiring(
                                    rule_id=rule_id,
                                    host_id=host_id,
                                    metric_name=str(metric_name),
                                    value=val,
                                    threshold=float(threshold),
                                    severity=str(sev),
                                    title=title,
                                    summary=summary,
                                    fired_at=eval_now,
                                )
                                corr = correlate_alert_firing(
                                    cur,
                                    tenant_id,
                                    firing,
                                    window_seconds=300,
                                )
                                if not corr.created:
                                    continue

                                incident_id = corr.incident_id
                                payload = {
                                    "incident_id": incident_id,
                                    "tenant_id": tenant_id,
                                    "rule_id": rule_id,
                                    "rule_name": str(rule_name),
                                    "host_id": host_id,
                                    "metric_name": str(metric_name),
                                    "value": val,
                                    "threshold": float(threshold),
                                    "severity": str(sev),
                                    "title": title,
                                    "summary": summary,
                                    "triggered_at": eval_now.isoformat(),
                                }
                                item = EvaluatedIncident(
                                    incident_id=incident_id,
                                    tenant_id=tenant_id,
                                    rule_id=rule_id,
                                    host_id=host_id,
                                    value=val,
                                    threshold=float(threshold),
                                    webhooks_dispatched=0,
                                )
                                pending_notifications.append((item, payload, webhook_urls))

            for item, payload, urls in pending_notifications:
                dispatched = 0
                for raw_url in urls:
                    try:
                        safe_url = validate_webhook_url(raw_url, allow_private=allow_private)
                        resp = await client.post(safe_url, json=payload)
                        resp.raise_for_status()
                        dispatched += 1
                    except SSRFValidationError as exc:
                        logger.warning("Blocked webhook URL %r: %s", raw_url, exc)
                    except httpx.HTTPError as exc:
                        logger.warning("Webhook delivery failed for %r: %s", raw_url, exc)

                triggered.append(
                    EvaluatedIncident(
                        incident_id=item.incident_id,
                        tenant_id=item.tenant_id,
                        rule_id=item.rule_id,
                        host_id=item.host_id,
                        value=item.value,
                        threshold=item.threshold,
                        webhooks_dispatched=dispatched,
                    )
                )
    finally:
        if hasattr(ch_client, "close"):
            ch_client.close()
        if close_http:
            await client.aclose()

    return triggered


async def run_loop() -> None:
    interval = float(os.environ.get("HUMMINGBIRD_EVALUATOR_INTERVAL_SECONDS", "30"))
    stop_event = asyncio.Event()

    def _handle_stop(*_: Any) -> None:
        stop_event.set()

    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            signal.signal(sig, _handle_stop)
        except (ValueError, OSError):
            pass

    logger.info("Alert evaluator started (interval=%.1fs)", interval)
    while not stop_event.is_set():
        try:
            triggered = await evaluate_once()
            if triggered:
                logger.info("Triggered %d new incident(s)", len(triggered))
        except Exception:
            logger.exception("Alert evaluation cycle failed")

        try:
            await asyncio.wait_for(stop_event.wait(), timeout=interval)
        except TimeoutError:
            continue
    logger.info("Alert evaluator stopped")


def main() -> None:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    asyncio.run(run_loop())


if __name__ == "__main__":
    main()
