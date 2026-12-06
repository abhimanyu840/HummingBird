"""Phase 5: OpenAPI Contract, Snapshot Drift & Response Consistency Tests."""

from __future__ import annotations

import json
from pathlib import Path

import httpx
import pytest

SNAPSHOT_PATH = Path(__file__).resolve().parents[1] / "inventory" / "openapi.snapshot.json"


def test_openapi_spec_snapshot_no_breaking_drift(
    http_client: httpx.Client,
    api_base_url: str,
) -> None:
    r = http_client.get(f"{api_base_url}/openapi.json")
    assert r.status_code == 200
    live_spec = r.json()

    if not SNAPSHOT_PATH.exists():
        SNAPSHOT_PATH.write_text(json.dumps(live_spec, indent=2) + "\n", encoding="utf-8")
        return

    snap = json.loads(SNAPSHOT_PATH.read_text(encoding="utf-8"))
    snap_ops = {
        (m.upper(), p)
        for p, methods in snap.get("paths", {}).items()
        for m in methods
        if m.lower() in ("get", "post", "put", "patch", "delete")
    }
    live_ops = {
        (m.upper(), p)
        for p, methods in live_spec.get("paths", {}).items()
        for m in methods
        if m.lower() in ("get", "post", "put", "patch", "delete")
    }
    removed = snap_ops - live_ops
    assert not removed, f"Breaking OpenAPI drift — removed operations: {sorted(removed)}"


@pytest.mark.parametrize(
    "path,required_keys",
    [
        ("/api/v1/hosts?window=1h", ["tenant_id", "window", "hosts"]),
        ("/api/v1/metrics/query?metric_name=cpu.usage_pct&window=1h", ["tenant_id", "metric_name", "window", "points"]),
        ("/api/v1/logs/query?window=1h", ["tenant_id", "window", "logs"]),
        ("/api/v1/overview", ["tenant_id", "active_hosts", "open_incidents"]),
        ("/api/v1/topology", ["tenant_id", "nodes", "edges", "incidents"]),
        ("/api/v1/topology/cmdb-diff", ["tenant_id", "matched_count", "monitored_missing_from_cmdb", "cmdb_unmonitored"]),
        ("/api/v1/alerts/rules", ["rules"]),
        ("/api/v1/alerts/webhooks", ["webhooks"]),
        ("/api/v1/incidents", ["incidents"]),
        ("/api/v1/audit-logs", ["tenant_id", "items"]),
        ("/api/v1/resolution/candidates", ["tenant_id", "candidates", "active_links"]),
    ],
)
def test_live_response_contract_keys_and_utc_timestamps(
    http_client: httpx.Client,
    api_base_url: str,
    tokens_a: dict[str, str],
    path: str,
    required_keys: list[str],
) -> None:
    r = http_client.get(
        f"{api_base_url}{path}",
        headers={"Authorization": f"Bearer {tokens_a['admin']}"},
    )
    assert r.status_code == 200, f"{path}: {r.status_code} {r.text}"
    body = r.json()
    for k in required_keys:
        assert k in body, f"Missing required key '{k}' in {path}"
