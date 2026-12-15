"""Impact preview: recompute derived facts with the founder's value and list documents that need fixing."""

from app.checkpoint.model import AffectedFact, FixItem
from app.normalize.period import prev_month
from app.reconcile.rules import MODEL, Index, differs, fmt, rel_diff
from app.run.model import CATALOG, Conflict, Fact

# Derived checks use the rule tolerances, not SAME_FACT_DIFF's.
_TOLERANCE = {
    "arr": lambda a, b: rel_diff(a, b) > 0.05,
    "runway_months": lambda a, b: abs(a - b) > 1,
    "growth_mom": lambda a, b: abs(a - b) > 3,
    "arpa": lambda a, b: rel_diff(a, b) > 0.10,
    # OWNERSHIP_SUM allows 0.1%: 12,000,000 vs 12,100,000 shares (0.83%) is a real difference
    "fully_diluted_shares": lambda a, b: rel_diff(a, b) > 0.001,
    # an ownership ratio recomputed from a decided share count must match the decided ratio to 0.1 pt
    "founder_ownership": lambda a, b: abs(a - b) > 0.1,
    "option_pool": lambda a, b: abs(a - b) > 0.1,
}


def disagree(fact: str, a: float, b: float) -> bool:
    """Two values for one fact differ by more than the tolerance its rule allows."""
    return _TOLERANCE.get(fact, lambda x, y: differs(fact, x, y))(a, b)


def figures(ix: Index, fact: str, month: str | None) -> list[Fact]:
    """The document figures a decision for this fact and month touches. Structural facts describe the company today,
    so a deck figure stated a month before the cap table still counts."""
    return ix.by_key[fact] if CATALOG[fact][2] else ix.at(fact, month)


def _model(ix: Index, key: str, month: str | None) -> float | None:
    found = ix.at(key, month, MODEL)
    return found[0].value if found else None


def derived_facts(facts: list[Fact], key: str, month: str | None, value: float,
                  overrides: dict[tuple[str, str | None], float] | None = None) -> list[AffectedFact]:
    """Facts recomputed from one decided value. Other inputs come from `overrides` (the founder's other decisions,
    keyed by fact and month) before the financial model, so consistent decisions recompute consistent values."""
    ix = Index(facts)
    decided = overrides or {}
    out: list[AffectedFact] = []

    def model(fact: str, m: str | None) -> float | None:
        return decided[(fact, m)] if (fact, m) in decided else _model(ix, fact, m)

    def add(fact: str, m: str | None, v: float, formula: str) -> None:
        out.append(AffectedFact(fact=fact, as_of=m, value=round(v, 4), unit=CATALOG[fact][1], formula=formula))

    def from_mrr(mrr: float, label: str) -> None:
        before = model("mrr", prev_month(month)) if month else None
        if before:
            add("growth_mom", month, (mrr / before - 1) * 100, f"{label} ÷ {fmt(before, 'EUR')} − 1")
        customers = model("paying_customers", month)
        if customers:
            add("arpa", month, mrr / customers, f"{label} ÷ {customers:,.0f} customers")

    if key == "mrr":
        add("arr", month, value * 12, f"12 × {fmt(value, 'EUR')}")
        from_mrr(value, fmt(value, "EUR"))
    elif key == "arr":  # an ARR decision sets that month's MRR, and what MRR drives
        add("mrr", month, value / 12, f"{fmt(value, 'EUR')} ÷ 12")
        from_mrr(value / 12, f"({fmt(value, 'EUR')} ÷ 12)")
    elif key in ("cash", "net_burn"):
        cash = value if key == "cash" else model("cash", month)
        burn = value if key == "net_burn" else model("net_burn", month)
        if cash and burn and burn > 0:
            add("runway_months", month, cash / burn, f"{fmt(cash, 'EUR')} ÷ {fmt(burn, 'EUR')}")
    elif key == "paying_customers" and value > 0:
        mrr = model("mrr", month)
        if mrr:
            add("arpa", month, mrr / value, f"{fmt(mrr, 'EUR')} ÷ {value:,.0f} customers")
    elif key == "fully_diluted_shares" and value > 0:
        old = ix.by_key["fully_diluted_shares"]
        for pct_key in ("founder_ownership", "option_pool"):
            pct = [f for f in ix.by_key[pct_key] if f.source.doc == "cap_table.csv"]
            if pct and old and old[0].value != value:  # the count the ratios already divide by changes nothing
                add(pct_key, pct[0].as_of, pct[0].value * old[0].value / value,
                    f"{pct[0].value:.2f}% × {old[0].value:,.0f} ÷ {value:,.0f}")
    return out


def documents_to_fix(facts: list[Fact], conflict: Conflict, value: float | None,
                     derived: list[AffectedFact]) -> list[FixItem]:
    fixes: list[FixItem] = []
    seen: set[tuple] = set()

    def push(item: FixItem) -> None:
        key = (item.doc, item.location, item.fact)
        if key not in seen:
            seen.add(key)
            fixes.append(item)

    if value is None:
        return fixes

    def off(a: float, b: float) -> bool:  # beyond SAME_FACT_DIFF's tolerance or the card rule's own
        return differs(conflict.fact, a, b) or disagree(conflict.fact, a, b)

    for o in conflict.options:
        if not o.derived and off(o.value, value):
            push(FixItem(doc=o.doc, location=o.location, fact=conflict.fact, current=o.value, should_be=value,
                         note=f"Replace {fmt(o.value, conflict.unit)} with {fmt(value, conflict.unit)}",
                         conflict_id=conflict.id))
        elif o.derived and disagree(conflict.fact, o.value, value):
            push(FixItem(doc=o.doc, location=o.location, fact=o.fact_id.rsplit(":", 1)[-1], current=None,
                         should_be=None, note=f"Inputs disagree with the decided value: {o.formula}",
                         conflict_id=conflict.id))
    ix = Index(facts)
    # an option stands for one value per document, so the same wrong figure on a second slide is found here
    for f in figures(ix, conflict.fact, conflict.as_of):
        if off(f.value, value):
            push(FixItem(doc=f.source.doc, location=f.source.location, fact=conflict.fact, current=f.value,
                         should_be=value,
                         note=f"Replace {fmt(f.value, conflict.unit)} with {fmt(value, conflict.unit)}",
                         conflict_id=conflict.id))
    for d in derived:
        for f in figures(ix, d.fact, d.as_of):
            if f.source.doc != MODEL and disagree(d.fact, f.value, d.value):
                push(FixItem(doc=f.source.doc, location=f.source.location, fact=d.fact, current=f.value,
                             should_be=d.value,
                             note=f"Recomputed from the decision: {d.formula} = {fmt(d.value, d.unit)}",
                             conflict_id=conflict.id))
    return fixes
