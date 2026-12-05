"""Weighted identity signal matching for cross-source entity resolution."""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any, Literal

from connectors.canonical.models import (
    CanonicalEntity,
    normalize_fqdn,
    normalize_ip,
    normalize_short_hostname,
)

AUTO_MERGE_THRESHOLD = 0.85
REVIEW_QUEUE_MIN = 0.60


@dataclass(frozen=True, slots=True)
class MatchScore:
    """Result of comparing two entities across identity signals."""

    confidence: float
    signals: list[str]
    decision: Literal["auto_merge", "review", "separate"]


def _extract_attributes(entity_or_record: CanonicalEntity | Mapping[str, Any]) -> Mapping[str, Any]:
    if isinstance(entity_or_record, CanonicalEntity):
        return entity_or_record.attributes
    attrs = entity_or_record.get("attributes")
    if isinstance(attrs, Mapping):
        return attrs
    return {}


def _extract_name(entity_or_record: CanonicalEntity | Mapping[str, Any]) -> str | None:
    if isinstance(entity_or_record, CanonicalEntity):
        return entity_or_record.name
    raw = entity_or_record.get("name")
    return raw if isinstance(raw, str) else None


def _normalize_serial(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    cleaned = value.strip().lower()
    return cleaned or None


def _normalize_cloud_id(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    cleaned = value.strip().lower()
    return cleaned or None


def _extract_ips(attrs: Mapping[str, Any]) -> set[str]:
    ips: set[str] = set()
    for key in ("net.host.ip", "ip_address", "ip"):
        val = attrs.get(key)
        if isinstance(val, str):
            norm = normalize_ip(val)
            if norm:
                ips.add(norm)
    raw_list = attrs.get("ip_addresses")
    if isinstance(raw_list, list):
        for item in raw_list:
            if isinstance(item, str):
                norm = normalize_ip(item)
                if norm:
                    ips.add(norm)
    return ips


def _extract_fqdn(attrs: Mapping[str, Any], name: str | None) -> str | None:
    for candidate in (attrs.get("fqdn"), attrs.get("host.name"), name):
        if isinstance(candidate, str):
            norm = normalize_fqdn(candidate)
            if norm and "." in norm:
                return norm
    return None


def _extract_short_hostname(attrs: Mapping[str, Any], name: str | None) -> str | None:
    for candidate in (
        attrs.get("short_hostname"),
        attrs.get("host.name"),
        attrs.get("fqdn"),
        name,
    ):
        if isinstance(candidate, str):
            norm = normalize_short_hostname(candidate)
            if norm:
                return norm
    return None


def score_entity_match(
    left: CanonicalEntity | Mapping[str, Any],
    right: CanonicalEntity | Mapping[str, Any],
) -> MatchScore:
    """Score two entities using D-03 weighted identity signals.

    Weights:
    - serial or cloud_id match: 1.0
    - normalized fqdn match: 0.90
    - ip + short_hostname match: 0.85
    - short_hostname only match: 0.65
    - ip only match (without hostname): 0.55 (< 0.60)
    """
    left_attrs = _extract_attributes(left)
    right_attrs = _extract_attributes(right)
    left_name = _extract_name(left)
    right_name = _extract_name(right)

    signals: list[str] = []
    score = 0.0

    left_serial = _normalize_serial(
        left_attrs.get("serial_number") or left_attrs.get("host.serial")
    )
    right_serial = _normalize_serial(
        right_attrs.get("serial_number") or right_attrs.get("host.serial")
    )
    if left_serial and right_serial and left_serial == right_serial:
        signals.append("serial")
        score = max(score, 1.0)

    left_cloud = _normalize_cloud_id(
        left_attrs.get("cloud.instance.id") or left_attrs.get("cloud_id")
    )
    right_cloud = _normalize_cloud_id(
        right_attrs.get("cloud.instance.id") or right_attrs.get("cloud_id")
    )
    if left_cloud and right_cloud and left_cloud == right_cloud:
        signals.append("cloud_id")
        score = max(score, 1.0)

    left_fqdn = _extract_fqdn(left_attrs, left_name)
    right_fqdn = _extract_fqdn(right_attrs, right_name)
    if left_fqdn and right_fqdn and left_fqdn == right_fqdn:
        signals.append("fqdn")
        score = max(score, 0.90)

    left_ips = _extract_ips(left_attrs)
    right_ips = _extract_ips(right_attrs)
    ip_matched = bool(left_ips and right_ips and (left_ips & right_ips))

    left_short = _extract_short_hostname(left_attrs, left_name)
    right_short = _extract_short_hostname(right_attrs, right_name)
    short_matched = bool(left_short and right_short and left_short == right_short)

    if ip_matched and short_matched:
        signals.append("ip+short_hostname")
        score = max(score, 0.85)
    elif short_matched:
        signals.append("short_hostname")
        score = max(score, 0.65)
    elif ip_matched:
        signals.append("ip")
        score = max(score, 0.55)

    if score >= AUTO_MERGE_THRESHOLD:
        decision: Literal["auto_merge", "review", "separate"] = "auto_merge"
    elif score >= REVIEW_QUEUE_MIN:
        decision = "review"
    else:
        decision = "separate"

    return MatchScore(confidence=score, signals=signals, decision=decision)
