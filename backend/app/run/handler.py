import re

from fastapi import APIRouter, Depends, File, Header, Request, UploadFile

from app.checkpoint import service as checkpoint
from app.checkpoint.model import PreviewRequest, PreviewResult
from app.platform.apperr import ProblemError
from app.platform.config import MAX_UPLOAD_BYTES, Settings, get_settings
from app.platform.llm.router import Router
from app.platform.ratelimit import limit_runs
from app.run import ingest, service
from app.run.model import Documents, RunResult

router = APIRouter(tags=["runs"])
_UPDATE_NAME = re.compile(r"[^A-Za-z0-9._-]+")


def _too_large() -> ProblemError:
    return ProblemError(413, "upload-too-large", "Upload too large",
                        f"Total upload must stay under {MAX_UPLOAD_BYTES // (1024 * 1024)} MB.")


async def _read(f: UploadFile, budget: list[int]) -> bytes:
    data = await f.read(MAX_UPLOAD_BYTES + 1)
    budget[0] -= len(data)
    if budget[0] < 0:
        raise _too_large()
    return data


def _text(data: bytes, name: str) -> str:
    try:
        return data.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise ProblemError(400, "invalid-file", "File is not UTF-8 text",
                           f"{name} must be saved as UTF-8 text.") from None


@router.post("/runs", response_model=RunResult, dependencies=[Depends(limit_runs)])
async def create_run(
    request: Request,
    cap_table: UploadFile = File(...),
    financial_model: UploadFile = File(...),
    deck: UploadFile = File(...),
    updates: list[UploadFile] = File(default=[]),
    x_groq_key: str | None = Header(default=None),
    settings: Settings = Depends(get_settings),
) -> RunResult:
    if int(request.headers.get("content-length") or 0) > MAX_UPLOAD_BYTES:
        raise _too_large()
    budget = [MAX_UPLOAD_BYTES]
    deck_bytes = await _read(deck, budget)
    deck_name = "deck.pdf" if (deck.filename or "").lower().endswith(".pdf") else "deck.md"
    deck_text = ingest.pdf_text(deck_bytes) if deck_name == "deck.pdf" else _text(deck_bytes, "deck")
    upd: dict[str, str] = {}
    for u in updates:
        name = _UPDATE_NAME.sub("-", (u.filename or "update.md").rsplit("/", 1)[-1])[:60] or "update.md"
        upd[name] = _text(await _read(u, budget), name)
    if len(upd) > 6:
        raise ProblemError(400, "too-many-updates", "Too many updates", "Upload at most 6 investor updates.")
    docs = Documents(cap_table=_text(await _read(cap_table, budget), "cap_table"),
                     financial_model=_text(await _read(financial_model, budget), "financial_model"),
                     deck=deck_text, deck_name=deck_name, updates=upd)
    # BYOK key is used for this request only: never logged, never stored.
    return service.run(docs, settings, Router(settings, byok=(x_groq_key or "").strip() or None))


@router.post("/runs/preview", response_model=PreviewResult)
def preview_run(body: PreviewRequest, settings: Settings = Depends(get_settings)) -> PreviewResult:
    return checkpoint.preview(body, settings.hmac_secret)
