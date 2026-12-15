import copy

from app.reconcile.rules import fmt
from app.run.service import demo_documents
from app.testkit.app import client
from app.testkit.contract import assert_matches
from app.testkit.datarooms import decide_all, upload_files

c = client()


def _run() -> dict:
    r = c.post("/api/v1/runs", files=upload_files())
    assert r.status_code == 200
    return r.json()


def test_export_blocked_with_one_undecided_critical():
    run = _run()
    decisions = decide_all(run)
    dropped = decisions.pop(0)["conflict_id"]
    r = c.post("/api/v1/exports", json={"run": run, "decisions": decisions})
    assert r.status_code == 422
    assert r.headers["content-type"].startswith("application/problem+json")
    assert r.json()["undecided_critical"] == [dropped]
    assert_matches("/api/v1/exports", "post", r)


def test_export_passes_with_all_decisions_and_evidence():
    run = _run()
    r = c.post("/api/v1/exports", json={"run": run, "decisions": decide_all(run, warnings=True)})
    assert r.status_code == 200, r.json()
    body = r.json()
    assert_matches("/api/v1/exports", "post", r)
    assert "# Fact sheet" in body["fact_sheet_md"]
    assert "## Not checked" in body["readiness_report_md"]
    assert len(body["decision_log"]) == len(run["conflicts"])
    assert body["fix_list"], "choosing the first value leaves other documents to fix"


def test_fix_list_gives_each_document_figure_one_instruction():
    run = _run()
    r = c.post("/api/v1/exports", json={"run": run, "decisions": decide_all(run)})
    assert r.status_code == 200, r.json()
    fixes = [f for f in r.json()["fix_list"] if f["should_be"] is not None]
    figures = [(f["doc"], f["location"], f["fact"], f["current"]) for f in fixes]
    assert len(figures) == len(set(figures))
    runway = next(x for x in run["conflicts"] if x["rule"] == "RUNWAY")
    slide = next(f for f in fixes if (f["doc"], f["location"], f["fact"]) == ("deck.md", "Slide 6", "runway_months"))
    assert (slide["conflict_id"], slide["should_be"]) == (runway["id"], 11.0)  # the runway card's own decision wins


def test_decisions_that_give_one_figure_different_values_block_export():
    run = _run()
    decisions = decide_all(run)
    runway = next(x for x in run["conflicts"] if x["rule"] == "RUNWAY")
    burn = next(x for x in run["conflicts"] if x["fact"] == "net_burn" and x["severity"] == "critical")
    deck = next(o for o in runway["options"] if o["doc"] == "deck.md")
    d = next(x for x in decisions if x["conflict_id"] == runway["id"])
    d.update(chosen_fact=deck["fact_id"], value=deck["value"])  # 14 months, while the decided burn gives 10.9
    r = c.post("/api/v1/exports", json={"run": run, "decisions": decisions})
    assert r.status_code == 422
    assert_matches("/api/v1/exports", "post", r)
    body = r.json()
    assert [i["conflict_id"] for i in body["invalid_decisions"]] == [runway["id"], burn["id"]]
    assert "deck.md (Slide 6)" in body["detail"] and "14.0 months vs 10.9 months" in body["detail"]


def test_tampered_run_is_rejected():
    run = _run()
    forged = copy.deepcopy(run)
    forged["conflicts"] = []  # try to skip the gate by dropping conflicts
    r = c.post("/api/v1/exports", json={"run": forged, "decisions": []})
    assert r.status_code == 400
    assert r.json()["type"] == "/problems/signature-invalid"
    assert_matches("/api/v1/exports", "post", r)


def test_tampered_fact_value_is_rejected():
    run = _run()
    run["facts"][0]["value"] += 1
    assert c.post("/api/v1/exports", json={"run": run, "decisions": decide_all(run)}).status_code == 400


def test_missing_evidence_blocks_export():
    run = _run()
    decisions = decide_all(run)
    decisions[0]["evidence"] = None
    r = c.post("/api/v1/exports", json={"run": run, "decisions": decisions})
    assert r.status_code == 422
    assert r.json()["missing_evidence"] == [decisions[0]["conflict_id"]]


