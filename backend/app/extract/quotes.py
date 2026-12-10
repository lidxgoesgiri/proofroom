"""Verification: four checks every candidate fact must pass before it can be shown. Used for LLM and regex alike."""

import re
import unicodedata
from dataclasses import dataclass

from app.extract import keywords
from app.extract.schema import Candidate
from app.normalize.money import Token, find_tokens
from app.run.ingest import Line
from app.run.model import CATALOG

_QUOTES = str.maketrans({"\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"', "\u2013": "-", "\u2014": "-"})
_MARKDOWN = re.compile(r"[*_`]")
_SPACE_RUN = re.compile(r"\s+")


def norm(text: str) -> str:
    """NFKC, French thousand spaces to plain spaces, no Markdown emphasis, straight quotes and dashes, case-folded.
    Idempotent: norm(norm(x)) == norm(x)."""
    t = unicodedata.normalize("NFKC", text).replace("\u00a0", " ").replace("\u202f", " ")
    t = _MARKDOWN.sub("", t.translate(_QUOTES))
    return _SPACE_RUN.sub(" ", t).strip().casefold()


def kind_ok(kind: str, t: Token) -> bool:
    if kind == "money":
        return (t.currency or t.scaled) and not t.percent and not t.months
    if kind == "percent":
        return t.percent or (not t.currency and not t.scaled and t.value <= 1)
    if kind == "months":
        return t.months
    year_like = 1990 <= t.value <= 2100 and float(t.value).is_integer() and "," not in t.text
    return not (t.currency or t.percent or t.months or year_like)


@dataclass(frozen=True)
class Verified:
    line: Line
    key: str
    token: Token  # the number as written in the source line, with its unit and per-year/per-month hint
    quote: str
    period: str | None


def _same(a: float, b: float) -> bool:
    return abs(a - b) <= 1e-9 * max(1.0, abs(a), abs(b))


def verify(c: Candidate, lines: dict[str, Line]) -> tuple[Verified | None, str]:
    """(verified fact, "") when all four checks pass, else (None, reason)."""
    line = lines.get(c.line_id)
    if line is None:  # a shortened id ("l5") is recovered only when the quote sits in exactly one line
        matches = [x for x in lines.values() if norm(c.quote) in norm(x.text)]
        if len(matches) != 1:
            return None, "unknown line_id"
        line = matches[0]
    # 1. quote: a substring of its line after the same normalization on both sides
    if norm(c.quote) not in norm(line.text):
        return None, "quote not in line"
    # 2. number: value_text parses to one of the numbers written in the quote
    stated = find_tokens(c.value_text)
    in_quote = [t for t in find_tokens(c.quote) if stated and _same(t.value, stated[0].value)]
    if not in_quote:
        return None, "value not in quote"
    # take the token from the line itself, so units and "/yr" hints come from the document, not the model
    token = next((t for t in find_tokens(line.text) if _same(t.value, in_quote[0].value)), in_quote[0])
    # 3. unit: percent, months, EUR or a plain count, as the fact requires
    if not kind_ok(CATALOG[c.key][0], token):
        return None, "unit does not fit the fact"
    # 4. keyword: the quote or the slide title names the claimed fact
    if not (keywords.mentions(c.quote, c.key) or keywords.mentions(line.title, c.key)):
        return None, "no keyword for this fact in quote or title"
    return Verified(line, c.key, token, c.quote, c.period), ""
