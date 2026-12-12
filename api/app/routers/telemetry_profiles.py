"""Control-plane CRUD and dry-run sandbox for universal telemetry mapping profiles & targets."""

from __future__ import annotations

import asyncio
import json
from typing import Any, Protocol
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator

from app.audit import AuditLogger, get_audit_logger
from app.auth import AuthContext
from app.config import Settings, get_settings
from app.rbac import require_permission
from app.ssrf import SSRFValidationError, validate_webhook_url
from app.telemetry_presets import (
    BUILTIN_PRESETS,
    LabelBudget,
    MappingProfileCreate,
    MappingRule,
    preview_mapping_rules,
)

router = APIRouter(prefix="/api/v1/telemetry", tags=["telemetry-profiles"])


class PollTargetCreate(BaseModel):
    site_id: str = Field(default="default", min_length=1, max_length=64)
    target_id: str = Field(min_length=1, max_length=128)
    profile_id: UUID
    base_url: str = Field(min_length=1, max_length=2048)
    endpoint_path: str = Field(default="/", min_length=1, max_length=1024)
    secret_ref: str = Field(default="", max_length=512)
    allow_private: bool = True
    interval_sec: int = Field(default=30, ge=5, le=86400)
    enabled: bool = True

    @field_validator("secret_ref")
    @classmethod
    def _check_secret_ref(cls, value: str) -> str:
        from app.routers.connections import validate_secret_ref

        return validate_secret_ref(value)


class JsonIngestEndpointCreate(BaseModel):
    slug: str = Field(min_length=1, max_length=128, pattern=r"^[a-z0-9][a-z0-9_-]*$")
    profile_id: UUID | None = None
    enabled: bool = True


class ProfileTestRequest(BaseModel):
    mapping_rules: list[MappingRule] = Field(min_length=1, max_length=128)
    label_budget: LabelBudget = Field(default_factory=LabelBudget)
    sample_payload: dict[str, Any] | list[Any]


class TelemetryProfileStore(Protocol):
    async def list_profiles(self, tenant_id: UUID) -> list[dict[str, Any]]: ...

    async def upsert_profile(
        self, tenant_id: UUID, body: MappingProfileCreate, *, is_builtin: bool = False
    ) -> dict[str, Any]: ...

    async def delete_profile(self, tenant_id: UUID, profile_id: UUID) -> bool: ...

    async def list_targets(self, tenant_id: UUID) -> list[dict[str, Any]]: ...

    async def upsert_target(
        self, tenant_id: UUID, body: PollTargetCreate
    ) -> dict[str, Any]: ...

    async def delete_target(self, tenant_id: UUID, target_id: UUID) -> bool: ...

    async def list_json_endpoints(self, tenant_id: UUID) -> list[dict[str, Any]]: ...

    async def upsert_json_endpoint(
        self, tenant_id: UUID, body: JsonIngestEndpointCreate
    ) -> dict[str, Any]: ...