def test_critical_cannot_be_deferred_and_chosen_value_must_exist():
    run = _run()
    decisions = decide_all(run)
    decisions[0] = {"conflict_id": decisions[0]["conflict_id"], "type": "defer", "reason": "later"}
    decisions[1]["chosen_fact"] = "made-up#fact:mrr"
    r = c.post("/api/v1/exports", json={"run": run, "decisions": decisions})
    assert r.status_code == 422
    assert {i["conflict_id"] for i in r.json()["invalid_decisions"]} == {decisions[0]["conflict_id"],
                                                                         decisions[1]["conflict_id"]}


def test_unknown_conflict_is_400():
    run = _run()
    r = c.post("/api/v1/exports", json={"run": run, "decisions": decide_all(run) + [
        {"conflict_id": "C-99", "type": "enter_value", "value": 1,
         "evidence": {"document": "x", "kind": "other"}}]})
    assert r.status_code == 400


def test_definition_difference_needs_two_definitions_and_lands_in_glossary():
    run = _run()
    decisions = decide_all(run)
    target = next(x for x in run["conflicts"] if x["rule"] == "SAME_FACT_DIFF" and x["fact"] == "revenue")
    d = next(x for x in decisions if x["conflict_id"] == target["id"])
    d.update(type="definition_difference", chosen_fact=None,
             definitions={target["options"][0]["fact_id"]: "Invoiced revenue"})
    assert c.post("/api/v1/exports", json={"run": run, "decisions": decisions}).status_code == 422
    d["definitions"][target["options"][1]["fact_id"]] = "Cash collected"
    r = c.post("/api/v1/exports", json={"run": run, "decisions": decisions})
    assert r.status_code == 200


def test_preview_arr_decision_lists_documents_to_fix():
    run = _run()
    arr = next(x for x in run["conflicts"] if x["rule"] == "ARR_VS_MRR")
    derived = next(o for o in arr["options"] if o["derived"])
    r = c.post("/api/v1/runs/preview", json={"run": run, "decision": {
        "conflict_id": arr["id"], "type": "choose_value", "chosen_fact": derived["fact_id"],
        "value": derived["value"]}})
    assert r.status_code == 200
    assert_matches("/api/v1/runs/preview", "post", r)
    body = r.json()
    assert body["resolved_value"] == 504000
    assert any(f["doc"] == "deck.md" and f["should_be"] == 504000 for f in body["documents_to_fix"])


CASH_BURN_CAP = "holder,holder_type,security,shares,invested_eur,as_of\nAda,founder,common,1000,0,2026-10-31\n"
CASH_BURN_MODEL = ("month,mrr_eur,revenue_eur,cash_eur,net_burn_eur,headcount,paying_customers\n"
                   "2026-10,40000,41000,500000,50000,10,100\n")
CASH_BURN_DECK = ("# Deck\n\n## Slide 6 — Financials (October 2026)\n"
                  "- Cash in the bank: €400k\n- Net burn: €40k\n- Runway: 10 months\n")


def _cash_burn_run() -> dict:
    """Model: cash €500k, burn €50k. Deck: cash €400k, burn €40k, runway 10 months: both pairs give 10 months."""
    r = c.post("/api/v1/runs", files=[("cap_table", ("cap_table.csv", CASH_BURN_CAP)),
                                      ("financial_model", ("financial_model.csv", CASH_BURN_MODEL)),
                                      ("deck", ("deck.md", CASH_BURN_DECK))])
    assert r.status_code == 200, r.json()
    run = r.json()
    assert {x["fact"] for x in run["conflicts"]} == {"cash", "net_burn"}  # runway agrees: no runway card
    return run


def _deck_choice(conflict: dict) -> dict:
    deck = next(o for o in conflict["options"] if o["doc"] == "deck.md")
    return {"conflict_id": conflict["id"], "type": "choose_value", "chosen_fact": deck["fact_id"],
            "value": deck["value"], "evidence": {"document": "Bank statement, Oct 2026", "kind": "bank"}}


