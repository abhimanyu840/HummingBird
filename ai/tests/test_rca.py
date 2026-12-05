"""Unit tests for deterministic upstream BFS + ClickHouse z-score/EWMA + change-event RCA."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

from ai.rca.engine import (
    DeterministicRcaEngine,
    compute_zscore_ewma,
    traverse_upstream_bfs,
)
from ai.rca.models import RcaResult


class FakeRcaDataFetcher:
    """In-memory fetcher simulating Postgres incident/topology and ClickHouse metrics/events."""

    def __init__(self) -> None:
        self.incident: dict[str, Any] = {}
        self.entities: dict[str, dict[str, Any]] = {}
        self.edges: list[dict[str, Any]] = []
        self.alerts: list[dict[str, Any]] = []
        self.metric_series: dict[str, dict[str, tuple[list[float], list[float]]]] = {}
        self.change_events: dict[str, list[dict[str, Any]]] = {}
        self.persisted: list[tuple[str, RcaResult]] = []

    def fetch_incident_context(self, tenant_id: str, incident_id: str) -> dict[str, Any]:
        return {
            "incident": self.incident,
            "entities": self.entities,
            "edges": self.edges,
            "alerts": self.alerts,
        }

    def fetch_metric_series(
        self,
        tenant_id: str,
        host_ids: list[str],
        fired_at: datetime,
    ) -> dict[str, dict[str, tuple[list[float], list[float]]]]:
        return {hid: self.metric_series[hid] for hid in host_ids if hid in self.metric_series}

    def fetch_change_events(
        self,
        tenant_id: str,
        host_ids: list[str],
        fired_at: datetime,
    ) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        window_start = fired_at - timedelta(minutes=30)
        window_end = fired_at + timedelta(minutes=5)
        for hid in host_ids:
            for ev in self.change_events.get(hid, []):
                ts = ev["timestamp"]
                if window_start <= ts <= window_end:
                    out.append(ev)
        return out

    def persist_rca_result(self, tenant_id: str, result: RcaResult) -> None:
        self.persisted.append((tenant_id, result))


def test_upstream_bfs_ranks_converging_root_above_downstream_symptoms() -> None:
    tenant_id = str(uuid4())
    incident_id = str(uuid4())
    fired_at = datetime(2026, 12, 5, 12, 0, tzinfo=UTC)

    api_1 = str(uuid4())
    api_2 = str(uuid4())
    db_primary = str(uuid4())
    host_db = str(uuid4())

    fetcher = FakeRcaDataFetcher()
    fetcher.incident = {
        "id": incident_id,
        "tenant_id": tenant_id,
        "title": "Checkout 5xx spike",
        "fired_at": fired_at,
    }
    fetcher.entities = {
        api_1: {
            "id": api_1,
            "name": "checkout-api-1",
            "entity_type": "service",
            "host_id": "h-api-1",
        },
        api_2: {
            "id": api_2,
            "name": "checkout-api-2",
            "entity_type": "service",
            "host_id": "h-api-2",
        },
        db_primary: {
            "id": db_primary,
            "name": "orders-db",
            "entity_type": "database",
            "host_id": "h-db-1",
        },
        host_db: {
            "id": host_db,
            "name": "db-node-01",
            "entity_type": "host",
            "host_id": "h-db-1",
        },
    }
    fetcher.edges = [
        {
            "source_entity_id": api_1,
            "target_entity_id": db_primary,
            "relationship_type": "depends_on",
        },
        {
            "source_entity_id": api_2,
            "target_entity_id": db_primary,
            "relationship_type": "depends_on",
        },
        {
            "source_entity_id": db_primary,
            "target_entity_id": host_db,
            "relationship_type": "runs_on",
        },
    ]
    fetcher.alerts = [
        {
            "id": str(uuid4()),
            "entity_id": api_1,
            "host_id": "h-api-1",
            "metric_name": "http_5xx",
            "fired_at": fired_at,
        },
        {
            "id": str(uuid4()),
            "entity_id": api_2,
            "host_id": "h-api-2",
            "metric_name": "http_5xx",
            "fired_at": fired_at,
        },
    ]

    # Verify raw BFS helper up to 4 hops
    bfs = traverse_upstream_bfs([api_1, api_2], fetcher.edges, max_hops=4)
    assert bfs[db_primary]["min_hop"] == 1
    assert bfs[db_primary]["converging_sources"] == {api_1, api_2}
    assert bfs[host_db]["min_hop"] == 2

    engine = DeterministicRcaEngine(fetcher=fetcher)
    result = engine.analyze_incident(tenant_id, incident_id)

    assert result.root_cause_entity_id in {db_primary, host_db}
    assert result.candidates[0].entity_id in {db_primary, host_db}
    assert result.candidates[0].topology_hop >= 1
    assert len(result.candidates[0].topology_path) >= 2
    assert len(result.candidates[0].evidence_ids) >= 1
    for cand in result.candidates:
        assert cand.evidence_ids
        assert cand.topology_path


def test_compute_zscore_ewma_detects_metric_spike_and_emits_evidence() -> None:
    baseline = [20.0, 21.0, 19.5, 20.5, 20.0, 21.5, 19.0, 20.5]
    recent = [21.0, 22.0, 48.0, 82.0, 95.0]

    res = compute_zscore_ewma(baseline, recent, alpha=0.3)
    assert res.z_score > 10.0
    assert res.ewma_score > 10.0

    tenant_id = str(uuid4())
    incident_id = str(uuid4())
    fired_at = datetime(2026, 12, 5, 12, 0, tzinfo=UTC)
    api_id = str(uuid4())
    db_id = str(uuid4())

    fetcher = FakeRcaDataFetcher()
    fetcher.incident = {
        "id": incident_id,
        "tenant_id": tenant_id,
        "title": "Latency",
        "fired_at": fired_at,
    }
    fetcher.entities = {
        api_id: {"id": api_id, "name": "api", "entity_type": "service", "host_id": "h-api"},
        db_id: {"id": db_id, "name": "db", "entity_type": "database", "host_id": "h-db"},
    }
    fetcher.edges = [
        {"source_entity_id": api_id, "target_entity_id": db_id, "relationship_type": "depends_on"},
    ]
    fetcher.alerts = [
        {
            "id": str(uuid4()),
            "entity_id": api_id,
            "host_id": "h-api",
            "metric_name": "latency_ms",
            "fired_at": fired_at,
        },
    ]
    fetcher.metric_series = {
        "h-db": {"cpu_percent": (baseline, recent)},
        "h-api": {"cpu_percent": (baseline, [20.1, 20.2, 20.0])},
    }

    engine = DeterministicRcaEngine(fetcher=fetcher)
    result = engine.analyze_incident(tenant_id, incident_id)

    assert result.root_cause_entity_id == db_id
    top = result.candidates[0]
    assert top.z_score > 10.0
    assert top.ewma_score > 10.0
    assert "ev:metric:h-db:cpu_percent" in top.evidence_ids
    assert "ev:metric:h-db:cpu_percent" in result.evidence_ids


def test_change_event_correlation_boosts_score_and_emits_evidence() -> None:
    tenant_id = str(uuid4())
    incident_id = str(uuid4())
    fired_at = datetime(2026, 12, 5, 12, 0, tzinfo=UTC)
    api_id = str(uuid4())
    cache_id = str(uuid4())
    db_id = str(uuid4())

    fetcher = FakeRcaDataFetcher()
    fetcher.incident = {
        "id": incident_id,
        "tenant_id": tenant_id,
        "title": "Errors",
        "fired_at": fired_at,
    }
    fetcher.entities = {
        api_id: {"id": api_id, "name": "api", "entity_type": "service", "host_id": "h-api"},
        cache_id: {"id": cache_id, "name": "redis", "entity_type": "cache", "host_id": "h-cache"},
        db_id: {"id": db_id, "name": "postgres", "entity_type": "database", "host_id": "h-db"},
    }
    fetcher.edges = [
        {
            "source_entity_id": api_id,
            "target_entity_id": cache_id,
            "relationship_type": "depends_on",
        },
        {
            "source_entity_id": api_id,
            "target_entity_id": db_id,
            "relationship_type": "depends_on",
        },
    ]
    fetcher.alerts = [
        {
            "id": str(uuid4()),
            "entity_id": api_id,
            "host_id": "h-api",
            "metric_name": "err_rate",
            "fired_at": fired_at,
        },
    ]
    fetcher.change_events = {
        "h-cache": [
            {
                "event_id": "chg-991",
                "host_id": "h-cache",
                "timestamp": fired_at - timedelta(minutes=10),
                "event_type": "config_change",
                "severity": "info",
                "summary": "Updated maxmemory-policy",
            }
        ],
        "h-db": [
            {
                "event_id": "chg-old",
                "host_id": "h-db",
                "timestamp": fired_at - timedelta(hours=3),
                "event_type": "deployment",
                "severity": "info",
                "summary": "Old deploy outside 30m window",
            }
        ],
    }

    engine = DeterministicRcaEngine(fetcher=fetcher)
    result = engine.analyze_incident(tenant_id, incident_id)

    assert result.root_cause_entity_id == cache_id
    top = result.candidates[0]
    assert top.change_correlated is True
    assert "ev:change:chg-991" in top.evidence_ids
    assert "ev:change:chg-old" not in result.evidence_ids
    for cand in result.candidates:
        assert len(cand.evidence_ids) >= 1
        assert len(cand.topology_path) >= 1
