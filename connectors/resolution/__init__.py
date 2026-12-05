"""Confidence-scored entity resolution and source-of-truth precedence engine."""

from connectors.resolution.matcher import (
    AUTO_MERGE_THRESHOLD,
    REVIEW_QUEUE_MIN,
    MatchScore,
    score_entity_match,
)
from connectors.resolution.precedence import DEFAULT_SOURCE_PRECEDENCE, merge_attributes
from connectors.resolution.service import EntityResolutionService, ResolutionResult

__all__ = [
    "AUTO_MERGE_THRESHOLD",
    "DEFAULT_SOURCE_PRECEDENCE",
    "EntityResolutionService",
    "MatchScore",
    "REVIEW_QUEUE_MIN",
    "ResolutionResult",
    "merge_attributes",
    "score_entity_match",
]