def test_consistent_cash_and_burn_decisions_do_not_trigger_false_422_clash():
    run = _cash_burn_run()
    cards = {x["fact"]: x for x in run["conflicts"]}
    decisions = [_deck_choice(cards["cash"]), _deck_choice(cards["net_burn"])]  # €400k ÷ €40k = 10.0 months
    r = c.post("/api/v1/exports", json={"run": run, "decisions": decisions})
    assert r.status_code == 200, r.json()
    assert not [f for f in r.json()["fix_list"] if f["doc"] == "deck.md" and f["fact"] == "runway_months"]


def test_preview_uses_other_active_decisions_for_derived_metrics():
    run = _cash_burn_run()
    cards = {x["fact"]: x for x in run["conflicts"]}
    r = c.post("/api/v1/runs/preview", json={"run": run, "decision": _deck_choice(cards["net_burn"]),
                                             "decisions": [_deck_choice(cards["cash"])]})
    assert r.status_code == 200
    assert_matches("/api/v1/runs/preview", "post", r)
    body = r.json()
    assert next(f for f in body["affected_facts"] if f["fact"] == "runway_months")["value"] == 10.0
    assert not [f for f in body["documents_to_fix"] if f["fact"] == "runway_months"]


def test_an_arr_decision_recomputes_what_its_mrr_implies():
    run = _run()
    decisions = decide_all(run)
    arr = next(x for x in run["conflicts"] if x["rule"] == "ARR_VS_MRR")
    deck = next(o for o in arr["options"] if o["doc"] == "deck.md")  # €380k: MRR €31,667, not the model's €42,000
    d = next(x for x in decisions if x["conflict_id"] == arr["id"])
    d.update(chosen_fact=deck["fact_id"], value=deck["value"])
    r = c.post("/api/v1/exports", json={"run": run, "decisions": decisions})
    assert r.status_code == 200, r.json()
    fixes = {(f["doc"], f["location"], f["fact"]): f for f in r.json()["fix_list"]}
    assert round(fixes[("deck.md", "Slide 4", "arpa")]["should_be"]) == round(380000 / 12 / 101)
    assert fixes[("deck.md", "Slide 3", "growth_mom")]["should_be"] < 0


def _card(run: dict, fact: str, rule: str | None = None) -> dict:
    return next(x for x in run["conflicts"] if x["fact"] == fact and rule in (None, x["rule"]))


def _entered(conflict_id: str, value: float) -> dict:
    return {"conflict_id": conflict_id, "type": "enter_value", "value": value,
            "evidence": {"document": "Board pack, Nov 2026", "kind": "other"}}


def test_enter_value_rejects_impossible_domain_values():
    run = _run()
    impossible = [("founder_ownership", -5, "Percentage must be between 0 and 100"),
                  ("founder_ownership", 105, "Percentage must be between 0 and 100"),
                  ("revenue", -45600, "Use 0 or more"),
                  ("pre_money", -1e12, "Use 0 or more"),
                  ("headcount", 2.5, "Must be a whole number (0 or more)"),
                  ("fully_diluted_shares", 0, "Must be a whole number greater than 0")]
    for fact, value, message in impossible:
        card = _card(run, fact)
        entered = _entered(card["id"], value)
        decisions = [d for d in decide_all(run) if d["conflict_id"] != card["id"]] + [entered]
        r = c.post("/api/v1/exports", json={"run": run, "decisions": decisions})
        assert r.status_code == 422, (fact, value, r.json())
        assert_matches("/api/v1/exports", "post", r)
        assert r.json()["invalid_decisions"] == [{"conflict_id": card["id"], "messages": [message]}]
        p = c.post("/api/v1/runs/preview", json={"run": run, "decision": entered})
        assert p.status_code == 400, (fact, value, p.json())
        assert_matches("/api/v1/runs/preview", "post", p)
        assert (p.json()["type"], p.json()["detail"]) == ("/problems/invalid-value", message)


