"""Unit tests for logs, hosts, alert rules, incidents, SSRF guard, and evaluator."""

from __future__ import annotations

import hashlib
import socket
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

import httpx
import pytest
from fastapi.testclient import TestClient

from app.auth import AuthContext, get_token_verifier
from app.config import Settings
from app.evaluator import evaluate_once
from app.main import create_app
from app.routers.alerts import (
    AlertRule,
    AlertRuleCreate,
    AlertRuleUpdate,
    Incident,
    IncidentStatus,
    WebhookCreate,
    WebhookTarget,
    get_alert_store,
)
from app.ssrf import SSRFValidationError, validate_webhook_url
from app.storage import (
    HostSummary,
    LogEntry,
    MetricPoint,
    _compute_host_status,
    get_telemetry_storage,
)

TENANT_A = UUID("00000000-0000-0000-0000-000000000001")
TENANT_SPOOF = UUID("99999999-9999-9999-9999-999999999999")
RAW_TOKEN = "hb_dev_token_alerts_00000001"
TOKEN_HASH = hashlib.sha256(RAW_TOKEN.encode("utf-8")).hexdigest()


class FakeTokenVerifier:
    async def verify_token(self, token_hash: str) -> AuthContext | None:
        if token_hash == TOKEN_HASH:
            return AuthContext(tenant_id=TENANT_A)
        return None


class FakeTelemetryStorage:
    def __init__(self) -> None:
        self.log_calls: list[tuple[UUID, str | None, str | None, str | None, int, int]] = []
        self.host_calls: list[tuple[UUID, int]] = []

    async def query_series(
        self,
        tenant_id: UUID,
        metric_name: str,
        host_id: str | None,
        window_minutes: int,
    ) -> list[MetricPoint]:
        return []

    async def query_samples_since(
        self,
        tenant_id: UUID,
        metric_name: str,
        host_id: str | None,
        since_ts: datetime,
    ) -> list[MetricPoint]:
        return []

    async def query_logs(
        self,
        tenant_id: UUID,
        host_id: str | None,
        severity: str | None,
        search: str | None,
        window_minutes: int,
        limit: int,
    ) -> list[LogEntry]:
        self.log_calls.append((tenant_id, host_id, severity, search, window_minutes, limit))
        return [
            LogEntry(
                timestamp=datetime(2026, 12, 5, 11, 0, 0, tzinfo=UTC),
                host_id=host_id or "host-01",
                severity=severity or "error",
                source="/var/log/syslog",
                body="disk usage high",
                attributes={"unit": "kernel"},
            )
        ]

    async def query_hosts(
        self,
        tenant_id: UUID,
        window_minutes: int,
        include_simulated: bool = False,
    ) -> list[HostSummary]:
        self.host_calls.append((tenant_id, window_minutes))
        items = [
            HostSummary(
                host_id="host-01",
                last_seen=datetime(2026, 12, 5, 11, 5, 0, tzinfo=UTC),
                series_count=4,
                status="online",
                metrics_per_sec=12.5,
                source="agent",
            ),
            HostSummary(
                host_id="load-host-01",
                last_seen=datetime(2026, 12, 5, 11, 5, 0, tzinfo=UTC),
                series_count=2,
                status="online",
                metrics_per_sec=50.0,
                source="load-test",
            ),
        ]
        if include_simulated:
            return items
        return [h for h in items if h.source not in ("load-test", "simulated")]


