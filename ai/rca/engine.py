"""Deterministic upstream BFS + ClickHouse z-score/EWMA + change-event RCA engine."""

from __future__ import annotations

import json
import statistics
from collections import deque
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from typing import Any, NamedTuple, Protocol

from ai.rca.models import EvidenceItem, RcaCandidate, RcaResult

UPSTREAM_RELATIONSHIP_TYPES: frozenset[str] = frozenset(
    {"depends_on", "runs_on", "hosted_by", "connects_to"}
)
CHANGE_EVENT_TYPES: tuple[str, ...] = ("deployment", "config_change", "restart")


class ZScoreEwmaResult(NamedTuple):
    """Result of z-score and EWMA anomaly scoring against a baseline series."""

    z_score: float
    ewma_score: float


def compute_zscore_ewma(
    baseline_values: Sequence[float],
    recent_values: Sequence[float],
    alpha: float = 0.3,
) -> ZScoreEwmaResult:
    """Compute max point z-score and EWMA z-score using pure Python stdlib."""
    if not baseline_values or not recent_values:
        return ZScoreEwmaResult(z_score=0.0, ewma_score=0.0)

    baseline = [float(v) for v in baseline_values]
    recent = [float(v) for v in recent_values]
    mu = statistics.fmean(baseline)
    sigma = statistics.pstdev(baseline) if len(baseline) > 1 else 0.0
    denom = max(sigma, 1e-6)

    ewma = recent[0]
    for val in recent[1:]:
        ewma = alpha * val + (1.0 - alpha) * ewma

    max_point_z = max(abs(val - mu) / denom for val in recent)
    ewma_z = abs(ewma - mu) / denom
    return ZScoreEwmaResult(
        z_score=round(max(max_point_z, ewma_z), 4),
        ewma_score=round(ewma_z, 4),
    )


def _unpack_edge(edge: Any) -> tuple[str, str, str]:
    if isinstance(edge, dict):
        return (
            str(edge["source_entity_id"]),
            str(edge["target_entity_id"]),
            str(edge.get("relationship_type", "depends_on")),
        )
    return str(edge[0]), str(edge[1]), str(edge[2])


def traverse_upstream_bfs(
    incident_entity_ids: Sequence[str],
    edges: Sequence[Any],
    max_hops: int = 4,
) -> dict[str, dict[str, Any]]:
    """Traverse upstream entity_relationships up to max_hops via BFS.

    For `source_entity_id -> target_entity_id` with type in
    `{depends_on, runs_on, hosted_by, connects_to}`, `target_entity_id` is upstream
    of `source_entity_id`.
    """
    adj: dict[str, list[str]] = {}
    for edge in edges:
        src, dst, rel_type = _unpack_edge(edge)
        if rel_type in UPSTREAM_RELATIONSHIP_TYPES:
            adj.setdefault(src, []).append(dst)

    reached: dict[str, dict[str, Any]] = {}
    for start_raw in incident_entity_ids:
        start_id = str(start_raw)
        if start_id not in reached:
            reached[start_id] = {
                "min_hop": 0,
                "shortest_path": [start_id],
                "converging_sources": {start_id},
            }
        else:
            reached[start_id]["converging_sources"].add(start_id)

        visited_from_start: set[str] = {start_id}
        queue: deque[tuple[str, int, list[str]]] = deque([(start_id, 0, [start_id])])
        while queue:
            cur_id, hop, path = queue.popleft()
            if hop >= max_hops:
                continue
            for upstream_id in adj.get(cur_id, ()):
                if upstream_id in visited_from_start:
                    continue
                visited_from_start.add(upstream_id)
                next_hop = hop + 1
                next_path = [*path, upstream_id]
                if upstream_id not in reached:
                    reached[upstream_id] = {
                        "min_hop": next_hop,
                        "shortest_path": next_path,
                        "converging_sources": {start_id},
                    }
                else:
                    reached[upstream_id]["converging_sources"].add(start_id)
                    if next_hop < reached[upstream_id]["min_hop"]:
                        reached[upstream_id]["min_hop"] = next_hop
                        reached[upstream_id]["shortest_path"] = next_path
                queue.append((upstream_id, next_hop, next_path))

    return reached


class RcaDataFetcher(Protocol):
    """Pluggable data fetcher for Postgres topology/incidents and ClickHouse telemetry."""

    def fetch_incident_context(self, tenant_id: str, incident_id: str) -> dict[str, Any]: ...

    def fetch_metric_series(
        self,
        tenant_id: str,
        host_ids: list[str],
        fired_at: datetime,
    ) -> dict[str, dict[str, tuple[list[float], list[float]]]]: ...

    def fetch_change_events(
        self,
        tenant_id: str,
        host_ids: list[str],
        fired_at: datetime,
    ) -> list[dict[str, Any]]: ...

    def persist_rca_result(self, tenant_id: str, result: RcaResult) -> None: ...


