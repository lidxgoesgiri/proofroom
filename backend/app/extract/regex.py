"""Extraction without an LLM: fact keyword + nearest number of the right kind, per line. It produces the same
candidates as the LLM and goes through the same verification."""

import re
from bisect import bisect_left, bisect_right

from app.extract import keywords
from app.extract.quotes import SENTENCE_END, kind_ok, with_column_unit
from app.extract.schema import Candidate
from app.normalize.money import Token, find_tokens
from app.normalize.period import find_months
from app.run.ingest import Line
from app.run.model import CATALOG

# Forward-looking phrases only: "in line with plan" or "under budget" describe an actual month and stay readable.
PROJECTION_RE = re.compile(
    r"\b(targets?|targeted|goal|forecasts?|projected|projection|by (?:the )?end of|aim(?:s|ing)? (?:to|for|at)|"
    r"plan(?:s|ning|ned)? (?:to|for|on)|expect(?:s|ed|ing)? (?:to|that)|budget(?:s|ed)? for|"
    r"objectif|pr[ée]vision|pr[ée]voyons|visons|ambition|d'ici)\b", re.I)
MAX_GAP = 40
MAX_CANDIDATES = 2000  # a real data room has a few hundred; more means junk input


def convert_period(fact: str, t: Token) -> float:
    unit = CATALOG[fact][1]
    value = t.value * 100 if CATALOG[fact][0] == "percent" and not t.percent and t.value <= 1 else t.value
    if unit == "EUR/month" and t.period == "year":
        return value / 12
    if unit == "EUR/year" and t.period == "month":
        return value * 12
    return value


def line_month(text: str, pos: int, months: list[tuple[int, str]] | None = None) -> str | None:
    """Closest month written before pos, else the first one after it unless another number comes first: in
    "68 logos (up from 31 in Jan 2026)" January dates the 31, and the slide's month dates the 68."""
    months = find_months(text) if months is None else months
    before = [m for p, m in months if p <= pos]
    if before:
        return before[-1]
    after = [(p, m) for p, m in months if p > pos]
    if not after:
        return None
    p, month = after[0]
    others = [t for t in find_tokens(text) if pos < t.start and t.end <= p and not _day_of_month(text, t, p)]
    return None if others else month


def _day_of_month(text: str, t: Token, month_at: int) -> bool:
    """"as of 31 October 2026": the 31 right before the month is the date's day, not another figure."""
    return not text[t.end:month_at].strip() and float(t.value).is_integer() and 1 <= t.value <= 31


def _named(text: str, start: int) -> bool:
    """"Tier-1", "COVID-19": a number joined to a word by a hyphen is part of a name, not a figure."""
    return start >= 2 and text[start - 1] in "-‐‑" and text[start - 2].isalpha()


def candidates(lines: list[Line]) -> list[Candidate]:
    out: list[Candidate] = []
    for line in lines:
        if not PROJECTION_RE.search(line.text):
            out.extend(_table_row(line) if line.header else _line(line))
        if len(out) >= MAX_CANDIDATES:
            break
    return out[:MAX_CANDIDATES]


def _table_row(line: Line) -> list[Candidate]:
    """A table cell: the fact comes from its column header, the month from the row, the quote is the cell value."""
    out = []
    months = find_months(line.text)
    for t in find_tokens(line.text):
        cell, column = with_column_unit(line, t)
        facts = [fact for _, _, fact in keywords.spans(column)]
        if facts and kind_ok(CATALOG[facts[0]][0], cell):
            out.append(Candidate(key=facts[0], value_text=t.text[:40], period=line_month(line.text, t.start, months),
                                 line_id=line.id, quote=t.text))
    return out


def _line(line: Line) -> list[Candidate]:
    text = line.text
    kws = keywords.spans(text)
    toks = [t for t in find_tokens(text) if not _named(text, t.start)]
    months = find_months(text)
    starts = [t.start for t in toks]
    pairs = []
    for ki, (ks, ke, fact) in enumerate(kws):  # bisect keeps long lines linear, not quadratic
        for ti in range(bisect_left(starts, ks - MAX_GAP - 40), bisect_right(starts, ke + MAX_GAP)):
            t = toks[ti]
            gap = t.start - ke if t.start >= ke else ks - t.end if t.end <= ks else 0
            between = text[ke:t.start] if t.start >= ke else text[t.end:ks] if t.end <= ks else ""
            if 0 <= gap <= MAX_GAP and not SENTENCE_END.search(between) and kind_ok(CATALOG[fact][0], t):
                pairs.append((gap, ki, ti))
    used_k, used_t = set(), set()
    out = []
    for _, ki, ti in sorted(pairs):
        if ki in used_k or ti in used_t:
            continue
        used_k.add(ki)
        used_t.add(ti)
        ks, ke, fact = kws[ki]
        t = toks[ti]
        quote = text[min(ks, t.start): max(ke, t.end)].strip()[:200]
        out.append(Candidate(key=fact, value_text=t.text[:40], period=line_month(text, t.start, months),
                             line_id=line.id, quote=quote))
    return out
