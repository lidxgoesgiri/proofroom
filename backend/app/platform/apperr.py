"""Errors as RFC 9457 problem+json."""

import json
import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

PROBLEM_JSON = "application/problem+json"
log = logging.getLogger("proofroom")


class ProblemError(Exception):
    def __init__(self, status: int, slug: str, title: str, detail: str, **extra: Any):
        super().__init__(detail)
        self.status = status
        self.slug = slug
        self.title = title
        self.detail = detail
        self.extra = extra

    def body(self) -> dict[str, Any]:
        return {
            "type": f"/problems/{self.slug}",
            "title": self.title,
            "status": self.status,
            "detail": self.detail,
            **self.extra,
        }


def problem_response(err: ProblemError) -> JSONResponse:
    return JSONResponse(err.body(), status_code=err.status, media_type=PROBLEM_JSON)


def install(app: FastAPI) -> None:
    @app.exception_handler(ProblemError)
    async def _problem(_: Request, exc: ProblemError) -> JSONResponse:
        return problem_response(exc)

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError) -> JSONResponse:
        errors = [{"file": None, "row": None, "column": ".".join(str(p) for p in e["loc"]), "problem": e["msg"]}
                  for e in exc.errors()]
        return problem_response(
            ProblemError(400, "invalid-request", "Invalid request", "The request body is invalid.",
                         errors=errors)
        )

    @app.exception_handler(Exception)
    async def _internal(request: Request, exc: Exception) -> JSONResponse:
        rid = getattr(request.state, "request_id", "unknown")
        log.error(json.dumps({"request_id": rid, "error": type(exc).__name__}))  # type only: no document content
        return problem_response(ProblemError(500, "internal", "Something went wrong",
                                             f"Something went wrong. Reference: {rid}.", request_id=rid))
