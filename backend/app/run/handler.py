import re

from fastapi import APIRouter, Depends, File, Header, Request, UploadFile
from fastapi.concurrency import run_in_threadpool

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
    return ProblemError(413, "payload-too-large", "Your files are larger than 4 MB in total",
                        f"Total upload must stay under {MAX_UPLOAD_BYTES // (1024 * 1024)} MB.")


_ALLOWED = {"cap_table": (".csv", ".txt"), "financial_model": (".csv", ".txt"),
            "deck": (".md", ".markdown", ".txt", ".pdf"), "updates": (".md", ".markdown", ".txt")}


def _check_type(field: str, f: UploadFile) -> None:
    name = (f.filename or "").lower()
    if name and not name.endswith(_ALLOWED[field]):
        raise ProblemError(415, "unsupported-file", "This file type isn't supported",
                           f"{field} must be one of {', '.join(_ALLOWED[field])}; got {f.filename!r}.")


async def _read(f: UploadFile, budget: list[int]) -> bytes:
    data = await f.read(MAX_UPLOAD_BYTES + 1)
    budget[0] -= len(data)
    if budget[0] < 0:
        raise _too_large()
    return data


@router.post("/runs", response_model=RunResult, dependencies=[Depends(limit_runs)])
async def create_run(
    request: Request,
    cap_table: UploadFile = File(...),
    financial_model: UploadFile = File(...),
    deck: UploadFile = File(...),
    updates: list[UploadFile] = File(default=[]),
    x_groq_key: str | None = Header(default=None),
    x_openrouter_key: str | None = Header(default=None),
    settings: Settings = Depends(get_settings),
) -> RunResult:
    length = request.headers.get("content-length") or "0"
    if length.isdigit() and int(length) > MAX_UPLOAD_BYTES:  # reads below are budgeted anyway
        raise _too_large()
    for field, f in (("cap_table", cap_table), ("financial_model", financial_model), ("deck", deck)):
        _check_type(field, f)
    for u in updates:
        _check_type("updates", u)
    if len(updates) > ingest.MAX_UPDATES:
        raise ingest.schema_error("updates", [{"file": "updates", "row": None, "column": None,
                                               "problem": f"Upload at most {ingest.MAX_UPDATES} investor updates"}])
    budget = [MAX_UPLOAD_BYTES]
    deck_bytes = await _read(deck, budget)
    deck_name = "deck.pdf" if (deck.filename or "").lower().endswith(".pdf") else "deck.md"
    notes: list[str] = []
    if deck_name == "deck.pdf":
        deck_text, empty = await run_in_threadpool(ingest.pdf_text, deck_bytes)
        notes = [f"deck.pdf page {p} (no text layer; scanned pages are not read)" for p in empty]
    else:
        deck_text = ingest.decode(deck_bytes, "deck")
    upd: dict[str, str] = {}
    for u in updates:
        raw = (u.filename or "update.md").replace("\\", "/").rsplit("/", 1)[-1]
        name = _UPDATE_NAME.sub("-", raw)[:60] or "update.md"
        if name in upd:
            raise ingest.schema_error("updates", [{"file": name, "row": None, "column": None,
                                                   "problem": "Two investor updates have the same file name"}])
        upd[name] = ingest.decode(await _read(u, budget), name)
    docs = Documents(cap_table=ingest.decode(await _read(cap_table, budget), "cap_table.csv"),
                     financial_model=ingest.decode(await _read(financial_model, budget), "financial_model.csv"),
                     deck=deck_text, deck_name=deck_name, updates=upd)
    # BYOK keys are used for this request only: never logged, never stored, never put in a prompt.
    # PDF parsing and the model calls block, so they run in a worker thread and other requests keep flowing.
    result = await run_in_threadpool(service.run, docs, settings,
                                     Router(settings, byok=(x_groq_key or "").strip() or None,
                                            byok_openrouter=(x_openrouter_key or "").strip() or None),
                                     extra_not_checked=notes)
    request.state.run_stats = result.usage
    request.state.run_counts = {"facts": len(result.facts), "conflicts": len(result.conflicts)}
    return result


@router.post("/runs/preview", response_model=PreviewResult)
def preview_run(body: PreviewRequest, settings: Settings = Depends(get_settings)) -> PreviewResult:
    return checkpoint.preview(body, settings.hmac_secret)
