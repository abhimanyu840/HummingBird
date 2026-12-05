"""Deterministic 5-minute sliding window and 2-hop topology alert correlation."""

from ai.correlation.engine import (
    AlertFiring,
    CorrelationResult,
    correlate_alert_firing,
    find_two_hop_neighborhood,
)

__all__ = [
    "AlertFiring",
    "CorrelationResult",
    "correlate_alert_firing",
    "find_two_hop_neighborhood",
]
