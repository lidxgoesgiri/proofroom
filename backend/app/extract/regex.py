"""Extraction without an LLM: keyword + nearest number of the right kind. Also the fallback when quota runs out."""

import re
from bisect import bisect_left, bisect_right

from app.normalize.money import Token, find_tokens
from app.normalize.period import find_months, first_month
from app.run.ingest import Section
from app.run.model import CATALOG, Fact, Source

KEYWORDS: dict[str, list[str]] = {
    "mrr": [r"\bMRR\b", r"monthly recurring revenue"],
    "arr": [r"\bARR\b", r"annual recurring revenue", r"run[- ]rate"],
    "revenue": [r"\brevenue\b", r"chiffre d'affaires", r"\bCA\b"],
    "cash": [r"\bcash\b", r"in the bank", r"trésorerie", r"tresorerie"],
    "net_burn": [r"net burn", r"burn net", r"burn rate", r"\bburn\b"],
    "runway_months": [r"\brunway\b"],
    "headcount": [r"headcount", r"team of", r"employees", r"\bFTEs?\b", r"salariés", r"we are now",
                  r"\bpeople\b", r"effectif", r"collaborateurs", r"personnes"],
    "paying_customers": [r"paying customers", r"\bcustomers\b", r"clients payants", r"\bclients\b",
                         r"\blogos\b"],
    "growth_mom": [r"\bMoM\b", r"month[- ]over[- ]month", r"croissance mensuelle", r"monthly growth"],
    "round_size": [r"\braising\b", r"\braise\b", r"round of", r"round size", r"levée(?: de fonds)?",
                   r"\blever\b"],
    "pre_money": [r"pre[- ]money", r"pré[- ]money"],
    "founder_ownership": [r"founders? own", r"founders? hold", r"founder ownership",
                          r"fondateurs détiennent", r"fondateurs possèdent"],
    "option_pool": [r"option pool", r"\bESOP\b", r"BSPCE pool", r"pool (?:de )?BSPCE", r"pool d'options"],
    "fully_diluted_shares": [r"fully diluted shares", r"actions (?:totales|entièrement diluées)"],
    "arpa": [r"\bARPA\b", r"\bARPU\b", r"panier moyen"],
}
_KW = [(fact, re.compile(p, re.I)) for fact, pats in KEYWORDS.items() for p in pats]
PROJECTION_RE = re.compile(
    r"\b(target|goal|aim|aiming|plan|planning|forecast|projected|expect|budget|by (?:the )?end of|"
    r"objectif|prévision|prévoyons|visons|ambition)\b", re.I)
_AS_OF_RE = re.compile(r"(?:as of|as at|au|à fin|fin)\s+", re.I)
MAX_GAP = 40
MAX_FACTS = 2000


def _kind_ok(kind: str, t: Token) -> bool:
    if kind == "money":
        return (t.currency or t.scaled) and not t.percent and not t.months
    if kind == "percent":
        return t.percent
    if kind == "months":
        return t.months
    year_like = 1990 <= t.value <= 2100 and float(t.value).is_integer() and "," not in t.text
    return not (t.currency or t.percent or t.months or year_like)


def convert_period(fact: str, t: Token) -> float:
    unit = CATALOG[fact][1]
    if unit == "EUR/month" and t.period == "year":
        return t.value / 12
    if unit == "EUR/year" and t.period == "month":
        return t.value * 12
    return t.value


def doc_month(sections: list[Section], doc: str) -> str | None:
    m = re.search(r"(20\d\d-(?:0[1-9]|1[0-2]))\.md$", doc)
    if m:
        return m.group(1)  # updates/YYYY-MM.md reports on that month
    text = "\n".join(s.text for s in sections if s.doc == doc)
    for found in _AS_OF_RE.finditer(text):
        month = first_month(text[found.end(): found.end() + 20])
        if month:
            return month
    return first_month(text)


def line_month(line: str, pos: int, months: list[tuple[int, str]] | None = None) -> str | None:
    """Closest month mentioned before pos, else the first one in the line."""
    months = find_months(line) if months is None else months
    before = [m for p, m in months if p <= pos]
    if before:
        return before[-1]
    return months[0][1] if months else None


def section_month(section: Section) -> str | None:
    return None if section.location.startswith("Line") else first_month(section.text)


def make_fact(section: Section, fact: str, quote: str, value: float, as_of: str | None, by: str,
              seen: dict[str, int]) -> Fact:
    anchor = re.sub(r"[^a-z0-9]+", "-", section.location.lower()).strip("-")
    base = f"{section.doc}#{anchor}:{fact}"
    n = seen[base] = seen.get(base, 0) + 1  # per-base counter keeps ids unique in linear time
    fid = base if n == 1 else f"{base}-{n}"
    return Fact(id=fid, fact=fact, value=round(value, 6), unit=CATALOG[fact][1], as_of=as_of,
                source=Source(doc=section.doc, location=section.location, quote=quote), extracted_by=by)


def extract_section(section: Section, fallback_month: str | None, seen: dict[str, int]) -> list[Fact]:
    facts: list[Fact] = []
    sec_month = section_month(section) or fallback_month
    for line in section.text.splitlines():
        if not PROJECTION_RE.search(line):
            facts.extend(_extract_line(section, line, sec_month, seen))
    return facts


def _extract_line(section: Section, line: str, sec_month: str | None, seen: dict[str, int]) -> list[Fact]:
    hits = sorted(((m.start(), m.end(), f) for f, rx in _KW for m in rx.finditer(line)),
                  key=lambda h: -(h[1] - h[0]))
    taken = bytearray(len(line))
    kws: list[tuple[int, int, str]] = []
    for h in hits:  # keep the longest keyword when two overlap ("paying customers" beats "customers")
        if not any(taken[h[0]:h[1]]):
            taken[h[0]:h[1]] = b"\x01" * (h[1] - h[0])
            kws.append(h)
    toks = find_tokens(line)
    months = find_months(line)
    starts = [t.start for t in toks]
    pairs = []
    for ki, (ks, ke, fact) in enumerate(kws):  # bisect keeps long lines linear, not quadratic
        for ti in range(bisect_left(starts, ks - MAX_GAP - 40), bisect_right(starts, ke + MAX_GAP)):
            t = toks[ti]
            gap = t.start - ke if t.start >= ke else ks - t.end if t.end <= ks else 0
            if 0 <= gap <= MAX_GAP and _kind_ok(CATALOG[fact][0], t):
                pairs.append((gap, ki, ti))
    used_k, used_t, done = set(), set(), set()
    out = []
    for _, ki, ti in sorted(pairs):
        ks, ke, fact = kws[ki]
        if ki in used_k or ti in used_t or (fact, ti) in done:
            continue
        used_k.add(ki)
        used_t.add(ti)
        done.add((fact, ti))
        t = toks[ti]
        quote = line[min(ks, t.start): max(ke, t.end)].strip()
        as_of = line_month(line, t.start, months) or sec_month
        out.append(make_fact(section, fact, quote, convert_period(fact, t), as_of, "regex", seen))
    return out


def extract(sections: list[Section]) -> list[Fact]:
    seen: dict[str, int] = {}
    months = {doc: doc_month(sections, doc) for doc in {s.doc for s in sections}}
    facts: list[Fact] = []
    for s in sections:
        facts.extend(extract_section(s, months[s.doc], seen))
        if len(facts) >= MAX_FACTS:
            break  # a real data room has a few hundred facts; more means junk input
    return facts[:MAX_FACTS]
