"""Unit and storm-collapse tests for the 5-minute + 2-hop topology correlation engine."""

from __future__ import annotations

from collections import deque
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

from ai.correlation.engine import AlertFiring, correlate_alert_firing, find_two_hop_neighborhood


class InMemoryCorrelationCursor:
    """In-memory Postgres cursor simulating entities, relationships, incidents, and alerts."""

    def __init__(self) -> None:
        self.entities: dict[str, dict[str, Any]] = {}
        self.relationships: list[tuple[str, str]] = []
        self.incidents: dict[str, dict[str, Any]] = {}
        self.incident_alerts: list[dict[str, Any]] = []
        self._rows: list[tuple[Any, ...]] = []
        self._one: tuple[Any, ...] | None = None

    def add_entity(self, entity_id: str, host_id: str, entity_type: str = "host") -> None:
        self.entities[entity_id] = {
            "id": entity_id,
            "external_id": host_id,
            "name": host_id,
            "entity_type": entity_type,
        }

    def add_edge(self, src_id: str, dst_id: str) -> None:
        self.relationships.append((src_id, dst_id))

    def _bfs_two_hop(self, start_id: str) -> dict[str, int]:
        adj: dict[str, set[str]] = {}
        for src, dst in self.relationships:
            adj.setdefault(src, set()).add(dst)
            adj.setdefault(dst, set()).add(src)
        visited: dict[str, int] = {start_id: 0}
        queue: deque[tuple[str, int]] = deque([(start_id, 0)])
        while queue:
            cur_id, dist = queue.popleft()
            if dist >= 2:
                continue
            for nxt in adj.get(cur_id, ()):
                if nxt not in visited:
                    visited[nxt] = dist + 1
                    queue.append((nxt, dist + 1))
        return visited

    def execute(self, sql: str, params: Any = None) -> None:
        self._rows = []
        self._one = None
        if "FROM entities" in sql:
            ext_id, name = params
            for eid, ent in self.entities.items():
                if ent["external_id"] == ext_id or ent["name"] == name:
                    self._one = (eid,)
                    break
        elif "WITH RECURSIVE neighbors" in sql:
            start_id = str(params[0])
            hops = self._bfs_two_hop(start_id)
            self._rows = [(eid, dist) for eid, dist in hops.items()]
        elif "FROM incidents AS i" in sql:
            if len(params) == 4:
                window_start, neighbor_ids, host_id, _ = params
                neighbor_set = set(neighbor_ids)
            else:
                window_start, host_id = params
                neighbor_set = set()

            candidates = []
            for inc in self.incidents.values():
                if inc["status"] != "open" or inc["updated_at"] < window_start:
                    continue
                linked_entities = {
                    a["entity_id"]
                    for a in self.incident_alerts
                    if a["incident_id"] == inc["id"] and a["entity_id"] is not None
                }
                if (
                    inc["root_cause_entity_id"] in neighbor_set
                    or inc["host_id"] == host_id
                    or bool(linked_entities & neighbor_set)
                ):
                    candidates.append(inc)
            candidates.sort(key=lambda r: r["updated_at"], reverse=True)
            if candidates:
                top = candidates[0]
                self._one = (
                    top["id"],
                    top["severity"],
                    top["root_cause_entity_id"],
                    top["host_id"],
                )
        elif "UPDATE incidents" in sql:
            fired_at, new_sev, inc_id = params
            inc = self.incidents[inc_id]
            if fired_at > inc["updated_at"]:
                inc["updated_at"] = fired_at
            inc["severity"] = new_sev
        elif "INSERT INTO incidents" in sql:
            (
                tenant_id,
                title,
                severity,
                root_cause_entity_id,
                host_id,
                summary,
                rule_id,
                dedup_key,
                updated_at,
            ) = params
            for inc in self.incidents.values():
                if inc["status"] == "open" and inc["dedup_key"] == dedup_key:
                    self._one = None
                    return
            inc_id = str(uuid4())
            self.incidents[inc_id] = {
                "id": inc_id,
                "tenant_id": tenant_id,
                "title": title,
                "status": "open",
                "severity": severity,
                "root_cause_entity_id": root_cause_entity_id,
                "host_id": host_id,
                "summary": summary,
                "rule_id": rule_id,
                "dedup_key": dedup_key,
                "updated_at": updated_at,
            }
            self._one = (inc_id,)
        elif "INSERT INTO incident_alerts" in sql:
            (
                tenant_id,
                incident_id,
                rule_id,
                entity_id,
                host_id,
                metric_name,
                value,
                threshold,
                severity,
                hop_distance,
                correlation_reason,
                fired_at,
            ) = params
            for row in self.incident_alerts:
                if (
                    row["incident_id"] == incident_id
                    and row["rule_id"] == rule_id
                    and row["host_id"] == host_id
                    and row["fired_at"] == fired_at
                ):
                    return
            self.incident_alerts.append(
                {
                    "tenant_id": tenant_id,
                    "incident_id": incident_id,
                    "rule_id": rule_id,
                    "entity_id": entity_id,
                    "host_id": host_id,
                    "metric_name": metric_name,
                    "value": value,
                    "threshold": threshold,
                    "severity": severity,
                    "hop_distance": hop_distance,
                    "correlation_reason": correlation_reason,
                    "fired_at": fired_at,
                }
            )

    def fetchall(self) -> list[tuple[Any, ...]]:
        return self._rows

    def fetchone(self) -> tuple[Any, ...] | None:
        return self._one


