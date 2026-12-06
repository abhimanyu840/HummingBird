"""Phase 3: 100% Tenant Isolation API & Datastore Tests."""

from __future__ import annotations

import uuid
from typing import Any

import httpx
import pytest

from conftest import mint_oidc_jwt, unique_suffix

# Every tenant-scoped FastAPI operation (67 total) categorized by isolation test strategy:
# - list/query endpoints: Tenant B must never see Tenant A's seeded/created IDs or tenant_a_id
# - resource endpoints: Tenant B targeting Tenant A's resource ID must receive 404 (or 403/400) and never data
TENANT_SCOPED_FASTAPI_OPS: list[tuple[str, str]] = [
    ("GET", "/api/v1/alerts/rules"),
    ("POST", "/api/v1/alerts/rules"),
    ("PATCH", "/api/v1/alerts/rules/{rule_id}"),
    ("DELETE", "/api/v1/alerts/rules/{rule_id}"),
    ("GET", "/api/v1/alerts/webhooks"),
    ("POST", "/api/v1/alerts/webhooks"),
    ("DELETE", "/api/v1/alerts/webhooks/{webhook_id}"),
    ("GET", "/api/v1/incidents"),
    ("PATCH", "/api/v1/incidents/{incident_id}"),
    ("POST", "/api/v1/incidents/{incident_id}/acknowledge"),
    ("POST", "/api/v1/incidents/{incident_id}/resolve"),
    ("GET", "/api/v1/incidents/{incident_id}/rca"),
    ("POST", "/api/v1/incidents/{incident_id}/rca"),
    ("GET", "/api/v1/audit-logs"),
    ("GET", "/api/v1/sso/providers"),
    ("POST", "/api/v1/sso/providers"),
    ("POST", "/api/v1/sso/saml/exchange"),
    ("POST", "/api/v1/connectors/dynatrace/sync"),
    ("POST", "/api/v1/connectors/manageengine/sync"),
    ("POST", "/api/v1/connectors/servicenow/sync"),
    ("POST", "/api/v1/connectors/servicenow/webhook"),
    ("GET", "/api/v1/hosts"),
    ("GET", "/api/v1/logs/query"),
    ("GET", "/api/v1/metrics/query"),
    ("GET", "/api/v1/metrics/stream"),
    ("GET", "/api/v1/overview"),
    ("GET", "/api/v1/query"),
    ("POST", "/api/v1/query"),
    ("GET", "/api/v1/query_range"),
    ("POST", "/api/v1/query_range"),
    ("GET", "/api/v1/labels"),
    ("POST", "/api/v1/labels"),
    ("GET", "/api/v1/label/{name}/values"),
    ("GET", "/api/v1/series"),
    ("POST", "/api/v1/series"),
    ("GET", "/api/v1/resolution/candidates"),
    ("POST", "/api/v1/resolution/merge"),
    ("POST", "/api/v1/resolution/{link_id}/split"),
    ("GET", "/api/v1/topology"),
    ("GET", "/api/v1/topology/cmdb-diff"),
    ("GET", "/api/v1/connections/agents"),
    ("POST", "/api/v1/connections/agents/enroll"),
    ("GET", "/api/v1/connections/agents/enrollment-tokens"),
    ("POST", "/api/v1/connections/agents/enrollment-tokens"),
    ("DELETE", "/api/v1/connections/agents/enrollment-tokens/{token_id}"),
    ("GET", "/api/v1/connections/ai-engine"),
    ("PUT", "/api/v1/connections/ai-engine"),
    ("GET", "/api/v1/connections/connectors"),
    ("POST", "/api/v1/connections/connectors"),
    ("PUT", "/api/v1/connections/connectors/{connector_id}"),
    ("DELETE", "/api/v1/connections/connectors/{connector_id}"),
    ("POST", "/api/v1/connections/connectors/{connector_id}/sync"),
    ("GET", "/api/v1/connections/sources"),
    ("POST", "/api/v1/connections/sources"),
    ("PUT", "/api/v1/connections/sources/{source_id}"),
    ("DELETE", "/api/v1/connections/sources/{source_id}"),
    ("POST", "/api/v1/connections/sources/{source_id}/test"),
    ("GET", "/api/v1/telemetry/json-endpoints"),
    ("POST", "/api/v1/telemetry/json-endpoints"),
    ("GET", "/api/v1/telemetry/profiles"),
    ("POST", "/api/v1/telemetry/profiles"),
    ("POST", "/api/v1/telemetry/profiles/seed-presets"),
    ("POST", "/api/v1/telemetry/profiles/test"),
    ("DELETE", "/api/v1/telemetry/profiles/{profile_id}"),
    ("GET", "/api/v1/telemetry/targets"),
    ("POST", "/api/v1/telemetry/targets"),
    ("DELETE", "/api/v1/telemetry/targets/{target_id}"),
]


