"""Dedicated /api/v1/admin/* governance, identity, privacy, licensing, and diagnostics router."""

from __future__ import annotations

import asyncio
import csv
import io
import json
import re
from collections.abc import Callable
from datetime import datetime
from typing import Any, Literal, Protocol, TypeVar
from uuid import UUID, uuid4

import psycopg
from fastapi import APIRouter, Body, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field, field_validator

from app.audit import AuditLogger, get_audit_logger
from app.auth import AuthContext
from app.config import Settings, get_settings
from app.rbac import ROLE_PERMISSIONS, VALID_ROLES, require_role

router = APIRouter(prefix="/api/v1/admin", tags=["admin"])

_T = TypeVar("_T")

_MAX_CSV_BYTES = 256 * 1024  # 256 KiB
_MAX_CSV_ROWS = 500
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

_ROLE_DESCRIPTIONS: dict[str, str] = {
    "viewer": "Read-only access to metrics, logs, hosts, alerts, topology, incidents, and RCA.",
    "operator": (
        "Viewer access plus alert acknowledgement, incident updates, RCA execution, "
        "resolution, and telemetry/connector management."
    ),
    "auditor": (
        "Viewer access plus audit log inspection/export, API token listing, "
        "and PII reveal in logs."
    ),
    "admin": (
        "Full workspace administration including users, teams, SSO, API tokens, "
        "privacy, licensing, and settings."
    ),
}


def _iso(val: Any) -> str | None:
    if val is None:
        return None
    if isinstance(val, datetime):
        return val.isoformat()
    return str(val)


def _require_platform_admin(auth: AuthContext, settings: Settings) -> None:
    """[HUMAN REVIEW] ADM-01: Enforce platform-tenant admin check; never trust client headers."""
    if str(auth.tenant_id) != str(settings.platform_tenant_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Platform admin tenant required",
        )


class UserSummary(BaseModel):
    id: str
    email: str
    display_name: str
    role: str
    teams: list[str] = Field(default_factory=list)
    status: str
    is_active: bool
    last_active_at: str | None = None
    token_version: int = 0
    created_at: str | None = None


class UserUpdateRequest(BaseModel):
    role: Literal["viewer", "operator", "auditor", "admin"] | None = None
    teams: list[str] | None = None
    is_active: bool | None = None


class CsvImportErrorItem(BaseModel):
    row: int
    email: str = ""
    error: str


class CsvImportResponse(BaseModel):
    created: int
    skipped: int
    errors: list[CsvImportErrorItem] = Field(default_factory=list)


class TeamItem(BaseModel):
    id: str
    name: str
    description: str = ""
    created_at: str | None = None


class TeamCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=128)
    description: str = Field(default="", max_length=512)


class RoleMatrixItem(BaseModel):
    role: str
    description: str
    permissions: list[str]


class AuthCapabilitiesResponse(BaseModel):
    saml_enabled: bool
    require_sso: bool
    oidc_configured: bool


class TenantQuotas(BaseModel):
    max_hosts: int = Field(default=1000, ge=1, le=1_000_000)
    max_users: int = Field(default=100, ge=1, le=100_000)
    max_tokens: int = Field(default=50, ge=1, le=10_000)


class TenantUsage(BaseModel):
    hosts: int = 0
    users: int = 0
    tokens: int = 0


class TenantSummary(BaseModel):
    id: str
    name: str
    slug: str
    status: str
    quotas: TenantQuotas
    usage: TenantUsage
    created_at: str | None = None
    updated_at: str | None = None


class TenantCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=128)
    slug: str = Field(min_length=1, max_length=64)
    quotas: TenantQuotas = Field(default_factory=TenantQuotas)

    @field_validator("slug")
    @classmethod
    def _validate_slug(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,62}[a-z0-9]?", cleaned):
            raise ValueError("slug must contain only lowercase letters, digits, and hyphens")
        return cleaned


class TenantUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=128)
    status: Literal["active", "suspended"] | None = None
    quotas: TenantQuotas | None = None


