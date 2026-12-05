"""Lightweight local mock ServiceNow Table API server for tests and E2E verification."""

from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import parse_qs, urlparse

DEFAULT_CI_FIXTURES: list[dict[str, Any]] = [
    {
        "sys_id": "sn-ci-web-01",
        "name": "web-01.prod.internal",
        "fqdn": "web-01.prod.internal",
        "host_name": "web-01",
        "ip_address": "10.20.1.10",
        "sys_class_name": "cmdb_ci_linux_server",
        "operational_status": "1",
        "sys_updated_on": "2026-12-05 10:00:00",
    },
    {
        "sys_id": "sn-ci-api-01",
        "name": "api-01.prod.internal",
        "fqdn": "api-01.prod.internal",
        "host_name": "api-01",
        "ip_address": "10.20.1.11",
        "sys_class_name": "cmdb_ci_linux_server",
        "operational_status": "1",
        "sys_updated_on": "2026-12-05 10:30:00",
    },
    {
        "sys_id": "sn-ci-db-01",
        "name": "db-01.prod.internal",
        "fqdn": "db-01.prod.internal",
        "host_name": "db-01",
        "ip_address": "10.20.2.20",
        "sys_class_name": "cmdb_ci_db_instance",
        "operational_status": "1",
        "sys_updated_on": "2026-12-05 11:15:00",
    },
]

DEFAULT_REL_FIXTURES: list[dict[str, Any]] = [
    {
        "sys_id": "sn-rel-01",
        "parent": {"value": "sn-ci-web-01"},
        "child": {"value": "sn-ci-api-01"},
        "type": {"display_value": "Connects to::Connected by"},
        "sys_updated_on": "2026-12-05 10:30:00",
    },
    {
        "sys_id": "sn-rel-02",
        "parent": {"value": "sn-ci-api-01"},
        "child": {"value": "sn-ci-db-01"},
        "type": {"display_value": "Depends on::Used by"},
        "sys_updated_on": "2026-12-05 11:15:00",
    },
]


def _extract_watermark(sysparm_query: str | None) -> str | None:
    if not sysparm_query:
        return None
    for part in sysparm_query.split("^"):
        if part.startswith("sys_updated_on>="):
            return part[len("sys_updated_on>=") :].strip()
    return None


def _project_fields(row: dict[str, Any], fields_param: str | None) -> dict[str, Any]:
    if not fields_param:
        return dict(row)
    allowed = {f.strip() for f in fields_param.split(",") if f.strip()}
    return {k: v for k, v in row.items() if k in allowed}


class MockServiceNowServer:
    """In-process ThreadingHTTPServer serving /api/now/table/cmdb_ci and cmdb_rel_ci."""

    def __init__(
        self,
        *,
        host: str = "127.0.0.1",
        port: int = 0,
        ci_records: list[dict[str, Any]] | None = None,
        rel_records: list[dict[str, Any]] | None = None,
    ) -> None:
        self._host = host
        self._port = port
        self.ci_records = list(ci_records) if ci_records is not None else list(DEFAULT_CI_FIXTURES)
        self.rel_records = (
            list(rel_records) if rel_records is not None else list(DEFAULT_REL_FIXTURES)
        )
        self._server: ThreadingHTTPServer | None = None
        self._thread: threading.Thread | None = None

    @property
    def base_url(self) -> str:
        if self._server is None:
            raise RuntimeError("MockServiceNowServer is not started")
        addr, port = self._server.server_address[:2]
        return f"http://{addr}:{port}"

    def start(self) -> MockServiceNowServer:
        parent = self

        class _Handler(BaseHTTPRequestHandler):
            def address_string(self) -> str:
                # Bypass Windows reverse-DNS lookup on 127.0.0.1.
                return self.client_address[0]

            def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
                return

            def do_GET(self) -> None:  # noqa: N802
                parsed = urlparse(self.path)
                if parsed.path == "/api/now/table/cmdb_ci":
                    source = parent.ci_records
                elif parsed.path == "/api/now/table/cmdb_rel_ci":
                    source = parent.rel_records
                else:
                    self._send_json(404, {"error": "Not found"})
                    return

                qs = parse_qs(parsed.query)
                query = qs.get("sysparm_query", [None])[0]
                watermark = _extract_watermark(query)
                limit = int(qs.get("sysparm_limit", ["500"])[0])
                offset = int(qs.get("sysparm_offset", ["0"])[0])
                fields = qs.get("sysparm_fields", [None])[0]

                filtered = sorted(
                    (
                        row
                        for row in source
                        if watermark is None or str(row.get("sys_updated_on", "")) >= watermark
                    ),
                    key=lambda r: str(r.get("sys_updated_on", "")),
                )
                sliced = filtered[offset : offset + limit]
                projected = [_project_fields(row, fields) for row in sliced]
                self._send_json(200, {"result": projected})

            def _send_json(self, status: int, body: dict[str, Any]) -> None:
                raw = json.dumps(body).encode("utf-8")
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)

        self._server = ThreadingHTTPServer((self._host, self._port), _Handler)
        self._thread = threading.Thread(target=self._server.serve_forever, daemon=True)
        self._thread.start()
        return self

    def stop(self) -> None:
        if self._server is not None:
            self._server.shutdown()
            self._server.server_close()
            self._server = None
        if self._thread is not None:
            self._thread.join(timeout=2.0)
            self._thread = None

    def __enter__(self) -> MockServiceNowServer:
        return self.start()

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        self.stop()
