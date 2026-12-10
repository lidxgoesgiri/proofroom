import time
from collections import defaultdict, deque

from fastapi import Request

from app.platform.apperr import ProblemError

# shortcut: in-memory per-instance window, resets on cold start; move to a shared store if abuse shows up.
_WINDOW_S = 600
_LIMIT = 6  # runs per 10 minutes per IP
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
        retry = int(_WINDOW_S - (now - q[0])) + 1
        raise ProblemError(429, "rate-limited", "Too many runs", f"Too many runs. Try again in {retry} seconds.",
                           retry_after=retry)
    q.append(now)
