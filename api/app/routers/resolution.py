"""Tenant-scoped entity resolution review queue, manual merge, and split endpoints."""

from __future__ import annotations

import asyncio
import json
from datetime import datetime
from typing import Any, Protocol
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, model_validator

from app.audit import AuditLogger, get_audit_logger
from app.auth import AuthContext
from app.config import Settings, get_settings
from app.rbac import require_role

router = APIRouter(prefix="/api/v1", tags=["resolution"])


class ManualMergeRequest(BaseModel):
    canonical_entity_id: UUID | None = None
    merged_entity_id: UUID | None = None
    source_entity_id: UUID | None = None
    target_entity_id: UUID | None = None
    candidate_id: UUID | None = None
    source_system: str | None = None

    @model_validator(mode="after")
    def _normalize_entity_ids(self) -> ManualMergeRequest:
        if self.canonical_entity_id is None and self.target_entity_id is not None:
            self.canonical_entity_id = self.target_entity_id
        if self.merged_entity_id is None and self.source_entity_id is not None:
            self.merged_entity_id = self.source_entity_id
        if self.canonical_entity_id is None or self.merged_entity_id is None:
            raise ValueError(
                "Provide either (canonical_entity_id, merged_entity_id) "
                "or (source_entity_id, target_entity_id)"
            )
        return self


class ResolutionStore(Protocol):
    async def list_candidates_and_links(
        self, tenant_id: UUID, *, candidate_status: str = "pending"
    ) -> dict[str, Any]: ...

    async def manual_merge(
        self,
        tenant_id: UUID,
        canonical_entity_id: UUID,
        merged_entity_id: UUID,
        *,
        reviewed_by: str,
        source_system: str | None = None,
    ) -> dict[str, Any]: ...

    async def manual_split(
        self,
        tenant_id: UUID,
        link_id: UUID,
        *,
        reviewed_by: str,
    ) -> dict[str, Any]: ...