def test_two_hop_neighborhood_and_severity_escalation() -> None:
    cur = InMemoryCorrelationCursor()
    e1, e2, e3, e4 = str(uuid4()), str(uuid4()), str(uuid4()), str(uuid4())
    cur.add_entity(e1, "host-1")
    cur.add_entity(e2, "host-2")
    cur.add_entity(e3, "host-3")
    cur.add_entity(e4, "host-4")
    cur.add_edge(e1, e2)
    cur.add_edge(e2, e3)
    cur.add_edge(e3, e4)

    hops = find_two_hop_neighborhood(cur, e1)
    assert hops == {e1: 0, e2: 1, e3: 2}
    assert e4 not in hops

    tenant_id = str(uuid4())
    t0 = datetime(2026, 12, 5, 12, 0, 0, tzinfo=UTC)

    res1 = correlate_alert_firing(
        cur,
        tenant_id,
        AlertFiring(
            rule_id=str(uuid4()),
            host_id="host-1",
            metric_name="cpu.utilization",
            value=0.85,
            threshold=0.8,
            severity="warning",
            title="High CPU on host-1",
            summary="avg(cpu) > 0.8",
            fired_at=t0,
        ),
    )
    assert res1.created is True
    assert res1.hop_distance == 0

    res2 = correlate_alert_firing(
        cur,
        tenant_id,
        AlertFiring(
            rule_id=str(uuid4()),
            host_id="host-3",
            metric_name="mem.utilization",
            value=0.95,
            threshold=0.9,
            severity="critical",
            title="High Mem on host-3",
            summary="avg(mem) > 0.9",
            fired_at=t0 + timedelta(seconds=90),
        ),
    )
    assert res2.created is False
    assert res2.incident_id == res1.incident_id
    assert res2.hop_distance == 2
    assert res2.severity == "critical"
    assert cur.incidents[res1.incident_id]["severity"] == "critical"
    assert len(cur.incident_alerts) == 2


def test_100_alert_storm_collapses_into_at_most_5_incidents() -> None:
    cur = InMemoryCorrelationCursor()
    tenant_id = str(uuid4())
    t0 = datetime(2026, 12, 5, 12, 0, 0, tzinfo=UTC)

    # Create 3 disconnected topology clusters (10 hosts each, star/2-hop around cluster root)
    clusters: list[list[str]] = []
    for c_idx in range(3):
        root_id = str(uuid4())
        root_host = f"cluster-{c_idx}-root"
        cur.add_entity(root_id, root_host)
        hosts = [root_host]
        for n_idx in range(1, 10):
            node_id = str(uuid4())
            node_host = f"cluster-{c_idx}-node-{n_idx}"
            cur.add_entity(node_id, node_host)
            cur.add_edge(root_id, node_id)
            hosts.append(node_host)
        clusters.append(hosts)

    # Fire 100 alerts across the 3 clusters within 5 minutes
    for idx in range(100):
        cluster = clusters[idx % 3]
        host = cluster[(idx // 3) % len(cluster)]
        correlate_alert_firing(
            cur,
            tenant_id,
            AlertFiring(
                rule_id=str(uuid4()),
                host_id=host,
                metric_name=f"metric.{idx % 4}",
                value=95.0,
                threshold=80.0,
                severity="critical" if idx % 10 == 0 else "warning",
                title=f"Alert {idx} on {host}",
                summary="threshold exceeded",
                fired_at=t0 + timedelta(seconds=idx * 2),
            ),
        )

    assert len(cur.incidents) == 3
    assert len(cur.incidents) <= 5
    assert len(cur.incident_alerts) == 100


def test_alerts_outside_window_or_beyond_two_hops_open_separate_incident() -> None:
    cur = InMemoryCorrelationCursor()
    e1, e2, e3, e4 = str(uuid4()), str(uuid4()), str(uuid4()), str(uuid4())
    cur.add_entity(e1, "h1")
    cur.add_entity(e2, "h2")
    cur.add_entity(e3, "h3")
    cur.add_entity(e4, "h4")
    cur.add_edge(e1, e2)
    cur.add_edge(e2, e3)
    cur.add_edge(e3, e4)

    tenant_id = str(uuid4())
    t0 = datetime(2026, 12, 5, 12, 0, 0, tzinfo=UTC)

    r1 = correlate_alert_firing(
        cur,
        tenant_id,
        AlertFiring(
            rule_id=str(uuid4()),
            host_id="h1",
            metric_name="cpu",
            value=0.9,
            threshold=0.8,
            severity="warning",
            title="h1 cpu",
            summary="cpu",
            fired_at=t0,
        ),
    )
    # 3 hops away -> separate incident
    r_far = correlate_alert_firing(
        cur,
        tenant_id,
        AlertFiring(
            rule_id=str(uuid4()),
            host_id="h4",
            metric_name="cpu",
            value=0.9,
            threshold=0.8,
            severity="warning",
            title="h4 cpu",
            summary="cpu",
            fired_at=t0 + timedelta(seconds=30),
        ),
    )
    # Same host but > 5 minutes later -> separate incident
    r_late = correlate_alert_firing(
        cur,
        tenant_id,
        AlertFiring(
            rule_id=str(uuid4()),
            host_id="h1",
            metric_name="cpu",
            value=0.9,
            threshold=0.8,
            severity="warning",
            title="h1 cpu late",
            summary="cpu",
            fired_at=t0 + timedelta(minutes=6),
        ),
    )

    assert len({r1.incident_id, r_far.incident_id, r_late.incident_id}) == 3
    assert len(cur.incidents) == 3
    assert len(cur.incident_alerts) == 3
