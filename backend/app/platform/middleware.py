import json
import logging
import time
import uuid

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.platform.config import Settings

log = logging.getLogger("proofroom")
if not log.handlers:
    _h = logging.StreamHandler()
    _h.setFormatter(logging.Formatter("%(message)s"))
    log.addHandler(_h)
    log.setLevel(logging.INFO)


def log_line(request: Request, status: int, duration_ms: int) -> dict:
    """One JSON object per request. Never documents, quotes, headers or keys: only counts, timings and modes."""
    line: dict = {"request_id": request.state.request_id, "route": f"{request.method} {request.url.path}",
                  "status": status, "duration_ms": duration_ms}
    usage = getattr(request.state, "run_stats", None)
    if usage is not None:
        line.update(stage_ms=usage.stage_ms, mode=usage.mode, model=usage.model, fallback_path=usage.fallback_path,
                    input_tokens=usage.input_tokens, output_tokens=usage.output_tokens,
                    rejected_facts=usage.rejected_facts, **getattr(request.state, "run_counts", {}))
    return line


_SECURITY_HEADERS = (("X-Content-Type-Options", "nosniff"), ("X-Frame-Options", "DENY"),
                     ("Referrer-Policy", "no-referrer"), ("Cache-Control", "no-store"))


def install(app: FastAPI, settings: Settings) -> None:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type", "X-Groq-Key", "X-OpenRouter-Key", "X-Request-Id"],
        expose_headers=["X-Request-Id"],
    )

    @app.middleware("http")
    async def request_log(request: Request, call_next):
        supplied = request.headers.get("X-Request-Id", "")
        rid = supplied if supplied.isalnum() and len(supplied) <= 32 else f"req_{uuid.uuid4().hex[:8]}"
        request.state.request_id = rid
        started = time.perf_counter()
        response = await call_next(request)
        response.headers["X-Request-Id"] = rid
        for name, value in _SECURITY_HEADERS:
            response.headers.setdefault(name, value)
        log.info(json.dumps(log_line(request, response.status_code, int((time.perf_counter() - started) * 1000))))
        return response