class PostgresResolutionStore:
    """Postgres RLS-enforced store for entity resolution review, merge, and split."""

    def __init__(self, dsn: str) -> None:
        self._dsn = dsn

    def _list_sync(self, tenant_id: UUID, candidate_status: str) -> dict[str, Any]:
        with psycopg.Connection.connect(self._dsn) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT set_config('app.tenant_id', %s, true)",
                    (str(tenant_id),),
                )
                cur.execute(
                    """
                    SELECT c.id, c.source_entity_id, c.target_entity_id, c.confidence,
                           c.match_signals, c.status, c.reviewed_by, c.created_at,
                           COALESCE(es.name, ''), COALESCE(es.attributes, '{}'::jsonb),
                           COALESCE(et.name, ''), COALESCE(et.attributes, '{}'::jsonb)
                    FROM entity_resolution_candidates c
                    LEFT JOIN entities es
                      ON es.tenant_id = c.tenant_id AND es.id = c.source_entity_id
                    LEFT JOIN entities et
                      ON et.tenant_id = c.tenant_id AND et.id = c.target_entity_id
                    WHERE c.tenant_id = %s AND c.status = %s
                    ORDER BY c.confidence DESC
                    LIMIT 200
                    """,
                    (str(tenant_id), candidate_status),
                )
                cand_rows = cur.fetchall()

                cur.execute(
                    """
                    SELECT id, canonical_entity_id, merged_entity_id, source_system,
                           confidence, match_signals, status, resolved_by, created_at
                    FROM entity_merge_links
                    WHERE tenant_id = %s AND status = 'active'
                    ORDER BY created_at DESC
                    LIMIT 200
                    """,
                    (str(tenant_id),),
                )
                link_rows = cur.fetchall()

        candidates = [
            {
                "id": str(r[0]),
                "source_entity_id": str(r[1]),
                "target_entity_id": str(r[2]),
                "confidence": float(r[3]),
                "match_signals": r[4] if isinstance(r[4], list) else json.loads(r[4] or "[]"),
                "status": str(r[5]),
                "reviewed_by": r[6],
                "created_at": r[7].isoformat() if isinstance(r[7], datetime) else str(r[7]),
                "source_name": str(r[8]),
                "source_attributes": r[9] if isinstance(r[9], dict) else json.loads(r[9] or "{}"),
                "target_name": str(r[10]),
                "target_attributes": (
                    r[11] if isinstance(r[11], dict) else json.loads(r[11] or "{}")
                ),
            }
            for r in cand_rows
        ]
        active_links = [
            {
                "id": str(r[0]),
                "canonical_entity_id": str(r[1]),
                "merged_entity_id": str(r[2]),
                "source_system": str(r[3]),
                "confidence": float(r[4]),
                "match_signals": r[5] if isinstance(r[5], list) else json.loads(r[5] or "[]"),
                "status": str(r[6]),
                "resolved_by": str(r[7]),
                "created_at": r[8].isoformat() if isinstance(r[8], datetime) else str(r[8]),
            }
            for r in link_rows
        ]
        return {
            "tenant_id": str(tenant_id),
            "candidates": candidates,
            "active_links": active_links,
            "merge_links": active_links,
        }

    def _merge_sync(
        self,
        tenant_id: UUID,
        canonical_entity_id: UUID,
        merged_entity_id: UUID,
        reviewed_by: str,
        source_system: str | None,
    ) -> dict[str, Any]:
        from connectors.resolution.service import EntityResolutionService

        svc = EntityResolutionService()
        with psycopg.Connection.connect(self._dsn) as conn:
            with conn.transaction():
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT set_config('app.tenant_id', %s, true)",
                        (str(tenant_id),),
                    )
                    return svc.manual_merge(
                        cur,
                        tenant_id,
                        str(canonical_entity_id),
                        str(merged_entity_id),
                        reviewed_by=reviewed_by,
                        source_system=source_system,
                    )

    def _split_sync(
        self,
        tenant_id: UUID,
        link_id: UUID,
        reviewed_by: str,
    ) -> dict[str, Any]:
        from connectors.resolution.service import EntityResolutionService

        svc = EntityResolutionService()
        with psycopg.Connection.connect(self._dsn) as conn:
            with conn.transaction():
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT set_config('app.tenant_id', %s, true)",
                        (str(tenant_id),),
                    )
                    return svc.manual_split(
                        cur,
                        tenant_id,
                        str(link_id),
                        reviewed_by=reviewed_by,
                    )

    async def list_candidates_and_links(
        self, tenant_id: UUID, *, candidate_status: str = "pending"
    ) -> dict[str, Any]:
        return await asyncio.to_thread(self._list_sync, tenant_id, candidate_status)

    async def manual_merge(
        self,
        tenant_id: UUID,
        canonical_entity_id: UUID,
        merged_entity_id: UUID,
        *,
        reviewed_by: str,
        source_system: str | None = None,
    ) -> dict[str, Any]:
        return await asyncio.to_thread(
            self._merge_sync,
            tenant_id,
            canonical_entity_id,
            merged_entity_id,
            reviewed_by,
            source_system,
        )

    def _mark_candidate_merged_sync(
        self, tenant_id: UUID, candidate_id: UUID, reviewed_by: str
    ) -> None:
        with psycopg.Connection.connect(self._dsn) as conn:
            with conn.transaction():
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT set_config('app.tenant_id', %s, true)",
                        (str(tenant_id),),
                    )
                    cur.execute(
                        """
                        UPDATE entity_resolution_candidates
                        SET status = 'merged', reviewed_by = %s, updated_at = now()
                        WHERE tenant_id = %s AND id = %s
                        """,
                        (reviewed_by, str(tenant_id), str(candidate_id)),
                    )

    def _reject_candidate_sync(
        self, tenant_id: UUID, candidate_id: UUID, reviewed_by: str
    ) -> dict[str, Any]:
        with psycopg.Connection.connect(self._dsn) as conn:
            with conn.transaction():
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT set_config('app.tenant_id', %s, true)",
                        (str(tenant_id),),
                    )
                    cur.execute(
                        """
                        UPDATE entity_resolution_candidates
                        SET status = 'rejected', reviewed_by = %s, updated_at = now()
                        WHERE tenant_id = %s AND id = %s
                        RETURNING id, source_entity_id, target_entity_id, status, reviewed_by
                        """,
                        (reviewed_by, str(tenant_id), str(candidate_id)),
                    )
                    row = cur.fetchone()
                    if row is None:
                        raise KeyError(f"Resolution candidate {candidate_id} not found")
                    return {
                        "candidate_id": str(row[0]),
                        "source_entity_id": str(row[1]),
                        "target_entity_id": str(row[2]),
                        "status": str(row[3]),
                        "reviewed_by": row[4],
                    }

    def _undo_candidate_sync(
        self, tenant_id: UUID, candidate_id: UUID, reviewed_by: str
    ) -> dict[str, Any]:
        from connectors.resolution.service import EntityResolutionService

        svc = EntityResolutionService()
        with psycopg.Connection.connect(self._dsn) as conn:
            with conn.transaction():
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT set_config('app.tenant_id', %s, true)",
                        (str(tenant_id),),
                    )
                    cur.execute(
                        """
                        SELECT id, source_entity_id, target_entity_id, status
                        FROM entity_resolution_candidates
                        WHERE tenant_id = %s AND id = %s
                        """,
                        (str(tenant_id), str(candidate_id)),
                    )
                    cand = cur.fetchone()
                    if cand is None:
                        raise KeyError(f"Resolution candidate {candidate_id} not found")
                    src_id = str(cand[1])
                    tgt_id = str(cand[2])
                    prev_status = str(cand[3])

                    split_links: list[str] = []
                    if prev_status == "merged":
                        cur.execute(
                            """
                            SELECT id
                            FROM entity_merge_links
                            WHERE tenant_id = %s AND status = 'active'
                              AND (
                                (canonical_entity_id = %s AND merged_entity_id = %s) OR
                                (canonical_entity_id = %s AND merged_entity_id = %s)
                              )
                            """,
                            (str(tenant_id), tgt_id, src_id, src_id, tgt_id),
                        )
                        for link_row in cur.fetchall():
                            link_id = str(link_row[0])
                            svc.manual_split(cur, tenant_id, link_id, reviewed_by=reviewed_by)
                            split_links.append(link_id)

                    cur.execute(
                        """
                        UPDATE entity_resolution_candidates
                        SET status = 'pending', reviewed_by = NULL, updated_at = now()
                        WHERE tenant_id = %s AND id = %s
                        """,
                        (str(tenant_id), str(candidate_id)),
                    )
                    return {
                        "candidate_id": str(candidate_id),
                        "previous_status": prev_status,
                        "status": "pending",
                        "split_links": split_links,
                    }

    async def manual_split(
        self,
        tenant_id: UUID,
        link_id: UUID,
        *,
        reviewed_by: str,
    ) -> dict[str, Any]:
        return await asyncio.to_thread(self._split_sync, tenant_id, link_id, reviewed_by)

    async def mark_candidate_merged(
        self, tenant_id: UUID, candidate_id: UUID, *, reviewed_by: str
    ) -> None:
        await asyncio.to_thread(
            self._mark_candidate_merged_sync, tenant_id, candidate_id, reviewed_by
        )

    async def reject_candidate(
        self, tenant_id: UUID, candidate_id: UUID, *, reviewed_by: str
    ) -> dict[str, Any]:
        return await asyncio.to_thread(
            self._reject_candidate_sync, tenant_id, candidate_id, reviewed_by
        )

    async def undo_candidate(
        self, tenant_id: UUID, candidate_id: UUID, *, reviewed_by: str
    ) -> dict[str, Any]:
        return await asyncio.to_thread(
            self._undo_candidate_sync, tenant_id, candidate_id, reviewed_by
        )


