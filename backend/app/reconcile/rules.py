"""Code checks: deterministic matching rules. No rule ever says which value is right."""

import re
from collections import defaultdict
from collections.abc import Callable, Iterable

from app.normalize.period import prev_month
from app.run.model import CATALOG, MONEY_OR_OWNERSHIP, Conflict, Fact, Option

MODEL = "financial_model.csv"
CAP = "cap_table.csv"
TIME_SERIES = [k for k, (_, _, structural) in CATALOG.items() if not structural and k != "arpa"]
CAP_RULE_KEYS = {"option_pool", "round_size", "pre_money"}  # deck vs cap table goes through dedicated rules
# Cap table figures computed from rows (sums and ratios): shown with their formula, never as a verbatim quote.
CAP_COMPUTED = {"fully_diluted_shares", "founder_ownership", "option_pool", "round_size", "pre_money"}

Draft = dict  # a Conflict without its id; the engine numbers them


def fmt(value: float, unit: str) -> str:
    if unit.startswith("EUR"):
        return f"{'−' if value < 0 else ''}€{abs(value):,.0f}"  # −€45,600, not €-45,600
    if unit == "%":
        text = f"{value:.2f}"  # 66.67%, 68.0%: two decimals only when they matter, like the review screen
        return f"{text[:-1] if text.endswith('0') else text}%"
    if unit == "months":
        return f"{value:.1f} months"
    return f"{value:,.0f}"


def rel_diff(a: float, b: float) -> float:
    top = max(abs(a), abs(b))
    return 0.0 if top == 0 else abs(a - b) / top


def differs(fact: str, a: float, b: float) -> bool:
    """SAME_FACT_DIFF tolerance: >1% for money and ownership, any difference for everything else."""
    if fact in MONEY_OR_OWNERSHIP:
        return rel_diff(a, b) > 0.01
    return abs(a - b) > 0.05


def doc_kind(doc: str) -> str:
    if doc == MODEL:
        return "model"
    if doc == CAP:
        return "cap"
    return "update" if doc.startswith("updates/") else "deck"


def _doc_order(doc: str) -> tuple[int, str]:
    return ({"model": 0, "cap": 1, "deck": 2, "update": 3}[doc_kind(doc)], doc)


def option(f: Fact) -> Option:
    computed = f.source.doc == CAP and f.extracted_by == "code:csv" and f.fact in CAP_COMPUTED
    return Option(fact_id=f.id, doc=f.source.doc, location=f.source.location, quote=f.source.quote,
                  value=f.value, formula=f.source.quote if computed else None)


def derived(anchor: Fact, value: float, formula: str) -> Option:
    return Option(fact_id=anchor.id, doc=anchor.source.doc, location=anchor.source.location,
                  quote=anchor.source.quote, value=round(value, 6), derived=True, formula=formula)


def natural(text: str) -> list[tuple[int, int, str]]:
    """Sort key that reads numbers as numbers: "s3" before "s10"."""
    return [(0, int(t), "") if t.isdigit() else (1, 0, t) for t in re.split(r"(\d+)", text)]


def _unique(facts: Iterable[Fact]) -> list[Fact]:
    """One option per (document, value): the same number twice in one deck is one claim."""
    out, seen = [], set()
    for f in sorted(facts, key=lambda f: (_doc_order(f.source.doc), natural(f.id))):
        key = (f.source.doc, round(f.value, 4))
        if key not in seen:
            seen.add(key)
            out.append(f)
    return out


def draft(rule: str, severity: str, fact: str, as_of: str | None, options: list[Option], detail: str) -> Draft:
    return {"rule": rule, "severity": severity, "fact": fact, "unit": CATALOG[fact][1], "as_of": as_of,
            "facts": list(dict.fromkeys(o.fact_id for o in options)), "options": options, "detail": detail}


class Index:
    def __init__(self, facts: list[Fact]):
        self.facts = facts
        self.by_key: dict[str, list[Fact]] = defaultdict(list)
        for f in facts:
            self.by_key[f.fact].append(f)

    def at(self, key: str, month: str | None, doc: str | None = None) -> list[Fact]:
        return [f for f in self.by_key[key] if f.as_of == month and (doc is None or f.source.doc == doc)]

    def ref(self, key: str, month: str | None, prefer_doc: str) -> Fact | None:
        """Reference value: the financial model first, otherwise the same document."""
        found = self.at(key, month, MODEL) or self.at(key, month, prefer_doc)
        return found[0] if found else None


