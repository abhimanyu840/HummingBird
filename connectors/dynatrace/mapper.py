"""Pure mapping from Dynatrace Environment v2 / Smartscape payloads to canonical models."""

from __future__ import annotations

from collections.abc import Mapping
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from connectors.canonical.models import (
    AlertSeverity,
    CanonicalAlert,
    CanonicalEntity,
    CanonicalRelationship,
    normalize_fqdn,
    normalize_ip,
    normalize_short_hostname,
)

_ENTITY_TYPE_MAP: dict[str, str] = {
    "HOST": "host",
    "SERVICE": "service",
    "PROCESS_GROUP": "process",
    "PROCESS_GROUP_INSTANCE": "process",
}

_REL_TYPE_MAP: dict[str, str] = {
    "runsOn": "runs_on",
    "runsOnHost": "runs_on",
    "calls": "connects_to",
    "calledBy": "connects_to",
    "isInstanceOf": "depends_on",
    "isProcessOf": "runs_on",
    "isSiteOf": "contains",
}

_PROBLEM_SEVERITY_MAP: dict[str, AlertSeverity] = {
    "AVAILABILITY": "critical",
    "ERROR": "critical",
    "RESOURCE_CONTENTION": "critical",
    "PERFORMANCE": "warning",
    "CUSTOM_ALERT": "warning",
    "INFO": "info",
}


def _parse_dt_timestamp(value: Any) -> datetime:
    if isinstance(value, (int, float)):
        ts = float(value)
        if ts > 1e12:
            ts /= 1000.0
        return datetime.fromtimestamp(ts, tz=UTC)
    if isinstance(value, str) and value.strip():
        try:
            dt = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
            return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)
        except ValueError:
            pass
    return datetime.now(UTC)


def _extract_ip_list(props: Mapping[str, Any]) -> list[str]:
    ips: list[str] = []
    for key in ("ipAddress", "ipAddresses", "net.host.ip"):
        raw = props.get(key)
        if isinstance(raw, str):
            norm = normalize_ip(raw)
            if norm and norm not in ips:
                ips.append(norm)
        elif isinstance(raw, list):
            for item in raw:
                if isinstance(item, str):
                    norm = normalize_ip(item)
                    if norm and norm not in ips:
                        ips.append(norm)
    return ips


def map_dynatrace_entity(tenant_id: UUID, record: Mapping[str, Any]) -> CanonicalEntity:
    """Map a Dynatrace /api/v2/entities item into a CanonicalEntity."""
    entity_id = str(record.get("entityId") or "").strip()
    if not entity_id:
        raise ValueError("Dynatrace entity record missing 'entityId'")

    raw_type = str(record.get("type") or "HOST").strip().upper()
    canonical_type = _ENTITY_TYPE_MAP.get(raw_type, raw_type.lower())
    display_name = str(record.get("displayName") or entity_id).strip()
    props = record.get("properties")
    prop_map: Mapping[str, Any] = props if isinstance(props, Mapping) else {}

    attributes: dict[str, Any] = {
        "dt_entity_id": entity_id,
        "dt_entity_type": raw_type,
    }

    raw_host = prop_map.get("fqdn") or prop_map.get("hostName") or prop_map.get("detectedName")
    if canonical_type == "host" and not raw_host:
        raw_host = display_name
    if isinstance(raw_host, str):
        fqdn = normalize_fqdn(raw_host)
        if fqdn:
            attributes["host.name"] = fqdn
            if "." in fqdn:
                attributes["fqdn"] = fqdn
        short = normalize_short_hostname(raw_host)
        if short:
            attributes["short_hostname"] = short

    ips = _extract_ip_list(prop_map)
    if ips:
        attributes["net.host.ip"] = ips[0]
        attributes["ip_addresses"] = ips

    if canonical_type == "service":
        svc_name = prop_map.get("serviceName") or display_name
        if isinstance(svc_name, str) and svc_name.strip():
            attributes["service.name"] = svc_name.strip()

    os_type = prop_map.get("osType")
    if isinstance(os_type, str) and os_type.strip():
        attributes["os.type"] = os_type.strip().lower()

    cloud_type = prop_map.get("cloudType")
    if isinstance(cloud_type, str) and cloud_type.strip():
        attributes["cloud.provider"] = cloud_type.strip().lower()

    cloud_id = (
        prop_map.get("awsInstanceId")
        or prop_map.get("azureResourceId")
        or prop_map.get("gcpInstanceId")
        or prop_map.get("cloudInstanceId")
    )
    if isinstance(cloud_id, str) and cloud_id.strip():
        attributes["cloud.instance.id"] = cloud_id.strip()

    return CanonicalEntity(
        tenant_id=tenant_id,
        source_system="dynatrace",
        external_id=f"dynatrace:{entity_id}",
        entity_type=canonical_type,
        name=display_name,
        attributes=attributes,
        last_seen_at=_parse_dt_timestamp(record.get("lastSeenTms")),
    )


