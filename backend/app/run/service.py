"""One run: ingest -> prefilter -> extract -> verify -> normalize -> reconcile, then sign the result."""

import json
import secrets
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path

from app.extract import service as extract
from app.normalize.money import find_tokens
from app.platform.apperr import ProblemError
from app.platform.config import EXTRACTOR_VERSION, RULES_VERSION, RUN_TTL_HOURS, Settings
from app.platform.llm.router import Router
from app.platform.signing import sign
from app.reconcile.engine import reconcile
from app.run import ingest
from app.run.model import NOT_CHECKED, DemoResponse, Documents, Fact, RunResult, Usage

DEMO_DIR = Path(__file__).resolve().parent.parent / "demo" / "data"
RECORDING = DEMO_DIR / "recorded_run.json"


def lines(docs: Documents) -> tuple[list[ingest.Line], list[ingest.Line], list[str]]:
    """(deck lines, lines of the three latest updates, Not checked notes for older updates)."""
    if len(docs.updates) > ingest.MAX_UPDATES:
        raise ingest.schema_error("updates", [{"file": "updates", "row": None, "column": None,
                                               "problem": f"Upload at most {ingest.MAX_UPDATES} investor updates"}])
    latest, older = ingest.latest_updates(list(docs.updates))
    upd = [line for name in latest for line in ingest.update_lines(docs.updates[name], f"updates/{name}")]
    notes = [f"updates/{name} (only the three latest updates are read)" for name in older]
    return ingest.deck_lines(docs.deck, docs.deck_name), upd, notes


def finish(facts: list[Fact], usage: Usage, not_checked: list[str], settings: Settings,
           disabled: frozenset[str] = frozenset(), started: float | None = None) -> RunResult:
    """Reconcile, stamp versions and the 24-hour validity, then sign. Nothing may change the run after signing."""
    t = time.perf_counter()
    conflicts = reconcile(facts, disabled)
    usage.stage_ms["reconcile"] = int((time.perf_counter() - t) * 1000)
    if started is not None:
        usage.duration_ms = int((time.perf_counter() - started) * 1000)
    now = datetime.now(UTC).replace(microsecond=0)
    result = RunResult(run_id=f"run_{secrets.token_hex(3)}", created_at=now.isoformat(),
                       expires_at=(now + timedelta(hours=RUN_TTL_HOURS)).isoformat(), rules_version=RULES_VERSION,
                       extractor_version=EXTRACTOR_VERSION, facts=facts, conflicts=conflicts,
                       not_checked=not_checked, usage=usage)
    result.signature = sign(result.model_dump(mode="json"), settings.hmac_secret)
    return result


def run(docs: Documents, settings: Settings, router: Router | None = None,
        disabled: frozenset[str] = frozenset(), extra_not_checked: list[str] | None = None) -> RunResult:
    started = time.perf_counter()
    csv_facts, errors = ingest.collect_csv_facts(docs.financial_model, docs.cap_table)
    deck, upd, notes = [], [], []
    try:
        deck, upd, notes = lines(docs)
    except ProblemError as e:  # too many slides or updates: reported together with the CSV problems
        errors += e.extra.get("errors", [])
    if errors:
        raise ingest.upload_error(errors)
    foreign = [x for x in deck + upd if any(t.foreign for t in find_tokens(x.text))]
    notes += [f"{x.doc} {x.location} (amounts in $, £, USD, GBP or CHF are not read)" for x in foreign[:10]]
    t_extract = time.perf_counter()
    ex = extract.extract(deck, upd, router or Router(settings))
    stage = {"ingest": int((t_extract - started) * 1000), "extract": int((time.perf_counter() - t_extract) * 1000)}
    skipped = [f"Line {line_id} (over the per-call token budget)" for line_id in ex.skipped[:20]]
    by_id = {x.id: x for x in deck + upd}
    skipped += [f"{x.doc} {x.location} (totals over several months are not compared): {x.text[:120]}"
                for x in (by_id[i] for i in ex.period_totals[:10])]
    if len(ex.skipped) > 20:
        skipped.append(f"{len(ex.skipped) - 20} more lines over the per-call token budget")
    usage = Usage(mode=ex.mode, model=ex.model, llm_calls=ex.llm_calls, tokens=ex.tokens,
                  input_tokens=ex.input_tokens, output_tokens=ex.output_tokens, quotes_checked=ex.checked,
                  quotes_rejected=ex.rejected, rejected_facts=ex.rejected, truncated=ex.truncated,
                  fallback_path=ex.fallback_path, stage_ms=stage)
    not_checked = NOT_CHECKED + ingest.unconverted_notes(docs.cap_table) + notes + (extra_not_checked or []) + skipped
    return finish(csv_facts + ex.facts, usage, not_checked, settings, disabled, started)


def load_dir(path: Path) -> Documents:
    """A data room laid out like the demo folder (used by the demo, evals and make_demo); the deck may be a PDF."""
    updates = {p.name: p.read_text(encoding="utf-8") for p in sorted((path / "updates").glob("*.md"))}
    pdf = path / "deck.pdf"
    deck, name = ((ingest.pdf_text(pdf.read_bytes())[0], "deck.pdf") if pdf.exists()
                  else ((path / "deck.md").read_text(encoding="utf-8"), "deck.md"))
    return Documents(cap_table=(path / "cap_table.csv").read_text(encoding="utf-8"),
                     financial_model=(path / "financial_model.csv").read_text(encoding="utf-8"),
                     deck=deck, deck_name=name, updates=updates)


def demo_documents() -> Documents:
    return load_dir(DEMO_DIR)


def recorded_demo(settings: Settings) -> DemoResponse:
    """Demo files plus a recorded run of them. The recording keeps the extracted facts and usage of a real model
    run; conflicts are recomputed and the run is signed at request time, so it is valid for 24 hours from now."""
    docs = demo_documents()
    rec = json.loads(RECORDING.read_text(encoding="utf-8"))
    csv_facts = ingest.parse_financial_model(docs.financial_model) + ingest.parse_cap_table(docs.cap_table)
    usage = Usage.model_validate(rec["usage"])
    usage.mode = "recorded"
    facts = csv_facts + [Fact.model_validate(f) for f in rec["facts"]]
    # cap table notes come from code, so a recording made before a note existed still gets it
    recorded = rec["not_checked"]
    not_checked = recorded + [n for n in ingest.unconverted_notes(docs.cap_table) if n not in recorded]
    return DemoResponse(files=docs, recorded_run=finish(facts, usage, not_checked, settings))
