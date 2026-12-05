"""Tests for weighted entity resolution, source-of-truth precedence, and merge/split."""

from __future__ import annotations

import json
from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

import pytest
from connectors.canonical.models import CanonicalEntity
from connectors.resolution.matcher import score_entity_match
from connectors.resolution.precedence import DEFAULT_SOURCE_PRECEDENCE, merge_attributes
from connectors.resolution.service import EntityResolutionService


class InMemoryResolutionCursor:
    """Minimal Postgres-compatible cursor mock for EntityResolutionService unit tests."""

    def __init__(self) -> None:
        self.entities: dict[str, dict[str, Any]] = {}
        self.source_records: dict[tuple[str, str, str], dict[str, Any]] = {}
        self.merge_links: dict[str, dict[str, Any]] = {}
        self.candidates: dict[tuple[str, str, str], dict[str, Any]] = {}
        self._results: list[tuple[Any, ...]] = []

    def execute(self, sql: str, params: tuple[Any, ...] = ()) -> None:
        normalized = " ".join(sql.split())
        self._results = []

        if normalized.startswith("SELECT set_config"):
            return

        if normalized.startswith(
            "SELECT id, entity_type, external_id, name, attributes FROM entities"
        ):
            tenant_id = str(params[0])
            self._results = [
                (
                    row["id"],
                    row["entity_type"],
                    row["external_id"],
                    row["name"],
                    row["attributes"],
                )
                for row in self.entities.values()
                if row["tenant_id"] == tenant_id
            ]
            return

        if normalized.startswith(
            "SELECT id, attributes FROM entities WHERE tenant_id = %s AND id = %s"
        ):
            tenant_id, entity_id = str(params[0]), str(params[1])
            row = self.entities.get(entity_id)
            if row and row["tenant_id"] == tenant_id:
                self._results = [(row["id"], row["attributes"])]
            return

        if normalized.startswith("INSERT INTO entities"):
            tenant_id, entity_type, external_id, name, attrs_json, last_seen_at = params
            attrs = json.loads(attrs_json) if isinstance(attrs_json, str) else dict(attrs_json)
            existing = next(
                (
                    r
                    for r in self.entities.values()
                    if r["tenant_id"] == str(tenant_id)
                    and r["entity_type"] == entity_type
                    and r["external_id"] == external_id
                ),
                None,
            )
            if existing is not None:
                existing["name"] = name
                existing["attributes"] = attrs
                existing["last_seen_at"] = last_seen_at
                self._results = [(existing["id"],)]
            else:
                new_id = str(uuid4())
                self.entities[new_id] = {
                    "id": new_id,
                    "tenant_id": str(tenant_id),
                    "entity_type": entity_type,
                    "external_id": external_id,
                    "name": name,
                    "attributes": attrs,
                    "last_seen_at": last_seen_at,
                }
                self._results = [(new_id,)]
            return

        if normalized.startswith("UPDATE entities SET attributes = %s::jsonb"):
            attrs_json, last_seen_at, tenant_id, entity_id = params
            row = self.entities[str(entity_id)]
            assert row["tenant_id"] == str(tenant_id)
            row["attributes"] = json.loads(attrs_json)
            row["last_seen_at"] = last_seen_at
            return

        if normalized.startswith("INSERT INTO entity_source_records"):
            tenant_id, entity_id, source_system, external_id, name, attrs_json, last_seen_at = (
                params
            )
            attrs = json.loads(attrs_json) if isinstance(attrs_json, str) else dict(attrs_json)
            key = (str(tenant_id), str(source_system), str(external_id))
            rec_id = self.source_records.get(key, {}).get("id") or str(uuid4())
            self.source_records[key] = {
                "id": rec_id,
                "tenant_id": str(tenant_id),
                "entity_id": str(entity_id),
                "source_system": str(source_system),
                "external_id": str(external_id),
                "name": str(name),
                "attributes": attrs,
                "last_seen_at": last_seen_at,
            }
            self._results = [(rec_id,)]
            return

        if normalized.startswith(
            "SELECT source_system, external_id, name, attributes, last_seen_at "
            "FROM entity_source_records"
        ):
            tenant_id, entity_id = str(params[0]), str(params[1])
            self._results = [
                (
                    r["source_system"],
                    r["external_id"],
                    r["name"],
                    r["attributes"],
                    r["last_seen_at"],
                )
                for r in self.source_records.values()
                if r["tenant_id"] == tenant_id and r["entity_id"] == entity_id
            ]
            return

        if normalized.startswith(
            "UPDATE entity_source_records SET entity_id = %s "
            "WHERE tenant_id = %s AND entity_id = %s"
        ):
            new_entity_id, tenant_id, old_entity_id = str(params[0]), str(params[1]), str(params[2])
            for r in self.source_records.values():
                if r["tenant_id"] == tenant_id and r["entity_id"] == old_entity_id:
                    r["entity_id"] = new_entity_id
            return

        if normalized.startswith(
            "UPDATE entity_source_records SET entity_id = %s WHERE tenant_id = %s AND id = %s"
        ):
            new_entity_id, tenant_id, rec_id = str(params[0]), str(params[1]), str(params[2])
            for r in self.source_records.values():
                if r["tenant_id"] == tenant_id and r["id"] == rec_id:
                    r["entity_id"] = new_entity_id
            return

        if normalized.startswith("INSERT INTO entity_merge_links"):
            (
                tenant_id,
                canonical_entity_id,
                merged_entity_id,
                source_system,
                confidence,
                signals_json,
                resolved_by,
            ) = params
            link_id = str(uuid4())
            self.merge_links[link_id] = {
                "id": link_id,
                "tenant_id": str(tenant_id),
                "canonical_entity_id": str(canonical_entity_id),
                "merged_entity_id": str(merged_entity_id),
                "source_system": str(source_system),
                "confidence": float(confidence),
                "match_signals": json.loads(signals_json),
                "status": "active",
                "resolved_by": str(resolved_by),
                "split_at": None,
            }
            self._results = [(link_id,)]
            return

        if normalized.startswith(
            "SELECT id, canonical_entity_id, merged_entity_id, source_system, status "
            "FROM entity_merge_links"
        ):
            tenant_id, link_id = str(params[0]), str(params[1])
            link = self.merge_links.get(link_id)
            if link and link["tenant_id"] == tenant_id:
                self._results = [
                    (
                        link["id"],
                        link["canonical_entity_id"],
                        link["merged_entity_id"],
                        link["source_system"],
                        link["status"],
                    )
                ]
            return

        if normalized.startswith("UPDATE entity_merge_links SET status = 'split'"):
            resolved_by, tenant_id, link_id = str(params[0]), str(params[1]), str(params[2])
            link = self.merge_links[link_id]
            assert link["tenant_id"] == tenant_id
            link["status"] = "split"
            link["resolved_by"] = resolved_by
            link["split_at"] = datetime.now(UTC)
            return

        if normalized.startswith("INSERT INTO entity_resolution_candidates"):
            tenant_id, source_id, target_id, confidence, signals_json = params
            key = (str(tenant_id), str(source_id), str(target_id))
            cand_id = self.candidates.get(key, {}).get("id") or str(uuid4())
            self.candidates[key] = {
                "id": cand_id,
                "tenant_id": str(tenant_id),
                "source_entity_id": str(source_id),
                "target_entity_id": str(target_id),
                "confidence": float(confidence),
                "match_signals": json.loads(signals_json),
                "status": "pending",
                "reviewed_by": None,
            }
            self._results = [(cand_id,)]
            return

        if normalized.startswith("SELECT id, source_entity_id, target_entity_id, confidence"):
            tenant_id, status = str(params[0]), str(params[1])
            self._results = [
                (
                    c["id"],
                    c["source_entity_id"],
                    c["target_entity_id"],
                    c["confidence"],
                    c["match_signals"],
                    c["status"],
                    c["reviewed_by"],
                )
                for c in self.candidates.values()
                if c["tenant_id"] == tenant_id and c["status"] == status
            ]
            return

        if normalized.startswith("UPDATE entity_resolution_candidates SET status = 'merged'"):
            reviewed_by, tenant_id, left_id, right_id = (
                str(params[0]),
                str(params[1]),
                str(params[2]),
                str(params[3]),
            )
            for c in self.candidates.values():
                if c["tenant_id"] == tenant_id and {
                    c["source_entity_id"],
                    c["target_entity_id"],
                } == {left_id, right_id}:
                    c["status"] = "merged"
                    c["reviewed_by"] = reviewed_by
            return

        if normalized.startswith(
            "UPDATE entity_source_records SET entity_id = %s WHERE id = %s"
        ):
            new_entity_id, rec_id = str(params[0]), str(params[1])
            for r in self.source_records.values():
                if r["id"] == rec_id:
                    r["entity_id"] = new_entity_id
            return

        if normalized.startswith(
            "SELECT id, external_id, name, attributes, last_seen_at FROM entity_source_records"
        ):
            tenant_id, entity_id, source_system = str(params[0]), str(params[1]), str(params[2])
            self._results = [
                (r["id"], r["external_id"], r["name"], r["attributes"], r["last_seen_at"])
                for r in self.source_records.values()
                if r["tenant_id"] == tenant_id
                and r["entity_id"] == entity_id
                and r["source_system"] == source_system
            ]
            return

        raise AssertionError(f"Unhandled SQL in mock cursor: {normalized}")

    def fetchone(self) -> tuple[Any, ...] | None:
        return self._results[0] if self._results else None

    def fetchall(self) -> list[tuple[Any, ...]]:
        return list(self._results)