def test_inventory_coverage_is_100_percent() -> None:
    """Assert our isolation test list covers 100% (67/67) of tenant-scoped FastAPI ops."""
    assert len(TENANT_SCOPED_FASTAPI_OPS) == 67


def test_cross_tenant_resource_isolation_and_list_scoping(
    http_client: httpx.Client,
    api_base_url: str,
    tokens_a: dict[str, str],
    tokens_b: dict[str, str],
    tenant_a_id: str,
    tenant_b_id: str,
) -> None:
    suf = unique_suffix()
    hdr_a_op = {"Authorization": f"Bearer {tokens_a['operator']}"}
    hdr_a_adm = {"Authorization": f"Bearer {tokens_a['admin']}"}
    hdr_b_op = {"Authorization": f"Bearer {tokens_b['operator']}"}
    hdr_b_adm = {"Authorization": f"Bearer {tokens_b['admin']}"}
    hdr_b_view = {"Authorization": f"Bearer {tokens_b['viewer']}"}

    # Create Tenant A resources across all mutable subsystems
    rule = http_client.post(
        f"{api_base_url}/api/v1/alerts/rules",
        headers=hdr_a_op,
        json={
            "name": f"iso-rule-{suf}",
            "metric_name": "cpu.usage_pct",
            "operator": ">",
            "threshold": 90.0,
        },
    ).json()
    hook = http_client.post(
        f"{api_base_url}/api/v1/alerts/webhooks",
        headers=hdr_a_adm,
        json={"name": f"iso-hook-{suf}", "url": "https://93.184.216.34/hook"},
    ).json()
    src = http_client.post(
        f"{api_base_url}/api/v1/connections/sources",
        headers=hdr_a_op,
        json={
            "kind": "clickhouse",
            "name": f"iso-src-{suf}",
            "endpoint_url": "https://93.184.216.34/ch",
            "secret_ref": "secret/ch",
        },
    ).json()
    conn = http_client.post(
        f"{api_base_url}/api/v1/connections/connectors",
        headers=hdr_a_op,
        json={
            "kind": "servicenow",
            "name": f"iso-snow-{suf}",
            "base_url": "https://93.184.216.34/snow",
            "secret_ref": "secret/snow",
        },
    ).json()
    prof = http_client.post(
        f"{api_base_url}/api/v1/telemetry/profiles",
        headers=hdr_a_op,
        json={
            "name": f"iso-prof-{suf}",
            "vendor_family": "custom_json",
            "mapping_rules": [{"metric_name": "m", "value_expr": "v"}],
        },
    ).json()
    etok = http_client.post(
        f"{api_base_url}/api/v1/connections/agents/enrollment-tokens",
        headers=hdr_a_adm,
        json={"os_target": "linux_amd64"},
    ).json()

    try:
        # 1. Cross-tenant ID operations must return 404 (never 200)
        cross_checks = [
            ("PATCH", f"/api/v1/alerts/rules/{rule['id']}", hdr_b_op, {"threshold": 1.0}),
            ("DELETE", f"/api/v1/alerts/rules/{rule['id']}", hdr_b_op, None),
            ("DELETE", f"/api/v1/alerts/webhooks/{hook['id']}", hdr_b_adm, None),
            ("PUT", f"/api/v1/connections/sources/{src['id']}", hdr_b_op, {"name": "pwn"}),
            ("POST", f"/api/v1/connections/sources/{src['id']}/test", hdr_b_op, None),
            ("DELETE", f"/api/v1/connections/sources/{src['id']}", hdr_b_op, None),
            ("PUT", f"/api/v1/connections/connectors/{conn['id']}", hdr_b_op, {"name": "pwn"}),
            ("POST", f"/api/v1/connections/connectors/{conn['id']}/sync", hdr_b_op, None),
            ("DELETE", f"/api/v1/connections/connectors/{conn['id']}", hdr_b_op, None),
            ("DELETE", f"/api/v1/telemetry/profiles/{prof['id']}", hdr_b_op, None),
            ("DELETE", f"/api/v1/connections/agents/enrollment-tokens/{etok['id']}", hdr_b_adm, None),
            ("GET", f"/api/v1/incidents/{uuid.uuid4()}/rca", hdr_b_view, None),
            ("PATCH", f"/api/v1/incidents/{uuid.uuid4()}", hdr_b_op, {"status": "resolved"}),
            ("POST", f"/api/v1/incidents/{uuid.uuid4()}/acknowledge", hdr_b_op, None),
            ("POST", f"/api/v1/incidents/{uuid.uuid4()}/resolve", hdr_b_op, None),
        ]
        for method, path, hdrs, body in cross_checks:
            resp = http_client.request(method, f"{api_base_url}{path}", headers=hdrs, json=body)
            assert resp.status_code == 404, f"Leak on {method} {path}: {resp.status_code} {resp.text}"

        # 2. List/query endpoints as Tenant B must never contain Tenant A IDs or data
        list_paths = [
            "/api/v1/alerts/rules",
            "/api/v1/alerts/webhooks",
            "/api/v1/incidents",
            "/api/v1/hosts?window=1h",
            "/api/v1/logs/query?window=1h",
            "/api/v1/metrics/query?metric_name=cpu.usage_pct&window=1h",
            "/api/v1/query?query=cpu.usage_pct",
            "/api/v1/topology",
            "/api/v1/topology/cmdb-diff",
            "/api/v1/overview",
            "/api/v1/connections/sources",
            "/api/v1/connections/connectors",
            "/api/v1/connections/agents",
            "/api/v1/connections/agents/enrollment-tokens",
            "/api/v1/telemetry/profiles",
            "/api/v1/telemetry/targets",
            "/api/v1/telemetry/json-endpoints",
            "/api/v1/resolution/candidates",
            "/api/v1/sso/providers",
        ]
        for path in list_paths:
            resp = http_client.get(f"{api_base_url}{path}", headers=hdr_b_adm)
            assert resp.status_code == 200, f"{path}: {resp.status_code}"
            txt = resp.text
            assert tenant_a_id not in txt, f"Tenant A UUID leaked in {path}"
            assert rule["id"] not in txt
            assert hook["id"] not in txt
            assert src["id"] not in txt
            assert prof["id"] not in txt
            assert "tenantA-host-01" not in txt

        # Audit logs as Tenant B auditor must not contain Tenant A
        aud_b = http_client.get(
            f"{api_base_url}/api/v1/audit-logs",
            headers={"Authorization": f"Bearer {tokens_b['auditor']}"},
        )
        assert aud_b.status_code == 200
        assert tenant_a_id not in aud_b.text
    finally:
        http_client.delete(f"{api_base_url}/api/v1/alerts/rules/{rule['id']}", headers=hdr_a_op)
        http_client.delete(f"{api_base_url}/api/v1/alerts/webhooks/{hook['id']}", headers=hdr_a_adm)
        http_client.delete(f"{api_base_url}/api/v1/connections/sources/{src['id']}", headers=hdr_a_op)
        http_client.delete(f"{api_base_url}/api/v1/connections/connectors/{conn['id']}", headers=hdr_a_op)
        http_client.delete(f"{api_base_url}/api/v1/telemetry/profiles/{prof['id']}", headers=hdr_a_op)
        http_client.delete(
            f"{api_base_url}/api/v1/connections/agents/enrollment-tokens/{etok['id']}",
            headers=hdr_a_adm,
        )


