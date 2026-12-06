"""SSRF-safe URL validation, DNS resolution, resolved-IP pinning, and userinfo scrubbing."""

from __future__ import annotations

import ipaddress
import re
import socket
from dataclasses import dataclass
from urllib.parse import urlparse


class SSRFValidationError(ValueError):
    """Raised when a target URL fails scheme, userinfo, DNS, or IP range validation."""


_ALWAYS_BLOCKED_NETWORKS = (
    ipaddress.ip_network("169.254.0.0/16"),
    ipaddress.ip_network("fe80::/10"),
    ipaddress.ip_network("fd00:ec2::254/128"),
    ipaddress.ip_network("0.0.0.0/8"),
    ipaddress.ip_network("::/128"),
)

_URL_USERINFO_RE = re.compile(r"(?i)(https?|postgres(?:ql)?|rediss?)://[^/@\s]+@")


@dataclass(frozen=True)
class PinnedTarget:
    """Validated target URL paired with its resolved IP addresses for DNS-rebinding-safe probes."""

    url: str
    scheme: str
    hostname: str
    port: int
    path_and_query: str
    pinned_ip: str
    resolved_ips: tuple[str, ...]


def scrub_url_userinfo(text: str) -> str:
    """Redact any embedded user:pass@ credentials from URLs in logs or error messages."""
    return _URL_USERINFO_RE.sub(r"\1://[REDACTED]@", text or "")


def ensure_no_url_userinfo(url: str) -> str:
    """Strip and validate that url is non-empty and contains no embedded userinfo credentials."""
    raw = (url or "").strip()
    if not raw:
        raise ValueError("URL is required")
    parsed = urlparse(raw)
    if parsed.username is not None or parsed.password is not None or "@" in parsed.netloc:
        raise ValueError("URL must not contain embedded userinfo credentials; use secret_ref")
    return raw


def _is_always_blocked_ip(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    return (
        ip.is_link_local
        or ip.is_unspecified
        or ip.is_multicast
        or any(ip in net for net in _ALWAYS_BLOCKED_NETWORKS)
    )


def _is_disallowed_ip(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    return (
        _is_always_blocked_ip(ip)
        or ip.is_loopback
        or ip.is_private
        or ip.is_reserved
    )


def _default_port_for_scheme(scheme: str) -> int:
    if scheme == "https":
        return 443
    if scheme == "http":
        return 80
    if scheme in ("postgres", "postgresql"):
        return 5432
    if scheme == "rediss":
        return 6380
    if scheme == "redis":
        return 6379
    return 80


def _resolve_host_and_pin(
    scheme: str,
    hostname: str,
    port: int,
    allow_private: bool,
    *,
    url: str = "",
    path_and_query: str = "/",
) -> PinnedTarget:
    """Resolve hostname via DNS and validate all returned IPs against SSRF blocklists."""
    try:
        addr_infos = socket.getaddrinfo(hostname, port, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise SSRFValidationError(
            f"Unable to resolve target hostname {hostname!r}: {exc}"
        ) from exc

    if not addr_infos:
        raise SSRFValidationError(f"No DNS records returned for target hostname {hostname!r}")

    resolved_ips: list[str] = []
    for info in addr_infos:
        sockaddr = info[4]
        ip_str = sockaddr[0].split("%", 1)[0]
        try:
            ip_obj = ipaddress.ip_address(ip_str)
        except ValueError as exc:
            raise SSRFValidationError(
                f"Invalid resolved IP {ip_str!r} for {hostname!r}"
            ) from exc

        if _is_always_blocked_ip(ip_obj):
            raise SSRFValidationError(
                f"Target {hostname!r} resolves to blocked "
                f"link-local/metadata/unspecified IP {ip_obj}"
            )
        if not allow_private and _is_disallowed_ip(ip_obj):
            raise SSRFValidationError(
                f"Target {hostname!r} resolves to disallowed IP {ip_obj}"
            )
        if ip_str not in resolved_ips:
            resolved_ips.append(ip_str)

    return PinnedTarget(
        url=url,
        scheme=scheme,
        hostname=hostname,
        port=port,
        path_and_query=path_and_query,
        pinned_ip=resolved_ips[0],
        resolved_ips=tuple(resolved_ips),
    )


def resolve_and_pin_url(
    url: str,
    *,
    allow_private: bool = False,
    allowed_schemes: tuple[str, ...] = ("http", "https"),
) -> PinnedTarget:
    """Validate URL scheme/userinfo/SSRF rules and return a DNS-pinned PinnedTarget."""
    raw = (url or "").strip()
    if not raw:
        raise SSRFValidationError("Target URL is required")

    parsed = urlparse(raw)
    scheme = (parsed.scheme or "").lower()
    if scheme not in allowed_schemes:
        raise SSRFValidationError(
            f"Unsupported URL scheme {scheme!r}; expected one of {', '.join(allowed_schemes)}"
        )

    if parsed.username is not None or parsed.password is not None or "@" in parsed.netloc:
        raise SSRFValidationError(
            "URL must not contain embedded userinfo credentials; use secret_ref instead"
        )

    hostname = parsed.hostname
    if not hostname:
        raise SSRFValidationError("Target URL must include a hostname")

    port = parsed.port or _default_port_for_scheme(scheme)
    path = parsed.path or "/"
    path_and_query = f"{path}?{parsed.query}" if parsed.query else path

    return _resolve_host_and_pin(
        scheme,
        hostname,
        port,
        allow_private,
        url=raw,
        path_and_query=path_and_query,
    )


def validate_webhook_url(url: str, *, allow_private: bool = False) -> str:
    """Validate that url is http(s), has no embedded credentials, and resolves to allowed IPs.

    Link-local, cloud metadata, multicast, and unspecified IPs are always blocked even when
    allow_private=True.
    """
    return resolve_and_pin_url(url, allow_private=allow_private).url
