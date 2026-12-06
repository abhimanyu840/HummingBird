"""Declarative mapping profile schemas, dry-run previewer, and built-in vendor presets."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

VendorFamily = Literal[
    "redfish",
    "hitachi_ops_center",
    "netapp_ontap",
    "switch_rest",
    "custom_json",
]


class AuthConfig(BaseModel):
    type: Literal[
        "none",
        "basic",
        "bearer_static",
        "oauth2_client_credentials",
        "session_login",
    ] = "none"
    login_path: str = Field(default="", max_length=512)
    token_gjson_path: str = Field(default="token", max_length=256)
    header_name: str = Field(default="Authorization", max_length=128)
    header_prefix: str = Field(default="Bearer ", max_length=64)


class PaginationConfig(BaseModel):
    type: Literal["none", "offset", "cursor", "next_link"] = "none"
    next_path: str = Field(default="", max_length=256)
    limit_param: str = Field(default="limit", max_length=64)
    offset_param: str = Field(default="offset", max_length=64)
    max_pages: int = Field(default=25, ge=1, le=100)


class MappingRule(BaseModel):
    array_path: str = Field(default="", max_length=256)
    metric_name: str = Field(min_length=1, max_length=128)
    unit: str = Field(default="", max_length=32)
    kind: Literal["gauge", "counter"] = "gauge"
    value_expr: str = Field(min_length=1, max_length=512)
    timestamp_path: str = Field(default="", max_length=256)
    labels: dict[str, str] = Field(default_factory=dict)


class LabelBudget(BaseModel):
    max_labels: int = Field(default=16, ge=1, le=16)
    max_value_bytes: int = Field(default=128, ge=16, le=128)


class MappingProfileCreate(BaseModel):
    name: str = Field(min_length=1, max_length=128)
    vendor_family: VendorFamily
    description: str = Field(default="", max_length=512)
    auth_config: AuthConfig = Field(default_factory=AuthConfig)
    pagination_config: PaginationConfig = Field(default_factory=PaginationConfig)
    mapping_rules: list[MappingRule] = Field(min_length=1, max_length=128)
    label_budget: LabelBudget = Field(default_factory=LabelBudget)


BUILTIN_PRESETS: tuple[MappingProfileCreate, ...] = (
    MappingProfileCreate(
        name="dmtf-redfish-volume-metrics",
        vendor_family="redfish",
        description="DMTF Redfish / SNIA Swordfish VolumeMetrics & TelemetryService",
        auth_config=AuthConfig(type="basic"),
        pagination_config=PaginationConfig(
            type="next_link", next_path="@odata.nextLink", max_pages=50
        ),
        mapping_rules=[
            MappingRule(
                array_path="Members",
                metric_name="storage.volume.read_iops",
                unit="iops",
                kind="gauge",
                value_expr="ReadIOPS",
                labels={"volume_id": "Id", "volume_name": "Name"},
            ),
            MappingRule(
                array_path="Members",
                metric_name="storage.volume.write_iops",
                unit="iops",
                kind="gauge",
                value_expr="WriteIOPS",
                labels={"volume_id": "Id", "volume_name": "Name"},
            ),
        ],
    ),
    MappingProfileCreate(
        name="hitachi-ops-center-analyzer",
        vendor_family="hitachi_ops_center",
        description="Hitachi VSP / Ops Center Common Services session auth & Analyzer metrics",
        auth_config=AuthConfig(
            type="session_login",
            login_path="/Baseurl/security/v1/sessions",
            token_gjson_path="token",
            header_name="Authorization",
            header_prefix="Bearer ",
        ),
        pagination_config=PaginationConfig(
            type="offset", limit_param="count", offset_param="start", max_pages=50
        ),
        mapping_rules=[
            MappingRule(
                array_path="data",
                metric_name="storage.hitachi.iops",
                unit="iops",
                kind="gauge",
                value_expr="iops",
                timestamp_path="timestamp",
                labels={"storage_serial": "storageSerial", "resource_id": "resourceId"},
            ),
            MappingRule(
                array_path="data",
                metric_name="storage.hitachi.response_time_ms",
                unit="ms",
                kind="gauge",
                value_expr="response_time_ms",
                timestamp_path="timestamp",
                labels={"storage_serial": "storageSerial", "resource_id": "resourceId"},
            ),
        ],
    ),
    MappingProfileCreate(
        name="netapp-ontap-rest",
        vendor_family="netapp_ontap",
        description="NetApp ONTAP 9.8+ REST API volume & node performance metrics",
        auth_config=AuthConfig(type="basic"),
        pagination_config=PaginationConfig(
            type="next_link", next_path="_links.next.href", max_pages=50
        ),
        mapping_rules=[
            MappingRule(
                array_path="records",
                metric_name="storage.ontap.iops.total",
                unit="iops",
                kind="gauge",
                value_expr="iops.total",
                timestamp_path="timestamp",
                labels={"volume_uuid": "uuid", "volume_name": "name"},
            ),
            MappingRule(
                array_path="records",
                metric_name="storage.ontap.latency.total_us",
                unit="us",
                kind="gauge",
                value_expr="latency.total",
                timestamp_path="timestamp",
                labels={"volume_uuid": "uuid", "volume_name": "name"},
            ),
        ],
    ),
    MappingProfileCreate(
        name="switch-cisco-nxapi-arista-eapi",
        vendor_family="switch_rest",
        description="Cisco NX-API / Arista eAPI interface counters over HTTPS JSON",
        auth_config=AuthConfig(type="basic"),
        pagination_config=PaginationConfig(type="none"),
        mapping_rules=[
            MappingRule(
                array_path="result.interfaces",
                metric_name="switch.interface.rx_bps",
                unit="bps",
                kind="gauge",
                value_expr="rxBitRate",
                labels={"interface": "name"},
            ),
            MappingRule(
                array_path="result.interfaces",
                metric_name="switch.interface.tx_bps",
                unit="bps",
                kind="gauge",
                value_expr="txBitRate",
                labels={"interface": "name"},
            ),
        ],
    ),
    MappingProfileCreate(
        name="brocade-fos-rest",
        vendor_family="switch_rest",
        description="Brocade SAN Fabric OS REST API Fibre Channel port statistics",
        auth_config=AuthConfig(
            type="session_login",
            login_path="/rest/login",
            token_gjson_path="Authorization",
            header_name="Authorization",
            header_prefix="",
        ),
        pagination_config=PaginationConfig(type="none"),
        mapping_rules=[
            MappingRule(
                array_path="Response.fibrechannel-statistics",
                metric_name="san.fc.rx_frames",
                unit="frames",
                kind="counter",
                value_expr="in-frames",
                labels={"port_name": "name"},
            ),
        ],
    ),
)


def _extract_path(obj: Any, path: str) -> Any:
    """Resolve a simple dot-separated path (e.g., 'iops.total') on nested dicts/lists."""
    if not path:
        return obj
    cur = obj
    for part in path.split("."):
        if isinstance(cur, dict) and part in cur:
            cur = cur[part]
        elif isinstance(cur, list) and part.isdigit():
            idx = int(part)
            cur = cur[idx] if 0 <= idx < len(cur) else None
        else:
            return None
    return cur


def preview_mapping_rules(
    rules: list[MappingRule],
    budget: LabelBudget,
    sample_payload: dict[str, Any] | list[Any],
) -> dict[str, Any]:
    """Dry-run dot-path extraction for MappingRule previews without persisting metrics."""
    samples: list[dict[str, Any]] = []
    warnings: list[str] = []

    for rule in rules:
        items_raw = (
            _extract_path(sample_payload, rule.array_path) if rule.array_path else sample_payload
        )
        if items_raw is None:
            warnings.append(
                f"Rule {rule.metric_name!r}: array_path {rule.array_path!r} matched nothing"
            )
            continue
        items = items_raw if isinstance(items_raw, list) else [items_raw]

        for idx, item in enumerate(items[:200]):
            raw_val = _extract_path(item, rule.value_expr)
            if raw_val is None or isinstance(raw_val, bool):
                warnings.append(
                    f"Rule {rule.metric_name!r} item[{idx}]: "
                    f"value_expr {rule.value_expr!r} not numeric"
                )
                continue
            try:
                num_val = float(raw_val)
            except (TypeError, ValueError):
                warnings.append(
                    f"Rule {rule.metric_name!r} item[{idx}]: non-numeric value {raw_val!r}"
                )
                continue

            labels: dict[str, str] = {}
            for k, v_path in rule.labels.items():
                if len(labels) >= budget.max_labels:
                    warnings.append(
                        f"Rule {rule.metric_name!r}: label budget max_labels={budget.max_labels} "
                        "reached"
                    )
                    break
                lv = _extract_path(item, v_path)
                if lv is not None:
                    encoded = str(lv).encode("utf-8")[: budget.max_value_bytes]
                    labels[k] = encoded.decode("utf-8", errors="ignore")

            ts = _extract_path(item, rule.timestamp_path) if rule.timestamp_path else None
            samples.append(
                {
                    "metric_name": rule.metric_name,
                    "unit": rule.unit,
                    "kind": rule.kind,
                    "value": num_val,
                    "timestamp": ts,
                    "labels": labels,
                }
            )

    return {"samples": samples, "warnings": warnings}
