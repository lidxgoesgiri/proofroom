import os
import time
from collections import defaultdict, deque

from fastapi import Request

from app.platform.apperr import ProblemError

# shortcut: in-memory per-instance window, resets on cold start; move to a shared store if abuse shows up.
_WINDOW_S = 600
_LIMIT = 6  # runs per 10 minutes per IP
_hits: dict[str, deque[float]] = defaultdict(deque)
_MAX_KEYS = 10_000  # sweep idle addresses past this, so memory stays bounded


def _client(request: Request) -> str:
    """On Vercel both forwarding headers are written by Vercel itself (a forged one is overwritten); elsewhere they
    can be forged, so only the socket peer counts."""
    for name in ("x-vercel-forwarded-for", "x-forwarded-for") if os.getenv("VERCEL") else ():
        ip = request.headers.get(name, "").split(",")[0].strip()
        if ip:
            return ip
    return request.client.host if request.client else "unknown"


def limit_runs(request: Request) -> None:
    key = _client(request)
    now = time.monotonic()
    if len(_hits) > _MAX_KEYS:
        for k in [k for k, v in _hits.items() if not v or now - v[-1] > _WINDOW_S]:
            del _hits[k]
    q = _hits[key]
    while q and now - q[0] > _WINDOW_S:
        q.popleft()
    if len(q) >= _LIMIT:
        retry = int(_WINDOW_S - (now - q[0])) + 1
        raise ProblemError(429, "rate-limited", "Too many runs", f"Too many runs. Try again in {retry} seconds.",
                           retry_after=retry)
    q.append(now)