class FakeAlertStore:
    def __init__(self) -> None:
        self.rules: dict[UUID, AlertRule] = {}
        self.webhooks: dict[UUID, WebhookTarget] = {}
        inc_id = UUID("11111111-1111-1111-1111-111111111111")
        self.incidents: dict[UUID, Incident] = {
            inc_id: Incident(
                id=inc_id,
                tenant_id=TENANT_A,
                title="High CPU on host-01",
                status="open",
                severity="critical",
                host_id="host-01",
                summary="avg(system.cpu.utilization)=0.95 > 0.85 over 300s",
                created_at=datetime(2026, 12, 5, 11, 0, 0, tzinfo=UTC),
            )
        }

    async def list_rules(self, tenant_id: UUID) -> list[AlertRule]:
        return [r for r in self.rules.values() if r.tenant_id == tenant_id]

    async def create_rule(self, tenant_id: UUID, body: AlertRuleCreate) -> AlertRule:
        now = datetime.now(UTC)
        rule = AlertRule(
            id=uuid4(),
            tenant_id=tenant_id,
            name=body.name,
            metric_name=body.metric_name,
            operator=body.operator,
            threshold=body.threshold,
            window_seconds=body.window_seconds,
            aggregation=body.aggregation,
            severity=body.severity,
            enabled=body.enabled,
            created_at=now,
            updated_at=now,
        )
        self.rules[rule.id] = rule
        return rule

    async def update_rule(
        self, tenant_id: UUID, rule_id: UUID, body: AlertRuleUpdate
    ) -> AlertRule | None:
        existing = self.rules.get(rule_id)
        if existing is None or existing.tenant_id != tenant_id:
            return None
        updated = existing.model_copy(
            update={**body.model_dump(exclude_unset=True), "updated_at": datetime.now(UTC)}
        )
        self.rules[rule_id] = updated
        return updated

    async def delete_rule(self, tenant_id: UUID, rule_id: UUID) -> bool:
        existing = self.rules.get(rule_id)
        if existing is None or existing.tenant_id != tenant_id:
            return False
        del self.rules[rule_id]
        return True

    async def list_webhooks(self, tenant_id: UUID) -> list[WebhookTarget]:
        return [w for w in self.webhooks.values() if w.tenant_id == tenant_id]

    async def create_webhook(self, tenant_id: UUID, body: WebhookCreate) -> WebhookTarget:
        target = WebhookTarget(
            id=uuid4(),
            tenant_id=tenant_id,
            name=body.name,
            url=body.url,
            secret_ref=body.secret_ref,
            enabled=body.enabled,
            created_at=datetime.now(UTC),
        )
        self.webhooks[target.id] = target
        return target

    async def delete_webhook(self, tenant_id: UUID, webhook_id: UUID) -> bool:
        existing = self.webhooks.get(webhook_id)
        if existing is None or existing.tenant_id != tenant_id:
            return False
        del self.webhooks[webhook_id]
        return True

    async def list_incidents(
        self, tenant_id: UUID, status_filter: IncidentStatus | None = None
    ) -> list[Incident]:
        return [
            inc
            for inc in self.incidents.values()
            if inc.tenant_id == tenant_id
            and (status_filter is None or inc.status == status_filter)
        ]

    async def update_incident_status(
        self, tenant_id: UUID, incident_id: UUID, new_status: IncidentStatus
    ) -> Incident | None:
        existing = self.incidents.get(incident_id)
        if existing is None or existing.tenant_id != tenant_id:
            return None
        resolved_at = datetime.now(UTC) if new_status == "resolved" else None
        updated = existing.model_copy(
            update={"status": new_status, "resolved_at": resolved_at}
        )
        self.incidents[incident_id] = updated
        return updated


def _make_client() -> tuple[TestClient, FakeTelemetryStorage, FakeAlertStore]:
    cfg = Settings(
        pg_app_dsn="postgresql://unused",
        ch_host="127.0.0.1",
        ch_port=8123,
        ch_user="default",
        ch_password="",
        ch_db="hummingbird",
        cors_origins=["http://localhost:5173"],
    )
    app = create_app(cfg)
    storage = FakeTelemetryStorage()
    store = FakeAlertStore()
    app.dependency_overrides[get_token_verifier] = lambda: FakeTokenVerifier()
    app.dependency_overrides[get_telemetry_storage] = lambda: storage
    app.dependency_overrides[get_alert_store] = lambda: store
    return TestClient(app), storage, store


def _auth_headers() -> dict[str, str]:
    return {
        "Authorization": f"Bearer {RAW_TOKEN}",
        "X-Tenant-ID": str(TENANT_SPOOF),
    }


def test_logs_and_hosts_enforce_tenant_and_ignore_spoof_header() -> None:
    client, storage, _ = _make_client()

    hosts_resp = client.get("/api/v1/hosts", params={"window": "15m"}, headers=_auth_headers())
    assert hosts_resp.status_code == 200
    assert hosts_resp.json()["tenant_id"] == str(TENANT_A)
    assert hosts_resp.json()["hosts"][0]["host_id"] == "host-01"
    assert storage.host_calls == [(TENANT_A, 15)]

    logs_resp = client.get(
        "/api/v1/logs/query",
        params={"host_id": "host-01", "severity": "error", "search": "disk", "limit": 50},
        headers=_auth_headers(),
    )
    assert logs_resp.status_code == 200
    assert logs_resp.json()["tenant_id"] == str(TENANT_A)
    assert logs_resp.json()["logs"][0]["body"] == "disk usage high"
    assert storage.log_calls == [(TENANT_A, "host-01", "error", "disk", 60, 50)]


