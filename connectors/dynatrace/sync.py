"""Incremental Postgres RLS sync for Dynatrace Environment v2 / Smartscape."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from connectors.canonical.models import CanonicalAlert, CanonicalEntity, CanonicalRelationship
from connectors.dynatrace.client import DynatraceClient
from connectors.dynatrace.mapper import (
    map_dynatrace_entity,
    map_dynatrace_problem,
    map_dynatrace_relationships,
)
from connectors.resolution.service import EntityResolutionService


@dataclass(frozen=True, slots=True)
class DynatraceSyncResult:
    """Summary of a Dynatrace Environment v2 sync run."""

    entities_fetched: int
    entities_created: int
    entities_merged: int
    entities_queued: int
    relationships_upserted: int
    alerts_mapped: int
    new_watermark: str | None = None


def _format_watermark(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        dt = value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)
        return dt.isoformat()
    cleaned = str(value).strip()
    return cleaned or None


async def sync_dynatrace(
    conn: Any,
    tenant_id: UUID,
    client: DynatraceClient,
    *,
    connector_name: str = "dynatrace-default",
    resolution_service: EntityResolutionService | None = None,
) -> DynatraceSyncResult:
    """Sync entities, Smartscape relationships, and problems from Dynatrace under tenant RLS."""
    resolver = resolution_service or EntityResolutionService()

    with conn.cursor() as cur:
        cur.execute("SELECT set_config('app.tenant_id', %s, true)", (str(tenant_id),))
        cur.execute(
            "SELECT last_watermark FROM connector_watermarks "
            "WHERE tenant_id = %s AND connector_kind = %s AND connector_name = %s",
            (str(tenant_id), "dynatrace", connector_name),
        )
        wm_row = cur.fetchone()
        watermark = _format_watermark(wm_row[0]) if wm_row else None

    raw_entities = await client.fetch_entities()
    raw_problems = await client.fetch_problems(from_time=watermark)

    entities: list[CanonicalEntity] = []
    relationships: list[CanonicalRelationship] = []
    for rec in raw_entities:
        if not rec.get("entityId"):
            continue
        entities.append(map_dynatrace_entity(tenant_id, rec))
        relationships.extend(map_dynatrace_relationships(tenant_id, rec))

    alerts: list[CanonicalAlert] = [
        map_dynatrace_problem(tenant_id, prob)
        for prob in raw_problems
        if prob.get("problemId") or prob.get("displayId")
    ]

    ext_to_uuid: dict[str, str] = {}
    created = 0
    merged = 0
    queued = 0
    rels_upserted = 0
    new_watermark = datetime.now(UTC).isoformat()

    with conn.cursor() as cur:
        cur.execute("SELECT set_config('app.tenant_id', %s, true)", (str(tenant_id),))
        for entity in entities:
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
                "relationship_type, confidence, source) VALUES (%s, %s, %s, %s, %s, 'dynatrace') "
                "ON CONFLICT (tenant_id, source_entity_id, target_entity_id, relationship_type) "
                "DO UPDATE SET confidence = EXCLUDED.confidence, source = 'dynatrace'",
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
            (str(tenant_id), "dynatrace", connector_name, new_watermark, len(entities)),
        )

    conn.commit()
    return DynatraceSyncResult(
        entities_fetched=len(entities),
        entities_created=created,
        entities_merged=merged,
        entities_queued=queued,
        relationships_upserted=rels_upserted,
        alerts_mapped=len(alerts),
        new_watermark=new_watermark,
    )
