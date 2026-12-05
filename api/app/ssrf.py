"""SSRF-safe webhook URL validation with DNS resolution and private-IP blocking."""

from __future__ import annotations

import ipaddress
import socket
from urllib.parse import urlparse


class SSRFValidationError(ValueError):
    """Raised when a webhook URL fails scheme, DNS, or IP range validation."""


def _is_disallowed_ip(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    return (
        ip.is_loopback
        or ip.is_link_local
        or ip.is_private
        or ip.is_unspecified
        or ip.is_multicast
        or ip.is_reserved
    )


def validate_webhook_url(url: str, *, allow_private: bool = False) -> str:
    """Validate that url is http(s) and does not resolve to loopback/link-local/RFC1918 IPs.

    Returns the normalized URL string on success, or raises SSRFValidationError.
    """
    raw = (url or "").strip()
    if not raw:
        raise SSRFValidationError("Webhook URL is required")

    parsed = urlparse(raw)
    scheme = (parsed.scheme or "").lower()
    if scheme not in ("http", "https"):
        raise SSRFValidationError(
            f"Unsupported webhook URL scheme {scheme!r}; only http and https are allowed"
        )

    hostname = parsed.hostname
    if not hostname:
        raise SSRFValidationError("Webhook URL must include a hostname")

    port = parsed.port or (443 if scheme == "https" else 80)

    if allow_private:
        return raw

    try:
        addr_infos = socket.getaddrinfo(hostname, port, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise SSRFValidationError(
            f"Unable to resolve webhook hostname {hostname!r}: {exc}"
        ) from exc

    if not addr_infos:
        raise SSRFValidationError(f"No DNS records returned for webhook hostname {hostname!r}")

    for info in addr_infos:
        sockaddr = info[4]
        ip_str = sockaddr[0].split("%", 1)[0]
        try:
            ip_obj = ipaddress.ip_address(ip_str)
        except ValueError as exc:
            raise SSRFValidationError(f"Invalid resolved IP {ip_str!r} for {hostname!r}") from exc

        if _is_disallowed_ip(ip_obj):
            raise SSRFValidationError(
                f"Webhook target {hostname!r} resolves to disallowed IP {ip_obj}"
            )

    return raw