class PostgresClickHouseRcaFetcher:
    """Production fetcher backed by Postgres (RLS) and ClickHouse."""

    def __init__(self, pg_conn: Any, ch_client: Any | None = None) -> None:
        self._pg_conn = pg_conn
        self._ch_client = ch_client

    def fetch_incident_context(self, tenant_id: str, incident_id: str) -> dict[str, Any]:
        with self._pg_conn.cursor() as cur:
            cur.execute("SELECT set_config('app.tenant_id', %s, true)", (tenant_id,))
            cur.execute(
                "SELECT id, tenant_id, title, created_at FROM incidents WHERE id = %s",
                (incident_id,),
            )
            inc_row = cur.fetchone()
            incident = (
                {
                    "id": str(inc_row[0]),
                    "tenant_id": str(inc_row[1]),
                    "title": str(inc_row[2]),
                    "fired_at": inc_row[3],
                }
                if inc_row
                else {
                    "id": incident_id,
                    "tenant_id": tenant_id,
                    "title": "",
                    "fired_at": datetime.now(UTC),
                }
            )

            cur.execute(
                """
                SELECT id, entity_id, host_id, metric_name, fired_at
                FROM incident_alerts
                WHERE incident_id = %s
                ORDER BY fired_at ASC
                """,
                (incident_id,),
            )
            alerts = [
                {
                    "id": str(r[0]),
                    "entity_id": str(r[1]) if r[1] is not None else None,
                    "host_id": str(r[2] or ""),
                    "metric_name": str(r[3] or ""),
                    "fired_at": r[4],
                }
                for r in cur.fetchall()
            ]
            if alerts and alerts[0].get("fired_at") is not None:
                incident["fired_at"] = alerts[0]["fired_at"]

            cur.execute("SELECT id, name, entity_type, external_id, attributes FROM entities")
            entities: dict[str, dict[str, Any]] = {}
            for r in cur.fetchall():
                attrs = r[4] if isinstance(r[4], dict) else {}
                host_id = str(attrs.get("host_id") or r[3] or r[1] or "")
                entities[str(r[0])] = {
                    "id": str(r[0]),
                    "name": str(r[1]),
                    "entity_type": str(r[2]),
                    "host_id": host_id,
                }

            cur.execute(
                """
                SELECT source_entity_id, target_entity_id, relationship_type
                FROM entity_relationships
                """
            )
            edges = [
                {
                    "source_entity_id": str(r[0]),
                    "target_entity_id": str(r[1]),
                    "relationship_type": str(r[2]),
                }
                for r in cur.fetchall()
            ]

        return {"incident": incident, "entities": entities, "edges": edges, "alerts": alerts}

    def fetch_metric_series(
        self,
        tenant_id: str,
        host_ids: list[str],
        fired_at: datetime,
    ) -> dict[str, dict[str, tuple[list[float], list[float]]]]:
        if self._ch_client is None or not host_ids:
            return {}
        baseline_start = fired_at - timedelta(hours=24)
        recent_start = fired_at - timedelta(minutes=60)
        query = """
            SELECT
                s.host_id,
                s.metric_name,
                m.timestamp,
                m.value
            FROM metrics_samples AS m
            INNER JOIN metrics_series AS s
                ON m.tenant_id = s.tenant_id AND m.series_id = s.series_id
            WHERE m.tenant_id = %(tenant_id)s
              AND s.host_id IN %(host_ids)s
              AND m.timestamp >= %(baseline_start)s
              AND m.timestamp <= %(fired_at)s
            ORDER BY m.timestamp ASC
        """
        res = self._ch_client.query(
            query,
            parameters={
                "tenant_id": tenant_id,
                "host_ids": tuple(host_ids),
                "baseline_start": baseline_start,
                "fired_at": fired_at,
            },
        )
        grouped: dict[str, dict[str, tuple[list[float], list[float]]]] = {}
        for row in getattr(res, "result_rows", []):
            hid, metric_name, ts, val = str(row[0]), str(row[1]), row[2], float(row[3])
            host_map = grouped.setdefault(hid, {})
            base_list, rec_list = host_map.setdefault(metric_name, ([], []))
            if ts < recent_start:
                base_list.append(val)
            else:
                rec_list.append(val)
        return grouped

    def fetch_change_events(
        self,
        tenant_id: str,
        host_ids: list[str],
        fired_at: datetime,
    ) -> list[dict[str, Any]]:
        if self._ch_client is None or not host_ids:
            return []
        window_start = fired_at - timedelta(minutes=30)
        window_end = fired_at + timedelta(minutes=5)
        query = """
            SELECT event_id, host_id, timestamp, event_type, severity, summary
            FROM events
            WHERE tenant_id = %(tenant_id)s
              AND host_id IN %(host_ids)s
              AND event_type IN %(event_types)s
              AND timestamp >= %(window_start)s
              AND timestamp <= %(window_end)s
            ORDER BY timestamp DESC
        """
        res = self._ch_client.query(
            query,
            parameters={
                "tenant_id": tenant_id,
                "host_ids": tuple(host_ids),
                "event_types": CHANGE_EVENT_TYPES,
                "window_start": window_start,
                "window_end": window_end,
            },
        )
        return [
            {
                "event_id": str(row[0]),
                "host_id": str(row[1]),
                "timestamp": row[2],
                "event_type": str(row[3]),
                "severity": str(row[4]),
                "summary": str(row[5]),
            }
            for row in getattr(res, "result_rows", [])
        ]

    def persist_rca_result(self, tenant_id: str, result: RcaResult) -> None:
        with self._pg_conn.cursor() as cur:
            cur.execute("SELECT set_config('app.tenant_id', %s, true)", (tenant_id,))
            cur.execute(
                """
                INSERT INTO rca_results (
                    tenant_id, incident_id, root_cause_entity_id,
                    candidates, evidence_items, evidence_ids
                )
                VALUES (%s, %s, %s, %s::jsonb, %s::jsonb, %s)
                ON CONFLICT (incident_id) DO UPDATE SET
                    root_cause_entity_id = EXCLUDED.root_cause_entity_id,
                    candidates = EXCLUDED.candidates,
                    evidence_items = EXCLUDED.evidence_items,
                    evidence_ids = EXCLUDED.evidence_ids,
                    updated_at = now()
                """,
                (
                    tenant_id,
                    result.incident_id,
                    result.root_cause_entity_id,
                    json.dumps([c.model_dump() for c in result.candidates]),
                    json.dumps([e.model_dump() for e in result.evidence_items]),
                    result.evidence_ids,
                ),
            )
            if result.root_cause_entity_id is not None:
                cur.execute(
                    """
                    UPDATE incidents
                    SET root_cause_entity_id = %s
                    WHERE id = %s AND tenant_id = %s
                    """,
                    (result.root_cause_entity_id, result.incident_id, tenant_id),
                )


