import time
from collections import defaultdict, deque

from fastapi import Request

from app.platform.apperr import ProblemError

# shortcut: in-memory per-instance window, resets on cold start; move to a shared store if abuse shows up.
_WINDOW_S = 60
_LIMIT = 20
_hits: dict[str, deque[float]] = defaultdict(deque)


def limit_runs(request: Request) -> None:
    key = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (
        request.client.host if request.client else "unknown"
    )
    now = time.monotonic()
    q = _hits[key]
    while q and now - q[0] > _WINDOW_S:
        q.popleft()
    if len(q) >= _LIMIT:
        raise ProblemError(429, "rate-limited", "Too many runs", "Wait a minute before starting another run.")
    q.append(now)
