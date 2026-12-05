"""Postgres RLS sync for ManageEngine OpManager REST connector."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from connectors.canonical.models import CanonicalAlert, CanonicalEntity, CanonicalRelationship
from connectors.manageengine.client import OpManagerClient
from connectors.manageengine.mapper import (
    map_opmanager_alarm,
    map_opmanager_device,
    map_opmanager_interface,
)
from connectors.resolution.service import EntityResolutionService


@dataclass(frozen=True, slots=True)
class OpManagerSyncResult:
    """Summary of a ManageEngine OpManager sync run."""

    devices_fetched: int
    interfaces_fetched: int
    entities_created: int
    entities_merged: int
    entities_queued: int
    relationships_upserted: int
    alerts_mapped: int
    new_watermark: str | None = None


async def sync_manageengine(
    conn: Any,
    tenant_id: UUID,
    client: OpManagerClient,
    *,
    connector_name: str = "manageengine-default",
    resolution_service: EntityResolutionService | None = None,
) -> OpManagerSyncResult:
    """Sync devices, interfaces, and alarms from ManageEngine OpManager under tenant RLS."""
    resolver = resolution_service or EntityResolutionService()

    raw_devices = await client.fetch_devices()
    raw_interfaces = await client.fetch_interfaces()
    raw_alarms = await client.fetch_alarms()

    devices: list[CanonicalEntity] = [
        map_opmanager_device(tenant_id, rec)
        for rec in raw_devices
        if rec.get("name") or rec.get("deviceName")
    ]
    iface_entities: list[CanonicalEntity] = []
    relationships: list[CanonicalRelationship] = []
    for rec in raw_interfaces:
        if not (rec.get("name") or rec.get("interfaceName")) or not rec.get("deviceName"):
            continue
        iface_ent, rel = map_opmanager_interface(tenant_id, rec)
        iface_entities.append(iface_ent)
        if rel is not None:
            relationships.append(rel)

    alerts: list[CanonicalAlert] = [
        map_opmanager_alarm(tenant_id, rec)
        for rec in raw_alarms
        if rec.get("alarmId") or rec.get("id")
    ]

    ext_to_uuid: dict[str, str] = {}
    created = 0
    merged = 0
    queued = 0
    rels_upserted = 0
    new_watermark = datetime.now(UTC).isoformat()

    with conn.cursor() as cur:
        cur.execute("SELECT set_config('app.tenant_id', %s, true)", (str(tenant_id),))
        for entity in (*devices, *iface_entities):
            res = resolver.resolve_entity(cur, tenant_id, entity)
            ext_to_uuid[entity.external_id] = res.canonical_entity_id
            if res.action == "created":
                created += 1
            elif res.action == "auto_merged":
                merged += 1
            elif res.action == "queued_for_review":
                queued += 1

        for rel in relationships:
            src_uuid = ext_to_uuid.get(rel.source_external_id)
            dst_uuid = ext_to_uuid.get(rel.target_external_id)
            if not src_uuid or not dst_uuid or src_uuid == dst_uuid:
                continue
            cur.execute(
                "INSERT INTO entity_relationships (tenant_id, source_entity_id, target_entity_id, "
                "relationship_type, confidence, source) "
                "VALUES (%s, %s, %s, %s, %s, 'manageengine') "
                "ON CONFLICT (tenant_id, source_entity_id, target_entity_id, relationship_type) "
                "DO UPDATE SET confidence = EXCLUDED.confidence, source = 'manageengine'",
                (str(tenant_id), src_uuid, dst_uuid, rel.relationship_type, rel.confidence),
            )
            rels_upserted += 1

        cur.execute(
            "INSERT INTO connector_watermarks (tenant_id, connector_kind, connector_name, "
            "last_watermark, last_synced_at, records_synced, updated_at) "
            "VALUES (%s, %s, %s, %s, now(), %s, now()) "
            "ON CONFLICT (tenant_id, connector_kind, connector_name) DO UPDATE "
            "SET last_watermark = EXCLUDED.last_watermark, "
            "last_synced_at = now(), "
            "records_synced = EXCLUDED.records_synced, "
            "updated_at = now()",
            (str(tenant_id), "manageengine", connector_name, new_watermark, len(devices)),
        )

    conn.commit()
    return OpManagerSyncResult(
        devices_fetched=len(devices),
        interfaces_fetched=len(iface_entities),
        entities_created=created,
        entities_merged=merged,
        entities_queued=queued,
        relationships_upserted=rels_upserted,
        alerts_mapped=len(alerts),
        new_watermark=new_watermark,
    )