class AdminStore(Protocol):
    async def list_users(self, tenant_id: UUID) -> list[UserSummary]: ...

    async def update_user(
        self, tenant_id: UUID, user_id: UUID, payload: UserUpdateRequest
    ) -> UserSummary | None: ...

    async def reset_user_access(self, tenant_id: UUID, user_id: UUID) -> int | None: ...

    async def import_users_csv(
        self, tenant_id: UUID, csv_text: str
    ) -> CsvImportResponse: ...

    async def list_teams(self, tenant_id: UUID) -> list[TeamItem]: ...

    async def create_team(
        self, tenant_id: UUID, payload: TeamCreateRequest
    ) -> TeamItem: ...

    async def get_auth_capabilities(
        self, tenant_id: UUID, settings: Settings
    ) -> AuthCapabilitiesResponse: ...

    async def list_tenants(self, platform_tenant_id: UUID) -> list[TenantSummary]: ...

    async def create_tenant(self, payload: TenantCreateRequest) -> TenantSummary: ...

    async def update_tenant(
        self, tenant_id: UUID, payload: TenantUpdateRequest
    ) -> TenantSummary | None: ...


class PostgresAdminStore:
    """Postgres-backed AdminStore enforcing app.tenant_id RLS on every query."""

    def __init__(self, dsn: str) -> None:
        self._dsn = dsn

    async def _run_sync(self, fn: Callable[[], _T]) -> _T:
        return await asyncio.to_thread(fn)

    async def list_users(self, tenant_id: UUID) -> list[UserSummary]:
        def _op() -> list[UserSummary]:
            with psycopg.Connection.connect(self._dsn) as conn:
                with conn.transaction():
                    with conn.cursor() as cur:
                        cur.execute(
                            "SELECT set_config('app.tenant_id', %s, true)",
                            (str(tenant_id),),
                        )
                        cur.execute(
                            """
                            SELECT id, email, display_name, role, teams, status,
                                   last_active_at, token_version, created_at
                            FROM users
                            WHERE tenant_id = %s
                            ORDER BY created_at DESC, email ASC
                            """,
                            (str(tenant_id),),
                        )
                        rows = cur.fetchall()
            return [
                UserSummary(
                    id=str(r[0]),
                    email=r[1],
                    display_name=r[2],
                    role=r[3],
                    teams=list(r[4] or []),
                    status=r[5],
                    is_active=(r[5] == "active"),
                    last_active_at=_iso(r[6]),
                    token_version=int(r[7] or 0),
                    created_at=_iso(r[8]),
                )
                for r in rows
            ]

        return await self._run_sync(_op)

    async def update_user(
        self, tenant_id: UUID, user_id: UUID, payload: UserUpdateRequest
    ) -> UserSummary | None:
        def _op() -> UserSummary | None:
            clauses: list[str] = ["updated_at = now()"]
            params: list[Any] = []
            if payload.role is not None:
                clauses.append("role = %s")
                params.append(payload.role)
            if payload.teams is not None:
                clauses.append("teams = %s")
                params.append(payload.teams)
            if payload.is_active is not None:
                clauses.append("status = %s")
                params.append("active" if payload.is_active else "disabled")
            params.extend([str(tenant_id), str(user_id)])

            with psycopg.Connection.connect(self._dsn) as conn:
                with conn.transaction():
                    with conn.cursor() as cur:
                        cur.execute(
                            "SELECT set_config('app.tenant_id', %s, true)",
                            (str(tenant_id),),
                        )
                        cur.execute(
                            f"""
                            UPDATE users
                            SET {', '.join(clauses)}
                            WHERE tenant_id = %s AND id = %s
                            RETURNING id, email, display_name, role, teams, status,
                                      last_active_at, token_version, created_at
                            """,
                            tuple(params),
                        )
                        r = cur.fetchone()
            if r is None:
                return None
            return UserSummary(
                id=str(r[0]),
                email=r[1],
                display_name=r[2],
                role=r[3],
                teams=list(r[4] or []),
                status=r[5],
                is_active=(r[5] == "active"),
                last_active_at=_iso(r[6]),
                token_version=int(r[7] or 0),
                created_at=_iso(r[8]),
            )

        return await self._run_sync(_op)

    async def reset_user_access(self, tenant_id: UUID, user_id: UUID) -> int | None:
        def _op() -> int | None:
            with psycopg.Connection.connect(self._dsn) as conn:
                with conn.transaction():
                    with conn.cursor() as cur:
                        cur.execute(
                            "SELECT set_config('app.tenant_id', %s, true)",
                            (str(tenant_id),),
                        )
                        cur.execute(
                            """
                            UPDATE users
                            SET token_version = token_version + 1, updated_at = now()
                            WHERE tenant_id = %s AND id = %s
                            RETURNING token_version
                            """,
                            (str(tenant_id), str(user_id)),
                        )
                        row = cur.fetchone()
            return int(row[0]) if row else None

        return await self._run_sync(_op)

    async def import_users_csv(
        self, tenant_id: UUID, csv_text: str
    ) -> CsvImportResponse:
        if len(csv_text.encode("utf-8")) > _MAX_CSV_BYTES:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"CSV payload exceeds {_MAX_CSV_BYTES} bytes",
            )
        reader = csv.DictReader(io.StringIO(csv_text))
        rows = list(reader)
        if len(rows) > _MAX_CSV_ROWS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"CSV import exceeds maximum of {_MAX_CSV_ROWS} rows",
            )

        def _op() -> CsvImportResponse:
            created = 0
            skipped = 0
            errors: list[CsvImportErrorItem] = []
            with psycopg.Connection.connect(self._dsn) as conn:
                with conn.transaction():
                    with conn.cursor() as cur:
                        cur.execute(
                            "SELECT set_config('app.tenant_id', %s, true)",
                            (str(tenant_id),),
                        )
                        for idx, raw in enumerate(rows, start=1):
                            email = (raw.get("email") or "").strip().lower()
                            display_name = (
                                raw.get("display_name") or email.split("@")[0]
                            ).strip()
                            role = (raw.get("role") or "viewer").strip().lower()
                            teams_raw = (raw.get("teams") or "").strip()
                            teams = [
                                t.strip()
                                for t in teams_raw.replace(";", ",").split(",")
                                if t.strip()
                            ]
                            if not email or not _EMAIL_RE.match(email):
                                errors.append(
                                    CsvImportErrorItem(
                                        row=idx, email=email, error="Invalid email"
                                    )
                                )
                                continue
                            if role not in VALID_ROLES:
                                errors.append(
                                    CsvImportErrorItem(
                                        row=idx,
                                        email=email,
                                        error=f"Invalid role '{role}'",
                                    )
                                )
                                continue
                            cur.execute(
                                """
                                INSERT INTO users (tenant_id, email, display_name, role, teams)
                                VALUES (%s, %s, %s, %s, %s)
                                ON CONFLICT (tenant_id, email) DO NOTHING
                                RETURNING id
                                """,
                                (str(tenant_id), email, display_name or email, role, teams),
                            )
                            if cur.fetchone() is not None:
                                created += 1
                            else:
                                skipped += 1
            return CsvImportResponse(created=created, skipped=skipped, errors=errors)

        return await self._run_sync(_op)

    async def list_teams(self, tenant_id: UUID) -> list[TeamItem]:
        def _op() -> list[TeamItem]:
            with psycopg.Connection.connect(self._dsn) as conn:
                with conn.transaction():
                    with conn.cursor() as cur:
                        cur.execute(
                            "SELECT set_config('app.tenant_id', %s, true)",
                            (str(tenant_id),),
                        )
                        cur.execute(
                            """
                            SELECT id, name, description, created_at
                            FROM teams
                            WHERE tenant_id = %s
                            ORDER BY name ASC
                            """,
                            (str(tenant_id),),
                        )
                        rows = cur.fetchall()
            return [
                TeamItem(
                    id=str(r[0]),
                    name=r[1],
                    description=r[2] or "",
                    created_at=_iso(r[3]),
                )
                for r in rows
            ]

        return await self._run_sync(_op)

    async def create_team(
        self, tenant_id: UUID, payload: TeamCreateRequest
    ) -> TeamItem:
        def _op() -> TeamItem:
            with psycopg.Connection.connect(self._dsn) as conn:
                with conn.transaction():
                    with conn.cursor() as cur:
                        cur.execute(
                            "SELECT set_config('app.tenant_id', %s, true)",
                            (str(tenant_id),),
                        )
                        cur.execute(
                            """
                            INSERT INTO teams (tenant_id, name, description)
                            VALUES (%s, %s, %s)
                            ON CONFLICT (tenant_id, name) DO UPDATE
                                SET description = EXCLUDED.description
                            RETURNING id, name, description, created_at
                            """,
                            (str(tenant_id), payload.name.strip(), payload.description),
                        )
                        r = cur.fetchone()
            assert r is not None
            return TeamItem(
                id=str(r[0]),
                name=r[1],
                description=r[2] or "",
                created_at=_iso(r[3]),
            )

        return await self._run_sync(_op)

    async def get_auth_capabilities(
        self, tenant_id: UUID, settings: Settings
    ) -> AuthCapabilitiesResponse:
        def _op() -> tuple[bool, bool]:
            require_sso = False
            has_db_oidc = False
            with psycopg.Connection.connect(self._dsn) as conn:
                with conn.transaction():
                    with conn.cursor() as cur:
                        cur.execute(
                            "SELECT set_config('app.tenant_id', %s, true)",
                            (str(tenant_id),),
                        )
                        cur.execute(
                            "SELECT require_sso FROM tenant_settings WHERE tenant_id = %s",
                            (str(tenant_id),),
                        )
                        row = cur.fetchone()
                        if row is not None:
                            require_sso = bool(row[0])
                        cur.execute(
                            """
                            SELECT EXISTS(
                                SELECT 1 FROM sso_providers
                                WHERE tenant_id = %s AND protocol = 'oidc' AND enabled = true
                            )
                            """,
                            (str(tenant_id),),
                        )
                        oidc_row = cur.fetchone()
                        if oidc_row is not None:
                            has_db_oidc = bool(oidc_row[0])
            return require_sso, has_db_oidc

        require_sso, has_db_oidc = await self._run_sync(_op)
        oidc_configured = bool(settings.oidc_issuer or settings.oidc_jwks_url or has_db_oidc)
        return AuthCapabilitiesResponse(
            saml_enabled=settings.saml_enabled,
            require_sso=require_sso,
            oidc_configured=oidc_configured,
        )

    async def list_tenants(self, platform_tenant_id: UUID) -> list[TenantSummary]:
        def _op() -> list[TenantSummary]:
            with psycopg.Connection.connect(self._dsn) as conn:
                with conn.transaction():
                    with conn.cursor() as cur:
                        cur.execute(
                            "SELECT set_config('app.tenant_id', %s, true)",
                            (str(platform_tenant_id),),
                        )
                        cur.execute(
                            """
                            SELECT t.id, t.name, t.slug, t.status, t.quotas,
                                   t.created_at, t.updated_at,
                                   (
                                       SELECT count(*) FROM entities e
                                       WHERE e.tenant_id = t.id AND e.entity_type = 'host'
                                   ),
                                   (SELECT count(*) FROM users u WHERE u.tenant_id = t.id),
                                   (SELECT count(*) FROM api_tokens k WHERE k.tenant_id = t.id)
                            FROM tenants t
                            ORDER BY t.created_at ASC
                            """
                        )
                        rows = cur.fetchall()
            out: list[TenantSummary] = []
            for r in rows:
                quotas_raw = r[4] if isinstance(r[4], dict) else {}
                out.append(
                    TenantSummary(
                        id=str(r[0]),
                        name=r[1],
                        slug=r[2],
                        status=r[3],
                        quotas=TenantQuotas(**quotas_raw),
                        usage=TenantUsage(
                            hosts=int(r[7] or 0),
                            users=int(r[8] or 0),
                            tokens=int(r[9] or 0),
                        ),
                        created_at=_iso(r[5]),
                        updated_at=_iso(r[6]),
                    )
                )
            return out

        return await self._run_sync(_op)

    async def create_tenant(self, payload: TenantCreateRequest) -> TenantSummary:
        def _op() -> TenantSummary:
            new_id = uuid4()
            quotas_json = json.dumps(payload.quotas.model_dump())
            with psycopg.Connection.connect(self._dsn) as conn:
                with conn.transaction():
                    with conn.cursor() as cur:
                        cur.execute(
                            "SELECT set_config('app.tenant_id', %s, true)",
                            (str(new_id),),
                        )
                        cur.execute(
                            """
                            INSERT INTO tenants (id, name, slug, status, quotas)
                            VALUES (%s, %s, %s, 'active', %s::jsonb)
                            RETURNING id, name, slug, status, quotas, created_at, updated_at
                            """,
                            (str(new_id), payload.name.strip(), payload.slug, quotas_json),
                        )
                        r = cur.fetchone()
                        cur.execute(
                            """
                            INSERT INTO tenant_settings (tenant_id, workspace_name)
                            VALUES (%s, %s)
                            ON CONFLICT (tenant_id) DO NOTHING
                            """,
                            (str(new_id), payload.name.strip()),
                        )
            assert r is not None
            quotas_raw = r[4] if isinstance(r[4], dict) else {}
            return TenantSummary(
                id=str(r[0]),
                name=r[1],
                slug=r[2],
                status=r[3],
                quotas=TenantQuotas(**quotas_raw),
                usage=TenantUsage(),
                created_at=_iso(r[5]),
                updated_at=_iso(r[6]),
            )

        return await self._run_sync(_op)

    async def update_tenant(
        self, tenant_id: UUID, payload: TenantUpdateRequest
    ) -> TenantSummary | None:
        def _op() -> TenantSummary | None:
            clauses: list[str] = ["updated_at = now()"]
            params: list[Any] = []
            if payload.name is not None:
                clauses.append("name = %s")
                params.append(payload.name.strip())
            if payload.status is not None:
                clauses.append("status = %s")
                params.append(payload.status)
            if payload.quotas is not None:
                clauses.append("quotas = %s::jsonb")
                params.append(json.dumps(payload.quotas.model_dump()))
            params.append(str(tenant_id))

            with psycopg.Connection.connect(self._dsn) as conn:
                with conn.transaction():
                    with conn.cursor() as cur:
                        cur.execute(
                            "SELECT set_config('app.tenant_id', %s, true)",
                            (str(tenant_id),),
                        )
                        cur.execute(
                            f"""
                            UPDATE tenants
                            SET {', '.join(clauses)}
                            WHERE id = %s
                            RETURNING id, name, slug, status, quotas, created_at, updated_at
                            """,
                            tuple(params),
                        )
                        r = cur.fetchone()
                        if r is None:
                            return None
                        cur.execute(
                            """
                            SELECT
                                (
                                    SELECT count(*) FROM entities
                                    WHERE tenant_id = %s AND entity_type = 'host'
                                ),
                                (SELECT count(*) FROM users WHERE tenant_id = %s),
                                (SELECT count(*) FROM api_tokens WHERE tenant_id = %s)
                            """,
                            (str(tenant_id), str(tenant_id), str(tenant_id)),
                        )
                        counts = cur.fetchone() or (0, 0, 0)
            quotas_raw = r[4] if isinstance(r[4], dict) else {}
            return TenantSummary(
                id=str(r[0]),
                name=r[1],
                slug=r[2],
                status=r[3],
                quotas=TenantQuotas(**quotas_raw),
                usage=TenantUsage(
                    hosts=int(counts[0] or 0),
                    users=int(counts[1] or 0),
                    tokens=int(counts[2] or 0),
                ),
                created_at=_iso(r[5]),
                updated_at=_iso(r[6]),
            )

        return await self._run_sync(_op)


