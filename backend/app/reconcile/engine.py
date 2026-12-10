from app.reconcile.rules import RULES, Draft, Index, to_conflict
from app.run.model import Conflict, Fact

_ORDER = list(RULES)
_DERIVED = {"ARR_VS_MRR", "RUNWAY", "GROWTH_IMPLIED"}


def _merge(drafts: list[Draft]) -> list[Draft]:
    """A stated-value clash and a derived-value clash on the same fact and month are one decision for the
    founder: fold the SAME_FACT_DIFF options into the derived card."""
    same = {(d["fact"], d["as_of"]): d for d in drafts if d["rule"] == "SAME_FACT_DIFF"}
    dropped = set()
    for d in drafts:
        twin = same.get((d["fact"], d["as_of"]))
        if d["rule"] in _DERIVED and twin is not None:
            have = {(o.fact_id, o.derived) for o in d["options"]}
            stated = [o for o in twin["options"] if (o.fact_id, o.derived) not in have]
            d["options"] = stated + d["options"]
            d["facts"] = list(dict.fromkeys(o.fact_id for o in d["options"]))
            d["detail"] = f"{twin['detail']}. Derived check: {d['detail']}"
            if twin["severity"] == "critical":
                d["severity"] = "critical"
            dropped.add(id(twin))
    return [d for d in drafts if id(d) not in dropped]


def reconcile(facts: list[Fact], disabled: frozenset[str] = frozenset()) -> list[Conflict]:
    """Run every rule. Deterministic: the same facts always give the same conflict ids."""
    ix = Index(facts)
    drafts = _merge([d for name, rule in RULES.items() if name not in disabled for d in rule(ix)])
    drafts.sort(key=lambda d: (d["severity"] != "critical", _ORDER.index(d["rule"]), d["fact"], d["as_of"] or ""))
    return [to_conflict(f"C-{i:02d}", d) for i, d in enumerate(drafts, start=1)]