def test_alert_rules_crud_and_validation() -> None:
    client, _, _ = _make_client()

    bad = client.post(
        "/api/v1/alerts/rules",
        json={
            "name": "Bad rule",
            "metric_name": "cpu",
            "operator": "LIKE",
            "threshold": 0.9,
            "aggregation": "avg",
        },
        headers=_auth_headers(),
    )
    assert bad.status_code == 422

    created = client.post(
        "/api/v1/alerts/rules",
        json={
            "name": "High CPU",
            "metric_name": "system.cpu.utilization",
            "operator": ">",
            "threshold": 0.85,
            "window_seconds": 300,
            "aggregation": "avg",
            "severity": "critical",
        },
        headers=_auth_headers(),
    )
    assert created.status_code == 201
    rule_id = created.json()["id"]

    listed = client.get("/api/v1/alerts/rules", headers=_auth_headers())
    assert listed.status_code == 200
    assert len(listed.json()["rules"]) == 1

    patched = client.patch(
        f"/api/v1/alerts/rules/{rule_id}",
        json={"enabled": False, "threshold": 0.9},
        headers=_auth_headers(),
    )
    assert patched.status_code == 200
    assert patched.json()["enabled"] is False
    assert patched.json()["threshold"] == 0.9

    deleted = client.delete(f"/api/v1/alerts/rules/{rule_id}", headers=_auth_headers())
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True


def test_incidents_patch_and_post_transitions() -> None:
    client, _, _ = _make_client()
    inc_id = "11111111-1111-1111-1111-111111111111"

    listed = client.get("/api/v1/incidents", headers=_auth_headers())
    assert listed.status_code == 200
    assert listed.json()["incidents"][0]["status"] == "open"

    ack_patch = client.patch(
        f"/api/v1/incidents/{inc_id}",
        json={"status": "acknowledged"},
        headers=_auth_headers(),
    )
    assert ack_patch.status_code == 200
    assert ack_patch.json()["status"] == "acknowledged"

    res_post = client.post(f"/api/v1/incidents/{inc_id}/resolve", headers=_auth_headers())
    assert res_post.status_code == 200
    assert res_post.json()["status"] == "resolved"
    assert res_post.json()["resolved_at"] is not None

    ack_post = client.post(f"/api/v1/incidents/{inc_id}/acknowledge", headers=_auth_headers())
    assert ack_post.status_code == 200
    assert ack_post.json()["status"] == "acknowledged"


@pytest.mark.parametrize(
    "bad_url",
    [
        "http://127.0.0.1/hook",
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.5/hook",
        "http://172.16.0.1/hook",
        "http://192.168.1.10/hook",
        "http://[::1]/hook",
        "file:///etc/passwd",
        "ftp://example.com/hook",
    ],
)
def test_ssrf_blocks_private_loopback_link_local_and_bad_schemes(bad_url: str) -> None:
    with pytest.raises(SSRFValidationError):
        validate_webhook_url(bad_url)


def test_ssrf_allows_private_only_when_explicitly_enabled() -> None:
    assert validate_webhook_url("http://127.0.0.1/hook", allow_private=True) == "http://127.0.0.1/hook"


def test_webhook_endpoint_blocks_ssrf_and_accepts_public_ip(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, _, _ = _make_client()

    blocked = client.post(
        "/api/v1/alerts/webhooks",
        json={"name": "imds", "url": "http://169.254.169.254/latest/meta-data/"},
        headers=_auth_headers(),
    )
    assert blocked.status_code == 422

    def fake_getaddrinfo(
        host: str, port: Any, type: int = 0
    ) -> list[tuple[Any, ...]]:
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))]

    monkeypatch.setattr(socket, "getaddrinfo", fake_getaddrinfo)
    ok = client.post(
        "/api/v1/alerts/webhooks",
        json={"name": "pagerduty", "url": "https://hooks.example.com/alert"},
        headers=_auth_headers(),
    )
    assert ok.status_code == 201
    assert ok.json()["url"] == "https://hooks.example.com/alert"


