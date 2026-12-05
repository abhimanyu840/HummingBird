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
        )


def get_settings() -> Settings:
    return Settings.from_env()
