"""AI reads: the LLM copies facts out of deck and updates as JSON. Code verifies quotes and converts values."""

import json
import re
from dataclasses import dataclass, field
from pathlib import Path

from app.extract import regex
from app.extract.quotes import locate
from app.normalize.money import find_tokens
from app.platform.config import MAX_LLM_CALLS, MAX_LLM_TOKENS
from app.platform.llm.client import LLMUnavailable
from app.platform.llm.router import Router
from app.run.ingest import Section
from app.run.model import CATALOG, Fact

PROMPT = (Path(__file__).parent / "prompt.md").read_text(encoding="utf-8")
_MONTH_RE = re.compile(r"^20\d\d-(0[1-9]|1[0-2])$")
MAX_OUTPUT_TOKENS = 4500  # ~45 facts with quotes; input + output stays under MAX_LLM_TOKENS


@dataclass
class Extraction:
    facts: list[Fact]
    mode: str
    model: str | None = None
    llm_calls: int = 0
    tokens: int = 0
    quotes_checked: int = 0
    quotes_rejected: int = 0
    notes: list[str] = field(default_factory=list)


def _estimate_tokens(text: str) -> int:
    return len(text) // 3 + 1  # conservative for French and numbers


def _render(sections: list[Section]) -> str:
    return "\n\n".join(f"=== doc: {s.doc} | location: {s.location} ===\n{s.text.strip()}" for s in sections)


def _parse(content: str) -> list[dict]:
    content = re.sub(r"^```(?:json)?|```$", "", content.strip(), flags=re.M).strip()
    try:
        data = json.loads(content)
    except ValueError:
        data = _salvage(content)
    items = data.get("facts", []) if isinstance(data, dict) else data
    return [i for i in items if isinstance(i, dict)]


def _salvage(content: str) -> dict:
    """Output cut at max_tokens: keep the complete items before the cut instead of losing all of them."""
    end = content.rfind("}")
    while end > 0:
        try:
            return json.loads(content[: end + 1] + "]}")
        except ValueError:
            end = content.rfind("}", 0, end)
    raise ValueError("no complete JSON item in the reply")


def _value(section: Section, quote: str, value_text: str, fact: str) -> float | None:
    """Re-read the number from the source text itself, so unit and period hints come from the document."""
    base = section.text.find(quote)
    offset = quote.find(value_text) if value_text else -1
    kind = CATALOG[fact][0]
    candidates = [t for t in find_tokens(section.text) if base <= t.start and t.end <= base + len(quote) + 12]
    if offset >= 0:
        lo, hi = base + offset, base + offset + len(value_text)
        candidates.sort(key=lambda t: (not (t.start < hi and t.end > lo), abs(t.start - lo)))
    for t in candidates:
        if kind == "percent" and not t.percent and t.value <= 1:
            return round(t.value * 100, 6)
        if regex._kind_ok(kind, t):
            return regex.convert_period(fact, t)
    return None


class _Acceptor:
    def __init__(self, sections: list[Section], model: str):
        self.sections = sections
        self.by = f"llm:{model}"
        self.seen: dict[str, int] = {}
        self.keys: set[tuple] = set()
        self.months = {d: regex.doc_month(sections, d) for d in {s.doc for s in sections}}
        self.facts: list[Fact] = []
        self.checked = 0

    def take(self, items: list[dict]) -> list[dict]:
        rejected = []
        for item in items:
            fact, quote = item.get("fact"), str(item.get("quote") or "")
            if fact not in CATALOG:
                continue
            self.checked += 1
            section = locate(self.sections, str(item.get("doc", "")), str(item.get("location", "")), quote)
            value = _value(section, quote, str(item.get("value_text") or ""), fact) if section else None
            if section is None or value is None:
                rejected.append(item)
                continue
            key = (section.doc, section.location, fact, round(value, 2))
            if key in self.keys:
                continue
            self.keys.add(key)
            as_of = str(item.get("as_of") or "")
            if not _MONTH_RE.match(as_of):
                pos = section.text.find(quote)
                as_of = (regex.line_month(section.text[max(0, pos - 80): pos + len(quote)], 10**6)
                         or regex.section_month(section) or self.months[section.doc])
            self.facts.append(regex.make_fact(section, fact, quote, value, as_of, self.by, self.seen))
        return rejected


def extract(sections: list[Section], router: Router) -> Extraction:
    def fallback(reason: str, calls: int = 0, tokens: int = 0) -> Extraction:
        return Extraction(regex.extract(sections), mode="regex", llm_calls=calls, tokens=tokens, notes=[reason])

    if router.mode == "regex":
        return fallback("No LLM configured; regex extraction used.")
    system = PROMPT.replace("{keys}", ", ".join(CATALOG))
    user = _render(sections)
    budget = MAX_LLM_TOKENS - _estimate_tokens(system + user)
    if budget < 800:
        return fallback("Documents too long for the per-run token budget; regex extraction used.")
    messages = [{"role": "system", "content": system}, {"role": "user", "content": user}]
    calls = tokens = 0
    try:
        first = router.complete(messages, min(MAX_OUTPUT_TOKENS, budget))
        calls, tokens = 1, first.tokens
        items = _parse(first.content)
    except (LLMUnavailable, ValueError) as e:
        return fallback(f"LLM unavailable ({e}); regex extraction used.", calls, tokens)

    acceptor = _Acceptor(sections, first.model)
    rejected = acceptor.take(items)
    rejected_total = len(rejected)
    retry = messages + [{"role": "user", "content": "These items were rejected: the quote is not verbatim in the "
                         "named section, or it holds no number. Return corrected items only, same JSON format.\n"
                         + json.dumps(rejected, ensure_ascii=False)}]
    retry_out = min(1500, MAX_LLM_TOKENS - tokens - _estimate_tokens(system + user + retry[-1]["content"]))
    if rejected and calls < MAX_LLM_CALLS and retry_out >= 300:  # the retry must fit in the per-run token budget
        try:
            second = router.complete(retry, retry_out)
            calls, tokens = calls + 1, tokens + second.tokens
            before = len(acceptor.facts)
            acceptor.take(_parse(second.content))
            rejected_total = max(0, len(rejected) - (len(acceptor.facts) - before))
        except (LLMUnavailable, ValueError):
            pass
    if not acceptor.facts:
        return fallback("LLM returned no verifiable facts; regex extraction used.", calls, tokens)
    return Extraction(acceptor.facts, mode=router.mode, model=first.model, llm_calls=calls, tokens=tokens,
                      quotes_checked=acceptor.checked, quotes_rejected=rejected_total)
