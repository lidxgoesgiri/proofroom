"""Verification: the checks every candidate fact must pass before it can be shown. Used for LLM and regex alike."""

import re
import unicodedata
from dataclasses import dataclass, replace

from app.extract import keywords
from app.extract.schema import Candidate
from app.normalize.money import Token, find_tokens
from app.run.ingest import Line, column_header
from app.run.model import CATALOG

_QUOTES = str.maketrans({"\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"', "\u2013": "-", "\u2014": "-"})
_MARKDOWN = re.compile(r"[*_`]")
_SPACE_RUN = re.compile(r"\s+")
SENTENCE_END = re.compile(r"[.;!?](?:\s|$)")  # a keyword never names a number in another sentence


def norm(text: str) -> str:
    """NFKC, French thousand spaces to plain spaces, no Markdown emphasis, straight quotes and dashes, case-folded.
    Idempotent: norm(norm(x)) == norm(x)."""
    t = unicodedata.normalize("NFKC", text).replace("\u00a0", " ").replace("\u202f", " ")
    t = _MARKDOWN.sub("", t.translate(_QUOTES))
    return _SPACE_RUN.sub(" ", t).strip().casefold()


_HEADER_EUR = re.compile(r"€|\bEUR\b", re.I)
_HEADER_MONTHS = re.compile(r"\b(?:months?|mois)\b", re.I)


def with_column_unit(line: Line, t: Token) -> tuple[Token, str]:
    """(token, column header). A table cell takes its unit from its column: "86,000" under "MRR (€)" is euros."""
    col = column_header(line, t.start)
    if not col:
        return t, ""
    return replace(t, currency=t.currency or bool(_HEADER_EUR.search(col)), percent=t.percent or "%" in col,
                   months=t.months or bool(_HEADER_MONTHS.search(col))), col


def kind_ok(kind: str, t: Token) -> bool:
    if t.foreign or (t.value < 0 and kind != "percent"):  # only a growth rate may be negative
        return False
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


def _sentence(line: Line, t: Token) -> str:
    ends = [m.end() for m in SENTENCE_END.finditer(line.text)]
    start = max((e for e in ends if e <= t.start), default=0)
    stop = min((e for e in ends if e > t.start), default=len(line.text))
    return line.text[start:stop]


def sentence_names(line: Line, t: Token, key: str) -> bool:
    """The sentence of the line that holds the number names this fact and no other fact whose unit fits the number:
    in "Cash: after paying the invoices, we closed at €745k" it names €745k; "MRR €55k and cash €633k" is ambiguous."""
    return {f for _, _, f in keywords.spans(_sentence(line, t)) if kind_ok(CATALOG[f][0], t)} == {key}


# Revenue and burn add up over months, unlike MRR or cash at a date: "Q3 revenue €615k" is three months of revenue.
_SUMS = {"revenue", "net_burn"}
PERIOD_TOTAL = "a total over several months, not one month's figure"
_MONTH_STEM = r"(?:jan|f[eé]v|feb|mar|apr|avr|may|mai|jun|juin|jul|juil|aug|ao[uû]|sep|oct|nov|dec|d[eé]c)"
_SEVERAL_MONTHS = re.compile(
    rf"\b(?:Q[1-4]|H[12]|YTD|quarter(?:ly)?|trimestr(?:e|iel)|semest(?:er|re)|year[- ]to[- ]date)\b|"
    rf"\b{_MONTH_STEM}[a-zéû]*\.?\s?[-–—]\s?{_MONTH_STEM}", re.I)


def _same(a: float, b: float) -> bool:
    return abs(a - b) <= 1e-9 * max(1.0, abs(a), abs(b))


def _line_token(line: Line, quote: str, q: Token) -> Token:
    """The quoted number as the line writes it: the one inside the quoted span, else the first with the same value
    and units, else the first with the same value. "10 customers, 10% growth" has two tens."""
    same = [t for t in find_tokens(line.text) if _same(t.value, q.value)]
    at = re.search(re.escape(quote.strip()), line.text, re.I)
    inside = [t for t in same if at and at.start() <= t.start < at.end()]
    units = [t for t in same if (t.currency, t.percent, t.months) == (q.currency, q.percent, q.months)]
    return (inside or units or same or [q])[0]


def verify(c: Candidate, lines: dict[str, Line]) -> tuple[Verified | None, str]:
    """(verified fact, "") when every check passes, else (None, reason)."""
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
    token, column = with_column_unit(line, _line_token(line, c.quote, in_quote[0]))
    # 3. unit: percent, months, EUR or a plain count, as the fact requires
    if not kind_ok(CATALOG[c.key][0], token):
        return None, "unit does not fit the fact"
    if c.key in _SUMS and _SEVERAL_MONTHS.search(_sentence(line, token)):
        return None, PERIOD_TOTAL
    # 4. keyword: the quote, its own sentence or the slide title names the claimed fact; a table cell needs its own
    # column to name it
    named = keywords.mentions(column, c.key) if column else (
        keywords.mentions(line.title, c.key) or sentence_names(line, token, c.key))
    if not (keywords.mentions(c.quote, c.key) or named):
        return None, "no keyword for this fact in quote, sentence or title"
    return Verified(line, c.key, token, c.quote, c.period), ""
