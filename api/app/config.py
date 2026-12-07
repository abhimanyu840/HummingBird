"""Environment-driven configuration for the Hummingbird control-plane API."""

from __future__ import annotations

import os
from dataclasses import dataclass


def _parse_csv(raw: str) -> list[str]:
    return [item.strip() for item in raw.split(",") if item.strip()]


@dataclass(frozen=True)
class Settings:
    pg_app_dsn: str
    ch_host: str
    ch_port: int
    ch_user: str
    ch_password: str
    ch_db: str
    cors_origins: list[str]
    sse_poll_interval_seconds: float = 1.5
    gateway_live_url: str = "http://127.0.0.1:4318"
    gateway_live_internal_key: str = ""
    ai_provider: str = "disabled"
    ai_base_url: str = ""
    ai_model: str = ""
    oidc_issuer: str = ""
    oidc_audience: str = ""
    oidc_jwks_url: str = ""
    allow_private_sso_urls: bool = False
    saml_enabled: bool = False
    sandbox_mode: bool = False
    license_hmac_secret: str = ""
    offline_update_manifest_path: str = ""
    platform_tenant_id: str = "00000000-0000-0000-0000-000000000001"

    @classmethod
    def from_env(cls) -> Settings:
        return cls(
            pg_app_dsn=os.environ.get(
                "HUMMINGBIRD_PG_APP_DSN",
                "postgresql://hummingbird_app:dev_app_pw@127.0.0.1:5432/hummingbird",
            ),
            ch_host=os.environ.get("HUMMINGBIRD_CH_HOST", "127.0.0.1"),
            ch_port=int(os.environ.get("HUMMINGBIRD_CH_PORT", "8123")),
            ch_user=os.environ.get("HUMMINGBIRD_CH_USER", "default"),
            ch_password=os.environ.get("HUMMINGBIRD_CH_PASSWORD", "dev_ch_pw"),
            ch_db=os.environ.get("HUMMINGBIRD_CH_DB", "hummingbird"),
            cors_origins=_parse_csv(
                os.environ.get(
                    "HUMMINGBIRD_CORS_ORIGINS",
                    "http://localhost:5173,http://127.0.0.1:5173",
                )
            ),
            sse_poll_interval_seconds=float(
                os.environ.get("HUMMINGBIRD_SSE_POLL_INTERVAL", "1.5")
            ),
            gateway_live_url=os.environ.get(
                "HUMMINGBIRD_GATEWAY_LIVE_URL", "http://127.0.0.1:4318"
            ).rstrip("/"),
            gateway_live_internal_key=os.environ.get("HUMMINGBIRD_LIVE_INTERNAL_KEY", ""),
            ai_provider=os.environ.get("HUMMINGBIRD_AI_PROVIDER", "disabled"),
            ai_base_url=os.environ.get("HUMMINGBIRD_AI_BASE_URL", ""),
            ai_model=os.environ.get("HUMMINGBIRD_AI_MODEL", ""),
            oidc_issuer=os.environ.get("HUMMINGBIRD_OIDC_ISSUER", ""),
            oidc_audience=os.environ.get("HUMMINGBIRD_OIDC_AUDIENCE", ""),
            oidc_jwks_url=os.environ.get("HUMMINGBIRD_OIDC_JWKS_URL", ""),
            allow_private_sso_urls=os.environ.get(
                "HUMMINGBIRD_ALLOW_PRIVATE_SSO_URLS", "false"
            ).lower()
            in {"1", "true", "yes"},
            saml_enabled=os.environ.get(
                "HUMMINGBIRD_SAML_ENABLED", "false"
            ).lower()
            in {"1", "true", "yes"},
            sandbox_mode=os.environ.get(
                "HUMMINGBIRD_SANDBOX_MODE", "false"
            ).lower()
            in {"1", "true", "yes"},
            license_hmac_secret=os.environ.get("HUMMINGBIRD_LICENSE_HMAC_SECRET", ""),
            offline_update_manifest_path=os.environ.get(
                "HUMMINGBIRD_OFFLINE_UPDATE_MANIFEST", ""
            ),
            platform_tenant_id=os.environ.get(
                "HUMMINGBIRD_PLATFORM_TENANT_ID",
                "00000000-0000-0000-0000-000000000001",
            ),
        )


def get_settings() -> Settings:
    return Settings.from_env()