@pytest.mark.anyio
async def test_evaluator_sets_rls_deduplicates_and_dispatches_ssrf_safe_webhooks(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    executed_sql: list[tuple[str, Any]] = []
    inserted_incidents: list[tuple[Any, ...]] = []
    webhook_posts: list[dict[str, Any]] = []
    rule_id = uuid4()

    class FakeCursor:
        def __init__(self) -> None:
            self._rows: list[tuple[Any, ...]] = []
            self._one: tuple[Any, ...] | None = None

        def __enter__(self) -> FakeCursor:
            return self

        def __exit__(self, *args: Any) -> None:
            return None

        def execute(self, sql: str, params: Any = None) -> None:
            executed_sql.append((sql.strip(), params))
            if "list_active_tenant_ids" in sql:
                self._rows = [(TENANT_A,)]
            elif "FROM alert_rules" in sql:
                self._rows = [
                    (
                        rule_id,
                        "High CPU",
                        "system.cpu.utilization",
                        ">",
                        0.8,
                        300,
                        "avg",
                        "critical",
                    )
                ]
            elif "FROM webhook_targets" in sql:
                self._rows = [
                    ("https://hooks.example.com/notify",),
                    ("http://127.0.0.1/blocked",),
                ]
            elif "INSERT INTO incidents" in sql:
                if len(inserted_incidents) == 0:
                    inc_id = uuid4()
                    inserted_incidents.append(params)
                    self._one = (inc_id,)
                else:
                    # Simulate ON CONFLICT DO NOTHING deduplication on second cycle
                    self._one = None

        def fetchall(self) -> list[tuple[Any, ...]]:
            return self._rows

        def fetchone(self) -> tuple[Any, ...] | None:
            return self._one

    class FakeConn:
        def cursor(self) -> FakeCursor:
            return FakeCursor()

        @contextmanager
        def transaction(self) -> Any:
            yield self

    @contextmanager
    def fake_pg_connect(_dsn: str) -> Any:
        yield FakeConn()

    class FakeCHResult:
        result_rows = [("host-01", 0.92)]

    class FakeCHClient:
        def __init__(self) -> None:
            self.queries: list[tuple[str, dict[str, Any]]] = []

        def query(self, sql: str, parameters: dict[str, Any]) -> FakeCHResult:
            self.queries.append((sql, parameters))
            return FakeCHResult()

        def close(self) -> None:
            return None

    ch_client = FakeCHClient()

    def fake_getaddrinfo(
        host: str, port: Any, type: int = 0
    ) -> list[tuple[Any, ...]]:
        if host == "127.0.0.1":
            return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("127.0.0.1", 80))]
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))]

    monkeypatch.setattr(socket, "getaddrinfo", fake_getaddrinfo)

    def handler(request: httpx.Request) -> httpx.Response:
        webhook_posts.append({"url": str(request.url), "body": request.read().decode("utf-8")})
        return httpx.Response(200, json={"ok": True})

    cfg = Settings(
        pg_app_dsn="postgresql://unused",
        ch_host="127.0.0.1",
        ch_port=8123,
        ch_user="default",
        ch_password="",
        ch_db="hummingbird",
        cors_origins=["http://localhost:5173"],
    )

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http_client:
        first = await evaluate_once(
            cfg,
            pg_connect=fake_pg_connect,
            ch_connect=lambda _cfg: ch_client,
            http_client=http_client,
            allow_private_webhooks=False,
        )
        second = await evaluate_once(
            cfg,
            pg_connect=fake_pg_connect,
            ch_connect=lambda _cfg: ch_client,
            http_client=http_client,
            allow_private_webhooks=False,
        )

    assert len(first) == 1
    assert first[0].host_id == "host-01"
    # Only the public webhook was dispatched; 127.0.0.1 was blocked by SSRF guard
    assert first[0].webhooks_dispatched == 1
    assert len(webhook_posts) == 1
    assert webhook_posts[0]["url"] == "https://hooks.example.com/notify"

    # Second cycle deduplicated the open incident
    assert second == []
    # RLS set_config was executed
    assert any(
        "set_config('app.tenant_id'" in sql and params == (str(TENANT_A),)
        for sql, params in executed_sql
    )
    # ClickHouse query used parameterized tenant_id and metric_name
    assert ch_client.queries[0][1]["tenant_id"] == str(TENANT_A)
    assert ch_client.queries[0][1]["metric_name"] == "system.cpu.utilization"


def test_compute_host_status_thresholds() -> None:
    now = datetime(2026, 12, 6, 12, 0, 0, tzinfo=UTC)
    assert _compute_host_status(now - timedelta(seconds=30), now=now) == "online"
    assert _compute_host_status(now - timedelta(minutes=2), now=now) == "online"
    assert _compute_host_status(now - timedelta(minutes=2, seconds=1), now=now) == "stale"
    assert _compute_host_status(now - timedelta(minutes=15), now=now) == "stale"
    assert _compute_host_status(now - timedelta(minutes=15, seconds=1), now=now) == "offline"
    assert _compute_host_status(datetime(2026, 12, 6, 11, 59, 0), now=now) == "online"


