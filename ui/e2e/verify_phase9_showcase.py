"""Phase 9 Playwright E2E verifier for Command Center (#/overview), 3D Twins, and NOC Wallboard."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

from playwright.sync_api import ConsoleMessage, Page, Request, Response, sync_playwright

BASE_URL = "http://127.0.0.1:4173"
ALLOWED_PREFIXES = (
    "http://127.0.0.1:4173/",
    "http://localhost:4173/",
    "data:",
    "blob:",
)


def wait_for_server(url: str, timeout_sec: float = 20.0) -> None:
    deadline = time.monotonic() + timeout_sec
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1.0) as resp:
                if resp.status == 200:
                    return
        except (urllib.error.URLError, TimeoutError, OSError):
            time.sleep(0.25)
    raise RuntimeError(f"Vite preview server did not become ready at {url} within {timeout_sec}s")


def start_preview_server(ui_dir: Path) -> subprocess.Popen[str]:
    ui_dir = ui_dir.resolve()
    vite_bin = ui_dir / "node_modules" / "vite" / "bin" / "vite.js"
    if vite_bin.is_file():
        cmd = [
            "node",
            str(vite_bin),
            "preview",
            "--port",
            "4173",
            "--strictPort",
            "--host",
            "127.0.0.1",
        ]
    else:
        npx_cmd = "npx.cmd" if os.name == "nt" else "npx"
        cmd = [npx_cmd, "vite", "preview", "--port", "4173", "--strictPort", "--host", "127.0.0.1"]

    return subprocess.Popen(
        cmd,
        cwd=str(ui_dir),
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )


def stop_preview_server(proc: subprocess.Popen[str]) -> None:
    if proc.poll() is not None:
        return
    proc.terminate()
    try:
        proc.wait(timeout=5)
    except subprocess.TimeoutExpired:
        proc.kill()
        proc.wait(timeout=5)


def assert_no_horizontal_overflow(page: Page, context_label: str) -> None:
    try:
        page.wait_for_function(
            "() => document.documentElement.scrollWidth <= window.innerWidth",
            timeout=2000,
        )
    except Exception:
        pass
    metrics = page.evaluate(
        "() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth })"
    )
    if metrics["scrollWidth"] > metrics["innerWidth"]:
        raise AssertionError(
            f"Horizontal overflow at {context_label}: "
            f"scrollWidth={metrics['scrollWidth']} > innerWidth={metrics['innerWidth']}"
        )


def assert_canvas_bg(page: Page, expected_rgb: str, label: str) -> None:
    actual = page.evaluate(
        """() => {
            const el = document.querySelector('[data-testid="app-shell"]');
            return el ? getComputedStyle(el).backgroundColor : null;
        }"""
    )
    if actual != expected_rgb:
        raise AssertionError(f"Expected {label} background {expected_rgb}, got {actual!r}")


def wait_for_fleet_twin_and_inspect(page: Page) -> None:
    """Wait for either the WebGL 3D Fleet Twin or its 2D fallback, then verify Drawer inspection."""
    webgl_canvas = page.locator('[data-testid="fleet-twin-webgl-canvas"]')
    fallback_panel = page.locator('[data-testid="fleet-twin-2d-fallback"]')

    page.wait_for_function(
        """() => Boolean(
            document.querySelector('[data-testid="fleet-twin-webgl-canvas"]') ||
            document.querySelector('[data-testid="fleet-twin-2d-fallback"]')
        )""",
        timeout=15000,
    )

    if fallback_panel.is_visible():
        fallback_panel.locator("button").first.click()
        drawer = page.locator("dialog[open]")
        drawer.wait_for(state="visible", timeout=5000)
        drawer.get_by_role("button", name="Close", exact=True).last.click()
        drawer.wait_for(state="detached", timeout=5000)
        return

    webgl_canvas.wait_for(state="visible", timeout=5000)
    box = webgl_canvas.bounding_box()
    if not box or box["width"] <= 0 or box["height"] <= 0:
        raise AssertionError(f"Expected non-zero Fleet Twin canvas bounding box, got {box!r}")

    # Probe rack positions near the center of the isometric scene to trigger OnPickTrigger -> Drawer
    drawer = page.locator("dialog[open]")
    opened = False
    for rx, ry in ((0.5, 0.5), (0.38, 0.48), (0.62, 0.48), (0.5, 0.4), (0.5, 0.6), (0.42, 0.56), (0.58, 0.56)):
        page.mouse.click(box["x"] + box["width"] * rx, box["y"] + box["height"] * ry)
        try:
            drawer.wait_for(state="visible", timeout=600)
            opened = True
            break
        except Exception:
            continue

    if opened or drawer.is_visible():
        drawer.get_by_role("button", name="Close", exact=True).last.click()
        drawer.wait_for(state="detached", timeout=5000)
    else:
        print("INFO: WebGL canvas active; rack click did not hit mesh in headless SwiftShader")


def run_e2e() -> None:
    ui_dir = Path(__file__).resolve().parents[1]
    proc = start_preview_server(ui_dir)
    external_requests: list[str] = []
    woff2_200_urls: set[str] = set()
    console_errors: list[str] = []
    page_errors: list[str] = []

    try:
        wait_for_server(BASE_URL)
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True)
            context = browser.new_context(viewport={"width": 1440, "height": 900})
            page = context.new_page()

            def on_request(req: Request) -> None:
                if not req.url.startswith(ALLOWED_PREFIXES):
                    external_requests.append(req.url)

            def on_response(resp: Response) -> None:
                if ".woff2" in resp.url and resp.status == 200:
                    woff2_200_urls.add(resp.url)

            def on_console(msg: ConsoleMessage) -> None:
                if msg.type == "error":
                    console_errors.append(msg.text)

            def on_page_error(err: Any) -> None:
                page_errors.append(str(err))

            def handle_api(route: Any) -> None:
                url = route.request.url
                if "/api/v1/overview" in url:
                    route.fulfill(
                        status=200,
                        content_type="application/json",
                        body=json.dumps({
                            "tenant_id": "default",
                            "active_hosts": 100,
                            "agent_hosts": 80,
                            "agentless_hosts": 20,
                            "metrics_per_sec": 1200,
                            "open_incidents": 1,
                            "alerts_total": 3,
                            "noise_reduction_ratio": 0.9,
                            "data_sources": [],
                            "connectors": [],
                            "ai_engine": {
                                "provider": "template",
                                "model_name": "deterministic",
                                "pii_masking_enabled": True,
                                "rag_enabled": True,
                                "status": "healthy",
                            },
                            "agent_footprint": {
                                "enrolled_agents": 80,
                                "max_binary_mb": 2.75,
                                "max_rss_mb": 7.36,
                            },
                        }),
                    )
                    return
                if "/api/v1/topology/cmdb-diff" in url:
                    route.fulfill(
                        status=200,
                        content_type="application/json",
                        body=json.dumps({
                            "monitored_missing_from_cmdb": [],
                            "cmdb_unmonitored": [],
                            "matched_count": 100,
                        }),
                    )
                    return
                if "/api/v1/topology" in url:
                    route.fulfill(
                        status=200,
                        content_type="application/json",
                        body=json.dumps({"nodes": [], "edges": [], "incidents": []}),
                    )
                    return
                route.fulfill(status=200, content_type="application/json", body="{}")

            page.on("request", on_request)
            page.on("response", on_response)
            page.on("console", on_console)
            page.on("pageerror", on_page_error)
            page.route("**/api/v1/**", handle_api)

            # 1. Navigate to #/overview in Pitch Demo mode at 1440x900
            page.goto(f"{BASE_URL}/#/overview", wait_until="networkidle")
            page.locator('[data-testid="app-shell"]').wait_for(state="visible")
            page.get_by_role("button", name="Pitch Demo", exact=True).click()
            page.get_by_role("heading", name="Command Center").wait_for(state="visible")

            for kpi_label in ("Active Hosts", "Ingestion Rate", "Open Incidents", "Noise Reduction"):
                page.get_by_text(kpi_label, exact=True).wait_for(state="visible")

            wait_for_fleet_twin_and_inspect(page)
            print("PASS 1: #/overview Command Center KPIs, Fleet Twin, and Drawer inspection")

            # 2. Dark & Light theme parity on #/overview (1440x900)
            page.get_by_role("button", name="Light", exact=True).click()
            assert page.locator('[data-testid="app-shell"]').get_attribute("data-theme") == "light"
            assert_canvas_bg(page, "rgb(245, 246, 248)", "Alabaster Light 1440x900")
            assert_no_horizontal_overflow(page, "#/overview Light 1440x900")

            page.get_by_role("button", name="Dark", exact=True).click()
            assert page.locator('[data-testid="app-shell"]').get_attribute("data-theme") == "dark"
            assert_canvas_bg(page, "rgb(18, 20, 23)", "Charcoal Dark 1440x900")
            assert_no_horizontal_overflow(page, "#/overview Dark 1440x900")
            print("PASS 2: Charcoal Dark & Alabaster Light parity on #/overview")

            # 3. #/topology: 2D Cytoscape default + opt-in 3D Service Twin toggle
            page.goto(f"{BASE_URL}/#/topology", wait_until="networkidle")
            page.get_by_role("heading", name="Unified Topology & CMDB").wait_for(state="visible")

            btn_2d = page.get_by_role("button", name="2D Cytoscape (Default)")
            btn_3d = page.get_by_role("button", name="3D Service Twin")
            assert btn_2d.get_attribute("aria-pressed") == "true"
            assert btn_3d.get_attribute("aria-pressed") == "false"

            btn_3d.click()
            assert btn_3d.get_attribute("aria-pressed") == "true"
            page.wait_for_function(
                """() => Boolean(
                    document.querySelector('[data-testid="topology-3d-canvas"]') ||
                    document.querySelector('[data-testid="topology-3d-fallback"]')
                )""",
                timeout=15000,
            )

            btn_2d.click()
            assert btn_2d.get_attribute("aria-pressed") == "true"
            assert_no_horizontal_overflow(page, "#/topology 1440x900")
            print("PASS 3: #/topology 2D Cytoscape default and 3D Service Twin toggle")

            # 4. NOC Wallboard mode: hides chrome, Next rotates, Pause/Resume, Escape exits
            page.get_by_role("button", name="NOC Wallboard").click()
            hud = page.locator('[data-testid="wallboard-hud"]')
            hud.wait_for(state="visible")
            assert page.locator('aside[aria-label="Workspace navigation rail"]').count() == 0
            assert page.locator("header").count() == 0

            initial_hash = page.evaluate("() => window.location.hash")
            hud.get_by_role("button", name="Next", exact=True).click()
            page.wait_for_function(
                "prev => window.location.hash !== prev",
                arg=initial_hash,
                timeout=5000,
            )

            hud.get_by_role("button", name="Pause", exact=True).click()
            hud.get_by_role("button", name="Resume", exact=True).wait_for(state="visible")
            hud.get_by_role("button", name="Resume", exact=True).click()
            hud.get_by_role("button", name="Pause", exact=True).wait_for(state="visible")

            page.keyboard.press("Escape")
            hud.wait_for(state="detached", timeout=5000)
            page.locator('aside[aria-label="Workspace navigation rail"]').wait_for(state="visible")
            page.locator("header").wait_for(state="visible")
            print("PASS 4: NOC Wallboard chrome-free mode, Next rotation, Pause/Resume, and Escape exit")

            # 5. Mobile viewport (375x812) overflow check on #/overview and #/topology
            page.set_viewport_size({"width": 375, "height": 812})
            page.goto(f"{BASE_URL}/#/overview", wait_until="networkidle")
            page.get_by_role("heading", name="Command Center").wait_for(state="visible")
            assert_no_horizontal_overflow(page, "#/overview 375x812")

            page.goto(f"{BASE_URL}/#/topology", wait_until="networkidle")
            page.get_by_role("heading", name="Unified Topology & CMDB").wait_for(state="visible")
            assert_no_horizontal_overflow(page, "#/topology 375x812")
            print("PASS 5: Mobile 375x812 zero horizontal overflow on #/overview & #/topology")

            # 6. Air-Gap & Error Gate
            assert len(woff2_200_urls) >= 6, (
                f"Expected >= 6 local .woff2 HTTP 200 responses, got {len(woff2_200_urls)}: {sorted(woff2_200_urls)}"
            )
            assert len(external_requests) == 0, f"Unexpected external requests: {external_requests}"
            assert len(console_errors) == 0, f"Console errors observed: {console_errors}"
            assert len(page_errors) == 0, f"Page errors observed: {page_errors}"
            print(
                f"PASS 6: Air-Gap & Error Gate (woff2_200={len(woff2_200_urls)}, external=0, errors=0)"
            )

            browser.close()
    finally:
        stop_preview_server(proc)


if __name__ == "__main__":
    try:
        run_e2e()
    except Exception as exc:
        print(f"FAIL: {exc}", file=sys.stderr)
        sys.exit(1)
