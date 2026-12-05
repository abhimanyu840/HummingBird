"""Unit tests for Hummingbird FastAPI control plane."""

from __future__ import annotations

import hashlib
import json
from datetime import UTC, datetime
from uuid import UUID

from fastapi.testclient import TestClient

from app.auth import AuthContext, get_token_verifier
from app.config import Settings
from app.main import create_app
from app.storage import MetricPoint, get_telemetry_storage

TENANT_A = UUID("00000000-0000-0000-0000-000000000001")
TENANT_SPOOF = UUID("99999999-9999-9999-9999-999999999999")
VALID_RAW_TOKEN = "hb_dev_token_local_only_00000001"
VALID_TOKEN_HASH = hashlib.sha256(VALID_RAW_TOKEN.encode("utf-8")).hexdigest()


class FakeTokenVerifier:
    async def verify_token(self, token_hash: str) -> AuthContext | None:
        if token_hash == VALID_TOKEN_HASH:
            return AuthContext(tenant_id=TENANT_A, role_id=None)
        return None


class FakeTelemetryStorage:
    def __init__(self) -> None:
        self.query_calls: list[tuple[UUID, str, str | None, int]] = []
        self.stream_calls: list[tuple[UUID, str, str | None, datetime]] = []
        self._stream_emitted = False

    async def query_series(
        self,
        tenant_id: UUID,
        metric_name: str,
        host_id: str | None,
        window_minutes: int,
    ) -> list[MetricPoint]:
        self.query_calls.append((tenant_id, metric_name, host_id, window_minutes))
        return [
            MetricPoint(
                timestamp=datetime(2026, 12, 5, 10, 0, 0, tzinfo=UTC),
                value=42.5,
                host_id=host_id or "host-01",
                metric_name=metric_name,
                unit="%",
            )
        ]

    async def query_samples_since(
        self,
        tenant_id: UUID,
        metric_name: str,
        host_id: str | None,
        since_ts: datetime,
    ) -> list[MetricPoint]:
        self.stream_calls.append((tenant_id, metric_name, host_id, since_ts))
        if self._stream_emitted:
            return []
        self._stream_emitted = True
        return [
            MetricPoint(
                timestamp=datetime(2026, 12, 5, 10, 0, 2, tzinfo=UTC),
                value=55.25,
                host_id=host_id or "host-01",
                metric_name=metric_name,
                unit="%",
            )
        ]


def _make_test_client(
    storage: FakeTelemetryStorage | None = None,
) -> tuple[TestClient, FakeTelemetryStorage]:
    cfg = Settings(
        pg_app_dsn="postgresql://unused",
        ch_host="127.0.0.1",
        ch_port=8123,
        ch_user="default",
        ch_password="",
        ch_db="hummingbird",
        cors_origins=["http://localhost:5173"],
        sse_poll_interval_seconds=0.01,
    )
    app = create_app(cfg)
    fake_storage = storage or FakeTelemetryStorage()
    app.dependency_overrides[get_token_verifier] = lambda: FakeTokenVerifier()
    app.dependency_overrides[get_telemetry_storage] = lambda: fake_storage
    return TestClient(app), fake_storage


def test_healthz_and_metrics_unauthenticated() -> None:
    client, _ = _make_test_client()

    health_resp = client.get("/healthz")
    assert health_resp.status_code == 200
    assert health_resp.json() == {"status": "ok"}

    metrics_resp = client.get("/metrics")
    assert metrics_resp.status_code == 200
    assert "python_gc_" in metrics_resp.text


def test_query_rejects_missing_or_invalid_bearer_even_with_spoofed_header() -> None:
    client, storage = _make_test_client()

    resp_missing = client.get(
        "/api/v1/metrics/query",
        headers={"X-Tenant-ID": str(TENANT_SPOOF)},
    )
    assert resp_missing.status_code == 401

    resp_invalid = client.get(
        "/api/v1/metrics/query",
        headers={
            "Authorization": "Bearer wrong_token",
            "X-Tenant-ID": str(TENANT_SPOOF),
        },
    )
    assert resp_invalid.status_code == 401
    assert storage.query_calls == []


def test_query_uses_authenticated_tenant_id_and_ignores_spoof_header() -> None:
    client, storage = _make_test_client()

    resp = client.get(
        "/api/v1/metrics/query",
        params={"metric_name": "system.cpu.utilization", "window": "15m", "host_id": "host-01"},
        headers={
            "Authorization": f"Bearer {VALID_RAW_TOKEN}",
            "X-Tenant-ID": str(TENANT_SPOOF),
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["tenant_id"] == str(TENANT_A)
    assert body["metric_name"] == "system.cpu.utilization"
    assert body["window"] == "15m"
    assert len(body["points"]) == 1
    assert body["points"][0]["value"] == 42.5
    assert storage.query_calls == [(TENANT_A, "system.cpu.utilization", "host-01", 15)]


def test_stream_yields_sse_sample_events() -> None:
    client, storage = _make_test_client()

    lines: list[str] = []
    with client.stream(
        "GET",
        "/api/v1/metrics/stream",
        params={"metric_name": "system.cpu.utilization", "host_id": "host-01"},
        headers={
            "Authorization": f"Bearer {VALID_RAW_TOKEN}",
            "X-Tenant-ID": str(TENANT_SPOOF),
        },
    ) as resp:
        assert resp.status_code == 200
        assert "text/event-stream" in resp.headers["content-type"]
        for line in resp.iter_lines():
            lines.append(line)
            if line.startswith("data: "):
                break

    joined = "\n".join(lines)
    assert ": connected" in joined
    assert "event: sample" in joined
    data_line = next(line for line in lines if line.startswith("data: "))
    payload = json.loads(data_line.removeprefix("data: "))
    assert payload["value"] == 55.25
    assert payload["host_id"] == "host-01"
    assert payload["metric_name"] == "system.cpu.utilization"
    assert storage.stream_calls[0][0] == TENANT_A
