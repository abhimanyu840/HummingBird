"""Hummingbird FastAPI control-plane entrypoint."""

from __future__ import annotations

from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest

from app.config import Settings, get_settings
from app.routers import alerts as alerts_router
from app.routers import connections as connections_router
from app.routers import enterprise as enterprise_router
from app.routers import hosts as hosts_router
from app.routers import logs as logs_router
from app.routers import metrics as metrics_router
from app.routers import overview as overview_router
from app.routers import promql as promql_router
from app.routers import rca as rca_router
from app.routers import resolution as resolution_router
from app.routers import telemetry_profiles as telemetry_profiles_router
from app.routers import topology as topology_router


def create_app(settings: Settings | None = None) -> FastAPI:
    cfg = settings or get_settings()
    app = FastAPI(title="Hummingbird Control Plane", version="0.1.0")
    app.state.settings = cfg
    app.state.sse_poll_interval_seconds = cfg.sse_poll_interval_seconds

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-SAML-Assertion"],
    )

    app.include_router(metrics_router.router)
    app.include_router(promql_router.router)
    app.include_router(logs_router.router)
    app.include_router(hosts_router.router)
    app.include_router(alerts_router.router)
    app.include_router(topology_router.router)
    app.include_router(rca_router.router)
    app.include_router(resolution_router.router)
    app.include_router(enterprise_router.router)
    app.include_router(telemetry_profiles_router.router)
    app.include_router(connections_router.router)
    app.include_router(overview_router.router)

    @app.get("/healthz")
    async def healthz() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/metrics")
    async def metrics() -> Response:
        return Response(content=generate_latest(), media_type=CONTENT_TYPE_LATEST)

    return app


app = create_app()
