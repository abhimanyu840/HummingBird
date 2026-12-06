"""Phase 4: SSRF, SAML, Injection, Enrollment Race & Secrets Hygiene Security Tests."""

from __future__ import annotations

import base64
from concurrent.futures import ThreadPoolExecutor

import httpx
import pytest

from conftest import unique_suffix

SSRF_URLS = [
    "http://127.0.0.1:8080/internal",
    "http://localhost:9000/admin",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]:8000/healthz",
    "http://0.0.0.0:8000/",
    "http://2130706433/",  # decimal 127.0.0.1
    "http://0x7f000001/",  # hex 127.0.0.1
    "http://user:pass@127.0.0.1:8080/",
    "file:///etc/passwd",
    "gopher://127.0.0.1:6379/_INFO",
]


@pytest.mark.parametrize("bad_url", SSRF_URLS)
def test_ssrf_blocked_on_webhook_and_datasource(
    http_client: httpx.Client,
    api_base_url: str,
    tokens_a: dict[str, str],
    bad_url: str,
) -> None:
    hdrs = {"Authorization": f"Bearer {tokens_a['operator']}"}
    r_hook = http_client.post(
        f"{api_base_url}/api/v1/alerts/webhooks",
        headers={"Authorization": f"Bearer {tokens_a['admin']}"},
        json={"name": "ssrf-hook", "url": bad_url},
    )
    assert r_hook.status_code in (400, 422), f"Webhook allowed {bad_url}: {r_hook.status_code}"

    r_src = http_client.post(
        f"{api_base_url}/api/v1/connections/sources",
        headers=hdrs,
        json={"kind": "clickhouse", "name": "ssrf-src", "endpoint_url": bad_url},
    )
    assert r_src.status_code in (400, 422), f"Source allowed {bad_url}: {r_src.status_code}"


@pytest.mark.parametrize(
    "saml_xml",
    [
        # XXE payload
        '<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><Response>&xxe;</Response>',
        # Unsigned assertion
        '<samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion"><saml:Assertion><saml:Subject><saml:NameID>admin@evil</saml:NameID></saml:Subject></saml:Assertion></samlp:Response>',
        # Empty / malformed
        "<not-saml/>",
    ],
)
def test_saml_negative_cases_rejected(
    http_client: httpx.Client,
    api_base_url: str,
    saml_xml: str,
) -> None:
    b64 = base64.b64encode(saml_xml.encode("utf-8")).decode("ascii")
    r = http_client.post(
        f"{api_base_url}/api/v1/sso/saml/exchange",
        json={"saml_response_b64": b64, "provider_name": "default"},
    )
    assert r.status_code == 401


def test_injection_and_input_limits_do_not_500(
    http_client: httpx.Client,
    api_base_url: str,
    gateway_http_url: str,
    tokens_a: dict[str, str],
) -> None:
    hdrs = {"Authorization": f"Bearer {tokens_a['viewer']}"}

    # SQLi in PromQL label & logs search
    r_pql = http_client.get(
        f"{api_base_url}/api/v1/query",
        params={"query": 'cpu.usage_pct{host_id="\' OR 1=1 --"}'},
        headers=hdrs,
    )
    assert r_pql.status_code in (200, 400, 422)

    r_logs = http_client.get(
        f"{api_base_url}/api/v1/logs/query",
        params={"search": "'; DROP TABLE logs; --"},
        headers=hdrs,
    )
    assert r_logs.status_code == 200

    # Path traversal in JSON ingest slug
    r_trav = http_client.post(
        f"{gateway_http_url}/api/v1/ingest/json/..%2F..%2Fetc%2Fpasswd",
        headers={"Authorization": f"Bearer {tokens_a['admin']}"},
        json={"x": 1},
    )
    assert r_trav.status_code in (400, 404)

    # Deeply nested JSON bomb to gateway
    nested: dict = {"v": 1}
    for _ in range(150):
        nested = {"nested": nested}
    r_nest = http_client.post(
        f"{gateway_http_url}/api/v1/ingest/json",
        headers={"Authorization": f"Bearer {tokens_a['admin']}"},
        json=nested,
    )
    assert r_nest.status_code in (202, 400, 413, 422)


def test_enrollment_token_single_use_under_parallel_race(
    http_client: httpx.Client,
    api_base_url: str,
    tokens_a: dict[str, str],
) -> None:
    tok_resp = http_client.post(
        f"{api_base_url}/api/v1/connections/agents/enrollment-tokens",
        headers={"Authorization": f"Bearer {tokens_a['admin']}"},
        json={"os_target": "linux_amd64", "ttl_seconds": 900},
    )
    assert tok_resp.status_code == 201
    tok_id = tok_resp.json()["id"]
    raw_tok = tok_resp.json()["token"]

    try:
        def redeem(idx: int) -> int:
            with httpx.Client(timeout=10.0) as c:
                r = c.post(
                    f"{api_base_url}/api/v1/connections/agents/enroll",
                    json={
                        "enrollment_token": raw_tok,
                        "host_id": f"race-host-{unique_suffix()}-{idx}",
                        "os_target": "linux_amd64",
                    },
                )
                return r.status_code

        with ThreadPoolExecutor(max_workers=2) as pool:
            statuses = list(pool.map(redeem, [1, 2]))
        assert sorted(statuses) == [200, 409], f"Race failed: {statuses}"
    finally:
        http_client.delete(
            f"{api_base_url}/api/v1/connections/agents/enrollment-tokens/{tok_id}",
            headers={"Authorization": f"Bearer {tokens_a['admin']}"},
        )