def map_dynatrace_relationships(
    tenant_id: UUID,
    record: Mapping[str, Any],
) -> list[CanonicalRelationship]:
    """Map Smartscape fromRelationships / toRelationships into CanonicalRelationship items."""
    entity_id = str(record.get("entityId") or "").strip()
    if not entity_id:
        return []

    relationships: list[CanonicalRelationship] = []
    seen: set[tuple[str, str, str]] = set()

    from_rels = record.get("fromRelationships")
    if isinstance(from_rels, Mapping):
        for rel_name, targets in from_rels.items():
            if not isinstance(targets, list):
                continue
            rel_type = _REL_TYPE_MAP.get(str(rel_name), str(rel_name).lower())
            for target in targets:
                if not isinstance(target, Mapping):
                    continue
                target_id = str(target.get("id") or "").strip()
                if not target_id or target_id == entity_id:
                    continue
                key = (f"dynatrace:{entity_id}", f"dynatrace:{target_id}", rel_type)
                if key not in seen:
                    seen.add(key)
                    relationships.append(
                        CanonicalRelationship(
                            tenant_id=tenant_id,
                            source_system="dynatrace",
                            source_external_id=key[0],
                            target_external_id=key[1],
                            relationship_type=rel_type,
                            confidence=1.0,
                            attributes={"dt_relationship": str(rel_name)},
                        )
                    )

    to_rels = record.get("toRelationships")
    if isinstance(to_rels, Mapping):
        for rel_name, sources in to_rels.items():
            if not isinstance(sources, list):
                continue
            rel_type = _REL_TYPE_MAP.get(str(rel_name), str(rel_name).lower())
            for src in sources:
                if not isinstance(src, Mapping):
                    continue
                src_id = str(src.get("id") or "").strip()
                if not src_id or src_id == entity_id:
                    continue
                key = (f"dynatrace:{src_id}", f"dynatrace:{entity_id}", rel_type)
                if key not in seen:
                    seen.add(key)
                    relationships.append(
                        CanonicalRelationship(
                            tenant_id=tenant_id,
                            source_system="dynatrace",
                            source_external_id=key[0],
                            target_external_id=key[1],
                            relationship_type=rel_type,
                            confidence=1.0,
                            attributes={"dt_relationship": str(rel_name)},
                        )
                    )

    return relationships


def map_dynatrace_problem(tenant_id: UUID, record: Mapping[str, Any]) -> CanonicalAlert:
    """Map a Dynatrace /api/v2/problems item into a CanonicalAlert."""
    problem_id = str(record.get("problemId") or record.get("displayId") or "").strip()
    if not problem_id:
        raise ValueError("Dynatrace problem record missing 'problemId'")

    raw_sev = str(record.get("severityLevel") or "PERFORMANCE").strip().upper()
    severity = _PROBLEM_SEVERITY_MAP.get(raw_sev, "warning")
    raw_status = str(record.get("status") or "OPEN").strip().upper()
    status = "resolved" if raw_status == "CLOSED" else "firing"

    entity_ext_id: str | None = None
    affected = record.get("affectedEntities")
    if isinstance(affected, list) and affected:
        first = affected[0]
        if isinstance(first, Mapping):
            ent_ref = first.get("entityId")
            if isinstance(ent_ref, Mapping) and ent_ref.get("id"):
                entity_ext_id = f"dynatrace:{ent_ref['id']}"

    return CanonicalAlert(
        tenant_id=tenant_id,
        source_system="dynatrace",
        external_id=f"dynatrace:{problem_id}",
        title=str(record.get("title") or problem_id),
        severity=severity,
        status=status,
        entity_external_id=entity_ext_id,
        fired_at=_parse_dt_timestamp(record.get("startTime")),
        attributes={"dt_problem_id": problem_id, "dt_severity": raw_sev},
    )
