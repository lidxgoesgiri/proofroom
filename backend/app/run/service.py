"""One run: ingest -> extract -> normalize -> reconcile, then sign the result."""

import hashlib
import json
import secrets
import time
from pathlib import Path

from app.extract import service as extract
from app.platform.config import Settings
from app.platform.llm.router import Router
from app.platform.signing import sign
from app.reconcile.engine import reconcile
from app.run import ingest
from app.run.model import NOT_CHECKED, Documents, Fact, RunResult, Usage

DEMO_DIR = Path(__file__).resolve().parent.parent / "demo" / "data"
CACHE_FILE = DEMO_DIR / "extraction_cache.json"


def digest(docs: Documents) -> str:
    return hashlib.sha256(docs.model_dump_json().encode()).hexdigest()


def sections(docs: Documents) -> list[ingest.Section]:
    out = ingest.deck_sections(docs.deck, docs.deck_name)
    for name in sorted(docs.updates):
        out += ingest.update_sections(docs.updates[name], f"updates/{name}")
    return out


def _cached(docs: Documents) -> list[Fact] | None:
    """Demo data has a stored extraction, so the demo works even when the free LLM quota is gone."""
    if not CACHE_FILE.exists():
        return None
    data = json.loads(CACHE_FILE.read_text(encoding="utf-8"))
    if data.get("digest") != digest(docs):
        return None
    return [Fact.model_validate(f) for f in data["facts"]]


def run(docs: Documents, settings: Settings, router: Router | None = None, use_cache: bool = True,
        disabled: frozenset[str] = frozenset()) -> RunResult:
    started = time.perf_counter()
    facts = (ingest.parse_financial_model(docs.financial_model) + ingest.parse_cap_table(docs.cap_table))
    cached = _cached(docs) if use_cache else None
    if cached is not None:
        extracted, usage = cached, Usage(mode="cache", model=cached[0].extracted_by if cached else None)
    else:
        ex = extract.extract(sections(docs), router or Router(settings))
        extracted = ex.facts
        usage = Usage(mode=ex.mode, model=ex.model, llm_calls=ex.llm_calls, tokens=ex.tokens,
                      quotes_checked=ex.quotes_checked, quotes_rejected=ex.quotes_rejected)
    all_facts = facts + extracted
    usage.duration_ms = int((time.perf_counter() - started) * 1000)
    result = RunResult(run_id=f"run_{secrets.token_hex(3)}", facts=all_facts, conflicts=reconcile(all_facts, disabled),
                       not_checked=NOT_CHECKED, usage=usage)
    result.signature = sign(result.model_dump(mode="json"), settings.hmac_secret)
    return result


def demo_documents() -> Documents:
    return load_dir(DEMO_DIR)


def load_dir(path: Path) -> Documents:
    """A data room laid out like the demo folder (used by evals and make_demo)."""
    updates = {p.name: p.read_text(encoding="utf-8") for p in sorted((path / "updates").glob("*.md"))}
    return Documents(cap_table=(path / "cap_table.csv").read_text(encoding="utf-8"),
                     financial_model=(path / "financial_model.csv").read_text(encoding="utf-8"),
                     deck=(path / "deck.md").read_text(encoding="utf-8"), updates=updates)