def test_cors_and_error_responses_do_not_leak_stack_traces(
    http_client: httpx.Client,
    api_base_url: str,
    tokens_a: dict[str, str],
) -> None:
    r = http_client.options(
        f"{api_base_url}/api/v1/hosts",
        headers={
            "Origin": "https://evil.attacker.example",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert r.headers.get("access-control-allow-origin") != "*"

    r_err = http_client.get(
        f"{api_base_url}/api/v1/metrics/query",
        params={"metric_name": "cpu.usage_pct", "window": "invalid"},
        headers={"Authorization": f"Bearer {tokens_a['viewer']}"},
    )
    assert r_err.status_code == 422
    assert "Traceback" not in r_err.text


def test_gateway_sse_requires_auth_even_with_tenant_id_query(
    http_client: httpx.Client,
    gateway_http_url: str,
    tokens_a: dict[str, str],
    tenant_a_id: str,
    tenant_b_id: str,
) -> None:
    """Regression test for FINDING-01: ?tenant_id= without auth -> 401; mismatched tenant -> 403."""
    r = http_client.get(
        f"{gateway_http_url}/v1/live/stream",
        params={"tenant_id": tenant_a_id},
    )
    assert r.status_code == 401

    r_mismatch = http_client.get(
        f"{gateway_http_url}/v1/live/stream",
        params={"tenant_id": tenant_b_id},
        headers={"Authorization": f"Bearer {tokens_a['admin']}"},
    )
    assert r_mismatch.status_code == 403


def test_secret_ref_strict_allowlist_and_scrubbing(
    http_client: httpx.Client,
    api_base_url: str,
    tokens_a: dict[str, str],
) -> None:
    """Regression test for FINDING-07: inline secrets rejected (422) and never echoed."""
    hdrs = {"Authorization": f"Bearer {tokens_a['operator']}"}
    for bad in ("sk-plaintext-inline-secret-12345", "hunter2", "Bearer abcdef"):
        r = http_client.post(
            f"{api_base_url}/api/v1/connections/sources",
            headers=hdrs,
            json={
                "kind": "clickhouse",
                "name": "bad-secret",
                "endpoint_url": "https://93.184.216.34/ch",
                "secret_ref": bad,
            },
        )
        assert r.status_code == 422, f"Expected 422 for {bad}, got {r.status_code}"
        assert bad not in r.text

    ok = http_client.post(
        f"{api_base_url}/api/v1/connections/sources",
        headers=hdrs,
        json={
            "kind": "clickhouse",
            "name": f"vault-ok-{unique_suffix()}",
            "endpoint_url": "https://93.184.216.34/ch",
            "secret_ref": "vault://kv/prod/ontap#password",
        },
    )
    assert ok.status_code == 201, ok.text
    sid = ok.json()["id"]
    http_client.delete(f"{api_base_url}/api/v1/connections/sources/{sid}", headers=hdrs)


def test_api_token_lifecycle_and_immediate_revocation(
    http_client: httpx.Client,
    api_base_url: str,
    tokens_a: dict[str, str],
) -> None:
    """Regression test for FINDING-05: create/list/use/revoke API token."""
    adm = {"Authorization": f"Bearer {tokens_a['admin']}"}
    created = http_client.post(
        f"{api_base_url}/api/v1/auth/tokens",
        headers=adm,
        json={"name": f"e2e-tok-{unique_suffix()}", "role": "viewer", "ttl_days": 7},
    )
    assert created.status_code == 201, created.text
    data = created.json()
    raw_tok = data["token"]
    tok_id = data["id"]
    assert raw_tok.startswith("hb_")

    # Use new token
    assert (
        http_client.get(
            f"{api_base_url}/api/v1/hosts",
            headers={"Authorization": f"Bearer {raw_tok}"},
        ).status_code
        == 200
    )

    # List never returns raw token
    listed = http_client.get(f"{api_base_url}/api/v1/auth/tokens", headers=adm)
    assert listed.status_code == 200
    assert raw_tok not in listed.text

    # Revoke -> immediate 401
    rev = http_client.delete(f"{api_base_url}/api/v1/auth/tokens/{tok_id}", headers=adm)
    assert rev.status_code == 200
    assert rev.json()["deleted"] is True

    assert (
        http_client.get(
            f"{api_base_url}/api/v1/hosts",
            headers={"Authorization": f"Bearer {raw_tok}"},
        ).status_code
        == 401
    )


def test_readyz_returns_200_when_dependencies_healthy(
    http_client: httpx.Client,
    api_base_url: str,
) -> None:
    r = http_client.get(f"{api_base_url}/readyz")
    assert r.status_code == 200
    assert r.json() == {"status": "ready"}
    assert "x-request-id" in {k.lower() for k in r.headers}
