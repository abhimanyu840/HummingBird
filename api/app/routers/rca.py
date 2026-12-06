"""Tenant-scoped deterministic + LLM RCA endpoints."""

from __future__ import annotations

import asyncio
import json
from datetime import UTC, datetime
from typing import Any, Protocol
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, HTTPException, status

from app.audit import AuditLogger, get_audit_logger
from app.auth import AuthContext
from app.config import Settings, get_settings
from app.rbac import require_permission

router = APIRouter(prefix="/api/v1", tags=["rca"])


class RcaStore(Protocol):
    async def run_and_persist_rca(
        self, tenant_id: UUID, incident_id: UUID, settings: Settings
    ) -> dict[str, Any]: ...

    async def get_latest_rca(
        self, tenant_id: UUID, incident_id: UUID
    ) -> dict[str, Any] | None: ...


def _build_llm_provider(settings: Settings) -> Any:
    from ai.llm.provider import (
        DeterministicTemplateProvider,
        OllamaProvider,
        VLLMProvider,
    )

    provider_name = (settings.ai_provider or "disabled").strip().lower()
    if provider_name == "vllm" and settings.ai_base_url:
        return VLLMProvider(
            base_url=settings.ai_base_url,
            model=settings.ai_model or "default",
            allow_private=settings.allow_private_sso_urls,
        )
    if provider_name == "ollama" and settings.ai_base_url:
        return OllamaProvider(
            base_url=settings.ai_base_url,
            model=settings.ai_model or "llama3.1:8b",
            allow_private=settings.allow_private_sso_urls,
        )
    return DeterministicTemplateProvider()