def test_hosts_endpoint_filters_simulated_and_serializes_status_and_mps() -> None:
    client, _, _ = _make_client()

    default_resp = client.get("/api/v1/hosts", params={"window": "1h"}, headers=_auth_headers())
    assert default_resp.status_code == 200
    default_hosts = default_resp.json()["hosts"]
    assert len(default_hosts) == 1
    assert default_hosts[0]["host_id"] == "host-01"
    assert default_hosts[0]["status"] == "online"
    assert default_hosts[0]["metrics_per_sec"] == 12.5
    assert default_hosts[0]["source"] == "agent"

    sim_resp = client.get(
        "/api/v1/hosts",
        params={"window": "1h", "include_simulated": "true"},
        headers=_auth_headers(),
    )
    assert sim_resp.status_code == 200
    sim_hosts = sim_resp.json()["hosts"]
    assert [h["host_id"] for h in sim_hosts] == ["host-01", "load-host-01"]
    assert sim_hosts[1]["source"] == "load-test"
    assert sim_hosts[1]["metrics_per_sec"] == 50.0


@pytest.mark.anyio
async def test_evaluate_once_suppresses_hosts_under_active_maintenance_window() -> None:
    rule_id = uuid4()
    inserted_incidents: list[tuple[Any, ...]] = []
    webhook_posts: list[str] = []

    class FakeCursor:
        def __init__(self) -> None:
            self._rows: list[tuple[Any, ...]] = []
            self._one: tuple[Any, ...] | None = None

        def __enter__(self) -> FakeCursor:
            return self

        def __exit__(self, *_args: object) -> None:
            return None

        def execute(self, sql: str, params: tuple[Any, ...] | None = None) -> None:
            self._rows = []
            self._one = None
            if "list_active_tenant_ids" in sql:
                self._rows = [(TENANT_A,)]
            elif "FROM alert_rules" in sql:
                self._rows = [
                    (
                        rule_id,
                        "High CPU",
                        "system.cpu.utilization",
                        ">",
                        0.8,
                        300,
                        "avg",
                        "critical",
                    )
                ]
            elif "FROM webhook_targets" in sql:
                self._rows = [("https://hooks.example.com/notify",)]
            elif "FROM maintenance_windows" in sql:
                self._rows = [
                    ("host", "host-muted-direct"),
                    ("group", "prod-db"),
                    ("tag", "env=staging"),
                ]
            elif "FROM host_metadata" in sql:
                self._rows = [
                    ("host-muted-group", "prod-db", {}),
                    ("host-muted-tag", None, {"env": "staging"}),
                    ("host-active", "prod-web", {"env": "prod"}),
                ]
            elif "INSERT INTO incidents" in sql:
                inserted_incidents.append(params or ())
                self._one = (uuid4(),)

        def fetchall(self) -> list[tuple[Any, ...]]:
            return self._rows

        def fetchone(self) -> tuple[Any, ...] | None:
            return self._one

    class FakeConn:
        def cursor(self) -> FakeCursor:
            return FakeCursor()

        @contextmanager
        def transaction(self) -> Any:
            yield self

    @contextmanager
    def fake_pg_connect(_dsn: str) -> Any:
        yield FakeConn()

    class FakeCHResult:
        result_rows = [
            ("host-muted-direct", 0.95),
            ("host-muted-group", 0.96),
            ("host-muted-tag", 0.97),
            ("host-active", 0.91),
        ]

    class FakeCHClient:
        def query(self, _sql: str, parameters: dict[str, Any]) -> FakeCHResult:
            return FakeCHResult()

        def close(self) -> None:
            return None

    def handler(request: httpx.Request) -> httpx.Response:
        webhook_posts.append(str(request.url))
        return httpx.Response(200, json={"ok": True})

    cfg = Settings(
        pg_app_dsn="postgresql://unused",
        ch_host="127.0.0.1",
        ch_port=8123,
        ch_user="default",
        ch_password="",
        ch_db="hummingbird",
        cors_origins=["http://localhost:5173"],
    )

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http_client:
        # Mock DNS to avoid external lookup during webhook SSRF check
        import unittest.mock as _mock

        with _mock.patch(
            "socket.getaddrinfo",
            return_value=[(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))],
        ):
            triggered = await evaluate_once(
                cfg,
                pg_connect=fake_pg_connect,
                ch_connect=lambda _cfg: FakeCHClient(),
                http_client=http_client,
                allow_private_webhooks=False,
            )

    # Only host-active fires; the 3 hosts under host/group/tag maintenance windows are suppressed
    assert len(triggered) == 1
    assert triggered[0].host_id == "host-active"
    assert len(inserted_incidents) == 1
    assert len(webhook_posts) == 1