def test_enter_value_allows_negative_net_burn_and_negative_or_high_growth():
    run = _run()
    burn, revenue = _card(run, "net_burn", "SAME_FACT_DIFF"), _card(run, "revenue")
    growth = _card(run, "growth_mom", "STALE_FACT")  # 2026-11: no other decision derives that month's growth
    for card, value in ((burn, -10000), (growth, -15), (growth, 150), (revenue, 0)):
        p = c.post("/api/v1/runs/preview", json={"run": run, "decision": _entered(card["id"], value)})
        assert p.status_code == 200, (card["id"], value, p.json())
        assert p.json()["resolved_value"] == value
    for growth_value in (-15, 150):  # a cash-flow positive month, a falling or a fast-growing month, no revenue
        decisions = [d for d in decide_all(run) if d["conflict_id"] not in (burn["id"], revenue["id"])] + [
            _entered(burn["id"], -10000), _entered(growth["id"], growth_value), _entered(revenue["id"], 0)]
        r = c.post("/api/v1/exports", json={"run": run, "decisions": decisions})
        assert r.status_code == 200, r.json()
    notes = [f["note"] for f in r.json()["fix_list"] if f["conflict_id"] == burn["id"]]
    assert "Replace €60,000 with −€10,000" in notes


def test_fmt_formats_negative_eur_with_minus_before_symbol():
    assert fmt(-45600, "EUR/month") == "−€45,600"
    assert fmt(45600, "EUR") == "€45,600"


def _choice(conflict: dict, option: dict) -> dict:
    return {"conflict_id": conflict["id"], "type": "choose_value", "chosen_fact": option["fact_id"],
            "value": option["value"], "evidence": {"document": "Share register, 30 Nov 2026", "kind": "legal"}}


def test_choosing_total_row_shares_flags_inconsistent_old_ratios_and_fixes_cap_table():
    run = _run()
    shares, founders, pool = (_card(run, "fully_diluted_shares"), _card(run, "founder_ownership"),
                              _card(run, "option_pool"))
    total_row = next(o for o in shares["options"] if not o["derived"])  # TOTAL row: 12,100,000
    holder_sum = next(o for o in shares["options"] if o["derived"])  # sum of holder rows: 12,000,000
    on_cap = {card["id"]: next(o for o in card["options"] if o["doc"] == "cap_table.csv")  # ratios over 12,000,000
              for card in (founders, pool)}
    others = [d for d in decide_all(run) if d["conflict_id"] not in (shares["id"], founders["id"], pool["id"])]

    stale = others + [_choice(shares, total_row), _choice(founders, on_cap[founders["id"]]),
                      _choice(pool, on_cap[pool["id"]])]
    r = c.post("/api/v1/exports", json={"run": run, "decisions": stale})
    assert r.status_code == 422, r.json()
    assert_matches("/api/v1/exports", "post", r)
    assert r.json()["title"] == "Decisions disagree"
    assert "66.67% vs 66.12%" in r.json()["detail"]  # ratios over 12,000,000 vs over 12,100,000
    messages = {i["conflict_id"]: i["messages"] for i in r.json()["invalid_decisions"]}
    assert set(messages) == {shares["id"], founders["id"]}  # 10.0% vs 9.92% option pool stays within 0.1 pt
    assert any("deck.md (Slide 7)" in m for m in messages[founders["id"]])  # the deck states ownership a month earlier

    rescaled = others + [_choice(shares, total_row), _entered(founders["id"], 66.12), _entered(pool["id"], 9.92)]
    r = c.post("/api/v1/exports", json={"run": run, "decisions": rescaled})
    assert r.status_code == 200, r.json()
    holder_rows = [f for f in r.json()["fix_list"] if f["conflict_id"] == shares["id"] and f["doc"] == "cap_table.csv"]
    assert [f["location"] for f in holder_rows] == [holder_sum["location"]]
    assert "sum of holder rows = 12,000,000" in holder_rows[0]["note"]

    consistent = others + [_choice(shares, holder_sum), _choice(founders, on_cap[founders["id"]]),
                           _choice(pool, on_cap[pool["id"]])]
    r = c.post("/api/v1/exports", json={"run": run, "decisions": consistent})
    assert r.status_code == 200, r.json()
    fixes = {(f["doc"], f["location"]): f for f in r.json()["fix_list"] if f["conflict_id"] == shares["id"]}
    assert fixes[("cap_table.csv", total_row["location"])]["should_be"] == 12000000  # the TOTAL row says 12,100,000