def get_resolution_store(settings: Settings = Depends(get_settings)) -> ResolutionStore:  # noqa: B008
    return PostgresResolutionStore(settings.pg_app_dsn)


_ANY_ROLE = require_role("viewer", "operator", "admin", "auditor")


@router.get("/resolution/candidates")
async def list_resolution_candidates(
    candidate_status: str = Query(default="pending", pattern="^(pending|merged|rejected)$"),
    auth: AuthContext = Depends(_ANY_ROLE),  # noqa: B008
    store: ResolutionStore = Depends(get_resolution_store),  # noqa: B008
) -> dict[str, Any]:
    result = await store.list_candidates_and_links(
        auth.tenant_id, candidate_status=candidate_status
    )
    if "merge_links" not in result:
        result["merge_links"] = result.get("active_links", [])
    return result


@router.post("/resolution/merge")
async def merge_entities(
    body: ManualMergeRequest,
    auth: AuthContext = Depends(require_role("operator", "admin")),  # noqa: B008
    store: ResolutionStore = Depends(get_resolution_store),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> dict[str, Any]:
    assert body.canonical_entity_id is not None and body.merged_entity_id is not None
    if body.canonical_entity_id == body.merged_entity_id:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="canonical_entity_id and merged_entity_id must be distinct",
        )
    reviewer = str(auth.actor_id) if auth.actor_id else auth.auth_method
    result = await store.manual_merge(
        auth.tenant_id,
        body.canonical_entity_id,
        body.merged_entity_id,
        reviewed_by=reviewer,
        source_system=body.source_system,
    )
    if body.candidate_id is not None and hasattr(store, "mark_candidate_merged"):
        await store.mark_candidate_merged(
            auth.tenant_id, body.candidate_id, reviewed_by=reviewer
        )
    await audit.log(
        auth.tenant_id,
        auth.actor_id,
        "resolution.merge",
        "entity",
        str(body.canonical_entity_id),
        {
            "merged_entity_id": str(body.merged_entity_id),
            "candidate_id": str(body.candidate_id) if body.candidate_id else None,
            "link_id": result.get("link_id"),
        },
    )
    return result


