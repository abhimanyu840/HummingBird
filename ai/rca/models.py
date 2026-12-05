"""Pydantic v2 models for deterministic + classical ML root-cause analysis."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class EvidenceItem(BaseModel):
    """Single verifiable piece of evidence supporting an RCA candidate."""

    evidence_id: str
    kind: Literal["topology", "metric", "change", "alert"]
    entity_id: str
    summary: str
    score_contribution: float = 0.0
    metadata: dict[str, Any] = Field(default_factory=dict)


class RcaCandidate(BaseModel):
    """Ranked root-cause candidate with topology path and evidence references."""

    entity_id: str
    entity_name: str
    entity_type: str
    score: float
    topology_hop: int
    topology_path: list[str] = Field(min_length=1)
    z_score: float = 0.0
    ewma_score: float = 0.0
    change_correlated: bool = False
    evidence_ids: list[str] = Field(min_length=1)


class RcaResult(BaseModel):
    """Complete deterministic RCA output for an incident."""

    incident_id: str
    tenant_id: str
    root_cause_entity_id: str | None = None
    candidates: list[RcaCandidate] = Field(default_factory=list)
    evidence_items: list[EvidenceItem] = Field(default_factory=list)
    evidence_ids: list[str] = Field(default_factory=list)
