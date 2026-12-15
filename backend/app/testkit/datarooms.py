from app.run.model import Documents, RunResult
from app.run.service import demo_documents


def upload_files(docs: Documents | None = None) -> list[tuple]:
    docs = docs or demo_documents()
    return ([("cap_table", ("cap_table.csv", docs.cap_table)),
             ("financial_model", ("financial_model.csv", docs.financial_model)),
             ("deck", ("deck.md", docs.deck))]
            + [("updates", (name, text)) for name, text in docs.updates.items()])


def decide_all(run: RunResult | dict, warnings: bool = False) -> list[dict]:
    """A complete, valid decision set: choose the first value on every critical card, with evidence. On the
    OWNERSHIP_SUM card that is the sum of holder rows, the share count the cap table's percentages divide by, so the
    ownership decisions stay consistent with it."""
    conflicts = run["conflicts"] if isinstance(run, dict) else [c.model_dump() for c in run.conflicts]
    out = []
    for c in conflicts:
        if c["severity"] == "critical":
            first = next((o for o in c["options"] if o["derived"] and c["rule"] == "OWNERSHIP_SUM"), c["options"][0])
            out.append({"conflict_id": c["id"], "type": "choose_value", "chosen_fact": first["fact_id"],
                        "value": first["value"], "reason": "Matches the books",
                        "evidence": {"document": "Stripe export, Nov 2026", "kind": "accounting"}})
        elif warnings:
            out.append({"conflict_id": c["id"], "type": "defer", "reason": "Fix after the round"})
    return out