class PostgresRcaStore:
    """Postgres + ClickHouse RLS-enforced store for RCA execution and lookup."""

    def __init__(self, dsn: str) -> None:
        self._dsn = dsn

    def _run_rca_sync(
        self, tenant_id: UUID, incident_id: UUID, settings: Settings
    ) -> Any:
        import clickhouse_connect
        from ai.rca.engine import DeterministicRcaEngine, PostgresClickHouseRcaFetcher

        ch_client: Any = None
        try:
            ch_client = clickhouse_connect.get_client(
                host=settings.ch_host,
                port=settings.ch_port,
                username=settings.ch_user,
                password=settings.ch_password,
                database=settings.ch_db,
            )
        except Exception:
            ch_client = None

        with psycopg.Connection.connect(self._dsn) as conn:
            with conn.transaction():
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT set_config('app.tenant_id', %s, true)",
                        (str(tenant_id),),
                    )
                fetcher = PostgresClickHouseRcaFetcher(conn, ch_client=ch_client)
                engine = DeterministicRcaEngine(fetcher)
                return engine.analyze_incident(
                    str(tenant_id),
                    str(incident_id),
                    persist=True,
                )

    def _update_explanation_sync(
        self,
        tenant_id: UUID,
        incident_id: UUID,
        summary: str,
        provider: str,
        cited_evidence_ids: list[str],
        evidence_items: list[dict[str, Any]],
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
                        UPDATE rca_results
                        SET llm_summary = %s,
                            llm_provider = %s,
                            cited_evidence_ids = %s::jsonb,
                            evidence_items = %s::jsonb
                        WHERE id = (
                            SELECT id FROM rca_results
                            WHERE tenant_id = %s AND incident_id = %s
                            ORDER BY created_at DESC
                            LIMIT 1
                        )
                        """,
                        (
                            summary,
                            provider,
                            json.dumps(cited_evidence_ids),
                            json.dumps(evidence_items),
                            str(tenant_id),
                            str(incident_id),
                        ),
                    )

    def _get_latest_sync(
        self, tenant_id: UUID, incident_id: UUID
    ) -> dict[str, Any] | None:
        with psycopg.Connection.connect(self._dsn) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT set_config('app.tenant_id', %s, true)",
                    (str(tenant_id),),
                )
                cur.execute(
                    """
                    SELECT id, incident_id, root_cause_entity_id, candidates,
                           evidence_ids, llm_summary, llm_provider,
                           cited_evidence_ids, evidence_items, created_at
                    FROM rca_results
                    WHERE tenant_id = %s AND incident_id = %s
                    ORDER BY created_at DESC
                    LIMIT 1
                    """,
                    (str(tenant_id), str(incident_id)),
                )
                row = cur.fetchone()
                if row is None:
                    return None
                return {
                    "id": str(row[0]),
                    "incident_id": str(row[1]),
                    "root_cause_entity_id": str(row[2]) if row[2] is not None else None,
                    "candidates": (
                        row[3] if isinstance(row[3], list) else json.loads(row[3] or "[]")
                    ),
                    "evidence_ids": (
                        row[4] if isinstance(row[4], list) else json.loads(row[4] or "[]")
                    ),
                    "llm_summary": row[5],
                    "llm_provider": row[6],
                    "cited_evidence_ids": (
                        row[7] if isinstance(row[7], list) else json.loads(row[7] or "[]")
                    ),
                    "evidence_items": (
                        row[8] if isinstance(row[8], list) else json.loads(row[8] or "[]")
                    ),
                    "created_at": row[9].isoformat()
                    if isinstance(row[9], datetime)
                    else str(row[9]),
                }

    async def run_and_persist_rca(
        self, tenant_id: UUID, incident_id: UUID, settings: Settings
    ) -> dict[str, Any]:
        from ai.llm.explainer import RcaExplainer

        rca_result = await asyncio.to_thread(
            self._run_rca_sync, tenant_id, incident_id, settings
        )
        explainer = RcaExplainer(provider=_build_llm_provider(settings))
        explanation = await explainer.explain(rca_result)
        serialized_evidence = [
            item.model_dump(mode="json") for item in rca_result.evidence_items
        ]

        await asyncio.to_thread(
            self._update_explanation_sync,
            tenant_id,
            incident_id,
            explanation.summary,
            explanation.provider,
            explanation.cited_evidence_ids,
            serialized_evidence,
        )

        return {
            "tenant_id": str(tenant_id),
            "incident_id": str(incident_id),
            "root_cause_entity_id": rca_result.root_cause_entity_id,
            "candidates": [c.model_dump(mode="json") for c in rca_result.candidates],
            "evidence_ids": list(rca_result.evidence_ids),
            "evidence_items": serialized_evidence,
            "llm_summary": explanation.summary,
            "llm_provider": explanation.provider,
            "cited_evidence_ids": list(explanation.cited_evidence_ids),
            "created_at": datetime.now(UTC).isoformat(),
        }

    async def get_latest_rca(
        self, tenant_id: UUID, incident_id: UUID
    ) -> dict[str, Any] | None:
        return await asyncio.to_thread(self._get_latest_sync, tenant_id, incident_id)


def get_rca_store(settings: Settings = Depends(get_settings)) -> RcaStore:  # noqa: B008
    return PostgresRcaStore(settings.pg_app_dsn)


@router.post("/incidents/{incident_id}/rca")
async def run_incident_rca(
    incident_id: UUID,
    auth: AuthContext = Depends(require_permission("rca:run")),  # noqa: B008
    store: RcaStore = Depends(get_rca_store),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> dict[str, Any]:
    try:
        result = await store.run_and_persist_rca(auth.tenant_id, incident_id, settings)
    except (ValueError, psycopg.errors.ForeignKeyViolation) as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Incident {incident_id} not found",
        ) from exc
    await audit.log(
        auth.tenant_id,
        auth.actor_id,
        "rca.execute",
        "incident",
        str(incident_id),
        {
            "root_cause_entity_id": result.get("root_cause_entity_id"),
            "llm_provider": result.get("llm_provider"),
        },
    )
    return result


@router.get("/incidents/{incident_id}/rca")
async def get_incident_rca(
    incident_id: UUID,
    auth: AuthContext = Depends(require_permission("rca:read")),  # noqa: B008
    store: RcaStore = Depends(get_rca_store),  # noqa: B008
) -> dict[str, Any]:
    result = await store.get_latest_rca(auth.tenant_id, incident_id)
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No RCA result found for incident {incident_id}",
        )
    return result
