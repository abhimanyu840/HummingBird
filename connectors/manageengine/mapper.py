"""Pure mapping from ManageEngine OpManager REST payloads to canonical models."""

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

_NETWORK_TYPES = frozenset({"switch", "router", "firewall", "loadbalancer", "network_device"})

_ALARM_SEVERITY_MAP: dict[str, AlertSeverity] = {
    "critical": "critical",
    "trouble": "warning",
    "attention": "warning",
    "warning": "warning",
    "clear": "info",
    "info": "info",
}


def _parse_opmanager_time(value: Any) -> datetime:
    if isinstance(value, (int, float)):
        ts = float(value)
        if ts > 1e12:
            ts /= 1000.0
        return datetime.fromtimestamp(ts, tz=UTC)
    if isinstance(value, str) and value.strip():
        cleaned = value.strip()
        try:
            dt = datetime.fromisoformat(cleaned.replace("Z", "+00:00"))
            return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)
        except ValueError:
            pass
    return datetime.now(UTC)


def map_opmanager_device(tenant_id: UUID, record: Mapping[str, Any]) -> CanonicalEntity:
    """Map an OpManager device JSON record into a CanonicalEntity."""
    raw_name = str(record.get("name") or record.get("deviceName") or "").strip()
    if not raw_name:
        raise ValueError("OpManager device record missing 'name'")

    display_name = str(record.get("displayName") or raw_name).strip()
    raw_type = str(record.get("type") or "Server").strip().lower()
    entity_type = "network_device" if raw_type in _NETWORK_TYPES else "host"

    attributes: dict[str, Any] = {
        "opmanager_device_name": raw_name,
        "opmanager_type": raw_type,
    }

    fqdn = normalize_fqdn(raw_name)
    if fqdn:
        attributes["host.name"] = fqdn
        if "." in fqdn:
            attributes["fqdn"] = fqdn
    short = normalize_short_hostname(raw_name)
    if short:
        attributes["short_hostname"] = short

    ip_norm = normalize_ip(
        record.get("ipAddress") if isinstance(record.get("ipAddress"), str) else None
    )
    if ip_norm:
        attributes["net.host.ip"] = ip_norm

    sys_descr = record.get("sysDescr")
    if isinstance(sys_descr, str) and sys_descr.strip():
        attributes["sys_descr"] = sys_descr.strip()

    os_type = record.get("osType")
    if isinstance(os_type, str) and os_type.strip():
        attributes["os.type"] = os_type.strip().lower()

    return CanonicalEntity(
        tenant_id=tenant_id,
        source_system="manageengine",
        external_id=f"manageengine:{raw_name}",
        entity_type=entity_type,
        name=display_name,
        attributes=attributes,
    )


def map_opmanager_interface(
    tenant_id: UUID,
    record: Mapping[str, Any],
) -> tuple[CanonicalEntity, CanonicalRelationship | None]:
    """Map an OpManager interface record into a CanonicalEntity and optional link."""
    iface_name = str(record.get("name") or record.get("interfaceName") or "").strip()
    device_name = str(record.get("deviceName") or "").strip()
    if not iface_name or not device_name:
        raise ValueError("OpManager interface record missing 'name' or 'deviceName'")

    display_name = str(record.get("displayName") or iface_name).strip()
    attrs: dict[str, Any] = {
        "device_name": device_name,
        "interface_name": iface_name,
    }
    ip_norm = normalize_ip(
        record.get("ipAddress") if isinstance(record.get("ipAddress"), str) else None
    )
    if ip_norm:
        attrs["net.host.ip"] = ip_norm

    entity = CanonicalEntity(
        tenant_id=tenant_id,
        source_system="manageengine",
        external_id=f"manageengine:{device_name}:{iface_name}",
        entity_type="interface",
        name=display_name,
        attributes=attrs,
    )

    connected_to = str(record.get("connectedDeviceName") or "").strip()
    rel: CanonicalRelationship | None = None
    if connected_to and connected_to != device_name:
        rel = CanonicalRelationship(
            tenant_id=tenant_id,
            source_system="manageengine",
            source_external_id=f"manageengine:{device_name}",
            target_external_id=f"manageengine:{connected_to}",
            relationship_type="connects_to",
            confidence=0.95,
            attributes={"interface": iface_name},
        )
    else:
        rel = CanonicalRelationship(
            tenant_id=tenant_id,
            source_system="manageengine",
            source_external_id=entity.external_id,
            target_external_id=f"manageengine:{device_name}",
            relationship_type="belongs_to",
            confidence=1.0,
            attributes={"interface": iface_name},
        )

    return entity, rel


def map_opmanager_alarm(tenant_id: UUID, record: Mapping[str, Any]) -> CanonicalAlert:
    """Map an OpManager alarm record into a CanonicalAlert."""
    alarm_id = str(record.get("alarmId") or record.get("id") or "").strip()
    if not alarm_id:
        raise ValueError("OpManager alarm record missing 'alarmId'")

    raw_sev = str(record.get("severity") or "Warning").strip().lower()
    severity = _ALARM_SEVERITY_MAP.get(raw_sev, "warning")
    status = "resolved" if raw_sev == "clear" else "firing"
    device_name = str(record.get("deviceName") or "").strip()

    return CanonicalAlert(
        tenant_id=tenant_id,
        source_system="manageengine",
        external_id=f"manageengine:{alarm_id}",
        title=str(record.get("message") or alarm_id),
        severity=severity,
        status=status,
        entity_external_id=f"manageengine:{device_name}" if device_name else None,
        fired_at=_parse_opmanager_time(record.get("modTime")),
        attributes={"opmanager_alarm_id": alarm_id, "opmanager_severity": raw_sev},
    )
