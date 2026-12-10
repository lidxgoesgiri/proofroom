"""HMAC signature for RunResult so the stateless backend can trust what the browser sends back."""

import hashlib
import hmac
import json
from typing import Any

PREFIX = "hmac-sha256:"


def _canonical(payload: dict[str, Any]) -> bytes:
    body = {k: v for k, v in payload.items() if k != "signature"}
    return json.dumps(body, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()


def sign(payload: dict[str, Any], secret: str) -> str:
    return PREFIX + hmac.new(secret.encode(), _canonical(payload), hashlib.sha256).hexdigest()


def verify(payload: dict[str, Any], secret: str) -> bool:
    sig = payload.get("signature")
    return isinstance(sig, str) and hmac.compare_digest(sig, sign(payload, secret))
