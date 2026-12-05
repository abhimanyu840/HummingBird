"""5-minute sliding window + 2-hop undirected topology BFS alert correlation engine."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

_SEVERITY_RANK: dict[str, int] = {
    "info": 0,
    "warning": 1,
    "critical": 2,
}


@dataclass(frozen=True)
class AlertFiring:
    rule_id: str
    host_id: str
    metric_name: str
    value: float
    threshold: float
    severity: str
    title: str
    summary: str
    fired_at: datetime
    entity_id: str | None = None


@dataclass(frozen=True)
class CorrelationResult:
    incident_id: str
    created: bool
    hop_distance: int
    correlation_reason: str
    entity_id: str | None
    severity: str


def _max_severity(left: str, right: str) -> str:
    return left if _SEVERITY_RANK.get(left, 1) >= _SEVERITY_RANK.get(right, 1) else right


def find_two_hop_neighborhood(cur: Any, entity_id: str) -> dict[str, int]:
    """Return {entity_id: min_hop_distance} for undirected 0..2 hop neighbors."""
    cur.execute(
        """
        WITH RECURSIVE neighbors(entity_id, hop, path) AS (
            SELECT %s::uuid, 0, ARRAY[%s::uuid]
            UNION ALL
            SELECT
                CASE
                    WHEN r.source_entity_id = n.entity_id THEN r.target_entity_id
                    ELSE r.source_entity_id
                END,
                n.hop + 1,
                n.path || CASE
                    WHEN r.source_entity_id = n.entity_id THEN r.target_entity_id
                    ELSE r.source_entity_id
                END
            FROM entity_relationships AS r
            INNER JOIN neighbors AS n
                ON r.source_entity_id = n.entity_id OR r.target_entity_id = n.entity_id
            WHERE n.hop < 2
              AND NOT (
                  CASE
                      WHEN r.source_entity_id = n.entity_id THEN r.target_entity_id
                      ELSE r.source_entity_id
                  END = ANY(n.path)
              )
        )
        SELECT entity_id, MIN(hop) AS hop_distance
        FROM neighbors
        GROUP BY entity_id
        """,
        (entity_id, entity_id),
    )
    rows = cur.fetchall()
    neighborhood: dict[str, int] = {str(entity_id): 0}
    for row in rows:
        if row and len(row) >= 2 and row[0] is not None:
            eid = str(row[0])
            hop = int(row[1])
            if eid not in neighborhood or hop < neighborhood[eid]:
                neighborhood[eid] = hop
    return neighborhood


def _resolve_entity_id(cur: Any, firing: AlertFiring) -> str | None:
    if firing.entity_id is not None:
        return str(firing.entity_id)
    cur.execute(
        """
        SELECT id
        FROM entities
        WHERE external_id = %s OR name = %s
        ORDER BY CASE WHEN entity_type = 'host' THEN 0 ELSE 1 END, last_seen_at DESC
        LIMIT 1
        """,
        (firing.host_id, firing.host_id),
    )
    row = cur.fetchone()
    if row is None or row[0] is None:
        return None
    return str(row[0])


def _insert_evidence(
    cur: Any,
    tenant_id: str,
    incident_id: str,
    firing: AlertFiring,
    entity_id: str | None,
    hop_distance: int,
    correlation_reason: str,
) -> None:
    cur.execute(
        """
        INSERT INTO incident_alerts (
            tenant_id, incident_id, rule_id, entity_id, host_id,
            metric_name, value, threshold, severity, hop_distance,
            correlation_reason, fired_at
        )
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        ON CONFLICT (incident_id, rule_id, host_id, fired_at)
        DO NOTHING
        """,
        (
            tenant_id,
            incident_id,
            firing.rule_id,
            entity_id,
            firing.host_id,
            firing.metric_name,
            firing.value,
            firing.threshold,
            firing.severity,
            hop_distance,
            correlation_reason,
            firing.fired_at,
        ),
    )


def correlate_alert_firing(
    cur: Any,
    tenant_id: str,
    firing: AlertFiring,
    window_seconds: int = 300,
) -> CorrelationResult:
    """Correlate a raw alert firing into an open incident within 5m + 2-hop topology."""
    entity_id = _resolve_entity_id(cur, firing)
    neighborhood = find_two_hop_neighborhood(cur, entity_id) if entity_id is not None else {}
    window_start = firing.fired_at - timedelta(seconds=window_seconds)

    if neighborhood:
        neighbor_ids = list(neighborhood.keys())
        cur.execute(
            """
            SELECT i.id, i.severity, i.root_cause_entity_id, i.host_id
            FROM incidents AS i
            WHERE i.status = 'open'
              AND i.updated_at >= %s
              AND (
                  i.root_cause_entity_id = ANY(%s::uuid[])
                  OR i.host_id = %s
                  OR EXISTS (
                      SELECT 1
                      FROM incident_alerts AS ia
                      WHERE ia.incident_id = i.id
                        AND ia.entity_id = ANY(%s::uuid[])
                  )
              )
            ORDER BY i.updated_at DESC
            LIMIT 1
            """,
            (window_start, neighbor_ids, firing.host_id, neighbor_ids),
        )
    else:
        cur.execute(
            """
            SELECT i.id, i.severity, i.root_cause_entity_id, i.host_id
            FROM incidents AS i
            WHERE i.status = 'open'
              AND i.updated_at >= %s
              AND i.host_id = %s
            ORDER BY i.updated_at DESC
            LIMIT 1
            """,
            (window_start, firing.host_id),
        )

    existing = cur.fetchone()
    if existing is not None:
        incident_id = str(existing[0])
        existing_sev = str(existing[1])
        root_cause_id = str(existing[2]) if existing[2] is not None else None
        existing_host = str(existing[3]) if existing[3] is not None else None

        if root_cause_id is not None and root_cause_id in neighborhood:
            hop_distance = neighborhood[root_cause_id]
        elif existing_host == firing.host_id:
            hop_distance = 0
        else:
            hop_distance = 1

        reason = "same_host_window" if hop_distance == 0 else "time_window_2hop"
        new_sev = _max_severity(existing_sev, firing.severity)

        cur.execute(
            """
            UPDATE incidents
            SET updated_at = GREATEST(updated_at, %s),
                severity = %s
            WHERE id = %s
            """,
            (firing.fired_at, new_sev, incident_id),
        )
        _insert_evidence(
            cur,
            tenant_id=tenant_id,
            incident_id=incident_id,
            firing=firing,
            entity_id=entity_id,
            hop_distance=hop_distance,
            correlation_reason=reason,
        )
        return CorrelationResult(
            incident_id=incident_id,
            created=False,
            hop_distance=hop_distance,
            correlation_reason=reason,
            entity_id=entity_id,
            severity=new_sev,
        )

    bucket = int(firing.fired_at.timestamp()) // max(window_seconds, 1)
    root_key = entity_id or firing.host_id
    dedup_key = f"corr:{root_key}:{bucket}"

    cur.execute(
        """
        INSERT INTO incidents (
            tenant_id, title, status, severity, root_cause_entity_id,
            host_id, summary, rule_id, dedup_key, updated_at
        )
        VALUES (%s, %s, 'open', %s, %s, %s, %s, %s, %s, %s)
        ON CONFLICT (tenant_id, dedup_key) WHERE status = 'open'
        DO NOTHING
        RETURNING id
        """,
        (
            tenant_id,
            firing.title,
            firing.severity,
            entity_id,
            firing.host_id,
            firing.summary,
            firing.rule_id,
            dedup_key,
            firing.fired_at,
        ),
    )
    inserted = cur.fetchone()
    if inserted is None:
        cur.execute(
            """
            SELECT id, severity
            FROM incidents
            WHERE tenant_id = %s AND dedup_key = %s AND status = 'open'
            LIMIT 1
            """,
            (tenant_id, dedup_key),
        )
        conflict_row = cur.fetchone()
        if conflict_row is None:
            return CorrelationResult(
                incident_id="",
                created=False,
                hop_distance=0,
                correlation_reason="dedup_conflict",
                entity_id=entity_id,
                severity=firing.severity,
            )
        incident_id = str(conflict_row[0])
        new_sev = _max_severity(str(conflict_row[1]), firing.severity)
        _insert_evidence(
            cur,
            tenant_id=tenant_id,
            incident_id=incident_id,
            firing=firing,
            entity_id=entity_id,
            hop_distance=0,
            correlation_reason="same_host_window",
        )
        return CorrelationResult(
            incident_id=incident_id,
            created=False,
            hop_distance=0,
            correlation_reason="same_host_window",
            entity_id=entity_id,
            severity=new_sev,
        )

    incident_id = str(inserted[0])
    _insert_evidence(
        cur,
        tenant_id=tenant_id,
        incident_id=incident_id,
        firing=firing,
        entity_id=entity_id,
        hop_distance=0,
        correlation_reason="root_alert",
    )
    return CorrelationResult(
        incident_id=incident_id,
        created=True,
        hop_distance=0,
        correlation_reason="root_alert",
        entity_id=entity_id,
        severity=firing.severity,
    )