def same_fact_diff(ix: Index) -> list[Draft]:
    groups: dict[tuple, list[Fact]] = defaultdict(list)
    cap_keys = {f.fact for f in ix.facts if doc_kind(f.source.doc) == "cap"}
    for f in ix.facts:
        if f.fact in ("arpa", "declared_total_shares"):
            continue
        structural = CATALOG[f.fact][2]
        if structural:
            if f.fact in CAP_RULE_KEYS and f.fact in cap_keys:
                continue  # OPTION_POOL / ROUND_TERMS compare every document against the cap table
            groups[(f.fact, None)].append(f)
        elif f.as_of:
            groups[(f.fact, f.as_of)].append(f)
    out = []
    for (key, month), facts in sorted(groups.items(), key=lambda kv: (kv[0][0], kv[0][1] or "")):
        uniq = _unique(facts)
        values = [f.value for f in uniq]
        if len(uniq) < 2 or not differs(key, max(values), min(values)):
            continue
        severity = "critical" if key in MONEY_OR_OWNERSHIP else "warning"
        unit = CATALOG[key][1]
        detail = " vs ".join(f"{fmt(f.value, unit)} ({f.source.doc}, {f.source.location})" for f in uniq)
        out.append(draft("SAME_FACT_DIFF", severity, key, month, [option(f) for f in uniq], detail))
    return out


def _derived_rule(ix: Index, rule: str, severity: str, key: str,
                  expect: Callable[[Fact], tuple[float, Fact, str] | None],
                  off: Callable[[float, float], bool], fmt_unit: str) -> list[Draft]:
    by_month: dict[str | None, list[tuple[Fact, float, Fact, str]]] = defaultdict(list)
    for f in ix.by_key[key]:
        got = expect(f)
        if got and off(f.value, got[0]):
            by_month[f.as_of].append((f, *got))
    out = []
    for month, rows in sorted(by_month.items(), key=lambda kv: kv[0] or ""):
        claims = _unique(r[0] for r in rows)
        value, anchor, formula = rows[0][1], rows[0][2], rows[0][3]
        detail = "; ".join(f"{fmt(c.value, fmt_unit)} ({c.source.doc}, {c.source.location})" for c in claims)
        detail += f" vs {formula}"
        out.append(draft(rule, severity, key, month, [option(c) for c in claims] + [derived(anchor, value, formula)],
                         detail))
    return out


def arr_vs_mrr(ix: Index) -> list[Draft]:
    def expect(f: Fact):
        mrr = ix.ref("mrr", f.as_of, f.source.doc)
        if not mrr:
            return None
        return mrr.value * 12, mrr, f"12 × MRR {fmt(mrr.value, 'EUR')} = {fmt(mrr.value * 12, 'EUR')}"

    return _derived_rule(ix, "ARR_VS_MRR", "critical", "arr", expect, lambda a, b: rel_diff(a, b) > 0.05, "EUR")


def runway(ix: Index) -> list[Draft]:
    def expect(f: Fact):
        cash, burn = ix.ref("cash", f.as_of, f.source.doc), ix.ref("net_burn", f.as_of, f.source.doc)
        if not cash or not burn or burn.value <= 0:
            return None
        months = cash.value / burn.value
        return months, cash, (f"cash {fmt(cash.value, 'EUR')} ÷ net burn {fmt(burn.value, 'EUR')} "
                              f"= {months:.1f} months")

    return _derived_rule(ix, "RUNWAY", "critical", "runway_months", expect, lambda a, b: abs(a - b) > 1, "months")


def growth_implied(ix: Index) -> list[Draft]:
    def expect(f: Fact):
        if not f.as_of:
            return None
        now, before = ix.at("mrr", f.as_of, MODEL), ix.at("mrr", prev_month(f.as_of), MODEL)
        if not now or not before or before[0].value <= 0:
            return None
        g = (now[0].value / before[0].value - 1) * 100
        return g, now[0], (f"MRR {fmt(now[0].value, 'EUR')} vs {fmt(before[0].value, 'EUR')} "
                           f"the month before = {g:.1f}%")

    return _derived_rule(ix, "GROWTH_IMPLIED", "warning", "growth_mom", expect, lambda a, b: abs(a - b) > 3, "%")