@router.post("/resolution/{link_id}/split")
async def split_entity_link(
    link_id: UUID,
    auth: AuthContext = Depends(require_role("operator", "admin")),  # noqa: B008
    store: ResolutionStore = Depends(get_resolution_store),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> dict[str, Any]:
    reviewer = str(auth.actor_id) if auth.actor_id else auth.auth_method
    try:
        result = await store.manual_split(
            auth.tenant_id,
            link_id,
            reviewed_by=reviewer,
        )
    except KeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    await audit.log(
        auth.tenant_id,
        auth.actor_id,
        "resolution.split",
        "entity_merge_link",
        str(link_id),
        {"restored_entity_id": result.get("restored_entity_id")},
    )
    return result


@router.post("/resolution/candidates/{candidate_id}/reject")
async def reject_resolution_candidate(
    candidate_id: UUID,
    auth: AuthContext = Depends(require_role("operator", "admin")),  # noqa: B008
    store: ResolutionStore = Depends(get_resolution_store),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> dict[str, Any]:
    reviewer = str(auth.actor_id) if auth.actor_id else auth.auth_method
    if not hasattr(store, "reject_candidate"):
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="Resolution store does not support candidate rejection",
        )
    try:
        result = await store.reject_candidate(
            auth.tenant_id, candidate_id, reviewed_by=reviewer
        )
    except KeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    await audit.log(
        auth.tenant_id,
        auth.actor_id,
        "resolution.candidate.reject",
        "entity_resolution_candidate",
        str(candidate_id),
        {
            "source_entity_id": result.get("source_entity_id"),
            "target_entity_id": result.get("target_entity_id"),
        },
    )
    return result


@router.post("/resolution/candidates/{candidate_id}/undo")
async def undo_resolution_candidate(
    candidate_id: UUID,
    auth: AuthContext = Depends(require_role("operator", "admin")),  # noqa: B008
    store: ResolutionStore = Depends(get_resolution_store),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> dict[str, Any]:
    reviewer = str(auth.actor_id) if auth.actor_id else auth.auth_method
    if not hasattr(store, "undo_candidate"):
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="Resolution store does not support candidate undo",
        )
    try:
        result = await store.undo_candidate(
            auth.tenant_id, candidate_id, reviewed_by=reviewer
        )
    except KeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    await audit.log(
        auth.tenant_id,
        auth.actor_id,
        "resolution.candidate.undo",
        "entity_resolution_candidate",
        str(candidate_id),
        {
            "previous_status": result.get("previous_status"),
            "split_links": result.get("split_links", []),
        },
    )
    return result