def _entity(
    tenant_id: UUID,
    source: str,
    ext_id: str,
    name: str,
    attrs: dict[str, Any],
    entity_type: str = "host",
) -> CanonicalEntity:
    return CanonicalEntity(
        tenant_id=tenant_id,
        source_system=source,
        external_id=ext_id,
        entity_type=entity_type,
        name=name,
        attributes=attrs,
    )


def test_score_entity_match_tiers() -> None:
    tid = uuid4()
    base = _entity(
        tid,
        "agent",
        "agent:1",
        "web-01.prod.internal",
        {
            "host.name": "web-01.prod.internal",
            "net.host.ip": "10.20.1.10",
            "serial_number": "SN-998877",
            "cloud.instance.id": "i-0abc1234",
        },
    )

    same_serial = _entity(
        tid, "servicenow", "sn:1", "different-name", {"serial_number": "sn-998877"}
    )
    assert score_entity_match(base, same_serial).confidence == pytest.approx(1.0)

    same_cloud = _entity(
        tid, "dynatrace", "dt:1", "other", {"cloud.instance.id": "i-0abc1234"}
    )
    assert score_entity_match(base, same_cloud).confidence == pytest.approx(1.0)

    same_fqdn = _entity(
        tid, "dynatrace", "dt:2", "WEB-01.PROD.INTERNAL.", {"host.name": "WEB-01.PROD.INTERNAL."}
    )
    assert score_entity_match(base, same_fqdn).confidence == pytest.approx(0.90)

    same_ip_short = _entity(
        tid,
        "manageengine",
        "me:1",
        "web-01",
        {"host.name": "web-01", "net.host.ip": "10.20.1.10"},
    )
    assert score_entity_match(base, same_ip_short).confidence == pytest.approx(0.85)

    same_short_only = _entity(
        tid,
        "manageengine",
        "me:2",
        "web-01",
        {"short_hostname": "web-01", "net.host.ip": "10.99.9.9"},
    )
    assert score_entity_match(base, same_short_only).confidence == pytest.approx(0.65)

    no_match = _entity(
        tid,
        "manageengine",
        "me:3",
        "db-99.prod.internal",
        {"host.name": "db-99.prod.internal", "net.host.ip": "10.99.9.9"},
    )
    assert score_entity_match(base, no_match).confidence < 0.60