def test_duplicate_conflict_id_in_decisions_is_400():
    run = _run()
    decisions = decide_all(run)
    mrr = _card(run, "mrr")
    twice = decisions + [_entered(mrr["id"], 38900)]  # a second decision for a card decide_all already decided
    r = c.post("/api/v1/exports", json={"run": run, "decisions": twice})
    assert r.status_code == 400, r.json()
    assert_matches("/api/v1/exports", "post", r)
    assert (r.json()["type"], r.json()["duplicates"]) == ("/problems/duplicate-decision", [mrr["id"]])
    p = c.post("/api/v1/runs/preview", json={"run": run, "decision": _entered(_card(run, "revenue")["id"], 40000),
                                             "decisions": twice})
    assert p.status_code == 400, p.json()
    assert_matches("/api/v1/runs/preview", "post", p)
    assert p.json()["duplicates"] == [mrr["id"]]


def test_preview_reports_clashes_against_earlier_decisions():
    run = _run()
    burn, runway = _card(run, "net_burn", "SAME_FACT_DIFF"), _card(run, "runway_months", "RUNWAY")
    model_burn = next(o for o in burn["options"] if o["doc"] == "financial_model.csv")  # €60,000: 10.9 months
    earlier = [_choice(burn, model_burn)]
    deck_runway = next(o for o in runway["options"] if o["doc"] == "deck.md")  # 14 months
    r = c.post("/api/v1/runs/preview", json={"run": run, "decision": _choice(runway, deck_runway),
                                             "decisions": earlier})
    assert r.status_code == 200, r.json()
    assert_matches("/api/v1/runs/preview", "post", r)
    clashes = r.json()["clashes"]
    assert clashes and all(x["conflict_ids"] == [runway["id"], burn["id"]] for x in clashes)
    assert clashes[0]["message"] == (f"{runway['id']} and {burn['id']} give deck.md (Slide 6) different values: "
                                     "14.0 months vs 10.9 months.")
    agreeing = next(o for o in runway["options"] if o["derived"])  # cash ÷ net burn = 10.9 months
    r = c.post("/api/v1/runs/preview", json={"run": run, "decision": _choice(runway, agreeing), "decisions": earlier})
    assert r.json()["clashes"] == []


def test_choosing_the_holder_row_sum_recomputes_no_ratio_and_blocks_nothing():
    docs = demo_documents()
    docs.deck = docs.deck.replace("Founders own 66.7% fully diluted", "Founders own 67% fully diluted")
    r = c.post("/api/v1/runs", files=upload_files(docs))
    assert r.status_code == 200, r.json()
    run = r.json()
    shares, founders = _card(run, "fully_diluted_shares"), _card(run, "founder_ownership")
    deck_founders = next(o for o in founders["options"] if o["doc"] == "deck.md")  # 67%; the cap table computes 66.67%
    decisions = [d for d in decide_all(run) if d["conflict_id"] != founders["id"]] + [_choice(founders, deck_founders)]
    assert next(d for d in decisions if d["conflict_id"] == shares["id"])["value"] == 12000000  # the holder-row sum
    r = c.post("/api/v1/exports", json={"run": run, "decisions": decisions})
    assert r.status_code == 200, r.json()  # 12,000,000 is the count the ratios already divide by: nothing to recompute
    assert not [f for f in r.json()["fix_list"]
                if f["conflict_id"] == shares["id"] and f["fact"] in ("founder_ownership", "option_pool")]