class DeterministicRcaEngine:
    """Deterministic topology + z-score/EWMA + change-event RCA engine."""

    def __init__(self, fetcher: RcaDataFetcher, max_hops: int = 4) -> None:
        self._fetcher = fetcher
        self._max_hops = max_hops

    def analyze_incident(
        self,
        tenant_id: str,
        incident_id: str,
        *,
        persist: bool = False,
    ) -> RcaResult:
        ctx = self._fetcher.fetch_incident_context(tenant_id, incident_id)
        incident = ctx.get("incident") or {}
        entities: dict[str, dict[str, Any]] = ctx.get("entities") or {}
        edges: list[dict[str, Any]] = ctx.get("edges") or []
        alerts: list[dict[str, Any]] = ctx.get("alerts") or []

        fired_at = incident.get("fired_at") or datetime.now(UTC)
        incident_entity_ids = [str(a["entity_id"]) for a in alerts if a.get("entity_id")]
        if not incident_entity_ids and entities:
            incident_entity_ids = [next(iter(entities))]

        bfs = traverse_upstream_bfs(incident_entity_ids, edges, max_hops=self._max_hops)
        candidate_ids = list(bfs.keys())

        host_ids = sorted(
            {
                str(entities[eid]["host_id"])
                for eid in candidate_ids
                if eid in entities and entities[eid].get("host_id")
            }
        )
        metric_series = self._fetcher.fetch_metric_series(tenant_id, host_ids, fired_at)
        change_events = self._fetcher.fetch_change_events(tenant_id, host_ids, fired_at)

        changes_by_host: dict[str, list[dict[str, Any]]] = {}
        for ev in change_events:
            changes_by_host.setdefault(str(ev["host_id"]), []).append(ev)

        alerts_by_entity: dict[str, list[dict[str, Any]]] = {}
        for alert in alerts:
            if alert.get("entity_id"):
                alerts_by_entity.setdefault(str(alert["entity_id"]), []).append(alert)

        evidence_items: list[EvidenceItem] = []
        seen_evidence: set[str] = set()
        candidates: list[RcaCandidate] = []

        for eid in candidate_ids:
            ent = entities.get(
                eid,
                {"id": eid, "name": eid, "entity_type": "unknown", "host_id": ""},
            )
            hop_info = bfs[eid]
            hop = int(hop_info["min_hop"])
            path = list(hop_info["shortest_path"])
            converging = len(hop_info["converging_sources"])

            cand_evidence_ids: list[str] = []
            topo_score = converging * 25.0 + (10.0 - float(hop - 1) if hop >= 1 else 0.0)
            topo_ev_id = f"ev:topo:{eid}"
            cand_evidence_ids.append(topo_ev_id)
            if topo_ev_id not in seen_evidence:
                seen_evidence.add(topo_ev_id)
                evidence_items.append(
                    EvidenceItem(
                        evidence_id=topo_ev_id,
                        kind="topology",
                        entity_id=eid,
                        summary=(
                            f"Upstream hop {hop} reached from {converging} affected entity(ies) "
                            f"via {' -> '.join(path)}"
                        ),
                        score_contribution=round(topo_score, 4),
                        metadata={"hop": hop, "converging_sources": converging, "path": path},
                    )
                )

            for alert in alerts_by_entity.get(eid, []):
                alert_ev_id = f"ev:alert:{alert['id']}"
                cand_evidence_ids.append(alert_ev_id)
                if alert_ev_id not in seen_evidence:
                    seen_evidence.add(alert_ev_id)
                    evidence_items.append(
                        EvidenceItem(
                            evidence_id=alert_ev_id,
                            kind="alert",
                            entity_id=eid,
                            summary=(
                                f"Alert on {alert.get('metric_name', 'metric')} "
                                f"at {alert.get('host_id', '')}"
                            ),
                            score_contribution=5.0,
                            metadata={"alert_id": str(alert["id"])},
                        )
                    )

            host_id = str(ent.get("host_id") or "")
            max_z = 0.0
            max_ewma = 0.0
            metric_score = 0.0
            for metric_name, (baseline_vals, recent_vals) in metric_series.get(host_id, {}).items():
                scored = compute_zscore_ewma(baseline_vals, recent_vals, alpha=0.3)
                if scored.z_score > max_z:
                    max_z = scored.z_score
                    max_ewma = scored.ewma_score
                if scored.z_score >= 2.0 or scored.ewma_score >= 2.0:
                    contrib = min(scored.z_score * 5.0, 40.0)
                    metric_score += contrib
                    m_ev_id = f"ev:metric:{host_id}:{metric_name}"
                    cand_evidence_ids.append(m_ev_id)
                    if m_ev_id not in seen_evidence:
                        seen_evidence.add(m_ev_id)
                        evidence_items.append(
                            EvidenceItem(
                                evidence_id=m_ev_id,
                                kind="metric",
                                entity_id=eid,
                                summary=(
                                    f"Metric {metric_name} on {host_id} anomalous "
                                    f"(z={scored.z_score:.2f}, ewma_z={scored.ewma_score:.2f})"
                                ),
                                score_contribution=round(contrib, 4),
                                metadata={
                                    "host_id": host_id,
                                    "metric_name": metric_name,
                                    "z_score": scored.z_score,
                                    "ewma_score": scored.ewma_score,
                                },
                            )
                        )

            change_score = 0.0
            change_correlated = False
            for ev in changes_by_host.get(host_id, []):
                change_correlated = True
                change_score += 25.0
                c_ev_id = f"ev:change:{ev['event_id']}"
                cand_evidence_ids.append(c_ev_id)
                if c_ev_id not in seen_evidence:
                    seen_evidence.add(c_ev_id)
                    evidence_items.append(
                        EvidenceItem(
                            evidence_id=c_ev_id,
                            kind="change",
                            entity_id=eid,
                            summary=(
                                f"{ev.get('event_type', 'change')} on {host_id}: "
                                f"{ev.get('summary', '')}"
                            ),
                            score_contribution=25.0,
                            metadata={"event_id": str(ev["event_id"]), "host_id": host_id},
                        )
                    )

            total_score = round(topo_score + metric_score + change_score, 4)
            dedup_ev = list(dict.fromkeys(cand_evidence_ids))
            candidates.append(
                RcaCandidate(
                    entity_id=eid,
                    entity_name=str(ent.get("name") or eid),
                    entity_type=str(ent.get("entity_type") or "unknown"),
                    score=total_score,
                    topology_hop=hop,
                    topology_path=path,
                    z_score=round(max_z, 4),
                    ewma_score=round(max_ewma, 4),
                    change_correlated=change_correlated,
                    evidence_ids=dedup_ev,
                )
            )

        candidates.sort(key=lambda c: (-c.score, -c.topology_hop, c.entity_id))
        root_cause_entity_id = candidates[0].entity_id if candidates else None
        all_evidence_ids = [item.evidence_id for item in evidence_items]

        result = RcaResult(
            incident_id=incident_id,
            tenant_id=tenant_id,
            root_cause_entity_id=root_cause_entity_id,
            candidates=candidates,
            evidence_items=evidence_items,
            evidence_ids=all_evidence_ids,
        )
        if persist:
            self._fetcher.persist_rca_result(tenant_id, result)
        return result