def test_merge_attributes_precedence_and_per_field_override() -> None:
    assert DEFAULT_SOURCE_PRECEDENCE == ("servicenow", "dynatrace", "manageengine", "agent")

    records = [
        ("agent", {"host.name": "web-01", "os.type": "linux", "cpu_cores": 8}),
        ("manageengine", {"host.name": "web-01.me", "os.type": "RHEL 9", "vendor": "Dell"}),
        ("dynatrace", {"host.name": "web-01.dt", "dt_entity_id": "HOST-123"}),
        ("servicenow", {"host.name": "web-01.prod.internal", "owner_group": "SRE-Core"}),
    ]

    merged = merge_attributes(records)
    assert merged["host.name"] == "web-01.prod.internal"
    assert merged["os.type"] == "RHEL 9"
    assert merged["vendor"] == "Dell"
    assert merged["dt_entity_id"] == "HOST-123"
    assert merged["owner_group"] == "SRE-Core"
    assert merged["cpu_cores"] == 8

    custom = merge_attributes(
        records,
        field_precedence={"os.type": ("agent", "manageengine")},
    )
    assert custom["os.type"] == "linux"
    assert custom["host.name"] == "web-01.prod.internal"


def test_resolution_service_auto_merge_review_queue_and_manual_split() -> None:
    tid = uuid4()
    cur = InMemoryResolutionCursor()
    svc = EntityResolutionService()

    # 1. Seed initial agent entity
    agent_ent = _entity(
        tid,
        "agent",
        "agent:web-01",
        "web-01.prod.internal",
        {"host.name": "web-01.prod.internal", "net.host.ip": "10.20.1.10", "os.type": "linux"},
    )
    r1 = svc.resolve_entity(cur, tid, agent_ent)
    assert r1.action == "created"
    canonical_id = r1.canonical_entity_id

    # 2. ServiceNow CI with matching FQDN (0.90 >= 0.85) -> auto-merge + precedence wins
    sn_ent = _entity(
        tid,
        "servicenow",
        "servicenow:sn-1",
        "web-01.prod.internal",
        {
            "host.name": "web-01.prod.internal",
            "cmdb_sys_id": "sn-1",
            "owner_group": "Platform",
            "os.type": "RedHat Enterprise Linux",
        },
        entity_type="cmdb_ci",
    )
    r2 = svc.resolve_entity(cur, tid, sn_ent)
    assert r2.action == "auto_merged"
    assert r2.canonical_entity_id == canonical_id
    assert r2.confidence == pytest.approx(0.90)
    assert cur.entities[canonical_id]["attributes"]["os.type"] == "RedHat Enterprise Linux"
    assert cur.entities[canonical_id]["attributes"]["owner_group"] == "Platform"
    assert len(cur.source_records) == 2

    # 3. ManageEngine device with short hostname only (0.65 in [0.60, 0.85)) -> review queue
    me_ent = _entity(
        tid,
        "manageengine",
        "manageengine:me-99",
        "web-01",
        {"short_hostname": "web-01", "net.host.ip": "10.88.1.5", "vendor": "Cisco"},
    )
    r3 = svc.resolve_entity(cur, tid, me_ent)
    assert r3.action == "queued_for_review"
    assert r3.confidence == pytest.approx(0.65)
    pending = svc.list_candidates(cur, tid, status="pending")
    assert len(pending) == 1
    assert pending[0]["target_entity_id"] == canonical_id

    # 4. Manual merge of the queued candidate
    merge_res = svc.manual_merge(
        cur, tid, canonical_id, r3.canonical_entity_id, reviewed_by="admin@acme.test"
    )
    assert merge_res["status"] == "active"
    assert svc.list_candidates(cur, tid, status="pending") == []
    assert cur.entities[canonical_id]["attributes"]["vendor"] == "Cisco"

    # 5. Manual split restores unmerged ManageEngine entity & removes its attributes from canonical
    split_res = svc.manual_split(cur, tid, merge_res["link_id"], reviewed_by="admin@acme.test")
    assert split_res["status"] == "split"
    restored_id = split_res["restored_entity_id"]
    assert restored_id != canonical_id
    assert cur.entities[restored_id]["attributes"]["vendor"] == "Cisco"
    assert "vendor" not in cur.entities[canonical_id]["attributes"]
