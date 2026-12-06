"""Phase 2: PromQL compatibility & Grafana-style query pattern tests."""

from __future__ import annotations

import time

import httpx
import pytest


def test_promql_instant_and_range_queries(
    http_client: httpx.Client,
    api_base_url: str,
    tokens_a: dict[str, str],
) -> None:
    hdrs = {"Authorization": f"Bearer {tokens_a['viewer']}"}
    now = int(time.time())
    start = now - 3600

    # Instant vector
    r_inst = http_client.get(
        f"{api_base_url}/api/v1/query",
        params={"query": 'cpu.usage_pct{env="e2e"}'},
        headers=hdrs,
    )
    assert r_inst.status_code == 200, r_inst.text
    j_inst = r_inst.json()
    assert j_inst["status"] == "success"
    assert j_inst["data"]["resultType"] == "vector"
    assert len(j_inst["data"]["result"]) >= 1

    # Range query with rate() + sum by
    for expr in (
        'rate(http_requests_total{code="200"}[5m])',
        'sum by (host_id) (cpu.usage_pct{env=~"e2.*"})',
        'cpu.usage_pct{env!="prod",env!~"stag.*"}',
    ):
        r_rng = http_client.get(
            f"{api_base_url}/api/v1/query_range",
            params={"query": expr, "start": start, "end": now, "step": "60s"},
            headers=hdrs,
        )
        assert r_rng.status_code == 200, f"{expr}: {r_rng.text}"
        j_rng = r_rng.json()
        assert j_rng["status"] == "success"
        assert j_rng["data"]["resultType"] == "matrix"


def test_promql_labels_series_and_grafana_pattern(
    http_client: httpx.Client,
    api_base_url: str,
    tokens_a: dict[str, str],
) -> None:
    hdrs = {"Authorization": f"Bearer {tokens_a['viewer']}"}

    r_labels = http_client.get(f"{api_base_url}/api/v1/labels", headers=hdrs)
    assert r_labels.status_code == 200
    assert "__name__" in r_labels.json()["data"]

    r_vals = http_client.get(f"{api_base_url}/api/v1/label/__name__/values", headers=hdrs)
    assert r_vals.status_code == 200
    assert "cpu.usage_pct" in r_vals.json()["data"]

    r_series = http_client.get(
        f"{api_base_url}/api/v1/series", params={"match[]": "cpu.usage_pct"}, headers=hdrs
    )
    assert r_series.status_code == 200
    assert len(r_series.json()["data"]) >= 1

    # Grafana POST form-urlencoded pattern
    now = int(time.time())
    r_graf = http_client.post(
        f"{api_base_url}/api/v1/query_range",
        data={
            "query": "avg(cpu.usage_pct)",
            "start": str(now - 1800),
            "end": str(now),
            "step": "60",
        },
        headers=hdrs,
    )
    assert r_graf.status_code == 200
    assert r_graf.json()["status"] == "success"


@pytest.mark.parametrize(
    "bad_expr",
    [
        "sum(((",
        "unknown_func(cpu.usage_pct)",
        "cpu.usage_pct[5m:1m]",  # subquery
    ],
)
def test_promql_unsupported_or_syntax_error_clean_envelope(
    http_client: httpx.Client,
    api_base_url: str,
    tokens_a: dict[str, str],
    bad_expr: str,
) -> None:
    r = http_client.get(
        f"{api_base_url}/api/v1/query",
        params={"query": bad_expr},
        headers={"Authorization": f"Bearer {tokens_a['viewer']}"},
    )
    assert r.status_code in (400, 422), f"{bad_expr} -> {r.status_code}: {r.text}"
    j = r.json()
    assert j.get("status") == "error"
    assert "errorType" in j and "error" in j