class PostgresTelemetryProfileStore:
    def __init__(self, dsn: str) -> None:
        self._dsn = dsn

    def _connect_tenant(self, tenant_id: UUID) -> psycopg.Connection[Any]:
        conn = psycopg.connect(self._dsn)
        with conn.cursor() as cur:
            cur.execute("SELECT set_config('app.tenant_id', %s, true)", (str(tenant_id),))
        return conn

    def _list_profiles_sync(self, tenant_id: UUID) -> list[dict[str, Any]]:
        with self._connect_tenant(tenant_id) as conn, conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, name, vendor_family, description, auth_config, pagination_config,
                       mapping_rules, label_budget, version, is_builtin, created_at, updated_at
                FROM telemetry_mapping_profiles
                ORDER BY is_builtin DESC, name ASC
                """
            )
            return [
                {
                    "id": str(r[0]),
                    "name": r[1],
                    "vendor_family": r[2],
                    "description": r[3],
                    "auth_config": r[4],
                    "pagination_config": r[5],
                    "mapping_rules": r[6],
                    "label_budget": r[7],
                    "version": r[8],
                    "is_builtin": r[9],
                    "created_at": r[10].isoformat() if r[10] else None,
                    "updated_at": r[11].isoformat() if r[11] else None,
                }
                for r in cur.fetchall()
            ]

    def _upsert_profile_sync(
        self, tenant_id: UUID, body: MappingProfileCreate, is_builtin: bool
    ) -> dict[str, Any]:
        with self._connect_tenant(tenant_id) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO telemetry_mapping_profiles (
                        tenant_id, name, vendor_family, description,
                        auth_config, pagination_config, mapping_rules, label_budget, is_builtin
                    )
                    VALUES (%s, %s, %s, %s, %s::jsonb, %s::jsonb, %s::jsonb, %s::jsonb, %s)
                    ON CONFLICT (tenant_id, name) DO UPDATE SET
                        vendor_family = EXCLUDED.vendor_family,
                        description = EXCLUDED.description,
                        auth_config = EXCLUDED.auth_config,
                        pagination_config = EXCLUDED.pagination_config,
                        mapping_rules = EXCLUDED.mapping_rules,
                        label_budget = EXCLUDED.label_budget,
                        version = telemetry_mapping_profiles.version + 1,
                        updated_at = now()
                    RETURNING id, name, vendor_family, description, version, is_builtin
                    """,
                    (
                        str(tenant_id),
                        body.name,
                        body.vendor_family,
                        body.description,
                        body.auth_config.model_dump_json(),
                        body.pagination_config.model_dump_json(),
                        json.dumps([r.model_dump() for r in body.mapping_rules]),
                        body.label_budget.model_dump_json(),
                        is_builtin,
                    ),
                )
                r = cur.fetchone()
            conn.commit()
        assert r is not None
        return {
            "id": str(r[0]),
            "name": r[1],
            "vendor_family": r[2],
            "description": r[3],
            "version": r[4],
            "is_builtin": r[5],
        }

    def _delete_profile_sync(self, tenant_id: UUID, profile_id: UUID) -> bool:
        with self._connect_tenant(tenant_id) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "DELETE FROM telemetry_mapping_profiles WHERE id = %s",
                    (str(profile_id),),
                )
                deleted = cur.rowcount > 0
            conn.commit()
        return deleted

    def _list_targets_sync(self, tenant_id: UUID) -> list[dict[str, Any]]:
        with self._connect_tenant(tenant_id) as conn, conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, site_id, target_id, profile_id, base_url, endpoint_path,
                       secret_ref, allow_private, interval_sec, enabled
                FROM telemetry_poll_targets
                ORDER BY site_id ASC, target_id ASC
                """
            )
            return [
                {
                    "id": str(r[0]),
                    "site_id": r[1],
                    "target_id": r[2],
                    "profile_id": str(r[3]),
                    "base_url": r[4],
                    "endpoint_path": r[5],
                    "secret_ref": r[6],
                    "allow_private": r[7],
                    "interval_sec": r[8],
                    "enabled": r[9],
                }
                for r in cur.fetchall()
            ]

    def _upsert_target_sync(
        self, tenant_id: UUID, body: PollTargetCreate
    ) -> dict[str, Any]:
        with self._connect_tenant(tenant_id) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO telemetry_poll_targets (
                        tenant_id, site_id, target_id, profile_id,
                        base_url, endpoint_path, secret_ref, allow_private, interval_sec, enabled
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (tenant_id, site_id, target_id) DO UPDATE SET
                        profile_id = EXCLUDED.profile_id,
                        base_url = EXCLUDED.base_url,
                        endpoint_path = EXCLUDED.endpoint_path,
                        secret_ref = EXCLUDED.secret_ref,
                        allow_private = EXCLUDED.allow_private,
                        interval_sec = EXCLUDED.interval_sec,
                        enabled = EXCLUDED.enabled,
                        updated_at = now()
                    RETURNING id, site_id, target_id, profile_id, base_url, endpoint_path,
                              secret_ref, allow_private, interval_sec, enabled
                    """,
                    (
                        str(tenant_id),
                        body.site_id,
                        body.target_id,
                        str(body.profile_id),
                        body.base_url,
                        body.endpoint_path,
                        body.secret_ref,
                        body.allow_private,
                        body.interval_sec,
                        body.enabled,
                    ),
                )
                r = cur.fetchone()
            conn.commit()
        assert r is not None
        return {
            "id": str(r[0]),
            "site_id": r[1],
            "target_id": r[2],
            "profile_id": str(r[3]),
            "base_url": r[4],
            "endpoint_path": r[5],
            "secret_ref": r[6],
            "allow_private": r[7],
            "interval_sec": r[8],
            "enabled": r[9],
        }

    def _delete_target_sync(self, tenant_id: UUID, target_id: UUID) -> bool:
        with self._connect_tenant(tenant_id) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "DELETE FROM telemetry_poll_targets WHERE id = %s",
                    (str(target_id),),
                )
                deleted = cur.rowcount > 0
            conn.commit()
        return deleted

    def _list_json_endpoints_sync(self, tenant_id: UUID) -> list[dict[str, Any]]:
        with self._connect_tenant(tenant_id) as conn, conn.cursor() as cur:
            cur.execute(
                "SELECT id, slug, profile_id, enabled FROM json_ingest_endpoints ORDER BY slug ASC"
            )
            return [
                {
                    "id": str(r[0]),
                    "slug": r[1],
                    "profile_id": str(r[2]) if r[2] else None,
                    "enabled": r[3],
                }
                for r in cur.fetchall()
            ]

    def _upsert_json_endpoint_sync(
        self, tenant_id: UUID, body: JsonIngestEndpointCreate
    ) -> dict[str, Any]:
        with self._connect_tenant(tenant_id) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO json_ingest_endpoints (tenant_id, slug, profile_id, enabled)
                    VALUES (%s, %s, %s, %s)
                    ON CONFLICT (tenant_id, slug) DO UPDATE SET
                        profile_id = EXCLUDED.profile_id,
                        enabled = EXCLUDED.enabled,
                        updated_at = now()
                    RETURNING id, slug, profile_id, enabled
                    """,
                    (
                        str(tenant_id),
                        body.slug,
                        str(body.profile_id) if body.profile_id else None,
                        body.enabled,
                    ),
                )
                r = cur.fetchone()
            conn.commit()
        assert r is not None
        return {
            "id": str(r[0]),
            "slug": r[1],
            "profile_id": str(r[2]) if r[2] else None,
            "enabled": r[3],
        }

    async def list_profiles(self, tenant_id: UUID) -> list[dict[str, Any]]:
        return await asyncio.to_thread(self._list_profiles_sync, tenant_id)

    async def upsert_profile(
        self, tenant_id: UUID, body: MappingProfileCreate, *, is_builtin: bool = False
    ) -> dict[str, Any]:
        return await asyncio.to_thread(self._upsert_profile_sync, tenant_id, body, is_builtin)

    async def delete_profile(self, tenant_id: UUID, profile_id: UUID) -> bool:
        return await asyncio.to_thread(self._delete_profile_sync, tenant_id, profile_id)

    async def list_targets(self, tenant_id: UUID) -> list[dict[str, Any]]:
        return await asyncio.to_thread(self._list_targets_sync, tenant_id)

    async def upsert_target(
        self, tenant_id: UUID, body: PollTargetCreate
    ) -> dict[str, Any]:
        return await asyncio.to_thread(self._upsert_target_sync, tenant_id, body)

    async def delete_target(self, tenant_id: UUID, target_id: UUID) -> bool:
        return await asyncio.to_thread(self._delete_target_sync, tenant_id, target_id)

    async def list_json_endpoints(self, tenant_id: UUID) -> list[dict[str, Any]]:
        return await asyncio.to_thread(self._list_json_endpoints_sync, tenant_id)

    async def upsert_json_endpoint(
        self, tenant_id: UUID, body: JsonIngestEndpointCreate
    ) -> dict[str, Any]:
        return await asyncio.to_thread(self._upsert_json_endpoint_sync, tenant_id, body)


def get_telemetry_profile_store(
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> TelemetryProfileStore:
    return PostgresTelemetryProfileStore(settings.pg_app_dsn)


@router.get("/profiles")
async def list_profiles(
    auth: AuthContext = Depends(require_permission("telemetry:read")),  # noqa: B008
    store: TelemetryProfileStore = Depends(get_telemetry_profile_store),  # noqa: B008
) -> dict[str, Any]:
    return {"profiles": await store.list_profiles(auth.tenant_id)}


@router.post("/profiles", status_code=status.HTTP_201_CREATED)
async def create_or_update_profile(
    body: MappingProfileCreate,
    auth: AuthContext = Depends(require_permission("telemetry:write")),  # noqa: B008
    store: TelemetryProfileStore = Depends(get_telemetry_profile_store),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> dict[str, Any]:
    saved = await store.upsert_profile(auth.tenant_id, body, is_builtin=False)
    await audit.log(
        auth.tenant_id,
        auth.actor_id,
        "telemetry.profile.upsert",
        "telemetry_mapping_profile",
        saved["id"],
        {"name": body.name, "vendor_family": body.vendor_family},
    )
    return saved


@router.post("/profiles/seed-presets")
async def seed_preset_profiles(
    auth: AuthContext = Depends(require_permission("telemetry:write")),  # noqa: B008
    store: TelemetryProfileStore = Depends(get_telemetry_profile_store),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> dict[str, Any]:
    seeded = [
        await store.upsert_profile(auth.tenant_id, preset, is_builtin=True)
        for preset in BUILTIN_PRESETS
    ]
    await audit.log(
        auth.tenant_id,
        auth.actor_id,
        "telemetry.profile.seed_presets",
        "telemetry_mapping_profile",
        "builtin",
        {"count": len(seeded)},
    )
    return {"seeded": len(seeded), "profiles": seeded}


@router.post("/profiles/test")
async def test_mapping_profile(
    body: ProfileTestRequest,
    auth: AuthContext = Depends(require_permission("telemetry:test")),  # noqa: B008
) -> dict[str, Any]:
    _ = auth
    return preview_mapping_rules(body.mapping_rules, body.label_budget, body.sample_payload)


@router.delete("/profiles/{profile_id}")
async def delete_profile(
    profile_id: UUID,
    auth: AuthContext = Depends(require_permission("telemetry:write")),  # noqa: B008
    store: TelemetryProfileStore = Depends(get_telemetry_profile_store),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> dict[str, bool]:
    deleted = await store.delete_profile(auth.tenant_id, profile_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found")
    await audit.log(
        auth.tenant_id,
        auth.actor_id,
        "telemetry.profile.delete",
        "telemetry_mapping_profile",
        str(profile_id),
        {},
    )
    return {"deleted": True}


@router.get("/targets")
async def list_targets(
    auth: AuthContext = Depends(require_permission("telemetry:read")),  # noqa: B008
    store: TelemetryProfileStore = Depends(get_telemetry_profile_store),  # noqa: B008
) -> dict[str, Any]:
    return {"targets": await store.list_targets(auth.tenant_id)}


@router.post("/targets", status_code=status.HTTP_201_CREATED)
async def create_or_update_target(
    body: PollTargetCreate,
    auth: AuthContext = Depends(require_permission("telemetry:write")),  # noqa: B008
    store: TelemetryProfileStore = Depends(get_telemetry_profile_store),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> dict[str, Any]:
    try:
        normalized_url = validate_webhook_url(body.base_url, allow_private=body.allow_private)
    except SSRFValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)
        ) from exc
    body_norm = body.model_copy(update={"base_url": normalized_url})
    saved = await store.upsert_target(auth.tenant_id, body_norm)
    await audit.log(
        auth.tenant_id,
        auth.actor_id,
        "telemetry.target.upsert",
        "telemetry_poll_target",
        saved["id"],
        {"site_id": body.site_id, "target_id": body.target_id},
    )
    return saved


@router.delete("/targets/{target_id}")
async def delete_target(
    target_id: UUID,
    auth: AuthContext = Depends(require_permission("telemetry:write")),  # noqa: B008
    store: TelemetryProfileStore = Depends(get_telemetry_profile_store),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> dict[str, bool]:
    deleted = await store.delete_target(auth.tenant_id, target_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target not found")
    await audit.log(
        auth.tenant_id,
        auth.actor_id,
        "telemetry.target.delete",
        "telemetry_poll_target",
        str(target_id),
        {},
    )
    return {"deleted": True}


@router.get("/json-endpoints")
async def list_json_endpoints(
    auth: AuthContext = Depends(require_permission("telemetry:read")),  # noqa: B008
    store: TelemetryProfileStore = Depends(get_telemetry_profile_store),  # noqa: B008
) -> dict[str, Any]:
    return {"endpoints": await store.list_json_endpoints(auth.tenant_id)}


@router.post("/json-endpoints", status_code=status.HTTP_201_CREATED)
async def create_or_update_json_endpoint(
    body: JsonIngestEndpointCreate,
    auth: AuthContext = Depends(require_permission("telemetry:write")),  # noqa: B008
    store: TelemetryProfileStore = Depends(get_telemetry_profile_store),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> dict[str, Any]:
    saved = await store.upsert_json_endpoint(auth.tenant_id, body)
    await audit.log(
        auth.tenant_id,
        auth.actor_id,
        "telemetry.json_endpoint.upsert",
        "json_ingest_endpoint",
        saved["id"],
        {"slug": body.slug},
    )
    return saved
