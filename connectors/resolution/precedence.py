"""Configurable source-of-truth precedence attribute merging."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from typing import Any

DEFAULT_SOURCE_PRECEDENCE: tuple[str, ...] = (
    "servicenow",
    "dynatrace",
    "manageengine",
    "agent",
)


def _rank_source(source: str, precedence: Sequence[str]) -> tuple[int, str]:
    normalized = source.strip().lower()
    for idx, candidate in enumerate(precedence):
        if candidate.strip().lower() == normalized:
            return (idx, normalized)
    return (len(precedence), normalized)


def merge_attributes(
    records: Sequence[tuple[str, Mapping[str, Any]] | Mapping[str, Any]],
    *,
    precedence: Sequence[str] = DEFAULT_SOURCE_PRECEDENCE,
    field_precedence: Mapping[str, Sequence[str]] | None = None,
) -> dict[str, Any]:
    """Merge entity attributes across source systems using configurable per-field precedence.

    Higher-precedence sources (earlier in ``precedence``) win for each attribute key,
    ignoring ``None`` and empty-string values.
    """
    normalized_records: list[tuple[str, Mapping[str, Any]]] = []
    for rec in records:
        if isinstance(rec, Mapping):
            src = str(rec.get("source_system") or "unknown")
            attrs = rec.get("attributes")
            if isinstance(attrs, Mapping):
                normalized_records.append((src, attrs))
        else:
            src, attrs = rec
            normalized_records.append((str(src), attrs))

    all_keys: list[str] = []
    seen_keys: set[str] = set()
    for _, attrs in normalized_records:
        for key in attrs:
            if key not in seen_keys:
                seen_keys.add(key)
                all_keys.append(key)

    merged: dict[str, Any] = {}
    for key in all_keys:
        order = (
            field_precedence[key]
            if field_precedence is not None and key in field_precedence
            else precedence
        )
        ranked = sorted(
            normalized_records,
            key=lambda item: _rank_source(item[0], order),
        )
        for _, attrs in ranked:
            if key not in attrs:
                continue
            val = attrs[key]
            if val is None or val == "":
                continue
            merged[key] = val
            break

    return merged
