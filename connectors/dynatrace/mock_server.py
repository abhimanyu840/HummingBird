"""Local mock Dynatrace Environment v2 / Smartscape server for tests and E2E."""

from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import parse_qs, urlparse

DEFAULT_DT_ENTITIES: list[dict[str, Any]] = [
    {
        "entityId": "HOST-001",
        "type": "HOST",
        "displayName": "web-01.prod.internal",
        "properties": {
            "ipAddress": ["10.20.1.10"],
            "osType": "LINUX",
            "cloudType": "AWS",
            "awsInstanceId": "i-0web001",
        },
        "fromRelationships": {},
        "toRelationships": {"runsOn": [{"id": "SERVICE-001"}]},
    },
    {
        "entityId": "HOST-002",
        "type": "HOST",
        "displayName": "db-01.prod.internal",
        "properties": {
            "ipAddress": ["10.20.2.20"],
            "osType": "LINUX",
        },
        "fromRelationships": {},
        "toRelationships": {},
    },
    {
        "entityId": "SERVICE-001",
        "type": "SERVICE",
        "displayName": "checkout-api",
        "properties": {"serviceName": "checkout-api"},
        "fromRelationships": {
            "runsOn": [{"id": "HOST-001"}],
            "calls": [{"id": "HOST-002"}],
        },
        "toRelationships": {},
    },
]

DEFAULT_DT_PROBLEMS: list[dict[str, Any]] = [
    {
        "problemId": "P-2601",
        "title": "Database connection pool exhaustion",
        "severityLevel": "RESOURCE_CONTENTION",
        "status": "OPEN",
        "startTime": 1764920000000,
        "affectedEntities": [{"entityId": {"id": "HOST-002", "type": "HOST"}}],
    }
]


class MockDynatraceServer:
    """In-process ThreadingHTTPServer serving Dynatrace Environment v2 endpoints."""

    def __init__(
        self,
        *,
        host: str = "127.0.0.1",
        port: int = 0,
        page_size: int = 100,
        entities: list[dict[str, Any]] | None = None,
        problems: list[dict[str, Any]] | None = None,
    ) -> None:
        self._host = host
        self._port = port
        self.page_size = page_size
        self.entities = list(entities) if entities is not None else list(DEFAULT_DT_ENTITIES)
        self.problems = list(problems) if problems is not None else list(DEFAULT_DT_PROBLEMS)
        self._server: ThreadingHTTPServer | None = None
        self._thread: threading.Thread | None = None

    @property
    def base_url(self) -> str:
        if self._server is None:
            raise RuntimeError("MockDynatraceServer is not started")
        addr, port = self._server.server_address[:2]
        return f"http://{addr}:{port}"

    def start(self) -> MockDynatraceServer:
        parent = self

        class _Handler(BaseHTTPRequestHandler):
            def address_string(self) -> str:
                # Bypass Windows reverse-DNS lookup on 127.0.0.1.
                return self.client_address[0]

            def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
                return

            def do_GET(self) -> None:  # noqa: N802
                parsed = urlparse(self.path)
                qs = parse_qs(parsed.query)
                if parsed.path == "/api/v2/entities":
                    page_sz = int(qs.get("pageSize", [str(parent.page_size)])[0])
                    next_key = qs.get("nextPageKey", ["0"])[0]
                    offset = int(next_key) if next_key.isdigit() else 0
                    chunk = parent.entities[offset : offset + page_sz]
                    body: dict[str, Any] = {"entities": chunk, "totalCount": len(parent.entities)}
                    if offset + page_sz < len(parent.entities):
                        body["nextPageKey"] = str(offset + page_sz)
                    self._send_json(200, body)
                    return

                if parsed.path == "/api/v2/problems":
                    self._send_json(
                        200,
                        {"problems": parent.problems, "totalCount": len(parent.problems)},
                    )
                    return

                if parsed.path == "/api/v2/metrics/query":
                    self._send_json(200, {"result": []})
                    return

                self._send_json(404, {"error": "Not found"})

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

    def __enter__(self) -> MockDynatraceServer:
        return self.start()

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        self.stop()