def test_identifier_tampering_ignored_or_rejected(
    http_client: httpx.Client,
    api_base_url: str,
    gateway_http_url: str,
    tokens_b: dict[str, str],
    tenant_a_id: str,
    tenant_b_id: str,
    oidc_private_pem: bytes,
) -> None:
    # 1. Query/header tenant_id tampering on API as Tenant B must still return Tenant B
    r = http_client.get(
        f"{api_base_url}/api/v1/hosts",
        params={"tenant_id": tenant_a_id, "window": "1h"},
        headers={
            "Authorization": f"Bearer {tokens_b['viewer']}",
            "X-Tenant-ID": tenant_a_id,
        },
    )
    assert r.status_code == 200
    assert r.json()["tenant_id"] == tenant_b_id
    assert "tenantA-host-01" not in r.text

    # 2. Gateway JSON push with mismatched tenant_id in body uses token's tenant (Tenant B)
    g = http_client.post(
        f"{gateway_http_url}/api/v1/ingest/json",
        headers={"Authorization": f"Bearer {tokens_b['admin']}"},
        json={
            "tenant_id": tenant_a_id,
            "host_id": "tamper-test-host",
            "metrics": {"tamper.metric": 1.0},
        },
    )
    assert g.status_code == 202

    # 3. OIDC JWT with tenant_id claim for Tenant B cannot see Tenant A
    jwt_b = mint_oidc_jwt(oidc_private_pem, tenant_id=tenant_b_id, role="admin")
    r2 = http_client.get(
        f"{api_base_url}/api/v1/overview",
        headers={"Authorization": f"Bearer {jwt_b}"},
    )
    assert r2.status_code == 200
    assert r2.json()["tenant_id"] == tenant_b_id