def revenue_vs_customers(ix: Index) -> list[Draft]:
    def expect(f: Fact):
        mrr = ix.ref("mrr", f.as_of, f.source.doc)
        cust = ix.ref("paying_customers", f.as_of, f.source.doc)
        if not mrr or not cust or cust.value <= 0:
            return None
        arpa = mrr.value / cust.value
        return arpa, mrr, (f"MRR {fmt(mrr.value, 'EUR')} ÷ {cust.value:,.0f} paying customers "
                           f"= {fmt(arpa, 'EUR')} per account")

    return _derived_rule(ix, "REVENUE_VS_CUSTOMERS", "warning", "arpa", expect,
                         lambda a, b: rel_diff(a, b) > 0.10, "EUR")


def ownership_sum(ix: Index) -> list[Draft]:
    declared = [f for f in ix.by_key["declared_total_shares"] if f.source.doc == CAP]
    fd = [f for f in ix.by_key["fully_diluted_shares"] if f.source.doc == CAP]
    if not declared or not fd:
        return []
    total, rows = declared[0], fd[0]
    pct = rows.value / total.value * 100 if total.value else 0
    if abs(pct - 100) <= 0.1:
        return []
    detail = (f"Holder rows sum to {fmt(rows.value, 'shares')} shares but the total row says "
              f"{fmt(total.value, 'shares')}: ownership adds up to {pct:.2f}%")
    opts = [option(total), derived(rows, rows.value, f"sum of holder rows = {fmt(rows.value, 'shares')}")]
    return [draft("OWNERSHIP_SUM", "critical", "fully_diluted_shares", rows.as_of, opts, detail)]


def _vs_cap(ix: Index, rule: str, key: str, off: Callable[[float, float], bool]) -> list[Draft]:
    cap = [f for f in ix.by_key[key] if f.source.doc == CAP]
    if not cap:
        return []
    claims = _unique(f for f in ix.by_key[key] if f.source.doc != CAP and off(f.value, cap[0].value))
    if not claims:
        return []
    unit = CATALOG[key][1]
    detail = "; ".join(f"{fmt(c.value, unit)} ({c.source.doc}, {c.source.location})" for c in claims)
    detail += f" vs cap table {fmt(cap[0].value, unit)}"
    return [draft(rule, "critical", key, None, [option(cap[0])] + [option(c) for c in claims], detail)]


def option_pool(ix: Index) -> list[Draft]:
    return _vs_cap(ix, "OPTION_POOL", "option_pool", lambda a, b: abs(a - b) > 0.5)


_PRO_FORMA = (" The cap table's round is its latest preferred rows (or BSA AIR / SAFE money): if the cap table "
              "predates the round being raised, add that round's rows to make it pro-forma.")


def round_terms(ix: Index) -> list[Draft]:
    off = lambda a, b: rel_diff(a, b) > 0.01  # noqa: E731
    drafts = _vs_cap(ix, "ROUND_TERMS", "round_size", off) + _vs_cap(ix, "ROUND_TERMS", "pre_money", off)
    return [{**d, "detail": d["detail"] + _PRO_FORMA} for d in drafts]


def stale_fact(ix: Index) -> list[Draft]:
    out = []
    for key in TIME_SERIES:
        deck = [f for f in ix.by_key[key] if doc_kind(f.source.doc) == "deck" and f.as_of]
        upd = [f for f in ix.by_key[key] if doc_kind(f.source.doc) == "update" and f.as_of]
        if not deck or not upd:
            continue
        d = max(deck, key=lambda f: f.as_of or "")
        u = max(upd, key=lambda f: (f.as_of or "", f.source.doc))
        if (u.as_of or "") > (d.as_of or "") and differs(key, d.value, u.value):
            unit = CATALOG[key][1]
            detail = (f"Deck shows {fmt(d.value, unit)} as of {d.as_of}; the latest update ({u.source.doc}) "
                      f"shows {fmt(u.value, unit)} as of {u.as_of}")
            out.append(draft("STALE_FACT", "warning", key, u.as_of, [option(d), option(u)], detail))
    return out


RULES: dict[str, Callable[[Index], list[Draft]]] = {
    "SAME_FACT_DIFF": same_fact_diff,
    "ARR_VS_MRR": arr_vs_mrr,
    "RUNWAY": runway,
    "OWNERSHIP_SUM": ownership_sum,
    "OPTION_POOL": option_pool,
    "ROUND_TERMS": round_terms,
    "REVENUE_VS_CUSTOMERS": revenue_vs_customers,
    "GROWTH_IMPLIED": growth_implied,
    "STALE_FACT": stale_fact,
}


def to_conflict(cid: str, d: Draft) -> Conflict:
    return Conflict(id=cid, **d)