def get_admin_store(settings: Settings = Depends(get_settings)) -> AdminStore:  # noqa: B008
    return PostgresAdminStore(settings.pg_app_dsn)


@router.get("/users")
async def list_users(
    auth: AuthContext = Depends(require_role("admin")),  # noqa: B008
    store: AdminStore = Depends(get_admin_store),  # noqa: B008
) -> dict[str, Any]:
    users = await store.list_users(auth.tenant_id)
    return {"users": [u.model_dump() for u in users]}


@router.patch("/users/{user_id}")
async def update_user(
    user_id: UUID,
    payload: UserUpdateRequest,
    auth: AuthContext = Depends(require_role("admin")),  # noqa: B008
    store: AdminStore = Depends(get_admin_store),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> dict[str, Any]:
    updated = await store.update_user(auth.tenant_id, user_id, payload)
    if updated is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    await audit.log(
        auth.tenant_id,
        auth.user_id,
        "admin.user.update",
        "user",
        str(user_id),
        payload.model_dump(exclude_none=True),
    )
    return {"user": updated.model_dump()}


@router.post("/users/{user_id}/reset-access")
async def reset_user_access(
    user_id: UUID,
    auth: AuthContext = Depends(require_role("admin")),  # noqa: B008
    store: AdminStore = Depends(get_admin_store),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> dict[str, Any]:
    new_version = await store.reset_user_access(auth.tenant_id, user_id)
    if new_version is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    await audit.log(
        auth.tenant_id,
        auth.user_id,
        "admin.user.reset_access",
        "user",
        str(user_id),
        {"token_version": new_version},
    )
    return {"user_id": str(user_id), "token_version": new_version}


@router.post("/users/import-csv")
async def import_users_csv(
    request: Request,
    csv_body: str | None = Body(default=None, media_type="text/csv"),  # noqa: B008
    auth: AuthContext = Depends(require_role("admin")),  # noqa: B008
    store: AdminStore = Depends(get_admin_store),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> CsvImportResponse:
    if csv_body is not None:
        raw_text = csv_body
    else:
        raw_bytes = await request.body()
        if len(raw_bytes) > _MAX_CSV_BYTES:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"CSV payload exceeds {_MAX_CSV_BYTES} bytes",
            )
        raw_text = raw_bytes.decode("utf-8", errors="replace")
        if raw_text.lstrip().startswith("{"):
            try:
                parsed = json.loads(raw_text)
                if isinstance(parsed, dict) and isinstance(parsed.get("csv"), str):
                    raw_text = parsed["csv"]
            except json.JSONDecodeError:
                pass
    result = await store.import_users_csv(auth.tenant_id, raw_text)
    await audit.log(
        auth.tenant_id,
        auth.user_id,
        "admin.user.import_csv",
        "user",
        "bulk",
        {"created": result.created, "skipped": result.skipped, "errors": len(result.errors)},
    )
    return result


@router.get("/teams")
async def list_teams(
    auth: AuthContext = Depends(require_role("admin")),  # noqa: B008
    store: AdminStore = Depends(get_admin_store),  # noqa: B008
) -> dict[str, Any]:
    teams = await store.list_teams(auth.tenant_id)
    return {"teams": [t.model_dump() for t in teams]}


@router.post("/teams", status_code=status.HTTP_201_CREATED)
async def create_team(
    payload: TeamCreateRequest,
    auth: AuthContext = Depends(require_role("admin")),  # noqa: B008
    store: AdminStore = Depends(get_admin_store),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> dict[str, Any]:
    team = await store.create_team(auth.tenant_id, payload)
    await audit.log(
        auth.tenant_id,
        auth.user_id,
        "admin.team.create",
        "team",
        team.id,
        {"name": team.name},
    )
    return {"team": team.model_dump()}


@router.get("/roles")
async def list_roles(
    _auth: AuthContext = Depends(require_role("admin", "auditor")),  # noqa: B008
) -> dict[str, Any]:
    roles = [
        RoleMatrixItem(
            role=role_name,
            description=_ROLE_DESCRIPTIONS.get(role_name, ""),
            permissions=sorted(perms),
        ).model_dump()
        for role_name, perms in ROLE_PERMISSIONS.items()
    ]
    return {"roles": roles}


@router.get("/auth-capabilities")
async def get_auth_capabilities(
    auth: AuthContext = Depends(require_role("admin")),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
    store: AdminStore = Depends(get_admin_store),  # noqa: B008
) -> AuthCapabilitiesResponse:
    return await store.get_auth_capabilities(auth.tenant_id, settings)


@router.get("/tenants")
async def list_tenants(
    auth: AuthContext = Depends(require_role("admin")),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
    store: AdminStore = Depends(get_admin_store),  # noqa: B008
) -> dict[str, Any]:
    _require_platform_admin(auth, settings)
    tenants = await store.list_tenants(auth.tenant_id)
    return {"tenants": [t.model_dump() for t in tenants]}


@router.post("/tenants", status_code=status.HTTP_201_CREATED)
async def create_tenant(
    payload: TenantCreateRequest,
    auth: AuthContext = Depends(require_role("admin")),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
    store: AdminStore = Depends(get_admin_store),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> dict[str, Any]:
    _require_platform_admin(auth, settings)
    tenant = await store.create_tenant(payload)
    await audit.log(
        auth.tenant_id,
        auth.user_id,
        "admin.tenant.create",
        "tenant",
        tenant.id,
        {"slug": tenant.slug, "quotas": tenant.quotas.model_dump()},
    )
    return {"tenant": tenant.model_dump()}


@router.patch("/tenants/{tenant_id}")
async def update_tenant(
    tenant_id: UUID,
    payload: TenantUpdateRequest,
    auth: AuthContext = Depends(require_role("admin")),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
    store: AdminStore = Depends(get_admin_store),  # noqa: B008
    audit: AuditLogger = Depends(get_audit_logger),  # noqa: B008
) -> dict[str, Any]:
    _require_platform_admin(auth, settings)
    updated = await store.update_tenant(tenant_id, payload)
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Tenant not found"
        )
    await audit.log(
        auth.tenant_id,
        auth.user_id,
        "admin.tenant.update",
        "tenant",
        str(tenant_id),
        payload.model_dump(exclude_none=True),
    )
    return {"tenant": updated.model_dump()}
