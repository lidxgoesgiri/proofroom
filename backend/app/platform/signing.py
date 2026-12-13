"""HMAC-SHA256 over the canonical JSON of a run, so the stateless backend can trust what the browser sends back."""

import hashlib
import hmac
import json
from typing import Any

PREFIX = "hmac-sha256:"
SIGNED = ("run_id", "created_at", "expires_at", "rules_version", "extractor_version", "facts", "conflicts",
          "not_checked", "usage")


def _canonical(payload: dict[str, Any]) -> bytes:
    body = {k: payload.get(k) for k in SIGNED}
    return json.dumps(body, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def sign(payload: dict[str, Any], secret: str) -> str:
    return PREFIX + hmac.new(secret.encode(), _canonical(payload), hashlib.sha256).hexdigest()


def verify(payload: dict[str, Any], secret: str) -> bool:
    sig = payload.get("signature")
    return isinstance(sig, str) and hmac.compare_digest(sig, sign(payload, secret))
