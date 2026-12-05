"""Local mock ManageEngine OpManager REST server for tests and E2E."""

from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import parse_qs, urlparse

DEFAULT_OPMANAGER_DEVICES: list[dict[str, Any]] = [
    {
        "name": "core-sw-01.net.internal",
        "displayName": "Core Switch 01",
        "ipAddress": "10.20.5.1",
        "type": "Switch",
        "sysDescr": "Cisco IOS XR",
        "osType": "IOS",
    },
    {
        "name": "web-01.prod.internal",
        "displayName": "web-01.prod.internal",
        "ipAddress": "10.20.1.10",
        "type": "Server",
        "sysDescr": "Linux web-01",
        "osType": "Linux",
    },
]

DEFAULT_OPMANAGER_INTERFACES: list[dict[str, Any]] = [
    {
        "name": "Gi0/0/1",
        "displayName": "Gi0/0/1",
        "deviceName": "core-sw-01.net.internal",
        "connectedDeviceName": "web-01.prod.internal",
        "ipAddress": "10.20.5.2",
    }
]

DEFAULT_OPMANAGER_ALARMS: list[dict[str, Any]] = [
    {
        "alarmId": "ALM-1001",
        "severity": "Critical",
        "message": "High packet loss on Gi0/0/1",
        "deviceName": "core-sw-01.net.internal",
        "modTime": "2026-12-05T12:00:00Z",
    }
]


class MockOpManagerServer:
    """In-process ThreadingHTTPServer serving OpManager REST endpoints."""

    def __init__(
        self,
        *,
        host: str = "127.0.0.1",
        port: int = 0,
        devices: list[dict[str, Any]] | None = None,
        interfaces: list[dict[str, Any]] | None = None,
        alarms: list[dict[str, Any]] | None = None,
    ) -> None:
        self._host = host
        self._port = port
        self.devices = (
            list(devices) if devices is not None else list(DEFAULT_OPMANAGER_DEVICES)
        )
        self.interfaces = (
            list(interfaces) if interfaces is not None else list(DEFAULT_OPMANAGER_INTERFACES)
        )
        self.alarms = list(alarms) if alarms is not None else list(DEFAULT_OPMANAGER_ALARMS)
        self._server: ThreadingHTTPServer | None = None
        self._thread: threading.Thread | None = None

    @property
    def base_url(self) -> str:
        if self._server is None:
            raise RuntimeError("MockOpManagerServer is not started")
        addr, port = self._server.server_address[:2]
        return f"http://{addr}:{port}"

    def start(self) -> MockOpManagerServer:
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
                rows_limit = int(qs.get("rows", ["200"])[0])
                page = int(qs.get("page", ["1"])[0])
                start_idx = max(0, (page - 1) * rows_limit)

                if parsed.path == "/api/json/device/listDevices":
                    source = parent.devices
                elif parsed.path == "/api/json/device/listInterfaces":
                    source = parent.interfaces
                elif parsed.path == "/api/json/alarm/listAlarms":
                    source = parent.alarms
                else:
                    self._send_json(404, {"error": "Not found"})
                    return

                chunk = source[start_idx : start_idx + rows_limit]
                self._send_json(200, {"rows": chunk, "total": len(source)})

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

    def __enter__(self) -> MockOpManagerServer:
        return self.start()

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        self.stop()
